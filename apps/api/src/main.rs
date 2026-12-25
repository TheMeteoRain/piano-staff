//! The Musical Sight API: signs people in and keeps each person's records
//! for sync (docs/backend.md).
mod account;
mod maestro;
mod people;
mod readings;
mod store;

use std::{env, sync::Arc, time::Duration};

use account::Accounts;
use axum::{
    Json, Router,
    body::Bytes,
    extract::{DefaultBodyLimit, Path, Query, State},
    http::{HeaderMap, HeaderValue, Method, StatusCode, header},
    routing::get,
};
use people::People;
use serde::Deserialize;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use store::{Changes, Record, Store};
use tower_http::{cors::CorsLayer, services::ServeDir, set_header::SetResponseHeaderLayer};

struct App {
    accounts: Accounts,
    people: People,
    store: Store,
    /// None where no reader is set up
    maestro: Option<maestro::Maestro>,
}

type Failure = (StatusCode, Json<Value>);

fn fail(status: StatusCode, code: &str) -> Failure {
    (status, Json(json!({ "error": code })))
}

impl App {
    fn maestro(&self) -> Result<&maestro::Maestro, Failure> {
        let off = || fail(StatusCode::NOT_FOUND, "reading_off");
        self.maestro.as_ref().ok_or_else(off)
    }

    /// The person whose access token the request carries.
    fn signed_in(&self, headers: &HeaderMap) -> Result<String, Failure> {
        self.accounts.signed_in(headers)
    }
}

fn database(error: libsql::Error) -> Failure {
    eprintln!("database: {error}");
    fail(StatusCode::BAD_GATEWAY, "database")
}

#[derive(Deserialize)]
struct Since {
    since: i64,
}

async fn changes(
    State(app): State<Arc<App>>,
    headers: HeaderMap,
    Query(q): Query<Since>,
) -> Result<Json<Changes>, Failure> {
    let user = app.signed_in(&headers)?;
    let changes = app.store.changes(&user, q.since).await;
    changes.map(Json).map_err(database)
}

/// Answers with the stored version of each record that was not the newest.
async fn push(
    State(app): State<Arc<App>>,
    headers: HeaderMap,
    Json(records): Json<Vec<Record>>,
) -> Result<Json<Vec<Record>>, Failure> {
    let user = app.signed_in(&headers)?;
    let fits = |s: &str| (1..=100).contains(&s.len());
    if !records
        .iter()
        .all(|r| fits(&r.kind) && fits(&r.id) && store::valid_time(&r.updated_at))
    {
        return Err(fail(StatusCode::BAD_REQUEST, "invalid_record"));
    }
    let newer = app.store.push(&user, &records).await;
    newer.map(Json).map_err(database)
}

/// GET, and HEAD to ask whether the file is there without its bytes.
async fn file(
    State(app): State<Arc<App>>,
    method: Method,
    headers: HeaderMap,
    Path(hash): Path<String>,
) -> Result<Vec<u8>, Failure> {
    let user = app.signed_in(&headers)?;
    let found = if method == Method::HEAD {
        let has = app.store.has_file(&user, &hash).await;
        has.map(|has| has.then(Vec::new))
    } else {
        app.store.file(&user, &hash).await
    };
    found
        .map_err(database)?
        .ok_or_else(|| fail(StatusCode::NOT_FOUND, "no_file"))
}

async fn put_file(
    State(app): State<Arc<App>>,
    headers: HeaderMap,
    Path(hash): Path<String>,
    bytes: Bytes,
) -> Result<StatusCode, Failure> {
    let user = app.signed_in(&headers)?;
    let digest: String = Sha256::digest(&bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();
    if digest != hash {
        return Err(fail(StatusCode::BAD_REQUEST, "wrong_hash"));
    }
    let stored = app.store.put_file(&user, &hash, bytes.into()).await;
    stored.map_err(database)?;
    Ok(StatusCode::NO_CONTENT)
}

/// Which web pages may read the API's answers: the app's own (APP_ORIGINS).
/// Browsers enforce it; a program that isn't a browser can still ask.
fn cors(origins: &str) -> CorsLayer {
    CorsLayer::new()
        .allow_origin(
            origins
                .split(',')
                .map(|origin| origin.trim().parse::<HeaderValue>().expect("APP_ORIGINS"))
                .collect::<Vec<_>>(),
        )
        .allow_methods([
            Method::GET,
            Method::HEAD,
            Method::POST,
            Method::PUT,
            Method::DELETE,
        ])
        .allow_headers([header::AUTHORIZATION, header::CONTENT_TYPE, header::RANGE])
}

/// The free scores of Shared (scripts/shared-scores), without sign-in: whole
/// or a byte range at a time.
fn shared_scores(dir: &str) -> Router {
    Router::new()
        .nest_service(
            "/v1/shared",
            ServeDir::new(dir).append_index_html_on_directories(false),
        )
        // kept by the browser only: a cache in between would hand one
        // origin's CORS answer to another
        .layer(SetResponseHeaderLayer::overriding(
            header::CACHE_CONTROL,
            HeaderValue::from_static("private"),
        ))
}

fn setting(name: &str) -> String {
    env::var(name).unwrap_or_else(|_| panic!("{name} is not set"))
}

#[tokio::main]
async fn main() {
    let people = People::open(
        &setting("ACCOUNTS_DATABASE_URL"),
        env::var("ACCOUNTS_DATABASE_TOKEN").unwrap_or_default(),
    )
    .await
    .expect("accounts database");
    let args: Vec<String> = env::args().skip(1).collect();
    match args.iter().map(String::as_str).collect::<Vec<_>>()[..] {
        [] => {}
        // gives or takes the developer permission, then ends
        ["developer", email, set @ ("on" | "off")] => {
            let known = people.set_developer(email, set == "on").await;
            assert!(known.expect("accounts database"), "no account has {email}");
            return println!("developer {set} for {email}");
        }
        _ => panic!("the only command is: developer <email> on|off"),
    }
    let accounts = Accounts::new(
        &setting("KRATOS_URL"),
        &setting("TOKEN_KEY"),
        env::var("REGISTRATION").as_deref() == Ok("on"),
    )
    .offering(
        &env::var("VENDORS").unwrap_or_default(),
        env::var("MAIL").as_deref() == Ok("on"),
    );
    let store = Store::open(
        &setting("DATABASE_URL"),
        env::var("DATABASE_TOKEN").unwrap_or_default(),
    )
    .await
    .expect("database");
    let maestro = match env::var("MAESTRO_URL").unwrap_or_default().as_str() {
        "" => None,
        url => {
            let gb = env::var("READINGS_GB").unwrap_or_else(|_| "10".into());
            let disk = gb.parse::<i64>().expect("READINGS_GB is a number") << 30;
            let (dir, key) = (setting("READINGS_DIR"), setting("READINGS_KEY"));
            Some(maestro::Maestro::open(url, &dir, &key, disk).await)
        }
    };
    let app = Arc::new(App {
        accounts,
        people,
        store,
        maestro,
    });
    tokio::spawn({
        let app = app.clone();
        async move {
            loop {
                if let Err(error) = app.people.tidy().await {
                    eprintln!("accounts database: {error}");
                }
                tokio::time::sleep(Duration::from_secs(24 * 60 * 60)).await;
            }
        }
    });
    let router = Router::new()
        .route("/healthz", get(|| async { "ok" }))
        .route("/v1/changes", get(changes).post(push))
        .route("/v1/files/{hash}", get(file).put(put_file))
        // shortcut: a limit per request and none per account; add a quota
        // before registration opens beyond developers
        .layer(DefaultBodyLimit::max(10 * 1024 * 1024))
        .merge(account::routes())
        .merge(maestro::routes())
        .with_state(app)
        .merge(shared_scores(
            &env::var("SHARED_DIR").unwrap_or_else(|_| "../../data/shared".into()),
        ))
        .layer(cors(&setting("APP_ORIGINS")));
    let bind = env::var("BIND").unwrap_or_else(|_| "127.0.0.1:8787".into());
    let listener = tokio::net::TcpListener::bind(&bind).await.expect("bind");
    println!("listening on {bind}");
    axum::serve(listener, router).await.expect("serve");
}

#[cfg(test)]
pub mod tests {
    use super::*;

    pub const KEY: &str = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

    /// A database file of its own.
    pub fn file() -> String {
        static N: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);
        let n = N.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let path = env::temp_dir().join(format!("api-{}-{n}.db", std::process::id()));
        let _ = std::fs::remove_file(&path);
        path.to_str().unwrap().to_owned()
    }

    pub(crate) async fn app_with(
        accounts: Accounts,
        maestro: Option<maestro::Maestro>,
    ) -> Arc<App> {
        Arc::new(App {
            accounts,
            people: People::stand_in(&file()).await,
            store: Store::open(&file(), String::new()).await.unwrap(),
            maestro,
        })
    }

    /// The API with a reader, whose tokens `token_of` makes.
    pub(crate) async fn app(maestro: maestro::Maestro) -> Arc<App> {
        app_with(Accounts::new("", KEY, false), Some(maestro)).await
    }

    pub fn token_of(user: &str) -> String {
        Accounts::new("", KEY, false).token(user, 600)
    }

    #[tokio::test]
    async fn shared_is_read_whole_or_in_part_by_the_apps_own_pages() {
        use axum::{body::Body, http::Request};
        use tower::ServiceExt;
        let dir = env::temp_dir().join(format!("shared-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("scores.bin"), "0123456789").unwrap();
        let get = async |path: &str, range: Option<&str>, origin: &str| {
            let mut request = Request::get(path).header(header::ORIGIN, origin);
            if let Some(range) = range {
                request = request.header(header::RANGE, range);
            }
            let app = shared_scores(dir.to_str().unwrap())
                .layer(cors("https://app.test, tauri://localhost"));
            let answer = app.oneshot(request.body(Body::empty()).unwrap()).await;
            let (head, body) = answer.unwrap().into_parts();
            let body = axum::body::to_bytes(body, 100).await.unwrap();
            (head.status, head.headers, body)
        };
        let (status, headers, body) = get("/v1/shared/scores.bin", None, "tauri://localhost").await;
        assert_eq!((status, &body[..]), (StatusCode::OK, &b"0123456789"[..]));
        assert_eq!(
            headers[header::ACCESS_CONTROL_ALLOW_ORIGIN],
            "tauri://localhost"
        );
        let (_, headers, _) = get("/v1/shared/scores.bin", None, "https://other.test").await;
        assert!(!headers.contains_key(header::ACCESS_CONTROL_ALLOW_ORIGIN));
        let (status, _, body) = get(
            "/v1/shared/scores.bin",
            Some("bytes=2-4"),
            "https://app.test",
        )
        .await;
        assert_eq!(
            (status, &body[..]),
            (StatusCode::PARTIAL_CONTENT, &b"234"[..])
        );
        for missing in ["/v1/shared/none.bin", "/v1/shared/%2e%2e/etc/passwd"] {
            assert_eq!(
                get(missing, None, "https://app.test").await.0,
                StatusCode::NOT_FOUND,
                "{missing}"
            );
        }
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
