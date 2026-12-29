/// <reference types="@nativescript/types-android" />
import { Utils } from '@nativescript/core'
import type { SoundOutputs } from '@piano-staff/core'

/** the system moves the sound a moment after a device came or went */
const MOVED_MS = 800

interface Output {
  type: number
  name: string
}

// AudioDeviceInfo's types, the ones music goes to before the phone's speaker:
// Bluetooth (headphones, hearing aids, LE), USB, wired, HDMI
const FIRST = [8, 23, 26, 27, 22, 11, 3, 4, 9]
const SPEAKER = 2
const WIRED = [3, 4]

/** The output music plays on, of those connected: Android before 13 doesn't
 * say, but takes them in this order. */
export function musicOutput(outputs: Output[]): Output | undefined {
  for (const type of [...FIRST, SPEAKER]) {
    const found = outputs.find((o) => o.type === type)
    if (found) return found
  }
  return undefined
}

/** What the learner calls it: wired ones carry the phone's own name. */
export const outputName = ({ type, name }: Output) =>
  type === SPEAKER
    ? 'Phone speaker'
    : WIRED.includes(type)
      ? 'Wired headphones'
      : name

/** Android's audio service; names need no permission. */
export function androidSoundOutputs(): SoundOutputs {
  const manager = () =>
    Utils.android
      .getApplicationContext()
      .getSystemService(
        android.content.Context.AUDIO_SERVICE,
      ) as android.media.AudioManager
  const read = (device: android.media.AudioDeviceInfo): Output => ({
    type: device.getType(),
    name: String(device.getProductName()),
  })

  function inUse(): Output | undefined {
    const audio = manager()
    if (android.os.Build.VERSION.SDK_INT >= 33) {
      const music = new android.media.AudioAttributes.Builder()
        .setUsage(android.media.AudioAttributes.USAGE_MEDIA)
        .build()
      // in Android 13, later than the types
      const now = (
        audio as unknown as {
          getAudioDevicesForAttributes(
            attributes: android.media.AudioAttributes,
          ): java.util.List<android.media.AudioDeviceInfo>
        }
      ).getAudioDevicesForAttributes(music)
      if (now.size() > 0) return read(now.get(0))
    }
    const all = audio.getDevices(android.media.AudioManager.GET_DEVICES_OUTPUTS)
    return musicOutput(Array.from({ length: all.length }, (_, i) => read(all[i]!)))
  }

  return {
    async current() {
      const output = inUse()
      return output && outputName(output)
    },
    onChange(run) {
      let timer: ReturnType<typeof setTimeout> | undefined
      const changed = () => {
        clearTimeout(timer)
        timer = setTimeout(run, MOVED_MS)
      }
      const Changes = (
        android.media.AudioDeviceCallback as unknown as {
          extend(methods: object): new () => android.media.AudioDeviceCallback
        }
      ).extend({ onAudioDevicesAdded: changed, onAudioDevicesRemoved: changed })
      const changes = new Changes()
      manager().registerAudioDeviceCallback(
        changes,
        new android.os.Handler(android.os.Looper.getMainLooper()),
      )
      return () => {
        clearTimeout(timer)
        manager().unregisterAudioDeviceCallback(changes)
      }
    },
  }
}
