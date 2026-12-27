import type { MidiInput, MidiNoteEvent } from '@piano-staff/core'

/** The parts of Tauri's JavaScript API the adapters use; the desktop app
 * exposes them as `window.__TAURI__` (`withGlobalTauri` in tauri.conf.json). */
export interface TauriBridge {
  core: {
    invoke<T>(
      command: string,
      args?: Record<string, unknown> | Uint8Array,
      options?: { headers: Record<string, string> },
    ): Promise<T>
  }
  event: {
    listen<T>(
      event: string,
      handler: (event: { payload: T }) => void,
    ): Promise<() => void>
  }
  /** tauri-plugin-http; only the desktop app has it, not a test's stand-in */
  http?: { fetch: typeof fetch }
}

/** A message from the Rust MIDI bridge (`src-tauri/src/midi.rs`). */
type BridgeMessage =
  | { type: 'on' | 'off'; pitch: number; velocity: number; time: number }
  | { type: 'sustain'; value: number; time: number }

const globalBridge = () =>
  (globalThis as { __TAURI__?: TauriBridge }).__TAURI__

/** MIDI keyboards through the desktop app's Rust bridge, which opens every
 * input port the OS sees and sends `midi-message` and `midi-devices`
 * events. */
export function tauriMidiInput(
  bridge: TauriBridge | undefined = globalBridge(),
): MidiInput {
  let listener: ((event: MidiNoteEvent) => void) | undefined
  let devicesChanged: (() => void) | undefined
  let names: string[] = []
  let subscribed: Promise<unknown> | undefined

  // subscribes once; later starts only swap the callbacks
  const subscribe = (tauri: TauriBridge) =>
    Promise.all([
      tauri.event.listen<BridgeMessage>('midi-message', ({ payload }) => {
        // the port carries keys only, so the sustain pedal is not passed on
        if (payload.type === 'sustain') return
        listener?.({
          type: payload.type,
          pitch: payload.pitch,
          velocity: payload.type === 'on' ? payload.velocity : 0,
        })
      }),
      tauri.event.listen<string[]>('midi-devices', ({ payload }) => {
        names = payload
        devicesChanged?.()
      }),
    ])

  return {
    supported: bridge !== undefined,
    async start(onNote, onDevices) {
      listener = onNote
      devicesChanged = onDevices
      if (!bridge) return
      subscribed ??= subscribe(bridge)
      await subscribed
      names = await bridge.core.invoke<string[]>('midi_devices')
    },
    stop() {
      listener = undefined
      devicesChanged = undefined
    },
    devices: () => names,
  }
}
