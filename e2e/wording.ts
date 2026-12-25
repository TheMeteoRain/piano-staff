import { expect, type Page } from '@playwright/test'

/** Fails when the page shows or announces "bar" for a musical measure
 * (DESIGN.md, The Measure Rule): its text and accessible labels, leaving
 * out interface bars and barlines. */
export async function expectNoMusicalBars(page: Page) {
  const text = await page.evaluate(() =>
    [
      document.body.innerText,
      ...[...document.querySelectorAll('[aria-label], [aria-valuetext], [title]')].flatMap(
        (el) => ['aria-label', 'aria-valuetext', 'title'].map((a) => el.getAttribute(a) ?? ''),
      ),
    ].join('\n'),
  )
  const bars = text
    .replace(/\b(top|player|tab|tool|side|nav|scroll) ?bars?\b/gi, '')
    .match(/[^\n]*\bbars?\b[^\n]*/gi)
  expect(bars ?? []).toEqual([])
}

/** Fails when the page names another notation app or website (PRODUCT.md:
 * the app speaks about "a notation app" and MusicXML). */
export async function expectNoPlatformNames(page: Page) {
  const text = await page.evaluate(() => document.body.innerText)
  expect(
    text.match(
      /muse ?score|sibelius|finale|dorico|noteflight|flat\.io|capella|lilypond|guitar pro|soundslice|imslp|playscore|photoscore|smartscore/gi,
    ) ?? [],
  ).toEqual([])
}
