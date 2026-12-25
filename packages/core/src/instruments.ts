// The instruments and voices a score names, in English. Scores name them in
// the language they were printed in, often with a translation on a line of
// its own, a number, or a remark in brackets.

/** English names, each with what other languages call it. */
const NAMES: Record<string, string> = {
  Piano:
    'pianoforte, fortepiano, klavier, clavier, flügel, piano à queue, vleugel, zongora, фортепиано, рояль, ピアノ, グランドピアノ, 鋼琴, 钢琴, 피아노, fortepian, klavír, piano de cola, pianoforte a coda, grand piano, pianovoorslagen',
  'Toy piano': 'pianoforte giocattolo, spielzeugklavier, piano jouet',
  Voice:
    'singstimme, stimme, gesang, chant, canto, voce, voz, voix, sång, zang, ének, śpiew, zpěv, голос, 歌, vocals, vocal, dessus',
  Soprano: 'sopran, sopranos, s, сопрано, ソプラノ',
  'Mezzo-soprano': 'mezzosopran, mezzosoprano, mezzo soprano, mezzo',
  Alto: 'alt, altos, a, альт, アルト',
  Contralto: '',
  Tenor: 'tenore, ténor, ténors, tenors, t, тенор, テノール',
  Baritone: 'bariton, baritono, baryton, barítono, баритон',
  Bass: 'basso, basse, bajo, basses, b, бас, バス',
  'Soprano, Alto': 'soprano alto',
  'Tenor, Bass': 'tenor bass',
  Men: 'männer, hommes, männerchor',
  Women: 'frauen, femmes, frauenchor',
  Choir: 'chor, chœur, choeur, coro, chorus, хор',
  Boy: 'knabe',
  'Blind man': 'blinder',
  Harper: 'harfner',
  Solo: '',
  Harpsichord: 'cembalo, clavecin, clavicémbalo, clavicembalo, clave, klavecimbel, клавесин',
  Organ: 'orgel, orgue, organo, órgano, орган, オルガン',
  Harmonium: '',
  Accordion: 'akkordeon, accordéon, fisarmonica, acordeón',
  Celesta: 'célesta',
  Violin: 'violine, geige, violon, violino, violín, скрипка, ヴァイオリン, バイオリン, 小提琴',
  Viola: 'bratsche',
  Cello: 'violoncello, violoncelle, violonchelo, виолончель, チェロ, 大提琴',
  'Double bass': 'kontrabass, contrebasse, contrabbasso, contrabajo, contrabass, контрабас',
  Guitar: 'gitarre, guitare, guitarre, chitarra, guitarra, гитара, ギター, 吉他',
  Harp: 'harfe, harpe, arpa, арфа, ハープ',
  Mandolin: 'mandoline, mandolino, mandolina',
  Flute: 'flöte, flûte, flauto, flauta, флейта, フルート, 长笛, traverso, querflöte',
  Piccolo: 'pikkoloflöte, ottavino, petite flûte',
  Recorder: 'blockflöte, flûte à bec, flauto dolce, flauta dulce',
  Oboe: 'hautbois, гобой, オーボエ',
  'English horn': 'englischhorn, cor anglais, corno inglese',
  Clarinet: 'klarinette, clarinette, clarinetto, clarinete, кларнет, クラリネット',
  Bassoon: 'fagott, basson, fagotto, fagot, фагот',
  Saxophone: 'saxophon, sassofono, saxofón, саксофон',
  Horn: 'waldhorn, cor, corno, trompa, french horn, валторна',
  Trumpet: 'trompete, trompette, tromba, trompeta, труба',
  Trombone: 'posaune, trombón, тромбон',
  Tuba: '',
  Timpani: 'pauken, timbales, timpano',
  Drums: 'schlagzeug, batterie, batteria, batería, drumset, drum set',
  Percussion: 'percussions, percussioni, percusión',
  Castanets: 'kastagnetten, castagnettes, nacchere, castañuelas',
  Strings: 'streicher, cordes, archi, cuerdas',
  Orchestra: 'orchester, orchestre, orquesta',
}
const ENGLISH = new Map(
  Object.entries(NAMES).flatMap(([name, others]) =>
    [name.toLowerCase(), ...others.split(', ').filter(Boolean)].map((n) => [n, name] as const),
  ),
)

// what programs call a part nobody named, and what marks a staff, not an
// instrument
const NO_NAME =
  /^(musicxml part|part[ _]?\d*|p?\d+|no name|unbenannt|unnamed|upper|lower|right|left|rh|lh|(right|left) hand|ossia|original|revised|reduction|facilité|staff( \d+)?|no\. ?\d.*|più facile|[ivx]+)$/i

/** One name in English with its number ("Soprano I", "Clarinet in C"). */
function known(text: string): string | undefined {
  const [, nth, base = '', number, key] =
    text.match(/^(?:(\d)(?:st|nd|rd|th|er|re|e|d)? )?(.*?)(?: ([IVX]+|\d+))?( in [A-H]\S*)?$/) ?? []
  const name = ENGLISH.get(base.toLowerCase())
  return name && [name, nth ?? number].filter(Boolean).join(' ') + (key ?? '')
}

/** A part's name in English; one in no list stays as it is, and a name that
 * says nothing gives undefined. */
export function instrumentName(name: string): string | undefined {
  const lines = name
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s(ou|or|oder)\s[\s\S]*$/i, '')
    .split(/[\n\u2028,]| - /)
    .map((line) => line.replace(/\s+/g, ' ').replace(/[\s.:]+$/, '').trim())
    .filter((line) => line && !NO_NAME.test(line))
  // the translation follows the original
  for (const line of [...lines].reverse()) {
    const english = known(line)
    if (english) return english
  }
  return lines[0]
}
