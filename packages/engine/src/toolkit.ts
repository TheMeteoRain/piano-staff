// The part of Verovio's toolkit the engine uses (the npm package has no types).

export interface TimemapEntry {
  tstamp: number
  qstamp: number
  on?: string[]
  off?: string[]
  measureOn?: string
  tempo?: number
}

export interface VerovioToolkit {
  setOptions(options: Record<string, unknown>): void
  resetOptions(): void
  loadData(data: string): boolean
  loadZipDataBuffer(data: ArrayBuffer): boolean
  getMEI(options?: Record<string, unknown>): string
  getPageCount(): number
  redoLayout(options?: Record<string, unknown>): void
  select(selection: { measureRange?: string }): boolean
  renderToSVG(page?: number, xmlDeclaration?: boolean): string
  renderToMIDI(): string
  renderToTimemap(options?: Record<string, unknown>): TimemapEntry[]
  getElementsAtTime(millisec: number): { notes?: string[]; page?: number }
  getPageWithElement(id: string): number
}
