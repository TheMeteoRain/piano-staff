import type { SoundOutputs } from '@piano-staff/core'

type Output = Pick<MediaDeviceInfo, 'kind' | 'deviceId' | 'groupId' | 'label'>

/** The name of the output in use. Chrome lists it twice: as "default", with
 * a label in the system's language around the name, and as itself. */
export function outputInUse(devices: Output[]): string | undefined {
  const outputs = devices.filter((d) => d.kind === 'audiooutput' && d.label)
  const used = outputs.find((d) => d.deviceId === 'default')
  if (!used) return undefined
  const own = outputs.filter(
    (d) => !['default', 'communications'].includes(d.deviceId),
  )
  return (
    own.find((d) => used.label.endsWith(d.label)) ??
    own.find((d) => d.groupId === used.groupId)
  )?.label
}

/** Media Devices. Safari and Firefox don't say which output is in use. */
export function mediaSoundOutputs(): SoundOutputs {
  const media = navigator.mediaDevices as MediaDevices | undefined
  const devices = async () => (await media?.enumerateDevices()) ?? []
  return {
    permission: {
      offered: async () =>
        (await devices()).some((d) => d.kind === 'audiooutput'),
      async ask() {
        try {
          const stream = await media!.getUserMedia({ audio: true })
          for (const track of stream.getTracks()) track.stop()
          return 'allowed'
        } catch {
          // refused, or there is no microphone
          return 'refused'
        }
      },
    },
    current: async () => outputInUse(await devices()),
    onChange(run) {
      media?.addEventListener('devicechange', run)
      return () => media?.removeEventListener('devicechange', run)
    },
  }
}
