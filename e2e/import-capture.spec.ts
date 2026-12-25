import { test as base, expect, type Page } from './test'
import { defineNetworkFixture, type NetworkFixture } from '@msw/playwright'
import { http, HttpResponse } from 'msw'
import { newPieceBy } from './pieces'

// Development captures of photo imports (README, Photo import captures).
// The e2e server is a production build with DEVELOPMENT_TOOLS, which has no
// dev-server middleware: MSW answers the capture POST and the OTLP exports
// here (the middleware has its own test,
// apps/web/dev-server/import-capture.test.ts). The fake photo reader reads
// three lines from two photos and returns a small trace.

const test = base.extend<{ network: NetworkFixture }>({
  network: [
    async ({ context }, use) => {
      const network = defineNetworkFixture({ context, handlers: [] })
      await network.enable()
      await use(network)
      await network.disable()
    },
    { auto: true },
  ],
})

// @msw/playwright routes requests through Playwright, and a service worker
// would take them out of its sight (WebKit)
test.use({ serviceWorkers: 'block' })

type Posted = { url: string; form: FormData }
type Exported = { url: string; body: string }

async function setUp(page: Page, network: NetworkFixture, capture: 'on' | 'off') {
  await page.addInitScript((c) => {
    localStorage.setItem('dev:fake-photo-reader', JSON.stringify({ stepMs: 50 }))
    localStorage.setItem('dev:import-capture', c)
  }, capture)
  const posts: Posted[] = []
  const exports: Exported[] = []
  network.use(
    http.post('*/__dev/import-capture', async ({ request }) => {
      posts.push({ url: request.url, form: await request.formData() })
      return HttpResponse.json({}, { status: 201 })
    }),
    http.post('*/__dev/otlp/*', async ({ request }) => {
      exports.push({ url: request.url, body: await request.text() })
      return HttpResponse.json({})
    }),
  )
  return { posts, exports }
}

async function importTwoPhotos(page: Page) {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await newPieceBy(page, 'import')
  const png = (n: number) => ({
    name: `photo-${n}.png`,
    mimeType: 'image/png',
    // a 1×1 PNG: the fake reader doesn't look at the pixels
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==',
      'base64',
    ),
  })
  await page.getByTestId('photo-input').setInputFiles([png(1), png(2)])
  await page.getByRole('button', { name: 'Transcribe 2 photos' }).click()
  const ready = page.getByRole('dialog', { name: 'Ready' })
  await ready.getByRole('radio', { name: 'Score details' }).click({ timeout: 30_000 })
  await ready.getByLabel('Title').fill('Captured minuet')
  await ready.getByRole('button', { name: 'Open score' }).click()
  await expect(page).toHaveURL(/\/edit\//, { timeout: 30_000 })
}

test('an added import is posted with its photos, crops, MusicXML and trace id', async ({ page, network, browserName }) => {
  const { posts, exports } = await setUp(page, network, 'on')
  await importTwoPhotos(page)
  await expect.poll(() => posts.length).toBe(1)
  const { url, form } = posts[0]!
  expect(new URL(url).origin).toBe(new URL(page.url()).origin)
  const manifest = JSON.parse(form.get('manifest') as string)
  expect(manifest).toMatchObject({
    outcome: 'added',
    app: { reader: 'Maestro 8 · fake' },
    photos: [
      { file: 'photos/photo-1.png', name: 'Photo 1' },
      { file: 'photos/photo-2.png', name: 'Photo 2' },
    ],
    repeated: 1,
    preview: { barsOff: [{ bar: 4 }], unsureLines: [{ photo: 2, line: 2 }] },
    result: { file: 'result.musicxml', title: 'Captured minuet' },
  })
  expect(manifest.traceId).toMatch(/^[0-9a-f]{32}$/)
  expect(manifest.capture).toMatch(/^\d{4}-\d\d-\d\dT[\d-]+Z-[a-z0-9]{6}$/)
  expect([...form.keys()].sort()).toEqual([
    'crops/p1-l1.svg',
    'crops/p1-l2.svg',
    'crops/p2-l2.svg',
    'manifest',
    'photos/photo-1.png',
    'photos/photo-2.png',
    'result.musicxml',
  ])
  // WebKit's intercepted request carries the file parts' names but not their bytes
  if (browserName === 'chromium')
    expect(await (form.get('result.musicxml') as Blob).text()).toContain('<score-partwise')

  // the trace went to the collector through the page's own origin, with the capture folder on its root span
  await expect.poll(() => exports.some((r) => r.url.endsWith('/v1/traces'))).toBe(true)
  const traces = exports.filter((r) => r.url.endsWith('/v1/traces')).map((r) => r.body).join('')
  expect(traces).toContain('photo-import')
  expect(traces).toContain(manifest.capture)
  expect(traces).toContain(manifest.traceId)
})

test('with the switch off nothing is posted', async ({ page, network }) => {
  const { posts, exports } = await setUp(page, network, 'off')
  await importTwoPhotos(page)
  await page.waitForTimeout(1000)
  expect(posts).toHaveLength(0)
  expect(exports).toHaveLength(0)
})
