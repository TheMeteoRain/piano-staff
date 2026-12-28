//! How much of the server's memory one person can take: a synced record or a
//! score file is held whole while it passes through.
use std::{
    collections::HashMap,
    pin::Pin,
    sync::{Arc, Mutex},
    task::{Context, Poll},
};

use axum::{
    body::{Body, HttpBody},
    extract::{Request, State},
    middleware::Next,
    response::Response,
};
use http_body::Frame;
use tokio::sync::{OwnedSemaphorePermit, Semaphore};

use crate::{App, Failure};

/// Requests of one person worked on at the same time; more wait. The app asks
/// one thing at a time on each device.
const AT_ONCE: usize = 2;

#[derive(Default)]
pub struct Turns(Mutex<HashMap<String, Arc<Semaphore>>>);

impl Turns {
    async fn take(&self, user: &str) -> OwnedSemaphorePermit {
        let theirs = {
            let mut all = self.0.lock().unwrap();
            // a turn taken or waited for holds its semaphore
            all.retain(|_, turns| Arc::strong_count(turns) > 1);
            let new = || Arc::new(Semaphore::new(AT_ONCE));
            all.entry(user.to_owned()).or_insert_with(new).clone()
        };
        theirs.acquire_owned().await.expect("never closed")
    }
}

/// Lets only signed-in people through, in turn, before anything they send is
/// read.
pub async fn in_turn(
    State(app): State<Arc<App>>,
    request: Request,
    next: Next,
) -> Result<Response, Failure> {
    let user = app.signed_in(request.headers())?;
    let turn = app.turns.take(&user).await;
    let answer = next.run(request).await;
    Ok(answer.map(|body| Body::new(Held { body, _until: turn })))
}

/// An answer that holds something until it is sent.
pub struct Held<T> {
    pub body: Body,
    pub _until: T,
}

impl<T: Unpin> HttpBody for Held<T> {
    type Data = <Body as HttpBody>::Data;
    type Error = <Body as HttpBody>::Error;

    fn poll_frame(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
    ) -> Poll<Option<Result<Frame<Self::Data>, Self::Error>>> {
        Pin::new(&mut self.body).poll_frame(cx)
    }

    fn is_end_stream(&self) -> bool {
        self.body.is_end_stream()
    }

    fn size_hint(&self) -> http_body::SizeHint {
        self.body.size_hint()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    #[tokio::test]
    async fn a_person_waits_for_their_own_turn_only() {
        let turns = Turns::default();
        let soon = |user| tokio::time::timeout(Duration::from_millis(50), turns.take(user));
        let (first, _second) = (soon("ada").await.unwrap(), soon("ada").await.unwrap());
        assert!(soon("ada").await.is_err());
        assert!(soon("bo").await.is_ok());
        drop(first);
        assert!(soon("ada").await.is_ok());
        drop(_second);
        drop(turns.take("bo").await);
        assert!(turns.0.lock().unwrap().len() <= 1);
    }
}
