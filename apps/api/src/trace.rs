//! The trace a request belongs to (W3C traceparent): sent on to Kratos and
//! Maestro and written in the log, so one id finds a request everywhere.
use std::fmt::Display;

use axum::http::HeaderMap;

const HEADER: &str = "traceparent";

tokio::task_local! {
    /// the header of the request at hand; empty when it had none
    static PARENT: String;
}

/// The request's own header. Anyone can send it, so only a well-formed one is
/// sent on or logged.
pub fn sent(headers: &HeaderMap) -> String {
    let sent = headers.get(HEADER).and_then(|it| it.to_str().ok());
    let formed = |it: &&str| {
        let parts: Vec<_> = it.split('-').collect();
        parts.iter().map(|part| part.len()).eq([2, 32, 16, 2])
            && parts.concat().bytes().all(|b| b.is_ascii_hexdigit())
    };
    sent.filter(formed).unwrap_or_default().to_owned()
}

/// Runs `work` as part of the trace; what it spawns isn't, unless told.
pub async fn within<F: Future>(parent: String, work: F) -> F::Output {
    PARENT.scope(parent, work).await
}

/// The trace at hand, for work that goes on after the request.
pub fn current() -> String {
    PARENT.try_with(String::clone).unwrap_or_default()
}

/// Logs what went wrong, with the trace's id.
pub fn log(what: impl Display) {
    eprintln!("{}", line(what));
}

pub fn line(what: impl Display) -> String {
    format!("trace={} {what}", current().get(3..35).unwrap_or("-"))
}

pub trait Traced {
    /// Sends the trace at hand along.
    fn traced(self) -> Self;
}

impl Traced for reqwest::RequestBuilder {
    fn traced(self) -> Self {
        match current() {
            none if none.is_empty() => self,
            parent => self.header(HEADER, parent),
        }
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;

    pub const PARENT: &str = "00-8dc0686e91cba1feba1b5b3fd71806b2-00f067aa0ba902b7-01";

    #[tokio::test]
    async fn only_a_real_trace_is_taken_on() {
        let read = |value: &str| {
            let mut headers = HeaderMap::new();
            headers.insert(HEADER, value.parse().unwrap());
            sent(&headers)
        };
        assert_eq!(read(PARENT), PARENT);
        for wrong in [
            "",
            "00-short-1-01",
            &PARENT.replace('c', " "),
            &format!("{PARENT}-1"),
        ] {
            assert_eq!(read(wrong), "", "{wrong}");
        }
        assert_eq!(sent(&HeaderMap::new()), "");
        let found = within(PARENT.into(), async { line("broken") }).await;
        assert_eq!(found, "trace=8dc0686e91cba1feba1b5b3fd71806b2 broken");
        assert_eq!(line("broken"), "trace=- broken");
    }
}
