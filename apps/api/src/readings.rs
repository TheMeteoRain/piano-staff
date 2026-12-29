//! Readings of photos, which go on whether or not the app is open
//! (docs/backend.md, Maestro). What waits is on disk: the list in a SQLite file
//! of its own, everything with music in it encrypted beside it. The reader gets
//! as many at the same time as fit its memory, in the order they came.
use std::{
    collections::BTreeMap,
    fs, io,
    path::PathBuf,
    sync::{Arc, Mutex},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use aws_lc_rs::aead::{AES_256_GCM, Aad, NONCE_LEN, Nonce, RandomizedNonceKey};
use axum::{
    body::Body,
    extract::{Multipart, Path, State},
    http::{HeaderMap, HeaderName, HeaderValue, StatusCode, header},
    response::{IntoResponse, Response},
};
use libsql::{Builder, Connection, params};
use reqwest::multipart::{Form, Part};
use serde_json::Value;
use tokio::{
    sync::{broadcast, mpsc},
    task::{AbortHandle, spawn_blocking},
};
use tokio_stream::{StreamExt, wrappers::ReceiverStream};

use crate::{
    App, Failure, fail,
    maestro::MAX_BYTES,
    trace::{self, Traced},
};

const SCHEMA: &str = "
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS readings (
  seq     INTEGER PRIMARY KEY AUTOINCREMENT,
  id      TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  -- sending, waiting (or being read), done
  state   TEXT NOT NULL,
  bytes   INTEGER NOT NULL,
  photos  INTEGER NOT NULL DEFAULT 0,
  -- JSON: the lines read so far, as the reader sealed them
  lines   TEXT NOT NULL DEFAULT '[]',
  ended   INTEGER
);
";

/// Photos of the readings the reader has under way. It takes a photo only when
/// its turn comes, but keeps the lines cut out of each it looked at (1.3 MB a
/// photo): this many fit in its MEMORY_MB beside its work.
const MOST: i64 = 60;
/// Photos and pages one reading takes, as the app says (its MOST_PHOTOS): few
/// enough that a long book does not hold up the others.
const PHOTOS: i64 = 10;
/// A person's readings on the server, done ones included.
const PER_PERSON: i64 = 6;
/// How long a finished score waits for the app.
const KEPT: Duration = Duration::from_secs(24 * 60 * 60);
const HEARTBEAT: Duration = Duration::from_secs(10);
/// Times in a row the reader may break off one reading without a new line.
const BREAKS: u32 = 3;

type Error = Box<dyn std::error::Error + Send + Sync>;

/// Encrypted files, in a folder per reading.
struct Vault {
    dir: PathBuf,
    key: RandomizedNonceKey,
}

impl Vault {
    /// `key`: 64 hex digits.
    fn open(dir: &str, key: &str) -> Self {
        let digits = |i: usize| u8::from_str_radix(key.get(i..i + 2)?, 16).ok();
        let bytes: Option<Vec<u8>> = (0..key.len()).step_by(2).map(digits).collect();
        let key = bytes.and_then(|b| RandomizedNonceKey::new(&AES_256_GCM, &b).ok());
        fs::create_dir_all(dir).expect("READINGS_DIR can be written");
        Self {
            dir: dir.into(),
            key: key.expect("READINGS_KEY is 64 hex digits"),
        }
    }

    fn put(&self, id: &str, name: &str, mut bytes: Vec<u8>) -> io::Result<()> {
        // a file can't be passed off as another
        let about = Aad::from(format!("{id}/{name}"));
        let nonce = self
            .key
            .seal_in_place_append_tag(about, &mut bytes)
            .map_err(|_| io::Error::other("not encrypted"))?;
        bytes.extend(nonce.as_ref());
        let dir = self.dir.join(id);
        fs::create_dir_all(&dir)?;
        fs::write(dir.join(name), bytes)
    }

    fn get(&self, id: &str, name: &str) -> io::Result<Vec<u8>> {
        let mut bytes = fs::read(self.dir.join(id).join(name))?;
        let unreadable = || io::Error::other("not encrypted with READINGS_KEY");
        let end = bytes.len().checked_sub(NONCE_LEN).ok_or_else(unreadable)?;
        let nonce =
            Nonce::try_assume_unique_for_key(&bytes.split_off(end)).map_err(|_| unreadable())?;
        let about = Aad::from(format!("{id}/{name}"));
        let opened = self.key.open_in_place(nonce, about, &mut bytes);
        let length = opened.map_err(|_| unreadable())?.len();
        bytes.truncate(length);
        Ok(bytes)
    }

    fn remove(&self, id: &str) {
        let _ = fs::remove_dir_all(self.dir.join(id));
    }

    /// The finished score stays, the photos go.
    fn keep_answer(&self, id: &str) {
        for file in fs::read_dir(self.dir.join(id))
            .into_iter()
            .flatten()
            .flatten()
        {
            if file.file_name() != ANSWER {
                let _ = fs::remove_file(file.path());
            }
        }
    }
}

const ANSWER: &str = "answer";
const SEEN: &str = "seen";

/// A reading that isn't done.
struct Live {
    seq: i64,
    id: String,
    user: String,
    photos: i64,
    /// the last report, for an app that comes to it later
    latest: Mutex<String>,
    reports: broadcast::Sender<String>,
    task: Mutex<Option<AbortHandle>>,
    /// of the request that brought it; none after a restart
    trace: String,
}

impl Live {
    fn new(seq: i64, id: String, user: String, photos: i64) -> Arc<Self> {
        Arc::new(Self {
            seq,
            id,
            user,
            photos,
            latest: Mutex::default(),
            reports: broadcast::channel(256).0,
            task: Mutex::default(),
            trace: trace::current(),
        })
    }

    fn tell(&self, report: String) {
        let mut latest = self.latest.lock().unwrap();
        if *latest != report {
            let _ = self.reports.send(report.clone());
            *latest = report;
        }
    }

    /// The last report and those to come, none missed in between.
    fn follow(&self) -> (String, broadcast::Receiver<String>) {
        let latest = self.latest.lock().unwrap();
        (latest.clone(), self.reports.subscribe())
    }
}

pub struct Readings {
    reader: String,
    http: reqwest::Client,
    vault: Arc<Vault>,
    db: Connection,
    /// the most bytes on disk
    disk: i64,
    live: Mutex<BTreeMap<i64, Arc<Live>>>,
}

fn now() -> i64 {
    let since = SystemTime::now().duration_since(UNIX_EPOCH);
    since.map_or(0, |s| s.as_secs() as i64)
}

/// How one try at a reading went.
enum Try {
    /// the reader's last word: a result or an error
    Ended(String),
    /// the reader is down or has no room: nothing is wrong with this reading
    NotNow,
    /// it broke off, after new lines or without any
    Broke { read_some: bool },
}

impl Readings {
    /// Opens what is on disk and goes on with the readings that weren't done.
    pub async fn open(
        reader: &str,
        http: reqwest::Client,
        dir: &str,
        key: &str,
        disk: i64,
    ) -> Result<Arc<Self>, Error> {
        let vault = Arc::new(Vault::open(dir, key));
        let db = Builder::new_local(vault.dir.join("readings.db"))
            .build()
            .await?;
        let db = db.connect()?;
        db.execute_batch(SCHEMA).await?;
        let readings = Arc::new(Self {
            reader: reader.trim_end_matches('/').to_owned(),
            http,
            vault,
            db,
            disk,
            live: Mutex::default(),
        });
        // photos that were still arriving never will
        readings.forget_where("state = 'sending'", 0).await?;
        let mut rows = readings
            .db
            .query(
                "SELECT seq, id, user_id, photos FROM readings WHERE state = 'waiting'",
                (),
            )
            .await?;
        while let Some(row) = rows.next().await? {
            let live = Live::new(row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?);
            readings.live.lock().unwrap().insert(live.seq, live);
        }
        readings.begin_next();
        tokio::spawn({
            let readings = Arc::downgrade(&readings);
            async move {
                while let Some(readings) = readings.upgrade() {
                    let before = now() - KEPT.as_secs() as i64;
                    let forgotten = readings.forget_where("ended < ?1", before).await;
                    if let Err(error) = forgotten.and(readings.sweep().await) {
                        eprintln!("readings: {error}");
                    }
                    drop(readings);
                    tokio::time::sleep(Duration::from_secs(15 * 60)).await;
                }
            }
        });
        Ok(readings)
    }

    /// Forgets the done or unsent readings that fit; `?1` is `value`.
    async fn forget_where(&self, which: &str, value: i64) -> Result<(), Error> {
        let query = format!("DELETE FROM readings WHERE {which} RETURNING id, ?1");
        let mut rows = self.db.query(&query, params![value]).await?;
        while let Some(row) = rows.next().await? {
            self.vault.remove(&row.get::<String>(0)?);
        }
        Ok(())
    }

    /// Removes folders no reading has any more: one stopped while its photos or
    /// its score were being written can leave one.
    async fn sweep(&self) -> Result<(), Error> {
        for folder in fs::read_dir(&self.vault.dir)?.flatten() {
            let id = folder.file_name().to_string_lossy().into_owned();
            let known = "SELECT 1 FROM readings WHERE id = ?1";
            if valid_id(&id).is_ok()
                && self
                    .db
                    .query(known, params![id.as_str()])
                    .await?
                    .next()
                    .await?
                    .is_none()
            {
                self.vault.remove(&id);
            }
        }
        Ok(())
    }

    /// Hands the reader the next readings it has room for, in the order they
    /// came, and tells the others how many are before them.
    fn begin_next(self: &Arc<Self>) {
        let live = self.live.lock().unwrap();
        let begun = |r: &&Arc<Live>| r.task.lock().unwrap().is_some();
        let mut photos: i64 = live.values().filter(begun).map(|r| r.photos).sum();
        let mut full = false;
        for (ahead, reading) in live.values().enumerate() {
            let mut task = reading.task.lock().unwrap();
            if task.is_some() {
                continue;
            }
            // the first of all goes whatever its size
            full = full || (photos > 0 && photos + reading.photos > MOST);
            if full {
                reading.tell(format!("{{\"waiting\":{ahead}}}"));
                continue;
            }
            photos += reading.photos;
            let (this, reading) = (self.clone(), reading.clone());
            let running = tokio::spawn(async move {
                trace::within(reading.trace.clone(), this.read(&reading)).await;
                this.live.lock().unwrap().remove(&reading.seq);
                this.begin_next();
            });
            *task = Some(running.abort_handle());
        }
    }

    /// Has one reading read to its end, however often the reader restarts.
    async fn read(&self, reading: &Live) {
        let mut breaks = 0;
        let mut progress = String::new();
        let answer = loop {
            match self.try_read(reading, &mut progress).await {
                Ok(Try::Ended(answer)) => break answer,
                Ok(Try::NotNow) => {}
                Ok(Try::Broke { read_some }) => {
                    breaks = if read_some { 1 } else { breaks + 1 };
                }
                Err(error) => {
                    trace::log(format!("a reading: {error}"));
                    breaks = BREAKS;
                }
            }
            if breaks >= BREAKS {
                break r#"{"error":"failed"}"#.to_owned();
            }
            tokio::time::sleep(Duration::from_secs(3)).await;
        };
        // the last progress goes along: it counts the piece's lines and measures
        let whole = format!("{progress}\n{answer}\n");
        if let Err(error) = self.finish(reading, whole).await {
            // told all the same; an app that isn't there has the photos to send again
            trace::log(format!("a finished reading wasn't kept: {error}"));
            let _ = self
                .forget_where("state = 'waiting' AND seq = ?1", reading.seq)
                .await;
        }
        reading.tell(answer);
    }

    async fn finish(&self, reading: &Live, answer: String) -> Result<(), Error> {
        let (vault, id, size) = (self.vault.clone(), reading.id.clone(), answer.len() as i64);
        spawn_blocking(move || vault.put(&id, ANSWER, answer.into())).await??;
        self.db
            .execute(
                "UPDATE readings SET state = 'done', ended = ?2, bytes = ?3, lines = '[]' WHERE id = ?1",
                params![reading.id.as_str(), now(), size],
            )
            .await?;
        self.vault.keep_answer(&reading.id);
        Ok(())
    }

    async fn try_read(&self, reading: &Live, progress: &mut String) -> Result<Try, Error> {
        let row = "SELECT photos, lines FROM readings WHERE id = ?1";
        let mut rows = self.db.query(row, params![reading.id.as_str()]).await?;
        let row = rows.next().await?.ok_or("it is gone")?;
        let (photos, lines): (i64, String) = (row.get(0)?, row.get(1)?);
        drop(rows);
        let mut lines: Vec<Value> = serde_json::from_str(&lines)?;

        let mut form = Form::new()
            .text("finished", serde_json::to_string(&lines)?)
            .text(
                "seen",
                String::from_utf8(self.vault.get(&reading.id, SEEN)?)?,
            )
            // before the photos, which the reader takes one at a time
            .text("photos", photos.to_string());
        for i in 0..photos {
            let (vault, id) = (self.vault.clone(), reading.id.clone());
            // opened when it is sent, one photo at a time
            let photo = tokio_stream::once(()).then(move |()| {
                let (vault, id) = (vault.clone(), id.clone());
                async move { spawn_blocking(move || vault.get(&id, &i.to_string())).await? }
            });
            form = form.part("photo", Part::stream(reqwest::Body::wrap_stream(photo)));
        }
        let asked = self.http.post(format!("{}/read", self.reader));
        let mut answer = match asked.multipart(form).traced().send().await {
            Ok(answer) => answer,
            Err(error) if error.is_connect() => return Ok(Try::NotNow),
            Err(_) => return Ok(Try::Broke { read_some: false }),
        };
        if answer.status() == StatusCode::SERVICE_UNAVAILABLE {
            return Ok(Try::NotNow);
        }
        if !answer.status().is_success() {
            let error: Value = answer.json().await.unwrap_or_default();
            let error = error["error"].as_str().unwrap_or("failed");
            return Ok(Try::Ended(
                serde_json::json!({ "error": error }).to_string(),
            ));
        }
        let (mut rest, mut read_some) = (Vec::new(), false);
        while let Ok(Some(chunk)) = answer.chunk().await {
            rest.extend_from_slice(&chunk);
            while let Some(end) = rest.iter().position(|b| *b == b'\n') {
                let line: Vec<u8> = rest.drain(..=end).collect();
                let line = String::from_utf8(line)?.trim_end().to_owned();
                if line.is_empty() {
                    continue;
                }
                let report: Value = serde_json::from_str(&line)?;
                if report["result"].is_object() || report["error"].is_string() {
                    return Ok(Try::Ended(line));
                }
                if report["progress"].is_object() {
                    let finished = &report["progress"]["finished"];
                    if finished.is_object() {
                        read_some = true;
                        lines.push(finished.clone());
                        self.db
                            .execute(
                                "UPDATE readings SET lines = ?2 WHERE id = ?1",
                                params![reading.id.as_str(), serde_json::to_string(&lines)?],
                            )
                            .await?;
                    }
                    progress.clone_from(&line);
                }
                reading.tell(line);
            }
        }
        Ok(Try::Broke { read_some })
    }

    /// Makes room for a reading that is about to arrive. Ok(false): it is here.
    async fn enter(&self, user: &str, id: &str, bytes: i64) -> Result<bool, Failure> {
        let entered = self
            .db
            .execute(
                "INSERT INTO readings (id, user_id, state, bytes)
                 SELECT ?1, ?2, 'sending', ?3
                 WHERE (SELECT count(*) FROM readings WHERE user_id = ?2) < ?4
                   AND (SELECT coalesce(sum(bytes), 0) FROM readings) + ?3 <= ?5
                 ON CONFLICT DO NOTHING",
                params![id, user, bytes, PER_PERSON, self.disk],
            )
            .await
            .map_err(database)?;
        if entered == 1 {
            return Ok(true);
        }
        let mut rows = self
            .db
            .query(
                "SELECT (SELECT state FROM readings WHERE id = ?1 AND user_id = ?2),
                        (SELECT count(*) FROM readings WHERE user_id = ?2)",
                params![id, user],
            )
            .await
            .map_err(database)?;
        let row = rows.next().await.map_err(database)?.expect("one row");
        match row.get::<Option<String>>(0).map_err(database)?.as_deref() {
            Some("waiting" | "done") => Ok(false),
            None if row.get::<i64>(1).map_err(database)? >= PER_PERSON => {
                Err(fail(StatusCode::TOO_MANY_REQUESTS, "too_many"))
            }
            // the disk is full, or an earlier try at sending it isn't over
            _ => Err(fail(StatusCode::SERVICE_UNAVAILABLE, "busy")),
        }
    }

    /// Takes the photos in, one in memory at a time.
    async fn take(&self, id: &str, mut form: Multipart) -> Result<(i64, i64), Failure> {
        let broken = |_| fail(StatusCode::BAD_REQUEST, "bad_request");
        let mut photos = 0;
        let mut lines = "[]".to_owned();
        let mut files = vec![(SEEN.to_owned(), b"[]".to_vec())];
        while let Some(field) = form.next_field().await.map_err(broken)? {
            let name = field.name().unwrap_or_default().to_owned();
            let bytes = field.bytes().await.map_err(broken)?;
            match name.as_str() {
                "photo" if photos == PHOTOS => {
                    return Err(fail(StatusCode::BAD_REQUEST, "too_many_photos"));
                }
                "photo" => {
                    files.push((photos.to_string(), bytes.into()));
                    photos += 1;
                }
                SEEN => files.push((SEEN.to_owned(), bytes.into())),
                "finished" => {
                    let given: Vec<Value> = serde_json::from_slice(&bytes).unwrap_or_default();
                    lines = Value::from(given).to_string();
                }
                _ => {}
            }
            for (name, bytes) in files.drain(..) {
                let (vault, id) = (self.vault.clone(), id.to_owned());
                let kept = spawn_blocking(move || vault.put(&id, &name, bytes)).await;
                if let Err(error) = kept.map_err(io::Error::other).flatten() {
                    trace::log(format!("a photo wasn't kept: {error}"));
                    return Err(fail(StatusCode::SERVICE_UNAVAILABLE, "busy"));
                }
            }
        }
        if photos == 0 {
            return Err(fail(StatusCode::BAD_REQUEST, "no_photos"));
        }
        let mut rows = self
            .db
            .query(
                "UPDATE readings SET state = 'waiting', photos = ?2, lines = ?3 WHERE id = ?1 RETURNING seq",
                params![id, photos, lines],
            )
            .await
            .map_err(database)?;
        let row = rows.next().await.map_err(database)?;
        let row = row.ok_or_else(|| fail(StatusCode::NOT_FOUND, "no_reading"))?;
        Ok((row.get(0).map_err(database)?, photos))
    }

    /// Stops a reading if it goes on, and forgets it.
    async fn forget(self: &Arc<Self>, user: &str, id: &str) -> Result<(), Failure> {
        let forgotten = self
            .db
            .execute(
                "DELETE FROM readings WHERE id = ?1 AND user_id = ?2 AND state <> 'sending'",
                params![id, user],
            )
            .await
            .map_err(database)?;
        if forgotten > 0 {
            self.stop(&[id.to_owned()]);
        }
        Ok(())
    }

    /// Stops and forgets all of a person's readings, also those whose photos
    /// are still arriving.
    pub async fn forget_all(self: &Arc<Self>, user: &str) -> Result<(), Failure> {
        let theirs = "DELETE FROM readings WHERE user_id = ?1 RETURNING id";
        let mut rows = self
            .db
            .query(theirs, params![user])
            .await
            .map_err(database)?;
        let mut ids: Vec<String> = Vec::new();
        while let Some(row) = rows.next().await.map_err(database)? {
            ids.push(row.get(0).map_err(database)?);
        }
        self.stop(&ids);
        Ok(())
    }

    /// Stops the work on readings that are no longer in the list, and removes
    /// their files.
    fn stop(self: &Arc<Self>, ids: &[String]) {
        self.live.lock().unwrap().retain(|_, reading| {
            if !ids.contains(&reading.id) {
                return true;
            }
            // hanging up on the reader stops its work
            if let Some(task) = reading.task.lock().unwrap().take() {
                task.abort();
            }
            false
        });
        for id in ids {
            self.vault.remove(id);
        }
        self.begin_next();
    }
}

fn database(error: libsql::Error) -> Failure {
    trace::log(format!("readings: {error}"));
    fail(StatusCode::INTERNAL_SERVER_ERROR, "database")
}

/// A reading that is arriving: forgotten when its sender hangs up.
struct Arriving {
    readings: Arc<Readings>,
    id: String,
    arrived: bool,
}

impl Drop for Arriving {
    fn drop(&mut self) {
        if self.arrived {
            return;
        }
        let (readings, id) = (self.readings.clone(), std::mem::take(&mut self.id));
        tokio::spawn(async move {
            let gone = "DELETE FROM readings WHERE id = ?1";
            if let Err(error) = readings.db.execute(gone, params![id.as_str()]).await {
                eprintln!("readings: {error}");
            }
            readings.vault.remove(&id);
        });
    }
}

/// The app names its readings; the name becomes a folder's.
fn valid_id(id: &str) -> Result<(), Failure> {
    let uuid = id.len() == 36 && id.bytes().all(|b| b == b'-' || b.is_ascii_hexdigit());
    uuid.then_some(())
        .ok_or_else(|| fail(StatusCode::BAD_REQUEST, "invalid_id"))
}

/// Takes photos in to be read. Sent again after a drop, the same reading
/// isn't begun twice.
pub async fn put(
    State(app): State<Arc<App>>,
    Path(id): Path<String>,
    headers: HeaderMap,
    form: Multipart,
) -> Result<StatusCode, Failure> {
    let maestro = app.maestro()?;
    let user = app.signed_in(&headers)?;
    valid_id(&id)?;
    let _place = maestro.place(&user)?;
    let readings = maestro.readings.clone();
    let size = headers.get(header::CONTENT_LENGTH);
    let size = size.and_then(|v| v.to_str().ok()?.parse().ok());
    let size = size.unwrap_or(MAX_BYTES as i64);
    if !readings.enter(&user, &id, size).await? {
        return Ok(StatusCode::NO_CONTENT);
    }
    let mut arriving = Arriving {
        readings: readings.clone(),
        id: id.clone(),
        arrived: false,
    };
    let (seq, photos) = readings.take(&id, form).await?;
    arriving.arrived = true;
    let live = Live::new(seq, id, user, photos);
    readings.live.lock().unwrap().insert(seq, live);
    readings.begin_next();
    Ok(StatusCode::CREATED)
}

/// Follows a reading: its last report, then each as it comes, to the score.
/// Empty lines show the connection is alive.
pub async fn follow(
    State(app): State<Arc<App>>,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Result<Response, Failure> {
    let maestro = app.maestro()?;
    let user = app.signed_in(&headers)?;
    valid_id(&id)?;
    let place = maestro.place(&user)?;
    let readings = &maestro.readings;
    let going = {
        let live = readings.live.lock().unwrap();
        let mine = live.values().find(|r| r.id == id && r.user == user);
        mine.map(|r| r.follow())
    };
    let body = if let Some((latest, mut reports)) = going {
        let (send, answer) = mpsc::channel::<Result<String, io::Error>>(16);
        tokio::spawn(async move {
            let _place = place;
            let mut next = Some(latest);
            while let Some(report) = next {
                if send.send(Ok(report + "\n")).await.is_err() {
                    return;
                }
                next = tokio::select! {
                    // one that can't keep up misses some
                    report = async { loop {
                        match reports.recv().await {
                            Err(broadcast::error::RecvError::Lagged(_)) => {}
                            other => break other.ok(),
                        }
                    } } => report,
                    () = tokio::time::sleep(HEARTBEAT) => Some(String::new()),
                    () = send.closed() => return,
                };
            }
        });
        Body::from_stream(ReceiverStream::new(answer))
    } else {
        let done = "SELECT 1 FROM readings WHERE id = ?1 AND user_id = ?2 AND state = 'done'";
        let mut rows = readings
            .db
            .query(done, params![id.as_str(), user])
            .await
            .map_err(database)?;
        if rows.next().await.map_err(database)?.is_none() {
            return Err(fail(StatusCode::NOT_FOUND, "no_reading"));
        }
        let vault = readings.vault.clone();
        let answer = spawn_blocking(move || vault.get(&id, ANSWER)).await;
        let answer = answer.ok().and_then(Result::ok);
        Body::from(answer.ok_or_else(|| fail(StatusCode::NOT_FOUND, "no_reading"))?)
    };
    let headers = [
        (
            header::CONTENT_TYPE,
            HeaderValue::from_static("application/x-ndjson"),
        ),
        (header::CACHE_CONTROL, HeaderValue::from_static("no-store")),
        // nginx passes each line on as it comes
        (
            HeaderName::from_static("x-accel-buffering"),
            HeaderValue::from_static("no"),
        ),
    ];
    Ok((headers, body).into_response())
}

pub async fn delete(
    State(app): State<Arc<App>>,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Result<StatusCode, Failure> {
    let maestro = app.maestro()?;
    let user = app.signed_in(&headers)?;
    valid_id(&id)?;
    maestro.readings.forget(&user, &id).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{Router, http::Request, routing::post};
    use serde_json::json;
    use std::{collections::VecDeque, future::Future};
    use tokio::sync::Notify;
    use tower::ServiceExt;

    const KEY: &str = "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff";

    /// What the stand-in reader does with one request.
    enum Act {
        /// says these, then ends
        Say(Vec<Value>),
        /// says these, then waits to be let go on
        Hold(Vec<Value>),
        Busy,
    }

    /// A stand-in for the reader service: does the acts in order and keeps what
    /// it was asked: the photos, and the lines read before.
    #[derive(Default)]
    struct Reader {
        acts: Mutex<VecDeque<Act>>,
        asked: Mutex<Vec<(Vec<String>, String)>>,
        traces: Mutex<Vec<String>>,
        go_on: Notify,
    }

    impl Reader {
        async fn start(acts: Vec<Act>) -> (Arc<Self>, String) {
            let reader = Arc::new(Self {
                acts: Mutex::new(acts.into()),
                ..Self::default()
            });
            let router = Router::new()
                .route("/read", post(Self::read))
                .with_state(reader.clone());
            let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
            let url = format!("http://{}", listener.local_addr().unwrap());
            tokio::spawn(async { axum::serve(listener, router).await });
            (reader, url)
        }

        async fn read(
            State(reader): State<Arc<Self>>,
            headers: HeaderMap,
            mut form: Multipart,
        ) -> Response {
            reader.traces.lock().unwrap().push(trace::sent(&headers));
            let (mut photos, mut finished) = (vec![], String::new());
            while let Some(field) = form.next_field().await.unwrap() {
                match field.name().unwrap() {
                    "photo" => photos.push(field.text().await.unwrap()),
                    "finished" => finished = field.text().await.unwrap(),
                    _ => {}
                }
            }
            reader.asked.lock().unwrap().push((photos, finished));
            let act = reader.acts.lock().unwrap().pop_front();
            let (says, hold) = match act.expect("not asked this often") {
                Act::Say(says) => (says, false),
                Act::Hold(says) => (says, true),
                Act::Busy => return StatusCode::SERVICE_UNAVAILABLE.into_response(),
            };
            let (send, body) = mpsc::channel::<Result<String, io::Error>>(9);
            tokio::spawn(async move {
                for say in says {
                    let _ = send.send(Ok(format!("{say}\n"))).await;
                }
                if hold {
                    reader.go_on.notified().await;
                    let _ = send.send(Ok(format!("{}\n", score()))).await;
                }
            });
            Body::from_stream(ReceiverStream::new(body)).into_response()
        }
    }

    fn score() -> Value {
        json!({ "result": { "musicxml": "<score/>", "lines": [] } })
    }
    fn line(n: usize) -> Value {
        json!({ "progress": { "step": "notes", "finished": { "line": n } } })
    }
    fn id(n: usize) -> String {
        format!("00000000-0000-4000-8000-{n:012}")
    }

    struct Api {
        router: Router,
        app: Arc<App>,
        dir: PathBuf,
    }

    impl Api {
        async fn open(name: &str, reader: &str, disk: i64) -> Self {
            let dir = std::env::temp_dir().join(format!("readings-{}-{name}", std::process::id()));
            let path = dir.to_str().unwrap();
            let maestro = crate::maestro::Maestro::open(reader, path, KEY, disk).await;
            let app = crate::tests::app(maestro).await;
            let router = crate::maestro::routes().with_state(app.clone());
            Self { router, app, dir }
        }

        async fn ask(&self, method: &str, user: &str, id: &str, photos: &[&str]) -> Response {
            let mut body = String::new();
            for photo in photos {
                body += "--x\r\ncontent-disposition: form-data; name=\"photo\"\r\n\r\n";
                body += &format!("{photo}\r\n");
            }
            body += "--x--\r\n";
            let request = Request::builder()
                .method(method)
                .uri(format!("/v1/maestro/readings/{id}"))
                .header(
                    "authorization",
                    format!("Bearer {}", crate::tests::token_of(user)),
                )
                .header("content-type", "multipart/form-data; boundary=x")
                .header("content-length", body.len());
            let request = request.body(Body::from(body)).unwrap();
            self.router.clone().oneshot(request).await.unwrap()
        }

        async fn status(&self, method: &str, user: &str, id: &str, photos: &[&str]) -> u16 {
            self.ask(method, user, id, photos).await.status().as_u16()
        }

        /// Follows a reading to its end.
        async fn reports(&self, user: &str, id: &str) -> Vec<Value> {
            let answer = self.ask("GET", user, id, &[]).await;
            assert_eq!(answer.status(), 200);
            let body = axum::body::to_bytes(answer.into_body(), 1 << 20)
                .await
                .unwrap();
            let text = String::from_utf8(body.into()).unwrap();
            let lines = text.lines().filter(|l| !l.is_empty());
            lines.map(|l| serde_json::from_str(l).unwrap()).collect()
        }

        fn files(&self, id: &str) -> Vec<String> {
            let files = fs::read_dir(self.dir.join(id))
                .into_iter()
                .flatten()
                .flatten();
            let mut names: Vec<_> = files
                .map(|f| f.file_name().into_string().unwrap())
                .collect();
            names.sort();
            names
        }
    }

    async fn until(what: impl AsyncFn() -> bool) {
        let waited = async {
            while !what().await {
                tokio::time::sleep(Duration::from_millis(10)).await;
            }
        };
        tokio::time::timeout(Duration::from_secs(10), waited)
            .await
            .expect("it happens");
    }

    #[tokio::test]
    async fn the_reader_is_told_the_trace_after_the_request_has_ended() {
        let say = || Act::Say(vec![score()]);
        let (reader, url) = Reader::start(vec![Act::Busy, say(), say()]).await;
        let api = Api::open("trace", &url, 1 << 20).await;
        let parent = trace::tests::PARENT;
        let id = [id(1), id(2)];
        let sent = api.status("PUT", "ada", &id[0], &["one"]);
        assert_eq!(trace::within(parent.into(), sent).await, 201);
        until(async || reader.traces.lock().unwrap().len() == 2).await;
        assert_eq!(api.status("PUT", "ada", &id[1], &["two"]).await, 201);
        until(async || reader.traces.lock().unwrap().len() == 3).await;
        assert_eq!(*reader.traces.lock().unwrap(), [parent, parent, ""]);
    }

    #[tokio::test]
    async fn is_read_to_its_end_with_nobody_there_and_waits_encrypted() {
        let (reader, url) = Reader::start(vec![Act::Hold(vec![line(1)])]).await;
        let api = Api::open("alone", &url, 1 << 20).await;
        assert_eq!(
            api.status("PUT", "ada", &id(1), &["photo one", "photo two"])
                .await,
            201
        );
        // sent again after a drop: the same one
        assert_eq!(
            api.status("PUT", "ada", &id(1), &["photo one", "photo two"])
                .await,
            204
        );
        // someone follows it and hangs up
        drop(api.ask("GET", "ada", &id(1), &[]).await);
        until(async || reader.asked.lock().unwrap().len() == 1).await;
        assert_eq!(api.files(&id(1)), ["0", "1", "seen"]);
        for file in ["0", "1"] {
            let bytes = fs::read(api.dir.join(id(1)).join(file)).unwrap();
            assert!(!bytes.windows(5).any(|w| w == b"photo"));
        }
        // nobody else gets at it
        assert_eq!(api.status("GET", "bo", &id(1), &[]).await, 404);
        assert_eq!(api.status("DELETE", "bo", &id(1), &[]).await, 204);
        reader.go_on.notify_one();
        until(async || api.files(&id(1)) == ["answer"]).await;
        assert_eq!(
            reader.asked.lock().unwrap()[0].0,
            ["photo one", "photo two"]
        );
        until(async || {
            api.app
                .maestro()
                .unwrap()
                .readings
                .live
                .lock()
                .unwrap()
                .is_empty()
        })
        .await;
        // back later: the last progress and the score, until it is taken
        assert_eq!(api.reports("ada", &id(1)).await, [line(1), score()]);
        let answer = fs::read(api.dir.join(id(1)).join(ANSWER)).unwrap();
        assert!(!answer.windows(5).any(|w| w == b"score"));
        assert_eq!(api.status("DELETE", "ada", &id(1), &[]).await, 204);
        assert_eq!(api.status("GET", "ada", &id(1), &[]).await, 404);
        assert!(!api.dir.join(id(1)).exists());
    }

    #[tokio::test]
    async fn takes_no_more_photos_than_the_reader() {
        let (_reader, url) = Reader::start(vec![Act::Say(vec![score()])]).await;
        let api = Api::open("many", &url, 1 << 20).await;
        let photos = vec![""; PHOTOS as usize + 1];
        assert_eq!(api.status("PUT", "ada", &id(1), &photos).await, 400);
        until(async || !api.dir.join(id(1)).exists()).await;
        assert_eq!(api.status("GET", "ada", &id(1), &[]).await, 404);
        assert_eq!(api.status("PUT", "ada", &id(2), &photos[1..]).await, 201);
        assert_eq!(api.reports("ada", &id(2)).await, [score()]);
    }

    #[tokio::test]
    async fn goes_on_from_its_lines_when_the_reader_breaks_off() {
        let acts = vec![
            Act::Busy,
            Act::Say(vec![line(1), line(2)]),
            Act::Say(vec![line(3), score()]),
        ];
        let (reader, url) = Reader::start(acts).await;
        let api = Api::open("breaks", &url, 1 << 20).await;
        api.status("PUT", "ada", &id(1), &["photo"]).await;
        let reports = api.reports("ada", &id(1)).await;
        assert_eq!(reports, [line(1), line(2), line(3), score()]);
        let asked = reader.asked.lock().unwrap();
        assert_eq!(asked[1].1, "[]");
        assert_eq!(asked[2].1, r#"[{"line":1},{"line":2}]"#);
    }

    #[tokio::test]
    async fn gives_up_on_one_the_reader_keeps_breaking_on() {
        let acts = (0..BREAKS).map(|_| Act::Say(vec![])).collect();
        let (_reader, url) = Reader::start(acts).await;
        let api = Api::open("poison", &url, 1 << 20).await;
        api.status("PUT", "ada", &id(1), &["photo"]).await;
        assert_eq!(
            api.reports("ada", &id(1)).await,
            [json!({ "error": "failed" })]
        );
        assert_eq!(api.files(&id(1)), ["answer"]);
    }

    #[test]
    fn a_restart_loses_nothing() {
        // each run ends as a program does: with all its work cut off
        fn run<T>(work: impl Future<Output = T>) -> T {
            tokio::runtime::Runtime::new().unwrap().block_on(work)
        }
        run(async {
            let (reader, url) = Reader::start(vec![Act::Hold(vec![line(1)])]).await;
            let api = Api::open("restart", &url, 1 << 20).await;
            api.status("PUT", "ada", &id(1), &["photo"]).await;
            until(async || reader.asked.lock().unwrap().len() == 1).await;
            let read = "SELECT 1 FROM readings WHERE lines LIKE '%1%'";
            let db = &api.app.maestro().unwrap().readings.db;
            until(async || {
                db.query(read, ())
                    .await
                    .unwrap()
                    .next()
                    .await
                    .unwrap()
                    .is_some()
            })
            .await;
            // one still arriving when it stops, and a folder nobody knows
            let readings = &api.app.maestro().unwrap().readings;
            assert!(readings.enter("ada", &id(2), 5).await.unwrap());
            readings.vault.put(&id(2), "0", b"half".to_vec()).unwrap();
            readings.vault.put(&id(3), "0", b"left".to_vec()).unwrap();
        });
        run(async {
            let (reader, url) = Reader::start(vec![Act::Say(vec![line(2), score()])]).await;
            let api = Api::open("restart", &url, 1 << 20).await;
            assert_eq!(api.reports("ada", &id(1)).await.last(), Some(&score()));
            let asked = (vec!["photo".to_owned()], r#"[{"line":1}]"#.to_owned());
            assert_eq!(*reader.asked.lock().unwrap(), [asked]);
            assert_eq!(api.status("GET", "ada", &id(2), &[]).await, 404);
            until(async || !api.dir.join(id(2)).exists() && !api.dir.join(id(3)).exists()).await;
        });
    }

    #[tokio::test]
    async fn forgets_all_of_one_person() {
        let acts = (0..3).map(|_| Act::Hold(vec![line(1)])).collect();
        let (_reader, url) = Reader::start(acts).await;
        let api = Api::open("all", &url, 1 << 20).await;
        for (user, n) in [("ada", 0), ("ada", 1), ("bo", 2)] {
            assert_eq!(api.status("PUT", user, &id(n), &["p"]).await, 201);
        }
        let readings = &api.app.maestro.as_ref().unwrap().readings;
        readings.forget_all("ada").await.unwrap();
        for n in [0, 1] {
            assert_eq!(api.status("GET", "ada", &id(n), &[]).await, 404);
            assert!(!api.dir.join(id(n)).exists());
        }
        assert!(api.dir.join(id(2)).exists());
    }

    #[tokio::test]
    async fn stops_when_told_and_keeps_to_its_room() {
        let acts = (0..9).map(|_| Act::Hold(vec![line(1)])).collect();
        let (_reader, url) = Reader::start(acts).await;
        let api = Api::open("room", &url, 1000).await;
        for n in 0..PER_PERSON as usize {
            assert_eq!(api.status("PUT", "ada", &id(n), &["p"]).await, 201);
        }
        assert_eq!(api.status("PUT", "ada", &id(8), &["p"]).await, 429);
        // the disk's share is used up for everyone
        assert_eq!(
            api.status("PUT", "bo", &id(9), &[&"p".repeat(900)]).await,
            503
        );
        assert_eq!(api.status("DELETE", "ada", &id(0), &[]).await, 204);
        assert_eq!(api.status("GET", "ada", &id(0), &[]).await, 404);
        assert_eq!(api.status("PUT", "ada", &id(8), &["p"]).await, 201);
        assert_eq!(api.status("PUT", "bo", "../../etc", &["p"]).await, 404);
        assert_eq!(api.status("PUT", "bo", &"x".repeat(36), &["p"]).await, 400);
        assert_eq!(api.status("PUT", "bo", &id(10), &[]).await, 400);
        until(async || !api.dir.join(id(10)).exists()).await;
    }

    #[tokio::test]
    async fn those_the_reader_has_no_room_for_wait_in_order() {
        let acts = (0..3).map(|_| Act::Hold(vec![line(1)])).collect();
        let (reader, url) = Reader::start(acts).await;
        let api = Api::open("order", &url, 1 << 20).await;
        let readings = &api.app.maestro().unwrap().readings;
        // the first takes all the room
        for n in 1..=3 {
            api.status("PUT", "ada", &id(n), &["p"]).await;
            if n == 1 {
                until(async || reader.asked.lock().unwrap().len() == 1).await;
                let mut live = readings.live.lock().unwrap();
                let first = live.pop_first().unwrap().1;
                let big = Live::new(first.seq, first.id.clone(), first.user.clone(), MOST);
                *big.task.lock().unwrap() = first.task.lock().unwrap().take();
                live.insert(first.seq, big);
            }
        }
        let latest = |n: usize| {
            let live = readings.live.lock().unwrap();
            live.values().find(|r| r.id == id(n)).map(|r| r.follow().0)
        };
        assert_eq!(latest(2).unwrap(), r#"{"waiting":1}"#);
        assert_eq!(latest(3).unwrap(), r#"{"waiting":2}"#);
        api.status("DELETE", "ada", &id(1), &[]).await;
        until(async || reader.asked.lock().unwrap().len() == 3).await;
    }
}
