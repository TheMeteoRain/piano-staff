// The score the app was opened with ("Open with", a double click on a .mxl or
// .musicxml file), handed to the webview once, when it asks. Windows and Linux
// pass its path as an argument, macOS sends an event.
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::Serialize;
use tauri::State;

pub struct Opened(pub Mutex<Option<PathBuf>>);

#[derive(Serialize)]
pub struct OpenedFile {
    name: String,
    bytes: Vec<u8>,
}

fn is_score(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| ["mxl", "musicxml"].contains(&e.to_lowercase().as_str()))
}

/// The first score named in the arguments.
// shortcut: a second file opened while the app runs opens a second window of
// it on Windows and Linux; add the single-instance plugin if that bothers
pub fn from_args(args: impl Iterator<Item = PathBuf>) -> Opened {
    Opened(Mutex::new(args.skip(1).find(|path| is_score(path))))
}

#[tauri::command]
pub fn opened_file(opened: State<Opened>) -> Option<OpenedFile> {
    let path = opened.0.lock().unwrap().take()?;
    let name = path.file_name()?.to_string_lossy().into_owned();
    match std::fs::read(&path) {
        Ok(bytes) => Some(OpenedFile { name, bytes }),
        Err(error) => {
            log::warn!("could not read {name}: {error}");
            None
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn takes_the_first_score_after_the_program() {
        let of = |args: &[&str]| {
            let opened = from_args(args.iter().map(PathBuf::from));
            opened.0.into_inner().unwrap()
        };
        assert_eq!(of(&["app.mxl"]), None);
        assert_eq!(of(&["app", "--flag", "/a/b.txt"]), None);
        assert_eq!(
            of(&["app", "/a/My score.MXL"]),
            Some("/a/My score.MXL".into())
        );
    }
}
