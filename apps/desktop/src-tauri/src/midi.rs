// MIDI bridge: opens every MIDI input port through midir (ALSA on Linux,
// CoreMIDI on macOS, WinMM on Windows) and forwards key and sustain-pedal
// messages to the webview as `midi-message` events. Ports are listed again
// every second, so keyboards that connect or go away are opened or dropped,
// and each change is sent as a `midi-devices` event with the port names.
use std::collections::HashMap;
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use midir::{Ignore, MidiInput, MidiInputConnection};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

const CLIENT: &str = "Musical Sight";

/// One message from a keyboard, as the webview receives it.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum MidiMessage {
    On {
        pitch: u8,
        velocity: u8,
        time: u64,
    },
    Off {
        pitch: u8,
        velocity: u8,
        time: u64,
    },
    /// Controller 64; `value` 64 and above is pedal down.
    Sustain {
        value: u8,
        time: u64,
    },
}

/// Reads a raw MIDI message; `time` is midir's timestamp in microseconds.
/// Anything other than note on, note off and sustain is dropped.
pub fn parse(bytes: &[u8], time: u64) -> Option<MidiMessage> {
    let [status, data1, data2, ..] = *bytes else {
        return None;
    };
    match status & 0xf0 {
        0x90 if data2 > 0 => Some(MidiMessage::On {
            pitch: data1,
            velocity: data2,
            time,
        }),
        // note on at velocity 0 is how many keyboards send note off
        0x80 | 0x90 => Some(MidiMessage::Off {
            pitch: data1,
            velocity: data2,
            time,
        }),
        0xb0 if data1 == 64 => Some(MidiMessage::Sustain { value: data2, time }),
        _ => None,
    }
}

/// Names of the open input ports, for the `midi_devices` command.
#[derive(Default)]
pub struct Devices(Arc<Mutex<Vec<String>>>);

#[tauri::command]
pub fn midi_devices(devices: tauri::State<'_, Devices>) -> Vec<String> {
    devices.0.lock().unwrap().clone()
}

fn open(app: &AppHandle, name: &str) -> Option<MidiInputConnection<()>> {
    let mut input = MidiInput::new(CLIENT).ok()?;
    input.ignore(Ignore::All);
    let port = input
        .ports()
        .into_iter()
        .find(|port| input.port_name(port).ok().as_deref() == Some(name))?;
    let app = app.clone();
    input
        .connect(
            &port,
            CLIENT,
            move |time, bytes, _| {
                if let Some(message) = parse(bytes, time) {
                    let _ = app.emit("midi-message", message);
                }
            },
            (),
        )
        .ok()
}

/// Starts the thread that keeps every input port open.
pub fn watch(app: AppHandle) {
    let devices = Arc::clone(&app.state::<Devices>().0);
    thread::spawn(move || {
        let mut open_ports: HashMap<String, MidiInputConnection<()>> = HashMap::new();
        // one client lists the ports; None until the platform's MIDI is reachable
        let mut lister: Option<MidiInput> = None;
        loop {
            // without the ALSA sequencer (WSL) each try would print an error
            let reachable = !cfg!(target_os = "linux") || Path::new("/dev/snd/seq").exists();
            if lister.is_none() && reachable {
                lister = MidiInput::new(CLIENT).ok();
            }
            let names: Vec<String> = lister.as_ref().map_or_else(Vec::new, |input| {
                input
                    .ports()
                    .iter()
                    .filter_map(|port| input.port_name(port).ok())
                    .collect()
            });
            let before = open_ports.len();
            open_ports.retain(|name, _| names.contains(name));
            let mut changed = open_ports.len() != before;
            for name in &names {
                if !open_ports.contains_key(name)
                    && let Some(connection) = open(&app, name)
                {
                    open_ports.insert(name.clone(), connection);
                    changed = true;
                }
            }
            if changed {
                let mut list: Vec<String> = open_ports.keys().cloned().collect();
                list.sort();
                *devices.lock().unwrap() = list.clone();
                let _ = app.emit("midi-devices", list);
            }
            thread::sleep(Duration::from_secs(1));
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_note_on_on_any_channel() {
        assert_eq!(
            parse(&[0x93, 60, 100], 7),
            Some(MidiMessage::On {
                pitch: 60,
                velocity: 100,
                time: 7
            })
        );
    }

    #[test]
    fn reads_note_off_and_note_on_at_velocity_zero_as_off() {
        assert_eq!(
            parse(&[0x80, 60, 40], 1),
            Some(MidiMessage::Off {
                pitch: 60,
                velocity: 40,
                time: 1
            })
        );
        assert_eq!(
            parse(&[0x90, 60, 0], 2),
            Some(MidiMessage::Off {
                pitch: 60,
                velocity: 0,
                time: 2
            })
        );
    }

    #[test]
    fn reads_the_sustain_pedal() {
        assert_eq!(
            parse(&[0xb0, 64, 127], 3),
            Some(MidiMessage::Sustain {
                value: 127,
                time: 3
            })
        );
        assert_eq!(
            parse(&[0xb0, 64, 0], 4),
            Some(MidiMessage::Sustain { value: 0, time: 4 })
        );
    }

    #[test]
    fn drops_other_messages() {
        assert_eq!(parse(&[0xb0, 1, 90], 0), None); // modulation wheel
        assert_eq!(parse(&[0xe0, 0, 64], 0), None); // pitch bend
        assert_eq!(parse(&[0xf8], 0), None); // clock
        assert_eq!(parse(&[], 0), None);
    }

    #[test]
    fn sends_the_shape_the_webview_reads() {
        let json = serde_json::to_value(MidiMessage::On {
            pitch: 60,
            velocity: 90,
            time: 5,
        })
        .unwrap();
        assert_eq!(
            json,
            serde_json::json!({ "type": "on", "pitch": 60, "velocity": 90, "time": 5 })
        );
        let json = serde_json::to_value(MidiMessage::Sustain {
            value: 127,
            time: 5,
        })
        .unwrap();
        assert_eq!(
            json,
            serde_json::json!({ "type": "sustain", "value": 127, "time": 5 })
        );
    }
}
