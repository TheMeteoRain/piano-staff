mod account;
mod licences;
mod midi;
mod opened;
mod saving;
mod sound;
mod updates;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // every connection's encryption, the updater's too: with a post-quantum key exchange
    let _ = rustls::crypto::aws_lc_rs::default_provider().install_default();
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        // links to other sites open in the person's browser
        .plugin(tauri_plugin_opener::init())
        // reports to Grafana; capabilities/default.json has the one address
        .plugin(tauri_plugin_http::init())
        .manage(account::Account::default())
        .manage(midi::Devices::default())
        .manage(saving::Savings::default())
        .manage(updates::Updates::default())
        .manage(opened::from_args(std::env::args_os().map(Into::into)))
        .invoke_handler(tauri::generate_handler![
            account::account_request,
            account::account_leave,
            licences::system_parts,
            midi::midi_devices,
            opened::opened_file,
            saving::choose_place,
            saving::start_saving,
            saving::save_part,
            saving::finish_saving,
            saving::stop_saving,
            sound::sound_output,
            updates::update_state,
            updates::restart_to_update,
        ])
        .setup(|app| {
            midi::watch(app.handle().clone());
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            if app.config().plugins.0.contains_key("updater") {
                app.handle()
                    .plugin(tauri_plugin_updater::Builder::new().build())?;
                updates::start(app.handle());
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                updates::on_exit(app);
            }
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Opened { urls } = event {
                use tauri::{Emitter, Manager};
                let path = urls.iter().find_map(|url| url.to_file_path().ok());
                *app.state::<opened::Opened>().0.lock().unwrap() = path;
                let _ = app.emit("opened-file", ());
            }
        });
}
