import { describe, expect, it } from 'vitest'
import {
  detailChanges,
  detailTexts,
  detailView,
  musicXmlDetails,
  pdfDetails,
  readFrom,
  scoreFacts,
  typedKey,
  typedTempo,
  typedTime,
  withTypedDetails,
  type PdfText,
} from '../src'

describe('musicXmlDetails', () => {
  const score = (head: string, attributes: string, direction = '') =>
    `<?xml version="1.0"?><score-partwise>${head}<part-list/><part id="P1"><measure number="1">` +
    `<attributes><divisions>1</divisions>${attributes}</attributes>${direction}</measure></part></score-partwise>`

  it('reads title, composer, key, time and tempo', () => {
    const xml = score(
      '<work><work-title>Notebook for Anna Magdalena Bach</work-title></work><movement-title>Menuet en sol</movement-title>' +
        '<identification><creator type="lyricist">X</creator><creator type="composer">J. S.  Bach &amp; son</creator></identification>',
      '<key><fifths>1</fifths><mode>major</mode></key><time><beats>3</beats><beat-type>4</beat-type></time>',
      '<direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>96</per-minute></metronome></direction-type><sound tempo="96"/></direction>',
    )
    expect(musicXmlDetails(xml)).toEqual({
      title: 'Menuet en sol',
      composer: 'J. S. Bach & son',
      key: 'G major',
      time: '3/4',
      tempo: '96 bpm',
    })
  })

  it('falls back to the work title and a sound tempo, and leaves out what is missing', () => {
    const xml = score(
      '<work><work-title>Prelude</work-title></work>',
      '<key><fifths>-3</fifths></key>',
      '<sound tempo="60.4"/>',
    )
    expect(musicXmlDetails(xml)).toEqual({
      title: 'Prelude',
      key: 'E♭ major or C minor',
      tempo: '60 bpm',
    })
    expect(musicXmlDetails(score('<work><work-title> </work-title></work>', ''))).toEqual({})
  })
})

describe('scoreFacts', () => {
  const score = (head: string, attributes: string, direction = '') =>
    `<?xml version="1.0"?><score-partwise>${head}<part-list/><part id="P1"><measure number="1">` +
    `<attributes><divisions>1</divisions>${attributes}</attributes>${direction}</measure></part></score-partwise>`
  const metronome = (unit: string, bpm: number) =>
    `<direction><direction-type><metronome>${unit}<per-minute>${bpm}</per-minute></metronome></direction-type><sound tempo="99"/></direction>`

  it('reads the arranger, key, time and the marked tempo in its beat unit', () => {
    const xml = score(
      '<identification><creator type="composer">Brahms</creator><creator type="arranger">A. Smith</creator></identification>',
      '<key><fifths>-3</fifths><mode>major</mode></key><time><beats>6</beats><beat-type>8</beat-type></time>',
      metronome('<beat-unit>quarter</beat-unit><beat-unit-dot/>', 48),
    )
    expect(scoreFacts(xml)).toEqual({
      arranger: 'A. Smith',
      key: 'E♭ major',
      keys: ['E♭ major'],
      time: '6/8',
      tempo: { bpm: 48, quarters: 1.5 },
    })
  })

  it('names the arranger without "arr.", and no arranger from a note about the file', () => {
    const arranger = (value: string) => scoreFacts(score(`<creator type="arranger">${value}</creator>`, '')).arranger
    expect(arranger('Arr. by Ann Lee')).toBe('Ann Lee')
    expect(arranger('Arranged by Ann Lee')).toBe('Ann Lee')
    expect(arranger('arr. Ann Lee')).toBe('Ann Lee')
    expect(arranger('Transcribed for piano by Franz Liszt')).toBe('Franz Liszt')
    expect(arranger('Arrau Leon')).toBe('Arrau Leon')
    expect(arranger('Transcribed by mooing from IMSLP #270905. Source: https://imslp.org/wiki')).toBeUndefined()
  })

  it('counts an undrawn beat unit in quarters, falls back to a sound tempo, and leaves out what is missing', () => {
    expect(scoreFacts(score('', '', metronome('<beat-unit>whole</beat-unit>', 20))).tempo).toEqual({ bpm: 80, quarters: 1 })
    expect(scoreFacts(score('', '', '<sound tempo="72.4"/>'))).toEqual({ keys: [], tempo: { bpm: 72, quarters: 1 } })
    expect(scoreFacts(score('', ''))).toEqual({ keys: [] })
  })
})

describe('pdfDetails', () => {
  const run = (text: string, x: number, y: number, size: number, right = x + text.length * size * 0.5): PdfText => ({
    text,
    x,
    right,
    y,
    size,
  })
  const body = Array.from({ length: 8 }, (_, k) => run('Wenn ich in dei ne Au gen', 100, 900 + k * 200, 20))

  it('takes the largest line near the top as the title and the flush-right line as the composer', () => {
    const texts = [
      run('Wenn ich in', 600, 150, 40),
      run('deine Augen seh’', 830, 150, 40),
      run('Robert Schumann', 1500, 260, 22),
      run('Langsam.', 120, 330, 22),
      ...body,
    ]
    expect(pdfDetails(texts, 2000, 2800)).toEqual({ title: 'Wenn ich in deine Augen seh’', composer: 'Robert Schumann' })
  })

  it('reads a title and composer in other scripts', () => {
    const cyrillic = [
      run('Времена года', 700, 150, 40),
      run('Пётр Чайковский', 1400, 260, 22),
      ...body,
    ]
    expect(pdfDetails(cyrillic, 2000, 2800)).toEqual({
      title: 'Времена года',
      composer: 'Пётр Чайковский',
    })
    const japanese = [
      run('さくらさくら', 800, 150, 40),
      run('滝廉太郎', 1500, 260, 22),
      ...body,
    ]
    expect(pdfDetails(japanese, 2000, 2800)).toEqual({
      title: 'さくらさくら',
      composer: '滝廉太郎',
    })
  })

  it('reads nothing when no line stands out', () => {
    expect(pdfDetails(body, 2000, 2800)).toEqual({})
    expect(pdfDetails([], 2000, 2800)).toEqual({})
    // a page number on the right is not a composer
    expect(pdfDetails([...body, run('4', 1800, 100, 20)], 2000, 2800)).toEqual({})
  })
})

describe('detailView: what the learner typed is never overwritten', () => {
  const read = { state: 'read' as const, value: 'Menuet en sol', photo: 1 }

  it('shows what was read until the learner types', () => {
    expect(detailView(undefined, read)).toEqual({ value: 'Menuet en sol', state: 'read', read })
  })

  it('keeps the typed text and offers a different reading', () => {
    expect(detailView('Minuet in G', read)).toEqual({
      value: 'Minuet in G',
      state: 'typed',
      read,
      offer: 'Menuet en sol',
    })
    // the same text (as after Use it): nothing to offer, it reads as read
    expect(detailView('Menuet en sol ', read)).toEqual({ value: 'Menuet en sol ', state: 'read', read })
    // a cleared field stays cleared
    expect(detailView('', read)).toMatchObject({ value: '', state: 'typed', offer: 'Menuet en sol' })
  })

  it('is being read while the reader reads it, else not found', () => {
    expect(detailView(undefined, { state: 'reading', photo: 1 })).toEqual({ value: '', state: 'reading' })
    expect(detailView(undefined, { state: 'reading', photo: 1 }, false)).toEqual({ value: '', state: 'missing' })
    expect(detailView(undefined, undefined)).toEqual({ value: '', state: 'missing' })
    expect(detailView('Minuet', { state: 'reading', photo: 1 })).toEqual({ value: 'Minuet', state: 'typed' })
  })
})

it('readFrom names where a detail was read', () => {
  expect(readFrom({ line: 1 }, ['Photo 1'])).toBe('From line 1')
  expect(readFrom({ photo: 1 }, ['Photo 1'])).toBe('From photo 1')
  expect(readFrom({ photo: 2 }, ['Page 1', 'Page 2'])).toBe('From page 2')
})

describe('withTypedDetails: the key, time and tempo typed go into the score', () => {
  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>' +
    '<part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths><mode>major</mode></key>' +
    '<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' +
    '<note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note></measure></part></score-partwise>'
  const read = {
    key: { state: 'read', value: 'C major', line: 1 },
    time: { state: 'read', value: '4/4', line: 1 },
  } as const

  it('parses what the learner types, and nothing else', () => {
    expect(typedKey('G major')).toEqual({ fifths: 1, mode: 'major' })
    expect(typedKey('e minor')).toEqual({ fifths: 1, mode: 'minor' })
    expect(typedKey('G major or E minor')).toEqual({ fifths: 1 })
    expect(typedKey('F♯ major')).toEqual({ fifths: 6, mode: 'major' })
    expect(typedKey('Bb')).toEqual({ fifths: -2, mode: 'major' })
    expect(typedKey('Allegro')).toBeUndefined()
    expect(typedTime('3/4')).toEqual([3, 4])
    expect(typedTime('6 / 8')).toEqual([6, 8])
    expect(typedTime('3/5')).toBeUndefined()
    expect(typedTempo('80')).toBe(80)
    expect(typedTempo('120 bpm')).toBe(120)
    expect(typedTempo('fast')).toBeUndefined()
  })

  it('sets them from measure 1', () => {
    const out = musicXmlDetails(withTypedDetails(xml, { key: 'G major', time: '3/4', tempo: '80' }, read))
    expect(out).toMatchObject({ key: expect.stringMatching(/^G major/), time: '3/4', tempo: '80 bpm' })
  })

  it('a corrected key moves the notes with it, and keeps the mode typed', () => {
    const out = withTypedDetails(xml, { key: 'E♭ minor' }, read)
    expect(musicXmlDetails(out).key).toBe('E♭ minor')
    expect(out).toMatch(/<step>C<\/step>\s*<alter>-1<\/alter>/)
    expect(out).not.toContain('<accidental>')
  })

  it('a tempo typed counts the beat unit printed', () => {
    const dotted = xml.replace(
      '<note>',
      '<direction><direction-type><metronome><beat-unit>quarter</beat-unit><beat-unit-dot/><per-minute>60</per-minute></metronome></direction-type></direction><note>',
    )
    expect(scoreFacts(withTypedDetails(dotted, { tempo: '66' }, read)).tempo).toEqual({ bpm: 66, quarters: 1.5 })
  })

  it('leaves the score as read when nothing new was typed, or nothing it can read', () => {
    expect(withTypedDetails(xml, {}, read)).toBe(xml)
    expect(withTypedDetails(xml, { key: 'C major', time: '4/4' }, read)).toBe(xml)
    expect(withTypedDetails(xml, { key: 'Allegro', tempo: 'fast' }, read)).toBe(xml)
  })
})

describe('detailChanges: only what differs, and what is wrong', () => {
  const was = detailTexts({
    title: 'Song',
    composer: 'Bach',
    facts: { arranger: 'Ann Lee', key: 'G major or E minor', keys: ['E minor'], time: '4/4', tempo: { bpm: 60, quarters: 1.5 } },
  })

  it('nothing for the same details', () => {
    expect(was).toEqual({ title: 'Song', composer: 'Bach', arranger: 'Ann Lee', key: 'G major or E minor', time: '4/4', tempo: '60 bpm' })
    expect(detailChanges(was, { ...was, title: ' Song ' })).toEqual({ record: {}, wrong: [] })
  })

  it('the learner’s own arranger wins over the score’s, also when emptied', () => {
    const facts = { keys: [], arranger: 'Ann Lee' }
    expect(detailTexts({ title: '', composer: '', arranger: 'Bo', facts }).arranger).toBe('Bo')
    expect(detailTexts({ title: '', composer: '', arranger: '', facts }).arranger).toBe('')
  })

  it('the changes, a tempo in quarters', () => {
    expect(
      detailChanges(was, { title: 'Aria', composer: '', arranger: '', key: 'e minor', time: '3/4', tempo: '80' }, 1.5),
    ).toEqual({
      record: { title: 'Aria', composer: '', arranger: '' },
      correction: { key: { fifths: 1, mode: 'minor' }, time: [3, 4], tempo: 120 },
      wrong: [],
    })
  })

  it('names what can’t be read, a cleared value too', () => {
    expect(detailChanges(was, { ...was, title: ' ', key: 'H major', time: '', tempo: 'fast' }).wrong).toEqual(['title', 'key', 'time', 'tempo'])
    // a detail the score doesn't state may stay empty
    expect(detailChanges({ ...was, key: '' }, { ...was, key: '' }).wrong).toEqual([])
  })
})
