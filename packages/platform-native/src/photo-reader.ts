import { Connectivity } from '@nativescript/core'
import type { PhotoReader } from '@piano-staff/core'
import {
  photoReaderOver,
  type PhotoReaderOptions,
  type ReaderWire,
  type ReadingForm,
} from '@piano-staff/platform-web/photo-reader'
import { settingsStorage } from './account'
import { backendCall } from './backend-call'
import { bufferOf, jpegBlob } from './pictures'

const utf8 = (text: string) => new TextEncoder().encode(text)

/** The form as multipart/form-data. */
export async function multipart(form: ReadingForm, boundary: string): Promise<ArrayBuffer> {
  const parts: Uint8Array[] = []
  const head = (disposition: string, type?: string) =>
    parts.push(
      utf8(
        `--${boundary}\r\nContent-Disposition: form-data; ${disposition}\r\n` +
          `${type ? `Content-Type: ${type}\r\n` : ''}\r\n`,
      ),
    )
  for (const [i, photo] of form.photos.entries()) {
    head(`name="photo"; filename="${i + 1}"`, photo.type)
    parts.push(new Uint8Array(await bufferOf(photo)), utf8('\r\n'))
  }
  for (const field of ['finished', 'seen'] as const) {
    head(`name="${field}"`)
    parts.push(utf8(`${form[field]}\r\n`))
  }
  parts.push(utf8(`--${boundary}--\r\n`))
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of parts) {
    all.set(part, at)
    at += part.length
  }
  return all.buffer
}

const androidWire: ReaderWire = {
  async send(method, url, token, body, signal) {
    const lines: string[] = []
    const sent: { body?: ArrayBuffer; type?: string } = {}
    if (body && 'photos' in body) {
      const boundary = `photos-${crypto.randomUUID()}`
      sent.body = await multipart(body, boundary)
      sent.type = `multipart/form-data; boundary=${boundary}`
    } else if (body) {
      sent.body = await bufferOf(body)
      sent.type = body.type
    }
    const status = await backendCall(method, url, token, {
      ...sent,
      line: (line) => lines.push(line),
      signal,
    })
    return { status, text: lines.join('\n') }
  },
  follow: (url, token, silence, line, signal) =>
    backendCall('GET', url, token, { silence, line, signal }),
  jpeg: jpegBlob,
  online: () =>
    Connectivity.getConnectionType() !== Connectivity.connectionType.none,
}

/** PhotoReader over the backend, as the web's. */
export const nativePhotoReader = (
  options: Pick<PhotoReaderOptions, 'api' | 'account' | 'signIn'>,
): PhotoReader =>
  photoReaderOver(androidWire, {
    get api() {
      return options.api
    },
    account: options.account,
    signIn: options.signIn,
    kept: settingsStorage(),
  })
