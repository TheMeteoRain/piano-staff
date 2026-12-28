// The app updates itself. When it starts it looks for a newer release and
// keeps it on disk; the update goes in when the app closes, or at once when
// the learner restarts. Only released builds do this: the updater's settings
// are in tauri.release.conf.json, and lib.rs starts this only with them. On
// Linux only the AppImage can replace itself.
use std::fs::{self, File};
use std::path::PathBuf;
use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_updater::{Update, UpdaterExt};

/// What the webview shows (packages/core/src/ports/app-updates.ts).
#[derive(Clone, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum UpdateState {
    Checking,
    Current,
    Getting { version: String },
    Ready { version: String },
    Failed { version: Option<String> },
}

#[derive(Default)]
pub struct Updates {
    state: Mutex<Option<UpdateState>>,
    ready: Mutex<Option<(Update, PathBuf)>>,
    /// held shared by every running copy of the app
    running: Mutex<Option<File>>,
}

type Failure = Box<dyn std::error::Error + Send + Sync>;

fn set(app: &AppHandle, state: UpdateState) {
    *app.state::<Updates>().state.lock().unwrap() = Some(state.clone());
    let _ = app.emit("update-state", state);
}

/// Marks this copy as running; true when no other one is.
fn only_copy(app: &AppHandle) -> Result<bool, Failure> {
    let folder = app.path().app_local_data_dir()?;
    fs::create_dir_all(&folder)?;
    let file = File::create(folder.join("running"))?;
    let alone = file.try_lock().is_ok();
    if alone {
        file.unlock()?;
    }
    file.lock_shared()?;
    *app.state::<Updates>().running.lock().unwrap() = Some(file);
    Ok(alone)
}

/// Looks for an update and gets it, in the background.
pub fn start(app: &AppHandle) {
    if cfg!(target_os = "linux") && std::env::var_os("APPIMAGE").is_none() {
        return;
    }
    // a second copy leaves updating to the first
    match only_copy(app) {
        Ok(true) => {}
        Ok(false) => return,
        Err(error) => return log::warn!("could not start updating: {error}"),
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        set(&app, UpdateState::Checking);
        let mut version = None;
        if let Err(error) = get(&app, &mut version).await {
            log::warn!("could not update: {error}");
            set(&app, UpdateState::Failed { version });
        }
    });
}

async fn get(app: &AppHandle, version: &mut Option<String>) -> Result<(), Failure> {
    let folder = app.path().app_cache_dir()?.join("update");
    // what an earlier update left
    let _ = fs::remove_dir_all(&folder);
    let Some(update) = app.updater()?.check().await? else {
        set(app, UpdateState::Current);
        return Ok(());
    };
    let new = update.version.clone();
    *version = Some(new.clone());
    set(
        app,
        UpdateState::Getting {
            version: new.clone(),
        },
    );
    let bytes = update.download(|_, _| {}, || {}).await?;
    fs::create_dir_all(&folder)?;
    let path = folder.join("package");
    fs::write(&path, bytes)?;
    *app.state::<Updates>().ready.lock().unwrap() = Some((update, path));
    set(app, UpdateState::Ready { version: new });
    Ok(())
}

/// Puts the update in; on Windows its installer ends the app. The updater
/// checks the signature again before it touches the installed app.
fn install((update, path): (Update, PathBuf), restart: bool) -> Result<(), Failure> {
    let bytes = fs::read(&path)?;
    update.restart_after_install(restart).install(bytes)?;
    let _ = fs::remove_file(path);
    Ok(())
}

/// The app is closing: the update goes in unless another copy still runs,
/// which the Windows installer would close.
pub fn on_exit(app: &AppHandle) {
    let updates = app.state::<Updates>();
    let Some(ready) = updates.ready.lock().unwrap().take() else {
        return;
    };
    let alone = updates
        .running
        .lock()
        .unwrap()
        .as_ref()
        .is_some_and(|file| {
            // Windows doesn't turn a held lock into another kind
            file.unlock().is_ok() && file.try_lock().is_ok()
        });
    if alone && let Err(error) = install(ready, false) {
        log::warn!("could not install the update: {error}");
    }
}

/// None when this copy doesn't update itself.
#[tauri::command]
pub fn update_state(updates: State<Updates>) -> Option<UpdateState> {
    updates.state.lock().unwrap().clone()
}

#[tauri::command]
pub fn restart_to_update(app: AppHandle) {
    let Some(ready) = app.state::<Updates>().ready.lock().unwrap().take() else {
        return;
    };
    let version = ready.0.version.clone();
    match install(ready, true) {
        Ok(()) => app.restart(),
        Err(error) => {
            log::warn!("could not install the update: {error}");
            set(
                &app,
                UpdateState::Failed {
                    version: Some(version),
                },
            );
        }
    }
}
