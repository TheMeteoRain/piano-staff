//! Each person's synced records and score files (docs/backend.md, section 4).
//! The newest version of a record wins; what a record holds is the app's
//! business, so bodies are kept exactly as sent.
use libsql::{Builder, Connection, Database, Error, params};
use serde::{Deserialize, Serialize};
use serde_json::{json, value::RawValue};

const SCHEMA: &str = "
CREATE TABLE IF NOT EXISTS records (
  user_id    TEXT NOT NULL,
  kind       TEXT NOT NULL,
  id         TEXT NOT NULL,
  body       TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  seq        INTEGER NOT NULL,
  PRIMARY KEY (user_id, kind, id)
);
CREATE UNIQUE INDEX IF NOT EXISTS records_since ON records (user_id, seq);
CREATE TABLE IF NOT EXISTS files (
  user_id TEXT NOT NULL,
  hash    TEXT NOT NULL,
  bytes   BLOB NOT NULL,
  PRIMARY KEY (user_id, hash)
);
";

/// Records in one answer, and in one push; the app asks again while there are
/// more.
pub const PAGE: i64 = 100;
/// Bytes of records after which an answer ends: it goes over by at most the
/// last record.
const PAGE_BYTES: i64 = 1_000_000;
/// The most bytes of stored records a push is answered with: any one record
/// fits, as it came in a request of at most 10 MB.
const NEWER_BYTES: i64 = 10 * 1024 * 1024;

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Record {
    pub kind: String,
    pub id: String,
    pub updated_at: String,
    pub body: Box<RawValue>,
}

#[derive(Serialize)]
pub struct Changes {
    pub records: Vec<Record>,
    /// what to pass as `since` next time
    pub seq: i64,
    pub more: bool,
}

pub struct Store(Database);

/// A libsql:// address (Turso) with its token, or a local file.
pub async fn database(url: &str, token: String) -> Result<Database, Error> {
    if url.contains("://") {
        Builder::new_remote(url.to_owned(), token).build().await
    } else {
        Builder::new_local(url).build().await
    }
}

impl Store {
    pub async fn open(url: &str, token: String) -> Result<Self, Error> {
        let store = Self(database(url, token).await?);
        store.connect()?.execute_batch(SCHEMA).await?;
        Ok(store)
    }

    fn connect(&self) -> Result<Connection, Error> {
        self.0.connect()
    }

    /// The person's records changed after `since`, oldest change first.
    pub async fn changes(&self, user: &str, since: i64) -> Result<Changes, Error> {
        let mut rows = self
            .connect()?
            .query(
                "SELECT kind, id, updated_at, body, seq,
                        (SELECT max(seq) FROM records WHERE user_id = ?1)
                 FROM records
                 WHERE user_id = ?1 AND seq > ?2 AND seq <= (
                   SELECT max(seq) FROM (
                     SELECT seq, sum(length(CAST(body AS BLOB))) OVER (ORDER BY seq)
                                 - length(CAST(body AS BLOB)) AS before
                     FROM records WHERE user_id = ?1 AND seq > ?2 ORDER BY seq LIMIT ?3
                   ) WHERE before < ?4
                 ) ORDER BY seq",
                params![user, since, PAGE, PAGE_BYTES],
            )
            .await?;
        let (mut records, mut seq, mut last) = (Vec::new(), since, since);
        while let Some(row) = rows.next().await? {
            (seq, last) = (row.get(4)?, row.get(5)?);
            records.push(record(&row)?);
        }
        let more = seq < last;
        Ok(Changes { records, seq, more })
    }

    /// Stores each record that is newer than the stored one, and answers
    /// with the stored version of those that were not. A time in the future
    /// (a device clock running ahead) counts as now, so it can't win over
    /// later changes. None: the answer would hold too much.
    pub async fn push(&self, user: &str, records: &[Record]) -> Result<Option<Vec<Record>>, Error> {
        let sent = json!(
            records
                .iter()
                .map(|r| json!({
                    "kind": r.kind, "id": r.id, "at": r.updated_at, "body": r.body.get(),
                }))
                .collect::<Vec<_>>()
        )
        .to_string();
        let db = self.connect()?;
        // one statement, so changes sent at the same time never share a seq
        db.execute(
            "INSERT INTO records (user_id, kind, id, body, updated_at, seq)
             SELECT ?1, value ->> 'kind', value ->> 'id', value ->> 'body',
                    min(value ->> 'at', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
                    (SELECT coalesce(max(seq), 0) FROM records WHERE user_id = ?1) + key + 1
             FROM json_each(?2) WHERE true
             ON CONFLICT (user_id, kind, id) DO UPDATE
               SET body = excluded.body, updated_at = excluded.updated_at, seq = excluded.seq
               WHERE excluded.updated_at > records.updated_at",
            params![user, sent.clone()],
        )
        .await?;
        const NEWER: &str = "FROM json_each(?2) AS s JOIN records AS r
               ON r.user_id = ?1 AND r.kind = s.value ->> 'kind' AND r.id = s.value ->> 'id'
             WHERE r.body <> s.value ->> 'body'";
        let size = format!("SELECT coalesce(sum(length(CAST(r.body AS BLOB))), 0) {NEWER}");
        let mut rows = db.query(&size, params![user, sent.clone()]).await?;
        let size: i64 = rows.next().await?.map_or(Ok(0), |row| row.get(0))?;
        if size > NEWER_BYTES {
            return Ok(None);
        }
        let bodies = format!("SELECT r.kind, r.id, r.updated_at, r.body {NEWER}");
        let mut rows = db.query(&bodies, params![user, sent]).await?;
        let mut newer = Vec::new();
        while let Some(row) = rows.next().await? {
            newer.push(record(&row)?);
        }
        Ok(Some(newer))
    }

    pub async fn has_file(&self, user: &str, hash: &str) -> Result<bool, Error> {
        let mut rows = self
            .connect()?
            .query(
                "SELECT 1 FROM files WHERE user_id = ?1 AND hash = ?2",
                params![user, hash],
            )
            .await?;
        Ok(rows.next().await?.is_some())
    }

    pub async fn file(&self, user: &str, hash: &str) -> Result<Option<Vec<u8>>, Error> {
        let mut rows = self
            .connect()?
            .query(
                "SELECT bytes FROM files WHERE user_id = ?1 AND hash = ?2",
                params![user, hash],
            )
            .await?;
        rows.next().await?.map(|row| row.get(0)).transpose()
    }

    /// Everything of the person's.
    pub async fn forget(&self, user: &str) -> Result<(), Error> {
        let db = self.connect()?;
        for table in ["records", "files"] {
            let theirs = format!("DELETE FROM {table} WHERE user_id = ?1");
            db.execute(&theirs, params![user]).await?;
        }
        Ok(())
    }

    pub async fn put_file(&self, user: &str, hash: &str, bytes: Vec<u8>) -> Result<(), Error> {
        self.connect()?
            .execute(
                "INSERT INTO files (user_id, hash, bytes) VALUES (?1, ?2, ?3)
                 ON CONFLICT DO NOTHING",
                params![user, hash, bytes],
            )
            .await?;
        Ok(())
    }
}

/// The first four columns: kind, id, updated_at, body.
fn record(row: &libsql::Row) -> Result<Record, Error> {
    Ok(Record {
        kind: row.get(0)?,
        id: row.get(1)?,
        updated_at: row.get(2)?,
        body: RawValue::from_string(row.get(3)?)
            .map_err(|e| Error::ToSqlConversionFailure(e.into()))?,
    })
}

/// The one shape of time records carry (JavaScript's toISOString), which
/// sorts as text: 2026-12-23T09:06:38.546Z.
pub fn valid_time(at: &str) -> bool {
    at.len() == 24
        && at
            .bytes()
            .zip(b"0000-00-00T00:00:00.000Z")
            .all(|(c, shape)| match shape {
                b'0' => c.is_ascii_digit(),
                _ => c == *shape,
            })
}

#[cfg(test)]
mod tests {
    use super::*;

    async fn store(name: &str) -> Store {
        let path = std::env::temp_dir().join(format!("api-{}-{name}.db", std::process::id()));
        let _ = std::fs::remove_file(&path);
        Store::open(path.to_str().unwrap(), String::new())
            .await
            .unwrap()
    }

    fn rec(id: &str, at: &str, body: &str) -> Record {
        Record {
            kind: "piece".into(),
            id: id.into(),
            updated_at: at.into(),
            body: RawValue::from_string(body.into()).unwrap(),
        }
    }

    const EARLY: &str = "2026-01-01T10:00:00.000Z";
    const LATE: &str = "2026-01-01T11:00:00.000Z";

    #[tokio::test]
    async fn the_newest_version_wins_and_reaches_other_devices() {
        let s = store("newest").await;
        let sent = [rec("a", EARLY, r#"{"t":0.1}"#), rec("b", EARLY, "{}")];
        assert!(s.push("ada", &sent).await.unwrap().unwrap().is_empty());
        let first = s.changes("ada", 0).await.unwrap();
        assert_eq!((first.records.len(), first.seq, first.more), (2, 2, false));

        assert!(
            s.push("ada", &[rec("a", LATE, "[2]")])
                .await
                .unwrap()
                .unwrap()
                .is_empty()
        );
        let next = s.changes("ada", first.seq).await.unwrap();
        assert_eq!(next.records.len(), 1);
        assert_eq!(next.records[0].body.get(), "[2]");

        // an older version is refused and answered with the stored one
        let newer = s
            .push("ada", &[rec("a", EARLY, "[1]")])
            .await
            .unwrap()
            .unwrap();
        assert_eq!(newer[0].body.get(), "[2]");
        assert!(s.changes("ada", next.seq).await.unwrap().records.is_empty());
    }

    #[tokio::test]
    async fn a_clock_running_ahead_does_not_win_over_later_changes() {
        let s = store("clock").await;
        s.push("ada", &[rec("a", "2999-01-01T00:00:00.000Z", "[1]")])
            .await
            .unwrap();
        let stored = &s.changes("ada", 0).await.unwrap().records[0].updated_at;
        assert!(stored.as_str() < "2999", "{stored}");
    }

    #[tokio::test]
    async fn people_see_only_their_own() {
        let s = store("own").await;
        s.push("ada", &[rec("a", EARLY, "{}")]).await.unwrap();
        s.put_file("ada", "h", vec![0, 255]).await.unwrap();
        assert!(s.changes("bob", 0).await.unwrap().records.is_empty());
        assert_eq!(s.file("bob", "h").await.unwrap(), None);
        assert!(!s.has_file("bob", "h").await.unwrap());
        assert_eq!(s.file("ada", "h").await.unwrap(), Some(vec![0, 255]));
    }

    #[tokio::test]
    async fn many_changes_come_in_pages() {
        let s = store("pages").await;
        let sent: Vec<_> = (0..130).map(|i| rec(&i.to_string(), EARLY, "{}")).collect();
        s.push("ada", &sent).await.unwrap();
        let first = s.changes("ada", 0).await.unwrap();
        assert_eq!((first.records.len(), first.more), (100, true));
        let rest = s.changes("ada", first.seq).await.unwrap();
        assert_eq!((rest.records.len(), rest.more), (30, false));
    }

    #[tokio::test]
    async fn an_answer_holds_little_at_a_time() {
        let s = store("bytes").await;
        let large = format!("\"{}\"", "ä".repeat(300_000));
        for i in 0..20 {
            s.push("ada", &[rec(&i.to_string(), LATE, &large)])
                .await
                .unwrap();
        }
        let (mut since, mut got) = (0, 0);
        loop {
            let page = s.changes("ada", since).await.unwrap();
            assert!((1..=2).contains(&page.records.len()));
            (since, got) = (page.seq, got + page.records.len());
            if !page.more {
                break;
            }
        }
        assert_eq!(got, 20);
        let older =
            |n: usize| -> Vec<_> { (0..n).map(|i| rec(&i.to_string(), EARLY, "1")).collect() };
        let newer = s.push("ada", &older(10)).await.unwrap();
        assert_eq!(newer.unwrap().len(), 10);
        assert!(s.push("ada", &older(20)).await.unwrap().is_none());
    }

    #[test]
    fn times() {
        assert!(valid_time(EARLY));
        for bad in [
            "",
            "2026-01-01",
            "2026-01-01T10:00:00.000+",
            "zzzz-01-01T10:00:00.000Z",
        ] {
            assert!(!valid_time(bad), "{bad}");
        }
    }
}
