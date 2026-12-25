// Stands in for the backend's /api/v1/shared (apps/api) where the end-to-end
// tests run the built app with `vite preview`: the same files, whole or a byte
// range at a time.
import { createReadStream, statSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'

const PATH = /^\/api\/v1\/shared\/([\w-]+(?:\.[\w-]+)+)$/

/** Connect middleware serving the files in `dir`. */
export function sharedScores(dir: string) {
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const name = req.url?.split('?')[0]?.match(PATH)?.[1]
    if (!name) return next()
    const file = join(dir, name)
    const size = statSync(file, { throwIfNoEntry: false })?.size
    if (size === undefined) {
      res.statusCode = 404
      return res.end()
    }
    const range = req.headers.range?.match(/^bytes=(\d+)-(\d+)$/)
    const [start, end] = range ? [Number(range[1]), Math.min(Number(range[2]), size - 1)] : [0, size - 1]
    if (range) {
      res.statusCode = 206
      res.setHeader('content-range', `bytes ${start}-${end}/${size}`)
    }
    res.setHeader('content-type', name.endsWith('.json') ? 'application/json' : 'application/octet-stream')
    res.setHeader('content-length', end - start + 1)
    createReadStream(file, { start, end }).pipe(res)
  }
}
