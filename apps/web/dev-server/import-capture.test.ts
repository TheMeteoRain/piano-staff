import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { CAPTURE_PATH, importCapture } from './import-capture'

let dir: string
let server: Server
let url: string

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'captures-'))
  const handle = importCapture(dir)
  server = createServer((req, res) => void handle(req, res, () => ((res.statusCode = 404), res.end())))
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}${CAPTURE_PATH}`
})
afterAll(async () => {
  server.close()
  await rm(dir, { recursive: true, force: true })
})

const FOLDER = '2026-10-26T10-15-00-123Z-a1b2c3'

describe('the dev server writes each photo import capture to its own folder', () => {
  it('saves the manifest, photos, crops and MusicXML', async () => {
    const form = new FormData()
    form.set('manifest', JSON.stringify({ capture: FOLDER, outcome: 'added' }))
    form.set('photos/photo-1.jpg', new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }))
    form.set('crops/p1-l2.png', new Blob(['png'], { type: 'image/png' }))
    form.set('result.musicxml', new Blob(['<score-partwise/>']))
    const res = await fetch(url, { method: 'POST', body: form })
    expect(res.status).toBe(201)
    const root = join(dir, FOLDER)
    expect(JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8'))).toEqual({ capture: FOLDER, outcome: 'added' })
    expect([...(await readFile(join(root, 'photos/photo-1.jpg')))]).toEqual([0xff, 0xd8, 0xff])
    expect(await readdir(join(root, 'crops'))).toEqual(['p1-l2.png'])
    expect(await readFile(join(root, 'result.musicxml'), 'utf8')).toBe('<score-partwise/>')
  })

  it("saves a PDF import's PDF and the pages it left out", async () => {
    const form = new FormData()
    form.set('manifest', JSON.stringify({ capture: FOLDER, outcome: 'added' }))
    form.set('source/Clair de lune.pdf', new Blob(['%PDF-1.7']))
    form.set('pages/pdf-1-page-1.png', new Blob(['png']))
    expect((await fetch(url, { method: 'POST', body: form })).status).toBe(201)
    const root = join(dir, FOLDER)
    expect(await readFile(join(root, 'source/Clair de lune.pdf'), 'utf8')).toBe('%PDF-1.7')
    expect(await readdir(join(root, 'pages'))).toEqual(['pdf-1-page-1.png'])
  })

  it('refuses folder and file names outside its own', async () => {
    const post = (folder: string, file: string) => {
      const form = new FormData()
      form.set('manifest', JSON.stringify({ capture: folder }))
      form.set(file, new Blob(['x']))
      return fetch(url, { method: 'POST', body: form }).then((r) => r.status)
    }
    expect(await post('../escape', 'result.musicxml')).toBe(400)
    expect(await post(FOLDER, '../../escape.txt')).toBe(400)
    expect(await post(FOLDER, 'photos/../../x.jpg')).toBe(400)
    expect(await post(FOLDER, 'source/../../x.pdf')).toBe(400)
    expect(await post(FOLDER, 'source/..pdf')).toBe(400)
  })

  it('tells the app where captures go', async () => {
    expect(await (await fetch(url)).json()).toEqual({ dir })
  })
})
