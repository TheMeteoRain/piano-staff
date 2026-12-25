// The development server's end of the photo import captures: the app posts
// each import (manifest, photos, crops, MusicXML, and for a PDF import the
// PDF and its pages left out) and this writes one folder
// per import under the capture folder. Only the Vite dev server runs it.
import { mkdir, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'

/** where the app posts a capture, and where it asks for the folder */
export const CAPTURE_PATH = '/__dev/import-capture'

/** a capture's folder: its start time and a short id */
const FOLDER = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z-[a-z0-9]{6}$/
/** the files a capture may hold */
const FILE =
  /^(photos\/photo-\d+\.[a-z0-9]+|crops\/p\d+-l\d+\.[a-z0-9]+|pages\/pdf-\d+-page-\d+\.[a-z0-9]+|source\/\w[\w .-]*\.pdf|result\.musicxml)$/
/** larger posts are refused: a capture is a few photos */
const MAX_BYTES = 200e6

type Next = (error?: unknown) => void

/** Connect middleware: `POST` a multipart capture (a `manifest` JSON field
 * whose `capture` names the folder, and files named by their path in it);
 * `GET` answers with the folder captures go to. */
export function importCapture(dir: string) {
  return async (req: IncomingMessage, res: ServerResponse, next: Next) => {
    if (req.url?.split('?')[0] !== CAPTURE_PATH) return next()
    const send = (status: number, body = '') => {
      res.statusCode = status
      res.setHeader('content-type', 'application/json')
      res.end(body)
    }
    if (req.method === 'GET') return send(200, JSON.stringify({ dir }))
    if (req.method !== 'POST') return send(405)
    if (Number(req.headers['content-length'] ?? 0) > MAX_BYTES) return send(413)
    try {
      const form = await new Request('http://dev.local' + CAPTURE_PATH, {
        method: 'POST',
        headers: { 'content-type': String(req.headers['content-type'] ?? '') },
        body: Readable.toWeb(req) as ReadableStream,
        duplex: 'half',
      } as RequestInit).formData()
      const manifest = form.get('manifest')
      if (typeof manifest !== 'string') return send(400, '{"error":"no manifest"}')
      const folder = (JSON.parse(manifest) as { capture?: unknown }).capture
      if (typeof folder !== 'string' || !FOLDER.test(folder)) return send(400, '{"error":"bad capture name"}')
      const files: [string, Blob][] = []
      for (const [name, value] of form)
        if (name !== 'manifest') {
          if (typeof value === 'string' || !FILE.test(name)) return send(400, `{"error":"bad file ${JSON.stringify(name)}"}`)
          files.push([name, value])
        }
      const root = join(dir, folder)
      for (const sub of new Set(['photos', 'crops', ...files.map(([name]) => dirname(name))]))
        await mkdir(join(root, sub), { recursive: true })
      await writeFile(join(root, 'manifest.json'), manifest)
      for (const [name, blob] of files) await writeFile(join(root, name), new Uint8Array(await blob.arrayBuffer()))
      send(201, JSON.stringify({ folder: root }))
    } catch (error) {
      send(400, JSON.stringify({ error: error instanceof Error ? error.message : String(error) }))
    }
  }
}
