import type {
  EngraveRequest,
  Engraving,
  Layout,
  LoadedScore,
  NotationRenderer,
  PageView,
  PrintedScore,
} from '@piano-staff/core'
import type { Call } from './notation-protocol'

type Pending = {
  resolve: (value: never) => void
  reject: (error: Error) => void
}

/** NotationRenderer backed by Verovio in a Web Worker. The worker starts on
 * first use, so Verovio's 2.4 MB only loads when notation is needed. */
export function workerNotationRenderer(): NotationRenderer {
  let worker: Worker | undefined
  let nextId = 0
  const pending = new Map<number, Pending>()

  function start(): Worker {
    const w = new Worker(new URL('./notation-worker.ts', import.meta.url), {
      type: 'module',
    })
    w.onmessage = ({
      data,
    }: MessageEvent<{ id: number; result?: unknown; error?: string }>) => {
      const call = pending.get(data.id)
      pending.delete(data.id)
      if (data.error !== undefined) call?.reject(new Error(data.error))
      else call?.resolve(data.result as never)
    }
    // a crashed worker fails its open calls; the next call starts a new one
    w.onerror = (event) => {
      for (const call of pending.values())
        call.reject(new Error(event.message || 'Notation worker crashed'))
      pending.clear()
      worker = undefined
    }
    return w
  }

  function call<T>(request: Call, transfer: Transferable[] = []): Promise<T> {
    worker ??= start()
    const id = nextId++
    return new Promise<T>((resolve, reject) => {
      pending.set(id, { resolve: resolve as (value: never) => void, reject })
      worker!.postMessage({ ...request, id }, transfer)
    })
  }

  return {
    load: (file: ArrayBuffer) => {
      // send a copy so the caller keeps its buffer
      const copy = file.slice(0)
      return call<LoadedScore>({ op: 'load', file: copy }, [copy])
    },
    page: (page: number, layout: Layout) =>
      call<string>({ op: 'page', page, layout }),
    pages: (layout: Layout, view: PageView) =>
      call<string[]>({ op: 'pages', layout, view }),
    notesAt: (timeMs: number) => call<string[]>({ op: 'notesAt', timeMs }),
    thumbnail: (file: ArrayBuffer, bars?: [number, number]) => {
      const copy = file.slice(0)
      return call<string>({ op: 'thumbnail', file: copy, bars }, [copy])
    },
    firstPage: (file: ArrayBuffer) => {
      const copy = file.slice(0)
      return call<string>({ op: 'firstPage', file: copy }, [copy])
    },
    duration: (file: ArrayBuffer) => {
      const copy = file.slice(0)
      return call<number>({ op: 'duration', file: copy }, [copy])
    },
    snippet: (mei: string) => call<string>({ op: 'snippet', mei }),
    printed: (file: ArrayBuffer) => {
      const copy = file.slice(0)
      return call<PrintedScore>({ op: 'printed', file: copy }, [copy])
    },
    engrave: (musicxml: string, view: PageView, request: EngraveRequest) =>
      call<Engraving<string | null>>({ op: 'engrave', musicxml, view, request }),
  }
}
