// The name of the sound output in use, by which its sound delay is
// remembered: the system's default output, which the webview plays on.

/// `None` where the system doesn't say.
#[tauri::command(async)]
pub fn sound_output() -> Option<String> {
    output()
}

#[cfg(any(windows, target_os = "macos"))]
fn output() -> Option<String> {
    use cpal::traits::{DeviceTrait, HostTrait};
    cpal::default_host().default_output_device()?.name().ok()
}

/// PulseAudio's own tool, which PipeWire answers too; ALSA below them only
/// knows "default".
#[cfg(target_os = "linux")]
fn output() -> Option<String> {
    let pactl = |args: &[&str]| {
        let answer = std::process::Command::new("pactl")
            .args(args)
            .env("LC_ALL", "C")
            .output()
            .ok()?;
        String::from_utf8(answer.stdout).ok()
    };
    description(
        &pactl(&["list", "sinks"])?,
        pactl(&["get-default-sink"])?.trim(),
    )
}

/// A sink's description in what `pactl list sinks` prints.
#[cfg(target_os = "linux")]
fn description(sinks: &str, name: &str) -> Option<String> {
    let mut lines = sinks.lines().map(str::trim);
    lines.find(|line| line.strip_prefix("Name: ") == Some(name))?;
    lines
        .find_map(|line| line.strip_prefix("Description: "))
        .map(str::to_owned)
}

#[cfg(all(test, target_os = "linux"))]
mod tests {
    use super::description;

    #[test]
    fn names_the_sink_in_use() {
        let sinks = "Sink #1\n\tState: SUSPENDED\n\tName: alsa_output.pci\n\tDescription: Built-in Audio\n\nSink #2\n\tState: RUNNING\n\tName: bluez_output.38_18\n\tDescription: WH-1000XM4\n\tDriver: PipeWire\n";
        assert_eq!(
            description(sinks, "bluez_output.38_18").as_deref(),
            Some("WH-1000XM4")
        );
        assert_eq!(description(sinks, ""), None);
    }
}
