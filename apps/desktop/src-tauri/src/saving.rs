//! Saves files the app made, part by part, into the Downloads folder or where
//! the learner chose in the system's save dialog. A
//! WebView's own download does nothing on macOS and never tells the page
//! whether the file was written; these commands do.
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicU32, Ordering};

use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;

struct Saving {
    file: File,
    /** where it is written until it is whole */
    partial: PathBuf,
    folder: PathBuf,
    name: String,
    /** the learner chose this name, and agreed to replace a file that has it */
    chosen: bool,
}

#[derive(serde::Serialize)]
pub struct Place {
    id: u32,
    name: String,
}

#[derive(Default)]
pub struct Savings {
    open: Mutex<HashMap<u32, Saving>>,
    /** the places chosen; the page only ever names them by number */
    places: Mutex<HashMap<u32, PathBuf>>,
    last: AtomicU32,
}

fn plain(error: impl std::fmt::Display) -> String {
    error.to_string()
}

/// The name without the folders a path in it would lead to.
fn file_name(name: &str) -> Option<String> {
    let last = name.rsplit(['/', '\\']).next()?;
    (!matches!(last, "" | "." | "..")).then(|| last.to_string())
}

/// `name` in `folder`, or "name (1).ext" when it is taken.
fn free_path(folder: &Path, name: &str) -> PathBuf {
    let mut path = folder.join(name);
    let (stem, ext) = match name.rsplit_once('.') {
        Some((stem, ext)) if !stem.is_empty() => (stem, format!(".{ext}")),
        _ => (name, String::new()),
    };
    let mut n = 1;
    while path.exists() {
        path = folder.join(format!("{stem} ({n}){ext}"));
        n += 1;
    }
    path
}

/// Asks where to save a file; None when the learner cancels.
#[tauri::command(async)]
pub fn choose_place(
    app: AppHandle,
    savings: State<'_, Savings>,
    name: String,
) -> Result<Option<Place>, String> {
    let name = file_name(&name).ok_or("No file name")?;
    // the end-to-end tests name the folder: nobody could answer the dialog there
    let answered = std::env::var_os("MUSICAL_SIGHT_SAVE_IN");
    let path = match answered {
        Some(folder) => Some(free_path(Path::new(&folder), &name)),
        None => ask_place(&app, &name)?,
    };
    let Some(path) = path else { return Ok(None) };
    let name = path
        .file_name()
        .ok_or("No file name")?
        .to_string_lossy()
        .into_owned();
    let id = savings.last.fetch_add(1, Ordering::Relaxed);
    savings.places.lock().map_err(plain)?.insert(id, path);
    Ok(Some(Place { id, name }))
}

fn ask_place(app: &AppHandle, name: &str) -> Result<Option<PathBuf>, String> {
    let mut dialog = app.dialog().file().set_file_name(name);
    if let Ok(folder) = app.path().download_dir() {
        dialog = dialog.set_directory(folder);
    }
    if let Some(window) = app.get_webview_window("main") {
        dialog = dialog.set_parent(&window);
    }
    let path = dialog.blocking_save_file();
    path.map(|path| path.into_path().map_err(plain)).transpose()
}

/// Starts saving a file; the parts that follow name it by the number.
#[tauri::command(async)]
pub fn start_saving(
    app: AppHandle,
    savings: State<'_, Savings>,
    name: String,
    place: Option<u32>,
) -> Result<u32, String> {
    let chosen = match place {
        Some(id) => Some(
            savings
                .places
                .lock()
                .map_err(plain)?
                .remove(&id)
                .ok_or("No such place")?,
        ),
        None => None,
    };
    let folder = match chosen.as_deref().and_then(Path::parent) {
        Some(folder) => folder.to_path_buf(),
        None => app
            .path()
            .download_dir()
            .or_else(|_| app.path().home_dir())
            .map_err(plain)?,
    };
    fs::create_dir_all(&folder).map_err(plain)?;
    let name = file_name(&name).ok_or("No file name")?;
    let partial = free_path(&folder, &format!("{name}.part"));
    let file = File::create_new(&partial).map_err(plain)?;
    let id = savings.last.fetch_add(1, Ordering::Relaxed);
    let saving = Saving {
        file,
        partial,
        folder,
        name,
        chosen: chosen.is_some(),
    };
    savings.open.lock().map_err(plain)?.insert(id, saving);
    Ok(id)
}

/// Writes the request's bytes after what was written before.
#[tauri::command(async)]
pub fn save_part(savings: State<'_, Savings>, request: Request<'_>) -> Result<(), String> {
    let id = request
        .headers()
        .get("saving")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse::<u32>().ok())
        .ok_or("No file to save to")?;
    // the bytes come as a list of numbers where the WebView can't send them raw
    let listed: Vec<u8>;
    let bytes: &[u8] = match request.body() {
        InvokeBody::Raw(bytes) => bytes,
        InvokeBody::Json(value) => {
            listed = serde_json::from_value(value.clone()).map_err(plain)?;
            &listed
        }
    };
    let mut open = savings.open.lock().map_err(plain)?;
    let saving = open.get_mut(&id).ok_or("No file to save to")?;
    saving.file.write_all(bytes).map_err(plain)
}

/// Gives the file its name once it is on the disk; returns where it is.
#[tauri::command(async)]
pub fn finish_saving(savings: State<'_, Savings>, id: u32) -> Result<String, String> {
    let saving = savings
        .open
        .lock()
        .map_err(plain)?
        .remove(&id)
        .ok_or("No file to save to")?;
    saving.file.sync_all().map_err(plain)?;
    // Windows renames no open file
    drop(saving.file);
    let path = if saving.chosen {
        saving.folder.join(&saving.name)
    } else {
        free_path(&saving.folder, &saving.name)
    };
    fs::rename(&saving.partial, &path).map_err(plain)?;
    Ok(path.to_string_lossy().into_owned())
}

/// Drops a file that couldn't be finished.
#[tauri::command(async)]
pub fn stop_saving(savings: State<'_, Savings>, id: u32) -> Result<(), String> {
    if let Some(saving) = savings.open.lock().map_err(plain)?.remove(&id) {
        drop(saving.file);
        fs::remove_file(&saving.partial).map_err(plain)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_to_the_folder() {
        assert_eq!(file_name("a b.zip").as_deref(), Some("a b.zip"));
        assert_eq!(file_name("../../.bashrc").as_deref(), Some(".bashrc"));
        assert_eq!(file_name("C:\\x\\y.pdf").as_deref(), Some("y.pdf"));
        assert_eq!(file_name("x/.."), None);
    }

    #[test]
    fn never_takes_a_used_name() {
        let folder = std::env::temp_dir().join(format!("saving-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        assert_eq!(free_path(&folder, "a.zip"), folder.join("a.zip"));
        File::create(folder.join("a.zip")).unwrap();
        File::create(folder.join("a (1).zip")).unwrap();
        assert_eq!(free_path(&folder, "a.zip"), folder.join("a (2).zip"));
        fs::remove_dir_all(&folder).unwrap();
    }
}
