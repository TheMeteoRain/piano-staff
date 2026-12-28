//! Talks to the backend's account part for the page. The sign-in stays here,
//! in a file only this person can read: a script never sees it.
use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::net::{Ipv4Addr, TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::Mutex;
use std::sync::atomic::{AtomicU32, Ordering};
use std::time::{Duration, Instant};

use reqwest::header::{CONTENT_TYPE, COOKIE, HeaderMap, SET_COOKIE};
use reqwest::{Client, Method, Url};
use serde_json::{Value, json};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_opener::OpenerExt;

/// How long someone may take at Google before the app stops waiting.
const TRIP: Duration = Duration::from_secs(600);
const PAGE: &str = "<!doctype html><meta charset=utf-8><title>Musical Sight</title>\
<style>:root{color-scheme:light dark}body{font:17px system-ui;display:grid;place-items:center;height:90vh}</style>\
<p>You can close this page and go back to Musical Sight.";

#[derive(Default)]
pub struct Account {
    client: Mutex<Option<Client>>,
    /** the form that joins a vendor to an account that has a password */
    link: Mutex<Option<String>>,
    /** the newest trip to a vendor; an older one stops waiting */
    trip: AtomicU32,
}

#[derive(serde::Serialize)]
pub struct Answer {
    status: u16,
    body: String,
}

fn plain(error: impl std::fmt::Display) -> String {
    error.to_string()
}

/// The backend; while developing, one on this machine or MUSICAL_SIGHT_API.
fn api() -> String {
    if cfg!(debug_assertions) {
        std::env::var("MUSICAL_SIGHT_API").unwrap_or_else(|_| "http://127.0.0.1:8787".into())
    } else {
        "https://piano.akash.fi/api".into()
    }
}

fn session_file(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_local_data_dir()
        .map_err(plain)?
        .join("session"))
}

fn keep_session(app: &AppHandle, session: &str) -> Result<(), String> {
    let file = session_file(app)?;
    if session.is_empty() {
        return match fs::remove_file(file) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(plain(error)),
            _ => Ok(()),
        };
    }
    fs::create_dir_all(file.parent().expect("a folder")).map_err(plain)?;
    let mut open = fs::OpenOptions::new();
    open.write(true).create(true).truncate(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut open, 0o600);
    open.open(file)
        .and_then(|mut f| f.write_all(session.as_bytes()))
        .map_err(plain)
}

/// What an answer sets the cookie `name` to; empty when it takes it away.
fn set_to(headers: &HeaderMap, name: &str) -> Option<String> {
    headers.get_all(SET_COOKIE).iter().find_map(|value| {
        let rest = value.to_str().ok()?.strip_prefix(name)?.strip_prefix('=')?;
        Some(rest.split(';').next().unwrap_or("").to_owned())
    })
}

async fn ask(
    app: &AppHandle,
    account: &Account,
    method: &str,
    path: &str,
    body: Option<String>,
) -> Result<Answer, String> {
    // the page may ask for its account, nothing else
    if path != "/v1/account" && !path.starts_with("/v1/account/") || path.contains("..") {
        return Err("not an account address".into());
    }
    let client = account
        .client
        .lock()
        .unwrap()
        .get_or_insert_with(|| {
            Client::builder()
                .timeout(Duration::from_secs(30))
                .redirect(reqwest::redirect::Policy::none())
                .build()
                .expect("an HTTP client")
        })
        .clone();
    let session = session_file(app)
        .ok()
        .and_then(|file| fs::read_to_string(file).ok());
    if path == "/v1/account/sign-out" {
        // signed out on this computer even when the backend can't be reached
        keep_session(app, "")?;
    }
    let link = account.link.lock().unwrap().clone();
    let cookies: Vec<String> = [("session", session), ("link", link)]
        .into_iter()
        .filter_map(|(name, value)| {
            value
                .filter(|v| !v.is_empty())
                .map(|v| format!("{name}={v}"))
        })
        .collect();
    let method = Method::from_bytes(method.as_bytes()).map_err(plain)?;
    let mut request = client.request(method, format!("{}{path}", api()));
    if !cookies.is_empty() {
        request = request.header(COOKIE, cookies.join("; "));
    }
    if let Some(body) = body {
        request = request.header(CONTENT_TYPE, "application/json").body(body);
    }
    let answer = request.send().await.map_err(plain)?;
    if let Some(session) = set_to(answer.headers(), "session") {
        keep_session(app, &session)?;
    }
    if let Some(link) = set_to(answer.headers(), "link") {
        *account.link.lock().unwrap() = Some(link).filter(|link| !link.is_empty());
    }
    Ok(Answer {
        status: answer.status().as_u16(),
        body: answer.text().await.map_err(plain)?,
    })
}

#[tauri::command]
pub async fn account_request(
    app: AppHandle,
    account: State<'_, Account>,
    method: String,
    path: String,
    body: Option<String>,
) -> Result<Answer, String> {
    ask(&app, &account, &method, &path, body).await
}

/// What the browser came back with, from its request's first line.
fn brought(line: &str) -> Option<Vec<(String, String)>> {
    let to = line.strip_prefix("GET ")?.split(' ').next()?;
    let url = Url::parse("http://127.0.0.1").ok()?.join(to).ok()?;
    (url.path() == "/account").then(|| url.query_pairs().into_owned().collect())
}

fn first_line(stream: &TcpStream) -> std::io::Result<String> {
    stream.set_nonblocking(false)?;
    stream.set_read_timeout(Some(Duration::from_secs(5)))?;
    let mut line = String::new();
    let mut reader = BufReader::new(std::io::Read::take(stream, 8192));
    reader.read_line(&mut line)?;
    // the rest of the request, so closing doesn't cut the answer off
    let mut rest = String::new();
    while reader.read_line(&mut rest)? > 2 {
        rest.clear();
    }
    Ok(line)
}

/// Waits for the browser to come back; None once `waiting` says no.
fn wait(listener: TcpListener, waiting: impl Fn() -> bool) -> Option<Vec<(String, String)>> {
    listener.set_nonblocking(true).ok()?;
    while waiting() {
        let Ok((mut stream, _)) = listener.accept() else {
            std::thread::sleep(Duration::from_millis(150));
            continue;
        };
        let query = first_line(&stream).ok().and_then(|line| brought(&line));
        let (status, page) = if query.is_some() {
            ("200 OK", PAGE)
        } else {
            ("404 Not Found", "")
        };
        let _ = write!(
            stream,
            "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{page}",
            page.len()
        );
        if query.is_some() {
            return query;
        }
    }
    None
}

/// Signs in with a vendor in the person's own browser, which comes back to an
/// address on this machine with a code. It only works with the secret kept
/// here, so nobody else can use it. Resolves with what Profile is opened
/// with, or with None when a later trip took this one's place.
#[tauri::command]
pub async fn account_leave(
    app: AppHandle,
    account: State<'_, Account>,
    vendor: String,
) -> Result<Option<String>, String> {
    let trip = account.trip.fetch_add(1, Ordering::SeqCst) + 1;
    if !["google", "apple"].contains(&vendor.as_str()) {
        return Err("no such vendor".into());
    }
    let left = ask(
        &app,
        &account,
        "POST",
        &format!("/v1/account/app/with/{vendor}"),
        None,
    )
    .await?;
    if left.status == 429 {
        return Ok(Some("sign-in=too-many".into()));
    }
    let form: Value = serde_json::from_str(&left.body).map_err(plain)?;
    let (Some(flow), Some(secret)) = (form["flow"].as_str(), form["secret"].as_str()) else {
        return Ok(Some("sign-in=failed".into()));
    };
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).map_err(plain)?;
    let port = listener.local_addr().map_err(plain)?.port().to_string();
    let to = Url::parse_with_params(
        &format!("{}/v1/account/with/{vendor}", api()),
        [("flow", flow), ("port", &port)],
    )
    .map_err(plain)?;
    app.opener()
        .open_url(to.as_str(), None::<&str>)
        .map_err(plain)?;

    let (until, handle) = (Instant::now() + TRIP, app.clone());
    let query = tauri::async_runtime::spawn_blocking(move || {
        wait(listener, || {
            Instant::now() < until && handle.state::<Account>().trip.load(Ordering::SeqCst) == trip
        })
    })
    .await
    .map_err(plain)?;
    let Some(query) = query else { return Ok(None) };
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.set_focus();
    }
    let part = |name: &str| {
        query
            .iter()
            .find(|(key, _)| key == name)
            .map(|(_, value)| value)
    };
    if let Some(code) = part("code") {
        let body = json!({ "secret": secret, "code": code }).to_string();
        let answer = ask(&app, &account, "POST", "/v1/account/app/arrive", Some(body)).await?;
        return Ok(Some(
            if answer.status == 200 {
                "signed-in"
            } else {
                "sign-in=failed"
            }
            .into(),
        ));
    }
    if let Some(flow) = part("flow") {
        *account.link.lock().unwrap() = Some(flow.clone());
    }
    let why = part("sign-in").map_or("failed", String::as_str);
    let known = why.chars().all(|c| c.is_ascii_lowercase() || c == '-');
    Ok(Some(format!(
        "sign-in={}",
        if known { why } else { "failed" }
    )))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read;

    #[test]
    fn offers_the_post_quantum_key_exchange_first() {
        let first = rustls::crypto::aws_lc_rs::default_provider().kx_groups[0].name();
        assert_eq!(first, rustls::NamedGroup::X25519MLKEM768);
    }

    #[test]
    fn reads_the_cookies_an_answer_sets() {
        let mut headers = HeaderMap::new();
        headers.append(SET_COOKIE, "link=; Path=/".parse().unwrap());
        headers.append(
            SET_COOKIE,
            "session=a.b=; Path=/api; HttpOnly".parse().unwrap(),
        );
        assert_eq!(set_to(&headers, "session").as_deref(), Some("a.b="));
        assert_eq!(set_to(&headers, "link").as_deref(), Some(""));
        assert_eq!(set_to(&headers, "vendor"), None);
    }

    #[test]
    fn waits_for_the_page_the_browser_comes_back_with() {
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        let to = listener.local_addr().unwrap();
        let browser = std::thread::spawn(move || {
            let get = |path: &str| {
                let mut stream = TcpStream::connect(to).unwrap();
                write!(stream, "GET {path} HTTP/1.1\r\nHost: x\r\n\r\n").unwrap();
                let mut answer = String::new();
                stream.read_to_string(&mut answer).unwrap();
                answer
            };
            (get("/favicon.ico"), get("/account?code=a%2Bb&x=1"))
        });
        let query = wait(listener, || true).unwrap();
        assert_eq!(query[0], ("code".into(), "a+b".into()));
        let (other, page) = browser.join().unwrap();
        assert!(other.starts_with("HTTP/1.1 404"));
        assert!(page.contains("go back to Musical Sight"));

        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        assert_eq!(wait(listener, || false), None);
    }
}
