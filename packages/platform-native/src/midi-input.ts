/// <reference types="@nativescript/types-android" />
import { Utils } from '@nativescript/core'
import type { MidiInput, MidiNoteEvent } from '@piano-staff/core'

type Reader = (bytes: ArrayLike<number>) => void

/** The MIDI keyboards the system offers. */
export interface MidiKeyboards {
  /** False where the system has no MIDI. */
  readonly supported: boolean
  /** Connects to every keyboard there is and to those that come later. Each
   * gets a reader of its own for the bytes it sends; `onChange` tells that
   * one came or went. */
  open(reader: () => Reader, onChange: () => void): void
  /** Names of the keyboards there are now. */
  names(): string[]
}

/** Reads one keyboard's MIDI byte stream as keys pressed and released.
 * A chunk can hold several messages or part of one, a run of notes can
 * leave out the repeated status byte, and clock bytes can come anywhere. */
export function noteReader(onNote: (event: MidiNoteEvent) => void): Reader {
  let status = 0
  let pitch: number | undefined
  return (bytes) => {
    for (let i = 0; i < bytes.length; i++) {
      // Java's bytes are signed
      const byte = bytes[i]! & 0xff
      if (byte >= 0xf8) continue
      if (byte >= 0x80) {
        status = byte
        pitch = undefined
        continue
      }
      const kind = status & 0xf0
      // the port carries keys only: pedals and other controls are left out
      if (kind !== 0x80 && kind !== 0x90) continue
      if (pitch === undefined) {
        pitch = byte
        continue
      }
      onNote(
        kind === 0x90 && byte > 0
          ? { type: 'on', pitch, velocity: byte }
          : { type: 'off', pitch, velocity: 0 },
      )
      pitch = undefined
    }
  }
}

/** MIDI keyboards on the phone: USB, Bluetooth and other apps' virtual ones,
 * through Android's MIDI service. */
export function nativeMidiInput(
  keyboards: MidiKeyboards = androidKeyboards(),
): MidiInput {
  let listener: ((event: MidiNoteEvent) => void) | undefined
  let devicesChanged: (() => void) | undefined
  let opened = false
  return {
    supported: keyboards.supported,
    async start(onNote, onDevices) {
      listener = onNote
      devicesChanged = onDevices
      if (opened || !keyboards.supported) return
      opened = true
      // the keyboards stay connected; later starts only swap the callbacks
      keyboards.open(
        () => noteReader((event) => listener?.(event)),
        () => devicesChanged?.(),
      )
    },
    stop() {
      listener = undefined
      devicesChanged = undefined
    },
    devices: () => (opened ? keyboards.names() : []),
  }
}

/** Android's MIDI service (android.media.midi): every keyboard it lists. */
// shortcut: Android only, as the app ships there first; add CoreMIDI behind
// MidiKeyboards for iOS
// shortcut: Android lists a Bluetooth keyboard only once an app has opened it
// (openBluetoothDevice, which needs the BLUETOOTH_CONNECT permission); open
// paired ones here once that can be tried with a real keyboard
function androidKeyboards(): MidiKeyboards {
  const context = __ANDROID__
    ? Utils.android.getApplicationContext()
    : undefined
  const supported = !!context
    ?.getPackageManager()
    .hasSystemFeature('android.software.midi')
  // by the device's id: its name, and what must stay referenced while it is
  // open
  const known = new Map<number, { name: string; open?: unknown[] }>()

  return {
    supported,
    names: () => [...known.values()].map((k) => k.name),
    open(reader, onChange) {
      const midi = android.media.midi
      const manager = context!.getSystemService(
        android.content.Context.MIDI_SERVICE,
      ) as android.media.midi.MidiManager
      const handler = new android.os.Handler(android.os.Looper.getMainLooper())
      // the keys come on a thread of the system's; the runtime hands each
      // call over to the app's own
      const Receiver = (
        midi.MidiReceiver as unknown as {
          extend(methods: object): new () => android.media.midi.MidiReceiver
        }
      ).extend({
        onSend(bytes: number[], offset: number, count: number) {
          const read = (this as unknown as { read: Reader }).read
          read(Array.from({ length: count }, (_, i) => bytes[offset + i]!))
        },
      })

      function add(info: android.media.midi.MidiDeviceInfo) {
        const id = info.getId()
        // a device without an output port (a synth) sends no keys
        if (known.has(id) || info.getOutputPortCount() === 0) return
        const properties = info.getProperties()
        const keyboard: { name: string; open?: unknown[] } = {
          name:
            properties.getString('name') ??
            properties.getString('product') ??
            'MIDI keyboard',
        }
        known.set(id, keyboard)
        manager.openDevice(
          info,
          new midi.MidiManager.OnDeviceOpenedListener({
            onDeviceOpened(device: android.media.midi.MidiDevice | null) {
              if (known.get(id) !== keyboard) return void device?.close()
              if (!device) {
                known.delete(id)
                return onChange()
              }
              keyboard.open = [device]
              for (let n = 0; n < info.getOutputPortCount(); n++) {
                const port = device.openOutputPort(n)
                // null when another app holds the port
                if (!port) continue
                const receiver = new Receiver()
                ;(receiver as unknown as { read: Reader }).read = reader()
                port.connect(receiver)
                keyboard.open.push(port, receiver)
              }
            },
          }),
          handler,
        )
      }

      const Changes = (
        midi.MidiManager.DeviceCallback as unknown as {
          extend(
            methods: object,
          ): new () => android.media.midi.MidiManager.DeviceCallback
        }
      ).extend({
        onDeviceAdded(info: android.media.midi.MidiDeviceInfo) {
          add(info)
          onChange()
        },
        onDeviceRemoved(info: android.media.midi.MidiDeviceInfo) {
          const gone = known.get(info.getId())
          known.delete(info.getId())
          ;(gone?.open?.[0] as android.media.midi.MidiDevice)?.close()
          onChange()
        },
      })
      manager.registerDeviceCallback(new Changes(), handler)
      const now = manager.getDevices()
      for (let i = 0; i < now.length; i++) add(now[i]!)
    },
  }
}
