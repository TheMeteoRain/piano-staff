import { describe, expect, it } from 'vitest'
import { CantOpenPdf, type PdfRenderer } from '@piano-staff/core'

/** Behaviour every PdfRenderer adapter must share; run it in each adapter's
 * tests. `make` returns the renderer, a PDF of `pages` pages, a file that
 * isn't a PDF, and a PDF locked with a password. */
export function pdfRendererContract(
  name: string,
  make: () => { renderer: PdfRenderer; pdf: Blob; pages: number; notPdf: Blob; locked: Blob },
  timeout = 5_000,
) {
  describe(`${name} meets the PdfRenderer contract`, () => {
    it('draws every page in order, telling which page it is on', async () => {
      const { renderer, pdf, pages } = make()
      const seen: [number, number][] = []
      const drawn = await renderer.open(pdf, (page, of) => seen.push([page, of]))
      expect(drawn).toHaveLength(pages)
      expect(seen).toEqual(Array.from({ length: pages }, (_, i) => [i + 1, pages]))
      for (const page of drawn) {
        expect(page.image.size).toBeGreaterThan(0)
        expect(page.image.type).toMatch(/^image\//)
        expect(page.width).toBeGreaterThan(0)
        expect(page.height).toBeGreaterThan(0)
      }
    }, timeout)

    it("can't open a file that isn't a PDF, or one locked with a password", async () => {
      const { renderer, notPdf, locked } = make()
      await expect(renderer.open(notPdf, () => {})).rejects.toMatchObject({ name: 'CantOpenPdf', reason: 'not-pdf' })
      const error = await renderer.open(locked, () => {}).catch((e: unknown) => e)
      expect(error).toBeInstanceOf(CantOpenPdf)
      expect((error as CantOpenPdf).reason).toBe('locked')
    }, timeout)

    it('stops drawing when aborted', async () => {
      const { renderer, pdf } = make()
      const control = new AbortController()
      const opening = renderer.open(pdf, () => control.abort(), control.signal)
      await expect(opening).rejects.toMatchObject({ name: 'AbortError' })
    }, timeout)
  })
}
