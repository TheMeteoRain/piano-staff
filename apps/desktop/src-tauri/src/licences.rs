// The system libraries an AppImage carries, for the open-source licences page:
// the list scripts/appimage-licences.ts put into it.
use std::path::Path;

use serde_json::Value;

/// Read from the AppImage at `app_dir`. Other programs' AppImages pass their
/// APPDIR on to what they start, so the program must be inside it.
fn carried(app_dir: &Path, program: &Path) -> Option<Value> {
    if !program.starts_with(app_dir) {
        return None;
    }
    let list = std::fs::read(app_dir.join("usr/share/musical-sight/licences.json")).ok()?;
    serde_json::from_slice(&list).ok()
}

/// None when the app isn't an AppImage.
#[tauri::command]
pub fn system_parts() -> Option<Value> {
    let app_dir = std::env::var_os("APPDIR")?;
    carried(
        &Path::new(&app_dir).canonicalize().ok()?,
        &std::env::current_exe().ok()?,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_only_its_own_appimage() {
        let dir =
            std::env::temp_dir().join(format!("musical-sight-licences-{}", std::process::id()));
        std::fs::create_dir_all(dir.join("usr/share/musical-sight")).unwrap();
        std::fs::write(
            dir.join("usr/share/musical-sight/licences.json"),
            r#"[{"name":"cairo"}]"#,
        )
        .unwrap();
        let inside = carried(&dir, &dir.join("usr/bin/app"));
        let outside = carried(&dir, Path::new("/usr/bin/app"));
        std::fs::remove_dir_all(&dir).unwrap();
        assert_eq!(inside.unwrap()[0]["name"], "cairo");
        assert_eq!(outside, None);
    }
}
