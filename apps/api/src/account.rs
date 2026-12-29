//! Accounts: the app's own sign-in and registration screens talk to these
//! addresses, and only this module talks to the sign-in server (Ory Kratos,
//! docs/backend.md › Sign-in). A browser keeps its session in a cookie no
//! page can read, and gets short-lived access tokens for everything else.
use std::{
    collections::HashMap,
    net::IpAddr,
    sync::{Arc, Mutex},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use axum::{
    Form, Json, Router,
    extract::{OriginalUri, Path, Query, State},
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Response},
    routing::{delete, get, post},
};
use jsonwebtoken::{Algorithm, DecodingKey, EncodingKey, Header, Validation, decode, encode};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::{
    App, Failure, fail,
    trace::{self, Traced},
};

const COOKIE: &str = "session";
/// ties the way back from Google or Apple to the browser that left
const VENDOR_COOKIE: &str = "vendor";
/// its value in a browser an app opened; the desktop app's port follows it
const FROM_APP: &str = "app";
/// where the phone app's browser goes back to: the app opens these links
const APP_LINK: &str = "musicalsight://account";
/// the form with which a password joins a vendor to the account it opens
const LINK_COOKIE: &str = "link";
/// long enough to replace a forgotten password on the way
const LINK_SECS: u64 = 30 * 60;
const VENDOR_SECS: u64 = 10 * 60;
/// A sign-in has no end of its own. Browsers keep a cookie for 400 days at
/// most, so every new token sets it again; `session.lifespan` in Kratos's
/// settings is longer than anyone's use
const SESSION_SECS: u64 = 400 * 24 * 60 * 60;
/// also how long a session that was ended can still sync
const TOKEN_SECS: u64 = 10 * 60;
pub const TOKEN_LIFE: Duration = Duration::from_secs(TOKEN_SECS);

const LOCKED_FOR: Duration = Duration::from_secs(15 * 60);
/// wrong passwords for one email from one address
const TRIES: u32 = 5;
/// wrong passwords from one address, whatever the emails
const TRIES_PER_ADDRESS: u32 = 30;
/// wrong passwords for one email from everywhere: high, as reaching it
/// also keeps the owner out
const TRIES_PER_EMAIL: u32 = 100;
/// registrations sent from one address, failed ones too
const REGISTRATIONS: u32 = 20;
/// codes mailed to one email, so nobody's mailbox is flooded
const MAILS: u32 = 3;
/// codes asked for from one address
const MAILS_PER_ADDRESS: u32 = 10;
/// codes typed, and times gone to a vendor, from one address. Kratos itself
/// allows five tries of one code.
const STEPS_PER_ADDRESS: u32 = 30;

/// what Kratos says about a wrong email or password
const WRONG_PASSWORD: u64 = 4000006;
/// and on the form that joins a vendor to an account
const LINK_MESSAGE: u64 = 1010016;

/// Counts tries by key; a key at its limit is refused until 15 minutes have
/// passed since its last try.
// shortcut: in memory, so a restart starts the counts again; move them to
// the database when more than one API runs.
#[derive(Default)]
struct Tries(Mutex<HashMap<String, (u32, Instant)>>);

impl Tries {
    /// Takes a try of every key, or none and how long to wait. Taken before
    /// the password is checked, so tries at the same time all count.
    fn take(&self, keys: &[(&str, u32)], now: Instant) -> Result<u32, Duration> {
        let mut all = self.0.lock().unwrap();
        all.retain(|_, (_, until)| *until > now);
        for (key, most) in keys {
            if let Some((count, until)) = all.get(*key)
                && count >= most
            {
                return Err(*until - now);
            }
        }
        for (key, _) in keys {
            let entry = all.entry((*key).to_owned()).or_insert((0, now));
            *entry = (entry.0 + 1, now + LOCKED_FOR);
        }
        Ok(keys
            .iter()
            .map(|(key, most)| most - all[*key].0)
            .min()
            .unwrap_or(0))
    }

    /// Gives one try of each key back.
    fn give_back(&self, keys: &[(&str, u32)]) {
        let mut all = self.0.lock().unwrap();
        for (key, _) in keys {
            if let Some((count, _)) = all.get_mut(*key) {
                *count = count.saturating_sub(1);
            }
        }
    }

    fn forget(&self, key: &str) {
        self.0.lock().unwrap().remove(key);
    }
}

pub struct Accounts {
    /// Kratos's public API, which nothing but this program may reach
    kratos: String,
    http: reqwest::Client,
    /// may people make accounts? Kratos's `registration.enabled` says the
    /// same for those who come from a vendor
    registration: bool,
    /// the providers in Kratos's settings (google, apple)
    vendors: Vec<String>,
    /// can Kratos send mail?
    mail: bool,
    sign: EncodingKey,
    check: DecodingKey,
    tries: Tries,
    /// deleted accounts, until their access tokens have run out
    // shortcut: in memory, so after a restart another device could still send
    // something for a few minutes; keep them in the database if that matters.
    deleted: Mutex<HashMap<String, Instant>>,
}

#[derive(Serialize, Deserialize)]
struct Claims {
    sub: String,
    exp: u64,
}

#[derive(Deserialize)]
struct Session {
    identity: Identity,
}

#[derive(Deserialize)]
struct Identity {
    id: String,
    traits: Traits,
    /// null, or what only we can set (people.rs)
    #[serde(default)]
    metadata_public: Value,
}

#[derive(Deserialize, Serialize)]
struct Traits {
    email: String,
    name: String,
}

#[derive(Deserialize)]
struct SignedIn {
    session_token: String,
    session: Session,
}

fn unavailable<E: std::fmt::Display>(error: E) -> Failure {
    trace::log(format!("sign-in server: {error}"));
    fail(StatusCode::BAD_GATEWAY, "sign_in_server")
}

fn not_signed_in() -> Failure {
    fail(StatusCode::UNAUTHORIZED, "not_signed_in")
}

fn wait(time: Duration) -> Failure {
    (
        StatusCode::TOO_MANY_REQUESTS,
        Json(json!({ "error": "too_many_tries", "retryAfter": time.as_secs().max(1) })),
    )
}

impl Accounts {
    /// `key` signs the access tokens: 64 hex digits.
    pub fn new(kratos: &str, key: &str, registration: bool) -> Self {
        assert!(
            key.len() == 64 && key.bytes().all(|b| b.is_ascii_hexdigit()),
            "TOKEN_KEY is 64 hex digits"
        );
        Self {
            kratos: kratos.trim_end_matches('/').to_owned(),
            http: reqwest::Client::builder()
                .timeout(Duration::from_secs(20))
                // where it sends a browser is read, not followed
                .redirect(reqwest::redirect::Policy::none())
                .build()
                .expect("http client"),
            registration,
            vendors: Vec::new(),
            mail: false,
            sign: EncodingKey::from_secret(key.as_bytes()).expect("TOKEN_KEY"),
            check: DecodingKey::from_secret(key.as_bytes()).expect("TOKEN_KEY"),
            tries: Tries::default(),
            deleted: Mutex::default(),
        }
    }

    /// Which ways in there are beside a password, and whether a forgotten one
    /// can be replaced.
    pub fn offering(mut self, vendors: &str, mail: bool) -> Self {
        self.vendors = vendors
            .split(',')
            .map(|v| v.trim().to_owned())
            .filter(|v| !v.is_empty())
            .collect();
        self.mail = mail;
        self
    }

    pub fn token(&self, person: &str, lasts: u64) -> String {
        let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap();
        let claims = Claims {
            sub: person.to_owned(),
            exp: now.as_secs() + lasts,
        };
        encode(&Header::new(Algorithm::HS256), &claims, &self.sign).expect("token")
    }

    /// The person (their Kratos id) the request's access token was made for.
    pub fn signed_in(&self, headers: &HeaderMap) -> Result<String, Failure> {
        headers
            .get(header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.strip_prefix("Bearer "))
            .and_then(|token| {
                decode::<Claims>(token, &self.check, &Validation::new(Algorithm::HS256)).ok()
            })
            .map(|token| token.claims.sub)
            .filter(|person| !self.deleted.lock().unwrap().contains_key(person))
            .ok_or_else(not_signed_in)
    }

    /// Asks Kratos; its answer as JSON (null when it has none).
    async fn ask(&self, request: reqwest::RequestBuilder) -> Result<(StatusCode, Value), Failure> {
        let answer = request.traced().send().await.map_err(unavailable)?;
        let status = answer.status();
        if status.is_server_error() {
            return Err(unavailable(status));
        }
        Ok((status, answer.json().await.unwrap_or(Value::Null)))
    }

    /// Starts a `login`, `registration`, `recovery` or `settings` form.
    async fn start(
        &self,
        form: &str,
        session: Option<&str>,
    ) -> Result<(StatusCode, Value), Failure> {
        let url = format!("{}/self-service/{form}/api", self.kratos);
        let mut request = self.http.get(url);
        if form == "login" {
            // needed for the way back from a vendor
            request = request.query(&[("return_session_token_exchange_code", "true")]);
        }
        if let Some(session) = session {
            request = request.header("x-session-token", session);
        }
        self.ask(request).await
    }

    fn fill(&self, form: &str, flow: &str, body: &Value) -> reqwest::RequestBuilder {
        self.http
            .post(format!("{}/self-service/{form}", self.kratos))
            .query(&[("flow", flow)])
            .json(body)
    }

    /// Sends a filled-in `login` or `registration` form to Kratos: the
    /// session, or the numbers of what Kratos says is wrong with it.
    async fn send(&self, form: &str, body: Value) -> Result<Result<SignedIn, Vec<u64>>, Failure> {
        let (_, flow) = self.start(form, None).await?;
        let id = flow["id"].as_str().ok_or_else(|| unavailable("no flow"))?;
        self.send_in(form, id, &body).await
    }

    async fn send_in(
        &self,
        form: &str,
        flow: &str,
        body: &Value,
    ) -> Result<Result<SignedIn, Vec<u64>>, Failure> {
        match self.ask(self.fill(form, flow, body)).await? {
            (StatusCode::OK, got) => serde_json::from_value(got).map(Ok).map_err(unavailable),
            (StatusCode::BAD_REQUEST, told) => Ok(Err(said(&told))),
            (status, _) => Err(unavailable(status)),
        }
    }

    /// Signs in with a password. With `link`, the form Kratos made when
    /// someone came from a vendor with an email that has an account, the
    /// vendor opens that account from then on. When it is another account's
    /// password, or that form has run out, it is an ordinary sign-in.
    async fn password_in(
        &self,
        link: Option<&str>,
        body: Value,
    ) -> Result<Result<SignedIn, Vec<u64>>, Failure> {
        if let Some(flow) = link {
            match self.send_in("login", flow, &body).await {
                Ok(Err(wrong)) if wrong.contains(&WRONG_PASSWORD) => return Ok(Err(wrong)),
                Ok(Ok(got)) => return Ok(Ok(got)),
                _ => {}
            }
        }
        self.send("login", body).await
    }

    /// The person whose session it is; none when it has ended.
    async fn who(&self, session: &str) -> Result<Identity, Failure> {
        let whoami = || {
            self.ask(
                self.http
                    .get(format!("{}/sessions/whoami", self.kratos))
                    .header("x-session-token", session),
            )
        };
        let told = match whoami().await {
            // its database can be out of reach for a moment
            Err(_) => whoami().await?,
            Ok(told) => told,
        };
        match told {
            (StatusCode::OK, got) => serde_json::from_value::<Session>(got)
                .map(|session| session.identity)
                .map_err(unavailable),
            (StatusCode::UNAUTHORIZED | StatusCode::FORBIDDEN, _) => Err(not_signed_in()),
            (status, _) => Err(unavailable(status)),
        }
    }

    /// The session of someone back from a vendor, for the code made as they
    /// left and the one they came back with.
    async fn exchange(&self, left_with: &str, code: &str) -> Result<Option<String>, Failure> {
        let request = self
            .http
            .get(format!("{}/sessions/token-exchange", self.kratos))
            .query(&[("init_code", left_with), ("return_to_code", code)]);
        let (status, got) = self.ask(request).await?;
        let session = got["session_token"].as_str().map(str::to_owned);
        Ok(session.filter(|_| status == StatusCode::OK))
    }

    fn answer(&self, person: &Identity) -> Json<Value> {
        Json(json!({
            "id": person.id,
            "email": person.traits.email,
            "name": person.traits.name,
            "developer": person.metadata_public["developer"] == true,
            "token": self.token(&person.id, TOKEN_SECS),
            "expiresIn": TOKEN_SECS,
        }))
    }

    fn welcome(&self, got: &SignedIn) -> Response {
        (
            [(header::SET_COOKIE, cookie(&got.session_token, SESSION_SECS))],
            self.answer(&got.session.identity),
        )
            .into_response()
    }
}

/// The numbers of what Kratos says about a form (`text/id.go` in its source).
fn said(flow: &Value) -> Vec<u64> {
    let empty = Vec::new();
    let fields = flow["ui"]["nodes"].as_array().unwrap_or(&empty);
    fields
        .iter()
        .chain([&flow["ui"]])
        .filter_map(|part| part["messages"].as_array())
        .flatten()
        .filter_map(|message| message["id"].as_u64())
        .collect()
}

/// What is wrong with a new password, if it is that.
fn password_problem(said: &[u64]) -> Option<Failure> {
    let code = match said.iter().find(|id| (4000031..=4000034).contains(*id))? {
        4000031 => "password_like_email",
        4000032 => "password_too_short",
        4000033 => "password_too_long",
        _ => "password_leaked",
    };
    Some(fail(StatusCode::BAD_REQUEST, code))
}

/// Sent to the API only (nginx serves it under /api), never readable by a
/// script, and never sent along from another site.
fn cookie(value: &str, lasts: u64) -> String {
    format!("{COOKIE}={value}; Path=/api; Max-Age={lasts}; HttpOnly; Secure; SameSite=Strict")
}

/// Unlike the session it comes along on the way back from another site.
fn short_cookie(name: &str, value: &str, lasts: u64) -> String {
    format!("{name}={value}; Path=/api/v1/account; Max-Age={lasts}; HttpOnly; Secure; SameSite=Lax")
}

fn cookie_of<'a>(headers: &'a HeaderMap, name: &str) -> Option<&'a str> {
    headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(';'))
        .find_map(|pair| pair.trim().strip_prefix(name)?.strip_prefix('='))
        .filter(|value| !value.is_empty())
}

fn session_of(headers: &HeaderMap) -> Option<&str> {
    cookie_of(headers, COOKIE)
}

/// Where a request comes from, as nginx says (X-Real-IP). One home or phone
/// has a whole IPv6 /64, so that counts as one.
fn address(headers: &HeaderMap) -> String {
    let ip = headers
        .get("x-real-ip")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse::<IpAddr>().ok());
    match ip.map(|ip| ip.to_canonical()) {
        Some(IpAddr::V6(ip)) => format!("{:x?}", &ip.segments()[..4]),
        Some(ip) => ip.to_string(),
        None => "unknown".into(),
    }
}

#[derive(Deserialize)]
struct Registration {
    email: String,
    name: String,
    password: String,
}

/// Makes an account and signs in to it.
// shortcut: nobody checks that the email is theirs; mail a code here too when
// accounts can share something with each other.
async fn register(
    State(app): State<Arc<App>>,
    headers: HeaderMap,
    Json(form): Json<Registration>,
) -> Result<Response, Failure> {
    let accounts = &app.accounts;
    if !accounts.registration {
        return Err(fail(StatusCode::NOT_FOUND, "registration_off"));
    }
    let bad = |code| Err(fail(StatusCode::BAD_REQUEST, code));
    let (email, name) = (form.email.trim().to_lowercase(), form.name.trim());
    if email.len() > 254 || !email.contains('@') {
        return bad("invalid_email");
    }
    if name.is_empty() || name.chars().count() > 64 {
        return bad("invalid_name");
    }
    if form.password.len() > 256 {
        return bad("password_too_long");
    }
    let from = format!("register {}", address(&headers));
    let keys = [(from.as_str(), REGISTRATIONS)];
    accounts.tries.take(&keys, Instant::now()).map_err(wait)?;
    let body = json!({
        "method": "password",
        "password": form.password,
        "traits": Traits { email, name: name.to_owned() },
    });
    let wrong = match accounts.send("registration", body).await? {
        Ok(got) => return Ok(accounts.welcome(&got)),
        Err(wrong) => wrong,
    };
    let said = |ids: &[u64]| wrong.iter().any(|id| ids.contains(id));
    if let Some(problem) = password_problem(&wrong) {
        return Err(problem);
    }
    if said(&[4000007, 4000027, 4000028]) {
        Err(fail(StatusCode::CONFLICT, "email_taken"))
    } else if said(&[4000001, 4000004, 4000040]) {
        bad("invalid_email")
    } else {
        Err(unavailable(format!("registration refused: {wrong:?}")))
    }
}

#[derive(Deserialize)]
struct Credentials {
    email: String,
    password: String,
}

async fn sign_in(
    State(app): State<Arc<App>>,
    headers: HeaderMap,
    Json(form): Json<Credentials>,
) -> Result<Response, Failure> {
    let accounts = &app.accounts;
    let email = form.email.trim().to_lowercase();
    if email.len() > 254 || form.password.len() > 256 {
        return Err(fail(StatusCode::BAD_REQUEST, "too_long"));
    }
    let from = address(&headers);
    let both = format!("{from} {email}");
    let keys = [
        (both.as_str(), TRIES),
        (from.as_str(), TRIES_PER_ADDRESS),
        (email.as_str(), TRIES_PER_EMAIL),
    ];
    let left = accounts.tries.take(&keys, Instant::now()).map_err(wait)?;
    let body = json!({ "method": "password", "identifier": email, "password": form.password });
    let link = cookie_of(&headers, LINK_COOKIE);
    match accounts.password_in(link, body).await {
        Ok(Ok(got)) => {
            accounts.tries.give_back(&keys);
            accounts.tries.forget(&both);
            let mut answer = accounts.welcome(&got);
            if link.is_some() {
                let gone = short_cookie(LINK_COOKIE, "", 0).parse().expect("cookie");
                answer.headers_mut().append(header::SET_COOKIE, gone);
            }
            Ok(answer)
        }
        Ok(Err(_)) if left == 0 => Err(wait(LOCKED_FOR)),
        // empty fields get another number than a wrong password; to the
        // person it is the same
        Ok(Err(_)) => Err((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": "wrong_password", "left": left })),
        )),
        Err(failure) => {
            accounts.tries.give_back(&keys);
            Err(failure)
        }
    }
}

/// A new access token for the session in the cookie, and who it is.
/// The cookie's time starts again, so nobody who keeps coming back is signed out.
async fn token(State(app): State<Arc<App>>, headers: HeaderMap) -> Result<Response, Failure> {
    let session = session_of(&headers).ok_or_else(not_signed_in)?;
    let person = app.accounts.who(session).await?;
    let set = [(header::SET_COOKIE, cookie(session, SESSION_SECS))];
    Ok((set, app.accounts.answer(&person)).into_response())
}

/// What the sign-in screen can offer.
async fn options(State(app): State<Arc<App>>) -> Json<Value> {
    Json(json!({ "vendors": app.accounts.vendors, "forgot": app.accounts.mail }))
}

/// Sends the browser on, with a cookie or two.
fn go<const N: usize>(to: &str, cookies: [String; N]) -> Response {
    let mut response = (StatusCode::SEE_OTHER, [(header::LOCATION, to)]).into_response();
    for cookie in cookies {
        let value = cookie.parse().expect("cookie");
        response.headers_mut().append(header::SET_COOKIE, value);
    }
    response
}

/// Where an app's browser goes back to: the desktop app waits at a port of its
/// own machine, the phone app's link opens it.
#[derive(Clone, Copy)]
struct BackTo(Option<u16>);

impl BackTo {
    /// As the browser keeps it meanwhile, in the vendor cookie.
    fn kept(self) -> String {
        match self.0 {
            Some(port) => format!("{FROM_APP}:{port}"),
            None => FROM_APP.to_owned(),
        }
    }

    fn of(kept: &str) -> Option<Self> {
        match kept.strip_prefix(FROM_APP)? {
            "" => Some(Self(None)),
            port => Some(Self(Some(port.strip_prefix(':')?.parse().ok()?))),
        }
    }
}

/// Back in the app without a sign-in, which tells why.
fn back(why: &str) -> Response {
    go(
        &format!("/profile?sign-in={why}"),
        [short_cookie(VENDOR_COOKIE, "", 0)],
    )
}

/// The same from a browser an app opened.
fn back_to_app(to: BackTo, query: &str) -> Response {
    let to = match to.0 {
        Some(port) => format!("http://127.0.0.1:{port}/account"),
        None => APP_LINK.to_owned(),
    };
    go(
        &format!("{to}?{query}"),
        [short_cookie(VENDOR_COOKIE, "", 0)],
    )
}

/// The phone or desktop app is about to open a browser for Google or Apple. It keeps
/// `secret`, and the browser leaves with `flow` and brings a code back: only
/// the two together sign in, so a link another app catches is no use to it.
async fn leave_app(
    State(app): State<Arc<App>>,
    Path(vendor): Path<String>,
    headers: HeaderMap,
) -> Result<Json<Value>, Failure> {
    let accounts = &app.accounts;
    if !accounts.vendors.contains(&vendor) {
        return Err(fail(StatusCode::NOT_FOUND, "no_vendor"));
    }
    let from = format!("vendor {}", address(&headers));
    let keys = [(from.as_str(), STEPS_PER_ADDRESS)];
    accounts.tries.take(&keys, Instant::now()).map_err(wait)?;
    let (_, flow) = accounts.start("login", None).await?;
    let (id, secret) = (&flow["id"], &flow["session_token_exchange_code"]);
    if !id.is_string() || !secret.is_string() {
        return Err(unavailable("no code to exchange"));
    }
    Ok(Json(json!({ "flow": id, "secret": secret })))
}

#[derive(Deserialize)]
struct BackInApp {
    secret: String,
    code: String,
}

/// The app has the code its browser brought back.
async fn arrive_app(
    State(app): State<Arc<App>>,
    headers: HeaderMap,
    Json(form): Json<BackInApp>,
) -> Result<Response, Failure> {
    let accounts = &app.accounts;
    let from = format!("vendor {}", address(&headers));
    let keys = [(from.as_str(), STEPS_PER_ADDRESS)];
    accounts.tries.take(&keys, Instant::now()).map_err(wait)?;
    let session = exchange_once(&app, &form.secret, &form.code)
        .await?
        .ok_or_else(not_signed_in)?;
    let person = accounts.who(&session).await?;
    let set = [(header::SET_COOKIE, cookie(&session, SESSION_SECS))];
    Ok((set, accounts.answer(&person)).into_response())
}

#[derive(Deserialize)]
struct Leaving {
    /// the form an app has started
    flow: Option<String>,
    /// where the desktop app waits for the browser
    port: Option<u16>,
}

/// The browser leaves for Google or Apple.
async fn leave(
    State(app): State<Arc<App>>,
    Path(vendor): Path<String>,
    Query(leaving): Query<Leaving>,
    headers: HeaderMap,
) -> Response {
    let accounts = &app.accounts;
    let back = |why: &str| match leaving.flow {
        Some(_) => back_to_app(BackTo(leaving.port), &format!("sign-in={why}")),
        None => back(why),
    };
    let from = format!("vendor {}", address(&headers));
    if !accounts.vendors.contains(&vendor) {
        return back("failed");
    }
    if accounts
        .tries
        .take(&[(&from, STEPS_PER_ADDRESS)], Instant::now())
        .is_err()
    {
        return back("too-many");
    }
    let (id, code) = match &leaving.flow {
        Some(flow) => (flow.clone(), BackTo(leaving.port).kept()),
        None => {
            let Ok((_, flow)) = accounts.start("login", None).await else {
                return back("failed");
            };
            let (id, code) = (&flow["id"], &flow["session_token_exchange_code"]);
            let (Some(id), Some(code)) = (id.as_str(), code.as_str()) else {
                return back("failed");
            };
            (id.to_owned(), code.to_owned())
        }
    };
    let body = json!({ "method": "oidc", "provider": vendor });
    match accounts.ask(accounts.fill("login", &id, &body)).await {
        Ok((_, answer)) => match answer["redirect_browser_to"].as_str() {
            Some(to) => go(to, [short_cookie(VENDOR_COOKIE, &code, VENDOR_SECS)]),
            None => {
                trace::log(format!(
                    "sign-in server: no way to {vendor}: {:?}",
                    said(&answer)
                ));
                back("failed")
            }
        },
        Err(_) => back("failed"),
    }
}

/// Apple sends its answer as a form from its own site, and then the browser
/// leaves our cookie out. Asked again as an ordinary page, it comes along.
async fn returned_form(
    OriginalUri(uri): OriginalUri,
    Form(sent): Form<Vec<(String, String)>>,
) -> Response {
    let query = reqwest::Url::parse_with_params("http://x", sent).expect("url");
    let to = format!("/api{}?{}", uri.path(), query.query().unwrap_or(""));
    go(&to, [])
}

/// The browser is back from Google or Apple. Kratos checks what they say and
/// makes the account if it is new.
async fn returned(
    State(app): State<Arc<App>>,
    Path(vendor): Path<String>,
    Query(sent): Query<Vec<(String, String)>>,
    headers: HeaderMap,
) -> Response {
    let accounts = &app.accounts;
    let Some(left_with) = cookie_of(&headers, VENDOR_COOKIE) else {
        return back("failed");
    };
    let app_at = BackTo::of(left_with);
    let back = |why: &str| match app_at {
        Some(to) => back_to_app(to, &format!("sign-in={why}")),
        None => back(why),
    };
    if !accounts.vendors.contains(&vendor) {
        return back("failed");
    }
    let kratos = &accounts.kratos;
    let answer = accounts
        .http
        .get(format!(
            "{kratos}/self-service/methods/oidc/callback/{vendor}"
        ))
        .query(&sent)
        .traced()
        .send()
        .await;
    // Kratos answers with where the browser would go: with a code when they
    // are in, with a new form when the email has an account already
    let to = answer.as_ref().ok().and_then(|answer| {
        let to = answer.headers().get(header::LOCATION)?.to_str().ok()?;
        reqwest::Url::parse(to).ok()
    });
    let part = |name: &str| {
        to.as_ref()?
            .query_pairs()
            .find(|(key, _)| key == name)
            .map(|(_, value)| value.into_owned())
    };
    let Some(code) = part("code") else {
        if let Some(flow) = part("flow") {
            if let Some(to) = app_at {
                let query = [("sign-in", &*format!("link-{vendor}")), ("flow", &flow)];
                return back_to_app(to, &in_query(&query));
            }
            return go(
                &format!("/profile?sign-in=link-{vendor}"),
                [
                    short_cookie(LINK_COOKIE, &flow, LINK_SECS),
                    short_cookie(VENDOR_COOKIE, "", 0),
                ],
            );
        }
        // also when the person pressed Cancel there
        if let Ok(answer) = answer {
            trace::log(format!(
                "sign-in server: back from {vendor}: {}",
                answer.status()
            ));
        }
        return back("failed");
    };
    if let Some(to) = app_at {
        return back_to_app(to, &in_query(&[("code", &code)]));
    }
    match exchange_once(&app, left_with, &code).await {
        Ok(Some(session)) => go(
            "/profile?signed-in",
            [
                cookie(&session, SESSION_SECS),
                short_cookie(VENDOR_COOKIE, "", 0),
            ],
        ),
        _ => back("failed"),
    }
}

/// The session for the two codes, which work this one time.
async fn exchange_once(app: &App, left_with: &str, code: &str) -> Result<Option<String>, Failure> {
    let session = app.accounts.exchange(left_with, code).await?;
    if session.is_some() {
        // the person is in either way; the codes go after a day (People::tidy)
        if let Err(error) = app.people.use_up(left_with).await {
            trace::log(format!("sign-in codes not used up: {error}"));
        }
    }
    Ok(session)
}

/// `pairs` as a link's query.
fn in_query(pairs: &[(&str, &str)]) -> String {
    let url = reqwest::Url::parse_with_params("http://x", pairs).expect("url");
    url.query().unwrap_or("").to_owned()
}

/// Which account the vendor someone came back from can be joined to.
async fn link(State(app): State<Arc<App>>, headers: HeaderMap) -> Result<Json<Value>, Failure> {
    let accounts = &app.accounts;
    let none = || fail(StatusCode::NOT_FOUND, "nothing_to_link");
    let flow = cookie_of(&headers, LINK_COOKIE).ok_or_else(none)?;
    let request = accounts
        .http
        .get(format!("{}/self-service/login/flows", accounts.kratos))
        .query(&[("id", flow)]);
    let (_, form) = accounts.ask(request).await?;
    let about = form["ui"]["messages"]
        .as_array()
        .and_then(|messages| messages.iter().find(|m| m["id"] == LINK_MESSAGE))
        .map(|message| &message["context"])
        .ok_or_else(none)?;
    Ok(Json(json!({ "email": about["duplicateIdentifier"] })))
}

#[derive(Deserialize)]
struct Forgot {
    email: String,
}

/// Mails a code to someone who forgot their password. The answer is the same
/// when the email has no account.
async fn forgot(
    State(app): State<Arc<App>>,
    headers: HeaderMap,
    Json(form): Json<Forgot>,
) -> Result<Json<Value>, Failure> {
    let accounts = &app.accounts;
    if !accounts.mail {
        return Err(fail(StatusCode::NOT_FOUND, "no_mail"));
    }
    let email = form.email.trim().to_lowercase();
    if email.len() > 254 || !email.contains('@') {
        return Err(fail(StatusCode::BAD_REQUEST, "invalid_email"));
    }
    let to = format!("mail {email}");
    let from = format!("mail from {}", address(&headers));
    let keys = [(to.as_str(), MAILS), (from.as_str(), MAILS_PER_ADDRESS)];
    accounts.tries.take(&keys, Instant::now()).map_err(wait)?;
    let (_, flow) = accounts.start("recovery", None).await?;
    let id = flow["id"].as_str().ok_or_else(|| unavailable("no flow"))?;
    let body = json!({ "method": "code", "email": email });
    match accounts.ask(accounts.fill("recovery", id, &body)).await? {
        (StatusCode::OK, _) => Ok(Json(json!({ "flow": id }))),
        (StatusCode::BAD_REQUEST, _) => Err(fail(StatusCode::BAD_REQUEST, "invalid_email")),
        (status, _) => Err(unavailable(status)),
    }
}

#[derive(Deserialize)]
struct Code {
    flow: String,
    code: String,
}

/// The mailed code opens a session, with which a new password can be set.
async fn code(
    State(app): State<Arc<App>>,
    headers: HeaderMap,
    Json(form): Json<Code>,
) -> Result<Response, Failure> {
    let accounts = &app.accounts;
    let from = format!("code {}", address(&headers));
    let keys = [(from.as_str(), STEPS_PER_ADDRESS)];
    accounts.tries.take(&keys, Instant::now()).map_err(wait)?;
    let body = json!({ "method": "code", "code": form.code.trim() });
    let (status, told) = accounts
        .ask(accounts.fill("recovery", &form.flow, &body))
        .await?;
    let session = told["continue_with"].as_array().and_then(|steps| {
        steps
            .iter()
            .find_map(|step| step["ory_session_token"].as_str())
    });
    if let Some(session) = session {
        let cookie = [(header::SET_COOKIE, cookie(session, SESSION_SECS))];
        return Ok((StatusCode::NO_CONTENT, cookie).into_response());
    }
    // the same form again: the code is wrong; anything else: it has run out,
    // or was tried too many times
    let again = status == StatusCode::OK && said(&told).contains(&4060006);
    Err(fail(
        StatusCode::BAD_REQUEST,
        if again { "wrong_code" } else { "code_expired" },
    ))
}

#[derive(Deserialize)]
struct NewPassword {
    password: String,
}

/// Sets a new password for whoever signed in, or gave a mailed code, in the
/// last 15 minutes, and signs out their other devices.
async fn password(
    State(app): State<Arc<App>>,
    headers: HeaderMap,
    Json(form): Json<NewPassword>,
) -> Result<Json<Value>, Failure> {
    let accounts = &app.accounts;
    let session = session_of(&headers).ok_or_else(not_signed_in)?;
    if form.password.len() > 256 {
        return Err(fail(StatusCode::BAD_REQUEST, "password_too_long"));
    }
    let (_, flow) = accounts.start("settings", Some(session)).await?;
    let id = flow["id"].as_str().ok_or_else(not_signed_in)?;
    let body = json!({ "method": "password", "password": form.password });
    let request = accounts
        .fill("settings", id, &body)
        .header("x-session-token", session);
    match accounts.ask(request).await? {
        (StatusCode::OK, _) => Ok(accounts.answer(&accounts.who(session).await?)),
        (StatusCode::BAD_REQUEST, told) => {
            let told = said(&told);
            Err(password_problem(&told)
                .unwrap_or_else(|| unavailable(format!("password refused: {told:?}"))))
        }
        (StatusCode::UNAUTHORIZED | StatusCode::FORBIDDEN, _) => Err(not_signed_in()),
        (status, _) => Err(unavailable(status)),
    }
}

/// Ends the session, here and at the sign-in server.
async fn sign_out(State(app): State<Arc<App>>, headers: HeaderMap) -> Response {
    let accounts = &app.accounts;
    if let Some(session) = session_of(&headers) {
        let ended = accounts
            .http
            .delete(format!("{}/self-service/logout/api", accounts.kratos))
            .json(&json!({ "session_token": session }))
            .traced()
            .send()
            .await;
        // the cookie goes either way
        if let Err(error) = ended {
            trace::log(format!("sign-in server: {error}"));
        }
    }
    (
        StatusCode::NO_CONTENT,
        [(header::SET_COOKIE, cookie("", 0))],
    )
        .into_response()
}

/// Deletes the account and everything the backend keeps of the person.
async fn delete_account(
    State(app): State<Arc<App>>,
    headers: HeaderMap,
) -> Result<Response, Failure> {
    let accounts = &app.accounts;
    let session = session_of(&headers).ok_or_else(not_signed_in)?;
    let person = accounts.who(session).await?.id;
    {
        // first, so no device sends anything again in between
        let mut deleted = accounts.deleted.lock().unwrap();
        deleted.retain(|_, until| *until > Instant::now());
        let until = Instant::now() + Duration::from_secs(TOKEN_SECS + 60);
        deleted.insert(person.clone(), until);
    }
    // the account goes last: while it is there, the person can try again
    let gone = async {
        if let Some(maestro) = &app.maestro {
            maestro.readings.forget_all(&person).await?;
        }
        app.store.forget(&person).await.map_err(crate::database)?;
        app.people.remove(&person).await.map_err(crate::database)
    };
    if let Err(failure) = gone.await {
        accounts.deleted.lock().unwrap().remove(&person);
        return Err(failure);
    }
    Ok((
        StatusCode::NO_CONTENT,
        [(header::SET_COOKIE, cookie("", 0))],
    )
        .into_response())
}

pub fn routes() -> Router<Arc<App>> {
    Router::new()
        .route("/v1/account", delete(delete_account))
        .route("/v1/account/register", post(register))
        .route("/v1/account/sign-in", post(sign_in))
        .route("/v1/account/token", post(token))
        .route("/v1/account/sign-out", post(sign_out))
        .route("/v1/account/options", get(options))
        .route("/v1/account/link", get(link))
        .route("/v1/account/forgot", post(forgot))
        .route("/v1/account/code", post(code))
        .route("/v1/account/password", post(password))
        .route("/v1/account/with/{vendor}", get(leave))
        .route("/v1/account/app/with/{vendor}", post(leave_app))
        .route("/v1/account/app/arrive", post(arrive_app))
        // the end of it is Kratos's own path, which it tells the vendor
        .route(
            "/v1/account/self-service/methods/oidc/callback/{vendor}",
            get(returned).post(returned_form),
        )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tests::{KEY, app_with};
    use axum::{body::Body, http::Request, routing::get};
    use tower::ServiceExt;

    /// Stands in for Kratos: one person, ada@x.test with the password "right".
    async fn kratos() -> String {
        async fn form(Json(sent): Json<Value>) -> (StatusCode, Json<Value>) {
            let person = json!({ "identity": { "id": "person-1",
                "traits": { "email": "ada@x.test", "name": "Ada" } } });
            if sent["method"] == "oidc" {
                let to = json!({ "redirect_browser_to": "https://vendor.test/?state=x" });
                return (StatusCode::UNPROCESSABLE_ENTITY, Json(to));
            }
            let wrong = |id: u64| {
                let told = json!({ "ui": { "nodes": [{ "messages": [{ "id": id }] }] } });
                (StatusCode::BAD_REQUEST, Json(told))
            };
            if sent["traits"]["email"] == "ada@x.test" {
                return wrong(4000007);
            }
            match sent["password"].as_str() {
                Some("right") => (
                    StatusCode::OK,
                    Json(json!({ "session_token": "s1", "session": person })),
                ),
                Some("short") => wrong(4000032),
                Some("broken") => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({}))),
                _ => wrong(4000006),
            }
        }
        async fn whoami(
            State(asked): State<Arc<Mutex<u32>>>,
            headers: HeaderMap,
        ) -> (StatusCode, Json<Value>) {
            let token = headers.get("x-session-token").and_then(|t| t.to_str().ok());
            // "hiccup" finds the database only every other time, "down" never
            let nth = {
                let mut asked = asked.lock().unwrap();
                *asked += 1;
                *asked
            };
            if token == Some("down") || token == Some("hiccup") && nth % 2 == 1 {
                return (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({})));
            }
            if !matches!(token, Some("s1" | "hiccup")) {
                return (StatusCode::UNAUTHORIZED, Json(json!({})));
            }
            let traits = json!({ "email": "ada@x.test", "name": "Ada" });
            let person = json!({ "identity": { "id": "person-1", "traits": traits,
                "metadata_public": { "developer": true } } });
            (StatusCode::OK, Json(person))
        }
        /// Where Kratos sends a browser that is back from a vendor.
        async fn callback(
            Query(sent): Query<HashMap<String, String>>,
        ) -> (StatusCode, [(header::HeaderName, &'static str); 1]) {
            let to = match sent.get("code").map(String::as_str) {
                Some("new") => "http://kratos.test/?code=back1",
                Some("taken") => "http://kratos.test/?flow=f2&no_org_ui=true",
                _ => "/self-service/methods/oidc/callback/",
            };
            (StatusCode::SEE_OTHER, [(header::LOCATION, to)])
        }
        async fn exchange(
            Query(sent): Query<HashMap<String, String>>,
        ) -> (StatusCode, Json<Value>) {
            if sent["init_code"] == "init1" && sent["return_to_code"] == "back1" {
                (StatusCode::OK, Json(json!({ "session_token": "s1" })))
            } else {
                (StatusCode::NOT_FOUND, Json(json!({})))
            }
        }
        async fn recovery(Json(sent): Json<Value>) -> Json<Value> {
            Json(match sent["code"].as_str() {
                Some("123456") => json!({ "continue_with": [
                    { "action": "set_ory_session_token", "ory_session_token": "s1" }] }),
                Some("expired") => json!({ "error": { "id": "self_service_flow_expired" } }),
                Some(_) => json!({ "ui": { "messages": [{ "id": 4060006 }] } }),
                None => json!({ "state": "sent_email" }),
            })
        }
        let flow = || {
            get(|| async { Json(json!({ "id": "f1", "session_token_exchange_code": "init1" })) })
        };
        let router = Router::new()
            .route("/self-service/login/api", flow())
            .route("/self-service/registration/api", flow())
            .route("/self-service/login", post(form))
            .route("/self-service/registration", post(form))
            .route("/self-service/recovery/api", flow())
            .route("/self-service/settings/api", flow())
            .route("/self-service/recovery", post(recovery))
            .route("/self-service/settings", post(form))
            .route("/self-service/methods/oidc/callback/google", get(callback))
            .route("/sessions/token-exchange", get(exchange))
            .route("/sessions/whoami", get(whoami))
            .with_state(Arc::new(Mutex::new(0)));
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        tokio::spawn(async { axum::serve(listener, router).await });
        url
    }

    #[tokio::test]
    async fn kratos_is_told_the_requests_trace() {
        let echo = |headers: HeaderMap| async move { Json(json!(trace::sent(&headers))) };
        let router = Router::new().route("/self-service/login/api", get(echo));
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        tokio::spawn(async { axum::serve(listener, router).await });
        let accounts = Accounts::new(&url, KEY, true);
        let parent = trace::tests::PARENT;
        let told = trace::within(parent.into(), accounts.start("login", None)).await;
        assert_eq!(told.map_err(|(status, _)| status).unwrap().1, parent);
        let told = accounts.start("login", None).await;
        assert_eq!(told.map_err(|(status, _)| status).unwrap().1, "");
    }

    async fn api() -> Router {
        let accounts = Accounts::new(&kratos().await, KEY, true).offering("google", true);
        routes().with_state(app_with(accounts, None).await)
    }

    #[tokio::test]
    async fn the_codes_of_a_sign_in_work_once() {
        let accounts = Accounts::new(&kratos().await, KEY, true).offering("google", true);
        let app = app_with(accounts, None).await;
        let kept = "INSERT INTO session_token_exchanges (init_code) VALUES ('init1'), ('other')";
        app.people.execute(kept).await;
        let api = routes().with_state(app.clone());
        let head = ("x-real-ip", "1.1.1.1");
        for (secret, says) in [("no", StatusCode::UNAUTHORIZED), ("init1", StatusCode::OK)] {
            let body = json!({ "secret": secret, "code": "back1" });
            let answer = ask(&api, "/v1/account/app/arrive", head, body).await;
            assert_eq!(answer.0, says);
        }
        let left = "DELETE FROM session_token_exchanges WHERE init_code = ";
        assert_eq!(app.people.execute(&format!("{left}'init1'")).await, 0);
        assert_eq!(app.people.execute(&format!("{left}'other'")).await, 1);
    }

    async fn ask(
        api: &Router,
        path: &str,
        head: (&str, &str),
        body: Value,
    ) -> (StatusCode, HeaderMap, Value) {
        let request = Request::post(path)
            .header(header::CONTENT_TYPE, "application/json")
            .header(head.0, head.1)
            .body(Body::from(body.to_string()));
        let (head, body) = api
            .clone()
            .oneshot(request.unwrap())
            .await
            .unwrap()
            .into_parts();
        let body = axum::body::to_bytes(body, 10_000).await.unwrap();
        let body = serde_json::from_slice(&body).unwrap_or(Value::Null);
        (head.status, head.headers, body)
    }

    async fn try_in(api: &Router, from: &str, password: &str) -> (StatusCode, Value) {
        let body = json!({ "email": " Ada@x.test", "password": password });
        let (status, _, body) = ask(api, "/v1/account/sign-in", ("x-real-ip", from), body).await;
        (status, body)
    }

    #[tokio::test]
    async fn signing_in_gives_a_cookie_and_a_token_that_renews() {
        let api = api().await;
        let body = json!({ "email": "ada@x.test", "password": "right" });
        let (status, headers, body) =
            ask(&api, "/v1/account/sign-in", ("x-real-ip", "1.1.1.1"), body).await;
        assert_eq!((status, &body["id"]), (StatusCode::OK, &json!("person-1")));
        assert_eq!(body["developer"], false);
        let set = headers[header::SET_COOKIE].to_str().unwrap();
        assert!(
            set.starts_with("session=s1; ") && set.contains("HttpOnly; Secure; SameSite=Strict")
        );
        assert!(
            !body.to_string().contains("s1"),
            "the session stays in the cookie"
        );

        let renew =
            async |cookie| ask(&api, "/v1/account/token", ("cookie", cookie), json!(null)).await;
        let (status, _, body) = renew("other=1; session=s1").await;
        assert_eq!((status, &body["name"]), (StatusCode::OK, &json!("Ada")));
        assert_eq!(body["developer"], true);
        let accounts = Accounts::new("", KEY, false);
        let bearer = |token: &str| {
            let value = format!("Bearer {token}").parse().unwrap();
            HeaderMap::from_iter([(header::AUTHORIZATION, value)])
        };
        let token = body["token"].as_str().unwrap();
        assert_eq!(accounts.signed_in(&bearer(token)).unwrap(), "person-1");
        // another key's token, one changed on the way
        let other = Accounts::new("", &"b".repeat(64), false);
        assert!(other.signed_in(&bearer(token)).is_err());
        assert!(accounts.signed_in(&bearer(&format!("{token}x"))).is_err());
        assert_eq!(renew("session=ended").await.0, StatusCode::UNAUTHORIZED);
        assert_eq!(renew("other=1").await.0, StatusCode::UNAUTHORIZED);
    }

    #[tokio::test]
    async fn a_visit_keeps_the_person_signed_in_and_a_hiccup_signs_nobody_out() {
        let api = api().await;
        let visit = async |session: &str| {
            let cookie = format!("session={session}");
            let (status, headers, _) =
                ask(&api, "/v1/account/token", ("cookie", &cookie), json!({})).await;
            (status, headers.get(header::SET_COOKIE).cloned())
        };
        let (status, set) = visit("hiccup").await;
        assert_eq!(status, StatusCode::OK);
        let set = set.unwrap();
        let set = set.to_str().unwrap();
        assert!(set.starts_with("session=hiccup; ") && set.contains("Max-Age=34560000"));
        // the app stays signed in on anything but 401
        let (status, set) = visit("down").await;
        assert!(status.is_server_error() && set.is_none());
        let (status, set) = visit("ended").await;
        assert!(status == StatusCode::UNAUTHORIZED && set.is_none());
    }

    #[tokio::test]
    async fn a_deleted_account_leaves_nothing_and_syncs_no_more() {
        let accounts = Accounts::new(&kratos().await, KEY, true);
        let app = app_with(accounts, None).await;
        for person in ["person-1", "person-2"] {
            let file = app.store.put_file(person, "h", vec![1]).await;
            file.unwrap();
        }
        let delete = async |session: &str| {
            let request = Request::delete("/v1/account").header("cookie", session);
            let request = request.body(Body::empty()).unwrap();
            let api = routes().with_state(app.clone());
            api.oneshot(request).await.unwrap()
        };
        let bearer = |person: &str| {
            let value = format!("Bearer {}", app.accounts.token(person, 600));
            HeaderMap::from_iter([(header::AUTHORIZATION, value.parse().unwrap())])
        };
        assert_eq!(delete("session=ended").await.status(), 401);
        assert!(app.accounts.signed_in(&bearer("person-1")).is_ok());

        let answer = delete("session=s1").await;
        assert_eq!(answer.status(), 204);
        let set = answer.headers()[header::SET_COOKIE].to_str().unwrap();
        assert!(set.starts_with("session=; ") && set.contains("Max-Age=0"));
        assert!(!app.store.has_file("person-1", "h").await.unwrap());
        assert!(app.store.has_file("person-2", "h").await.unwrap());
        // another device's token still runs
        assert!(app.accounts.signed_in(&bearer("person-1")).is_err());
        assert!(app.accounts.signed_in(&bearer("person-2")).is_ok());
    }

    #[tokio::test]
    async fn five_wrong_passwords_lock_that_address_out_of_that_account() {
        let api = api().await;
        for left in (1..5).rev() {
            let (status, body) = try_in(&api, "1.1.1.1", "wrong").await;
            assert_eq!(
                (status, &body["left"]),
                (StatusCode::UNAUTHORIZED, &json!(left))
            );
        }
        let (status, body) = try_in(&api, "1.1.1.1", "wrong").await;
        assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
        assert_eq!(body["retryAfter"], 900);
        // now the right one waits too, but the owner elsewhere doesn't
        let (status, _) = try_in(&api, "1.1.1.1", "right").await;
        assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
        assert_eq!(try_in(&api, "2.2.2.2", "right").await.0, StatusCode::OK);
    }

    #[tokio::test]
    async fn the_right_password_and_a_broken_server_cost_no_try() {
        let api = api().await;
        for _ in 0..6 {
            assert_eq!(
                try_in(&api, "1.1.1.1", "broken").await.0,
                StatusCode::BAD_GATEWAY
            );
        }
        for _ in 0..4 {
            try_in(&api, "1.1.1.1", "wrong").await;
        }
        assert_eq!(try_in(&api, "1.1.1.1", "right").await.0, StatusCode::OK);
        assert_eq!(try_in(&api, "1.1.1.1", "wrong").await.1["left"], 4);
    }

    #[tokio::test]
    async fn a_vendor_signs_in_only_the_browser_that_left() {
        let api = api().await;
        let open = async |path: &str, cookie: &str| {
            let request = Request::get(path).header(header::COOKIE, cookie);
            let answer = api
                .clone()
                .oneshot(request.body(Body::empty()).unwrap())
                .await
                .unwrap();
            let set: Vec<String> = answer
                .headers()
                .get_all(header::SET_COOKIE)
                .iter()
                .map(|v| v.to_str().unwrap().to_owned())
                .collect();
            let to = answer.headers()[header::LOCATION].to_str().unwrap();
            (to.to_owned(), set.join("\n"))
        };
        let (to, set) = open("/v1/account/with/google", "").await;
        assert_eq!(to, "https://vendor.test/?state=x");
        assert!(set.starts_with("vendor=init1; ") && set.contains("HttpOnly; Secure"));
        let (to, _) = open("/v1/account/with/other", "").await;
        assert_eq!(to, "/profile?sign-in=failed");

        let callback = "/v1/account/self-service/methods/oidc/callback/google";
        let back = async |code: &str, cookie: &str| {
            open(&format!("{callback}?state=x&code={code}"), cookie).await
        };
        let (to, set) = back("new", "vendor=init1").await;
        assert_eq!(to, "/profile?signed-in");
        assert!(set.contains("session=s1; ") && set.contains("vendor=; "));
        for (code, cookie, why) in [
            ("new", "", "failed"),
            ("new", "vendor=another", "failed"),
            ("taken", "vendor=init1", "link-google"),
            ("refused", "vendor=init1", "failed"),
        ] {
            let (to, set) = back(code, cookie).await;
            assert_eq!(to, format!("/profile?sign-in={why}"));
            assert!(!set.contains("session="));
        }

        // from the phone app: the browser never gets a session, and its code
        // is no use without the secret the app kept
        let (status, _, left) = ask(
            &api,
            "/v1/account/app/with/google",
            ("x-real-ip", "1.1.1.1"),
            json!(null),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(left, json!({ "flow": "f1", "secret": "init1" }));
        let (to, set) = open("/v1/account/with/google?flow=f1", "").await;
        assert_eq!(to, "https://vendor.test/?state=x");
        assert!(set.starts_with("vendor=app; "));
        let (to, set) = back("new", "vendor=app").await;
        assert_eq!(to, "musicalsight://account?code=back1");
        assert!(!set.contains("session="));
        for (code, query) in [
            ("taken", "sign-in=link-google&flow=f2"),
            ("refused", "sign-in=failed"),
        ] {
            let (to, _) = back(code, "vendor=app").await;
            assert_eq!(to, format!("musicalsight://account?{query}"));
        }
        // the desktop app waits at a port, which has to be one
        let (_, set) = open("/v1/account/with/google?flow=f1&port=4321", "").await;
        assert!(set.starts_with("vendor=app:4321; "));
        let (to, _) = back("new", "vendor=app:4321").await;
        assert_eq!(to, "http://127.0.0.1:4321/account?code=back1");
        for cookie in ["vendor=app:1@evil.test", "vendor=app:99999"] {
            let (to, _) = back("new", cookie).await;
            assert_eq!(to, "/profile?sign-in=failed");
        }
        let arrive = async |secret: &str| {
            let body = json!({ "secret": secret, "code": "back1" });
            ask(
                &api,
                "/v1/account/app/arrive",
                ("x-real-ip", "1.1.1.1"),
                body,
            )
            .await
        };
        let (status, headers, body) = arrive("init1").await;
        assert_eq!((status, &body["id"]), (StatusCode::OK, &json!("person-1")));
        let set = headers[header::SET_COOKIE].to_str().unwrap();
        assert!(set.starts_with("session=s1; "));
        for secret in ["app", "another"] {
            assert_eq!(arrive(secret).await.0, StatusCode::UNAUTHORIZED);
        }

        // Apple's form is asked again as a page
        let form = Request::post(callback)
            .header(header::CONTENT_TYPE, "application/x-www-form-urlencoded")
            .body(Body::from("state=x&code=a%26b"));
        let answer = api.clone().oneshot(form.unwrap()).await.unwrap();
        assert_eq!(
            answer.headers()[header::LOCATION],
            format!("/api{callback}?state=x&code=a%26b")
        );
    }

    #[tokio::test]
    async fn a_mailed_code_lets_choose_a_new_password() {
        let api = api().await;
        let send = async |path: &str, cookie: &str, body: Value| {
            ask(
                &api,
                &format!("/v1/account/{path}"),
                ("cookie", cookie),
                body,
            )
            .await
        };
        let email = json!({ "email": "ada@x.test" });
        let (status, _, body) = send("forgot", "", email.clone()).await;
        assert_eq!((status, &body["flow"]), (StatusCode::OK, &json!("f1")));
        let code = |code: &str| json!({ "flow": "f1", "code": code });
        assert_eq!(
            send("code", "", code("000000")).await.2["error"],
            "wrong_code"
        );
        assert_eq!(
            send("code", "", code("expired")).await.2["error"],
            "code_expired"
        );
        let (_, headers, _) = send("code", "", code("123456")).await;
        assert!(
            headers[header::SET_COOKIE]
                .to_str()
                .unwrap()
                .starts_with("session=s1; ")
        );
        let password = |password: &str| json!({ "password": password });
        let (status, _, _) = send("password", "", password("right")).await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
        let (_, _, body) = send("password", "session=s1", password("short")).await;
        assert_eq!(body["error"], "password_too_short");
        let (_, _, body) = send("password", "session=s1", password("right")).await;
        assert_eq!(body["id"], "person-1");
        // one mailbox isn't flooded
        send("forgot", "", email.clone()).await;
        send("forgot", "", email.clone()).await;
        let (status, _, _) = send("forgot", "", email).await;
        assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    }

    #[test]
    fn a_lock_ends_and_tries_at_once_all_count() {
        let (tries, now) = (Tries::default(), Instant::now());
        for left in (0..5).rev() {
            assert_eq!(tries.take(&[("a", 5)], now), Ok(left));
        }
        assert_eq!(tries.take(&[("a", 5)], now), Err(LOCKED_FOR));
        assert_eq!(tries.take(&[("a", 5)], now + LOCKED_FOR), Ok(4));
    }

    #[test]
    fn one_home_is_one_address() {
        let from = |ip: &str| {
            address(&HeaderMap::from_iter([(
                "x-real-ip".parse::<axum::http::HeaderName>().unwrap(),
                ip.parse().unwrap(),
            )]))
        };
        assert_eq!(from("2001:db8:1:2::3"), from("2001:db8:1:2:ffff::9"));
        assert_ne!(from("2001:db8:1:2::3"), from("2001:db8:1:3::3"));
        assert_eq!(from("::ffff:1.1.1.1"), "1.1.1.1");
    }

    #[tokio::test]
    async fn registering_signs_in_or_says_what_is_wrong() {
        let api = api().await;
        let register = async |email: &str, password: &str| {
            let body = json!({ "email": email, "name": "Bo", "password": password });
            let (status, _, body) =
                ask(&api, "/v1/account/register", ("x-real-ip", "1.1.1.1"), body).await;
            (
                status.as_u16(),
                body["error"].as_str().unwrap_or("").to_owned(),
            )
        };
        assert_eq!(register("bo@x.test", "right").await, (200, String::new()));
        assert_eq!(
            register("ADA@x.test", "right").await,
            (409, "email_taken".into())
        );
        assert_eq!(
            register("bo@x.test", "short").await,
            (400, "password_too_short".into())
        );
        assert_eq!(register("bo", "right").await, (400, "invalid_email".into()));
    }
}
