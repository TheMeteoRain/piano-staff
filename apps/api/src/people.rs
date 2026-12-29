//! The sign-in server's own database (Kratos in Turso), for what Kratos
//! doesn't do: it takes a person out of it, and what signing in leaves behind.
use libsql::{Database, Error, params};

use crate::store::database;

pub struct People(Database);

/// Kratos keeps these for good. Its forms work for an hour at most, and like
/// its mails they hold the person's email.
const LEFT_BEHIND: [&str; 7] = [
    "courier_messages",
    "continuity_containers",
    "selfservice_login_flows",
    "selfservice_recovery_flows",
    "selfservice_registration_flows",
    "selfservice_settings_flows",
    "session_token_exchanges",
];

impl People {
    pub async fn open(url: &str, token: String) -> Result<Self, Error> {
        Ok(Self(database(url, token).await?))
    }

    /// Removes the account with its ways in, its sessions and its mails.
    pub async fn remove(&self, person: &str) -> Result<(), Error> {
        let db = self.0.connect()?;
        db.execute(
            "DELETE FROM courier_messages WHERE recipient =
               (SELECT traits ->> 'email' FROM identities WHERE id = ?1)",
            params![person],
        )
        .await?;
        // the rest goes with it (ON DELETE CASCADE, which Turso has on)
        db.execute("DELETE FROM identities WHERE id = ?1", params![person])
            .await?;
        Ok(())
    }

    /// Gives the account with this email the developer permission, or takes it
    /// away; false when there is none. It is in Kratos's `metadata_public`,
    /// which people can't change themselves.
    pub async fn set_developer(&self, email: &str, on: bool) -> Result<bool, Error> {
        let changed = self
            .0
            .connect()?
            .execute(
                "UPDATE identities SET metadata_public =
                   json_set(coalesce(nullif(metadata_public, 'null'), '{}'),
                            '$.developer', json(?2))
                 WHERE traits ->> 'email' = ?1",
                params![email.trim().to_lowercase(), on.to_string()],
            )
            .await?;
        Ok(changed > 0)
    }

    /// Makes a sign-in's codes useless once they were exchanged: Kratos would
    /// take them again, and they are in the address it was asked at, which
    /// traces record.
    pub async fn use_up(&self, init_code: &str) -> Result<(), Error> {
        let db = self.0.connect()?;
        db.execute(
            "DELETE FROM session_token_exchanges WHERE init_code = ?1",
            params![init_code],
        )
        .await?;
        Ok(())
    }

    /// Removes the forms and mails older than a day.
    pub async fn tidy(&self) -> Result<(), Error> {
        let db = self.0.connect()?;
        for table in LEFT_BEHIND {
            let old = format!("DELETE FROM {table} WHERE created_at < datetime('now', '-1 day')");
            db.execute(&old, ()).await?;
        }
        Ok(())
    }

    #[cfg(test)]
    pub async fn execute(&self, sql: &str) -> u64 {
        let db = self.0.connect().unwrap();
        db.execute(sql, ()).await.unwrap()
    }

    /// As much of Kratos's tables as this module touches.
    #[cfg(test)]
    pub async fn stand_in(path: &str) -> Self {
        let people = Self::open(path, String::new()).await.unwrap();
        let mut tables =
            "CREATE TABLE identities (id TEXT, traits TEXT, metadata_public TEXT);".to_owned();
        for table in LEFT_BEHIND {
            tables +=
                &format!("CREATE TABLE {table} (recipient TEXT, created_at TEXT, init_code TEXT);");
        }
        let db = people.0.connect().unwrap();
        db.execute_batch(&tables).await.unwrap();
        people
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn removes_one_person_and_what_is_old() {
        let path = crate::tests::file();
        let people = People::stand_in(&path).await;
        let db = people.0.connect().unwrap();
        db.execute_batch(
            r#"INSERT INTO identities (id, traits)
              VALUES ('1', '{"email":"a@x"}'), ('2', '{"email":"b@x"}');
            INSERT INTO courier_messages (recipient, created_at) VALUES ('a@x', datetime('now')), ('b@x', datetime('now'));
            INSERT INTO selfservice_login_flows (recipient, created_at) VALUES
              ('old', strftime('%Y-%m-%d %H:%M:%f+00:00', 'now', '-25 hours')),
              ('new', strftime('%Y-%m-%d %H:%M:%f+00:00', 'now', '-1 hours'));"#,
        )
        .await
        .unwrap();
        people.remove("1").await.unwrap();
        people.tidy().await.unwrap();
        for (left, of) in [
            ("2", "SELECT group_concat(id) FROM identities"),
            (
                "b@x",
                "SELECT group_concat(recipient) FROM courier_messages",
            ),
            (
                "new",
                "SELECT group_concat(recipient) FROM selfservice_login_flows",
            ),
        ] {
            let row = db.query(of, ()).await.unwrap().next().await.unwrap();
            assert_eq!(row.unwrap().get::<String>(0).unwrap(), left);
        }
    }

    #[tokio::test]
    async fn the_developer_permission_goes_on_and_off() {
        let people = People::stand_in(&crate::tests::file()).await;
        let db = people.0.connect().unwrap();
        db.execute_batch(
            r#"INSERT INTO identities VALUES
              ('1', '{"email":"a@x"}', NULL), ('2', '{"email":"b@x"}', 'null'),
              ('3', '{"email":"c@x"}', '{"other":1}');"#,
        )
        .await
        .unwrap();
        for email in ["A@x ", "b@x", "c@x"] {
            assert!(people.set_developer(email, true).await.unwrap());
        }
        assert!(people.set_developer("a@x", false).await.unwrap());
        assert!(!people.set_developer("d@x", true).await.unwrap());
        let all = "SELECT group_concat(metadata_public, ' ') FROM identities";
        let row = db.query(all, ()).await.unwrap().next().await.unwrap();
        assert_eq!(
            row.unwrap().get::<String>(0).unwrap(),
            r#"{"developer":false} {"developer":true} {"other":1,"developer":true}"#
        );
    }
}
