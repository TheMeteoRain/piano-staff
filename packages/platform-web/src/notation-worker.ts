/// <reference lib="webworker" />
// Runs Verovio off the main thread so laying out a long score never stalls
// the audio scheduler or the UI.
import createVerovioModule from 'verovio/wasm'
import { VerovioToolkit } from 'verovio/esm'
import { engraver } from '@piano-staff/engine'
import type { Call } from './notation-protocol'

const fresh = () =>
  createVerovioModule().then((m) =>
    engraver(new VerovioToolkit(m), new VerovioToolkit(m)),
  )
let engrave = fresh()

self.onmessage = async ({ data }: MessageEvent<Call & { id: number }>) => {
  try {
    const e = await engrave
    const result =
      data.op === 'load'
        ? e.load(data.file)
        : data.op === 'page'
          ? e.page(data.page, data.layout)
          : data.op === 'pages'
            ? e.pages(data.layout, data.view)
            : data.op === 'thumbnail'
              ? e.thumbnail(data.file, data.bars)
              : data.op === 'firstPage'
                ? e.firstPage(data.file)
                : data.op === 'duration'
                  ? e.duration(data.file)
                : data.op === 'snippet'
                  ? e.snippet(data.mei)
                  : data.op === 'printed'
                    ? e.printed(data.file)
                    : data.op === 'engrave'
                      ? e.engrave(data.musicxml, data.view, data.request)
                      : e.notesAt(data.timeMs)
    self.postMessage({ id: data.id, result })
  } catch (error) {
    // a score that crashes Verovio can leave it broken; start over clean
    engrave = fresh()
    self.postMessage({
      id: data.id,
      error: error instanceof Error ? error.message : String(error),
    })
  }
}
