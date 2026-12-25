import { expect, it } from 'vitest'
import { fakePdfRenderer, pdfRendererContract } from '../src'

const pdf = (body: string) => new Blob([`%PDF-1.7\n${body}`])

pdfRendererContract('fakePdfRenderer', () => ({
  renderer: fakePdfRenderer({ pages: 3 }),
  pdf: pdf(''),
  pages: 3,
  notPdf: new Blob(['PK\u0003\u0004 a zip renamed .pdf']),
  locked: pdf('trailer << /Encrypt 5 0 R >>'),
}))

it('draws the blank pages it is told to as plain paper', async () => {
  const [title, music] = await fakePdfRenderer({ blank: [1] }).open(pdf(''), () => {})
  expect(await title!.image.text()).not.toContain('<line')
  expect(await music!.image.text()).toContain('<line')
})
