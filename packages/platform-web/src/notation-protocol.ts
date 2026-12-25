import type { EngraveRequest, Layout, PageView } from '@piano-staff/core'

/** Messages the notation worker accepts; each also carries a request id. */
export type Call =
  | { op: 'load'; file: ArrayBuffer }
  | { op: 'page'; page: number; layout: Layout }
  | { op: 'pages'; layout: Layout; view: PageView }
  | { op: 'notesAt'; timeMs: number }
  | { op: 'thumbnail'; file: ArrayBuffer; bars?: [number, number] }
  | { op: 'firstPage'; file: ArrayBuffer }
  | { op: 'duration'; file: ArrayBuffer }
  | { op: 'snippet'; mei: string }
  | { op: 'printed'; file: ArrayBuffer }
  | {
      op: 'engrave'
      musicxml: string
      view: PageView
      request: EngraveRequest
    }
