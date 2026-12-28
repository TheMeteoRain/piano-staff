import { newPieceBy } from './pieces'
import { expect, test } from './test'

const HIT = "document.documentElement.dataset.hit = 'yes'"
// MEI may draw a sign with SVG of its own; this one carries scripts
const prepared = `<?xml version="1.0" encoding="UTF-8"?>
<mei xmlns="http://www.music-encoding.org/ns/mei" meiversion="5.0"><music><body><mdiv><score>
<scoreDef><symbolTable><symbolDef xml:id="s1"><svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="9" height="9"><set attributeName="x" to="1" onbegin="${HIT}"/></rect><foreignObject width="9" height="9"><img xmlns="http://www.w3.org/1999/xhtml" src="x" onerror="${HIT}"/></foreignObject></svg></symbolDef></symbolTable>
<staffGrp><staffDef n="1" lines="5" clef.shape="G" clef.line="2" meter.count="4" meter.unit="4"/></staffGrp></scoreDef>
<section><measure n="1"><staff n="1"><layer n="1"><note xml:id="n1" pname="c" oct="5" dur="1"/></layer></staff>
<trill staff="1" tstamp="1" altsym="#s1"/></measure></section></score></mdiv></body></music></mei>`

test('a prepared score file runs nothing', async ({ page }) => {
  await page.goto('/')
  await newPieceBy(page, 'import')
  await page.locator('input[type="file"]').first().setInputFiles({
    name: 'prepared.musicxml',
    mimeType: 'application/xml',
    buffer: Buffer.from(prepared),
  })
  const sheet = page.locator('g.note').first()
  await expect(sheet).toBeAttached()
  await page.waitForTimeout(500) // the time a script would have needed
  await expect(page.locator('html')).not.toHaveAttribute('data-hit')
  await expect(page.locator('foreignObject, svg set')).toHaveCount(0)
})

test('the page runs no scripts but its own', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Library', exact: true })).toBeVisible()
  const blocked = await page.evaluate(
    (code) =>
      new Promise<string>((done) => {
        document.addEventListener('securitypolicyviolation', (e) => done(e.effectiveDirective))
        const box = document.createElement('div')
        document.body.append(box)
        box.innerHTML = `<img src="x" onerror="${code}">`
      }),
    HIT,
  )
  expect(blocked).toMatch(/^script-src/)
  await expect(page.locator('html')).not.toHaveAttribute('data-hit')
})
