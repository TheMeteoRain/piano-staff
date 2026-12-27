//! Hands photos of printed music to Maestro, the private reader service on
//! the same machine (docs/backend.md, Maestro). Signed-in people only. A look at
//! a photo passes straight through; readings are in readings.rs.
use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
    time::Duration,
};

use axum::{
    Router,
    body::{Body, HttpBody},
    extract::{Request, State},
    http::{HeaderName, HeaderValue, StatusCode, header},
    response::Response,
    routing::{post, put},
};
use tower_http::limit::RequestBodyLimitLayer;

use crate::{
    App, Failure, fail,
    readings::{self, Readings},
    trace::Traced,
};

/// Under the 100 MB Cloudflare lets through.
pub const MAX_BYTES: usize = 95 * 1024 * 1024;
/// Requests a person may have open: a reading followed, the looks at their
/// photos, and one whose dropped connection isn't noticed yet.
const MAX_OPEN: usize = 6;

pub struct Maestro {
    url: String,
    http: reqwest::Client,
    open: Arc<Mutex<HashMap<String, usize>>>,
    pub readings: Arc<Readings>,
}

impl Maestro {
    /// `dir`: where readings wait, encrypted with `key`, at most `disk` bytes.
    pub async fn open(url: &str, dir: &str, key: &str, disk: i64) -> Self {
        // a reading takes minutes; an empty line comes every 10 s
        let http = reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(5))
            .read_timeout(Duration::from_secs(120))
            // a photo waits in the connection until its turn, not only for the default 30 s
            .tcp_user_timeout(None)
            .build()
            .expect("http client");
        let readings = Readings::open(url, http.clone(), dir, key, disk).await;
        Self {
            url: url.trim_end_matches('/').to_owned(),
            http,
            open: Arc::default(),
            readings: readings.expect("the list of readings"),
        }
    }

    pub fn place(&self, user: &str) -> Result<Place, Failure> {
        self.enter(user)
            .ok_or_else(|| fail(StatusCode::TOO_MANY_REQUESTS, "too_many"))
    }

    fn enter(&self, user: &str) -> Option<Place> {
        let mut open = self.open.lock().unwrap();
        let count = open.entry(user.to_owned()).or_default();
        if *count >= MAX_OPEN {
            return None;
        }
        *count += 1;
        Some(Place {
            open: self.open.clone(),
            user: user.to_owned(),
        })
    }
}

/// One of a person's open requests, given back when its answer ends or its
/// connection drops.
pub struct Place {
    open: Arc<Mutex<HashMap<String, usize>>>,
    user: String,
}

impl Drop for Place {
    fn drop(&mut self) {
        let mut open = self.open.lock().unwrap();
        if let Some(count) = open.get_mut(&self.user) {
            *count -= 1;
            if *count == 0 {
                open.remove(&self.user);
            }
        }
    }
}

/// The reader's answer, holding the person's place until it is sent.
struct Answer {
    body: Body,
    _place: Place,
}

impl HttpBody for Answer {
    type Data = <Body as HttpBody>::Data;
    type Error = <Body as HttpBody>::Error;

    fn poll_frame(
        mut self: std::pin::Pin<&mut Self>,
        cx: &mut std::task::Context<'_>,
    ) -> std::task::Poll<Option<Result<http_body::Frame<Self::Data>, Self::Error>>> {
        std::pin::Pin::new(&mut self.body).poll_frame(cx)
    }
}

async fn check(State(app): State<Arc<App>>, request: Request) -> Result<Response, Failure> {
    let maestro = app.maestro()?;
    let user = app.signed_in(request.headers())?;
    let place = maestro.place(&user)?;
    let kind = request.headers().get(header::CONTENT_TYPE).cloned();
    let mut ask =
        maestro
            .http
            .post(format!("{}/check", maestro.url))
            .body(reqwest::Body::wrap_stream(
                request.into_body().into_data_stream(),
            ));
    if let Some(kind) = kind {
        ask = ask.header(header::CONTENT_TYPE, kind);
    }
    let got = ask
        .traced()
        .send()
        .await
        .map_err(|_| fail(StatusCode::BAD_GATEWAY, "reader_unreachable"))?;
    let status = got.status();
    let kind = got.headers().get(header::CONTENT_TYPE).cloned();
    let mut response = Response::new(Body::new(Answer {
        body: Body::from_stream(got.bytes_stream()),
        _place: place,
    }));
    *response.status_mut() = status;
    let headers = response.headers_mut();
    if let Some(kind) = kind {
        headers.insert(header::CONTENT_TYPE, kind);
    }
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    // nginx passes each line on as it comes
    headers.insert(
        HeaderName::from_static("x-accel-buffering"),
        HeaderValue::from_static("no"),
    );
    Ok(response)
}

pub fn routes() -> Router<Arc<App>> {
    Router::new()
        .route("/v1/maestro/check", post(check))
        .route(
            "/v1/maestro/readings/{id}",
            put(readings::put)
                .get(readings::follow)
                .delete(readings::delete),
        )
        .layer(axum::extract::DefaultBodyLimit::disable())
        .layer(RequestBodyLimitLayer::new(MAX_BYTES))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn a_person_has_a_few_places_and_gets_them_back() {
        let dir = std::env::temp_dir().join(format!("places-{}", std::process::id()));
        let (dir, key) = (dir.to_str().unwrap(), "0".repeat(64));
        let maestro = Maestro::open("http://maestro.test", dir, &key, 1).await;
        let mut places: Vec<_> = (0..MAX_OPEN).map(|_| maestro.enter("ada")).collect();
        assert!(places.iter().all(Option::is_some));
        assert!(maestro.enter("ada").is_none());
        assert!(maestro.enter("bo").is_some());
        places.pop();
        assert!(maestro.enter("ada").is_some());
        places.clear();
        assert!(maestro.open.lock().unwrap().is_empty());
    }
}
