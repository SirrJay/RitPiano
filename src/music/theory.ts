// Core music theory: notes, keys, chords, scales, voicings. Pure functions, no DOM.

export const mod12 = (n: number) => ((n % 12) + 12) % 12

const SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B']
/** Major keys whose signature uses flats. */
const FLAT_MAJORS = new Set([5, 10, 3, 8, 1, 6])

export type Mode = 'major' | 'minor'
export interface Key { tonic: number; mode: Mode }

export const relativeMajor = (k: Key) => (k.mode === 'major' ? k.tonic : mod12(k.tonic + 3))
/** Same key signature, other mode. */
export const relativeKey = (k: Key): Key =>
  k.mode === 'major' ? { tonic: mod12(k.tonic + 9), mode: 'minor' } : { tonic: mod12(k.tonic + 3), mode: 'major' }
const flatKey = (k: Key) => FLAT_MAJORS.has(relativeMajor(k))
/** How to write the twelve notes: a table for one key, or plain flats (true) / sharps (false). */
export type Spelling = boolean | readonly string[]
const tables = new Map<string, readonly string[]>()
/** Note names as a musician would write them in this key, including borrowed notes (B♭ in C major, G♯ in A minor). */
export function spelling(k: Key): Spelling {
  const id = k.tonic + k.mode
  let t = tables.get(id)
  if (!t) {
    const scale = k.mode === 'major' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10]
    t = Array.from({ length: 12 }, (_, pc) => {
      const i = mod12(pc - k.tonic), flat = scale.includes(i) ? flatKey(k) : k.mode === 'major' ? i !== 6 : i === 1
      return (flat ? FLAT : SHARP)[pc]
    })
    tables.set(id, t)
  }
  return t
}
export const pcName = (pc: number, sp: Spelling = true) => (typeof sp === 'boolean' ? (sp ? FLAT : SHARP) : sp)[mod12(pc)]
export const noteName = (midi: number, flats: Spelling = true) => pcName(midi, flats) + (Math.floor(midi / 12) - 1)
export const keyName = (k: Key) => `${pcName(k.tonic, spelling(k))} ${k.mode}`
export const isBlack = (midi: number) => [1, 3, 6, 8, 10].includes(mod12(midi))
/** Position on the circle of fifths: C=0, G=1 … F=11. */
export const fifthsIndex = (pc: number) => mod12(pc * 7)
/** Colour hue for a pitch class. Neighbours on the circle of fifths get neighbouring hues. */
export const pcHue = (pc: number) => (fifthsIndex(pc) * 30 + 70) % 360
/** Number of sharps (+) or flats (−) in the signature. */
export function signature(k: Key) {
  const f = fifthsIndex(relativeMajor(k))
  return flatKey(k) ? f - 12 : f
}

// ───────────────────────── Chords ─────────────────────────
export interface ChordType {
  id: string
  /** Suffix written after the root, e.g. "m7". */
  symbol: string
  name: string
  intervals: number[]
  family: 'Triads' | 'Suspended & added' | 'Sevenths' | 'Extended' | 'Altered' | 'Special'
  level: 1 | 2 | 3 | 4 | 5
  feel: string
}
const ct = (id: string, symbol: string, name: string, intervals: number[], family: ChordType['family'], level: ChordType['level'], feel: string): ChordType =>
  ({ id, symbol, name, intervals, family, level, feel })

export const CHORD_TYPES: ChordType[] = [
  ct('maj', '', 'Major', [0, 4, 7], 'Triads', 1, 'Bright, settled. Home in most songs.'),
  ct('min', 'm', 'Minor', [0, 3, 7], 'Triads', 1, 'Darker, reflective.'),
  ct('dim', '°', 'Diminished', [0, 3, 6], 'Triads', 2, 'Tense. Wants to move up a half step.'),
  ct('aug', '+', 'Augmented', [0, 4, 8], 'Triads', 3, 'Dreamlike, unresolved. Lifts into the IV.'),
  ct('5', '5', 'Power chord', [0, 7], 'Triads', 1, 'Open and strong, neither major nor minor.'),
  ct('sus2', 'sus2', 'Suspended 2nd', [0, 2, 7], 'Suspended & added', 2, 'Airy, open.'),
  ct('sus4', 'sus4', 'Suspended 4th', [0, 5, 7], 'Suspended & added', 2, 'Leans into the major chord on the same root.'),
  ct('add9', 'add9', 'Added 9th', [0, 4, 7, 14], 'Suspended & added', 2, 'Modern pop and worship shimmer.'),
  ct('madd9', 'm(add9)', 'Minor added 9th', [0, 3, 7, 14], 'Suspended & added', 3, 'Cinematic, bittersweet.'),
  ct('6', '6', 'Major 6th', [0, 4, 7, 9], 'Suspended & added', 3, 'Warm, vintage ending chord.'),
  ct('m6', 'm6', 'Minor 6th', [0, 3, 7, 9], 'Suspended & added', 3, 'Smoky, mysterious.'),
  ct('69', '6/9', 'Six-nine', [0, 4, 7, 9, 14], 'Suspended & added', 4, 'Polished final chord in jazz and gospel.'),
  ct('7', '7', 'Dominant 7th', [0, 4, 7, 10], 'Sevenths', 2, 'Pulls down a fifth to its home chord.'),
  ct('maj7', 'maj7', 'Major 7th', [0, 4, 7, 11], 'Sevenths', 2, 'Soft, romantic.'),
  ct('m7', 'm7', 'Minor 7th', [0, 3, 7, 10], 'Sevenths', 2, 'Mellow. The ii chord of jazz and R&B.'),
  ct('m7b5', 'm7♭5', 'Half-diminished', [0, 3, 6, 10], 'Sevenths', 3, 'The ii chord in minor keys.'),
  ct('dim7', '°7', 'Diminished 7th', [0, 3, 6, 9], 'Sevenths', 3, 'Passing chord between two neighbours.'),
  ct('mMaj7', 'm(maj7)', 'Minor-major 7th', [0, 3, 7, 11], 'Sevenths', 4, 'Spy-film suspense.'),
  ct('7sus4', '7sus4', 'Dominant 7th sus4', [0, 5, 7, 10], 'Sevenths', 3, 'Smooth, unhurried dominant.'),
  ct('aug7', '7♯5', 'Augmented 7th', [0, 4, 8, 10], 'Sevenths', 4, 'Gospel lift into the next chord.'),
  ct('9', '9', 'Dominant 9th', [0, 4, 7, 10, 14], 'Extended', 3, 'Funk and soul stab.'),
  ct('maj9', 'maj9', 'Major 9th', [0, 4, 7, 11, 14], 'Extended', 3, 'Lush neo-soul home chord.'),
  ct('m9', 'm9', 'Minor 9th', [0, 3, 7, 10, 14], 'Extended', 3, 'Late-night R&B.'),
  ct('11', '11', 'Dominant 11th', [0, 7, 10, 14, 17], 'Extended', 4, 'Gospel’s IV-over-V sound.'),
  ct('m11', 'm11', 'Minor 11th', [0, 3, 7, 10, 14, 17], 'Extended', 4, 'Wide, modern, floating.'),
  ct('maj7s11', 'maj7♯11', 'Major 7th ♯11', [0, 4, 7, 11, 18], 'Extended', 4, 'Lydian glow.'),
  ct('13', '13', 'Dominant 13th', [0, 4, 7, 10, 14, 21], 'Extended', 4, 'Rich dominant for jazz and gospel.'),
  ct('maj13', 'maj13', 'Major 13th', [0, 4, 7, 11, 14, 21], 'Extended', 5, 'The whole scale in one chord.'),
  ct('7b9', '7♭9', 'Dominant ♭9', [0, 4, 7, 10, 13], 'Altered', 4, 'Dramatic pull into a minor chord.'),
  ct('7s9', '7♯9', 'Dominant ♯9', [0, 4, 7, 10, 15], 'Altered', 4, 'Gritty blues-rock bite.'),
  ct('7b5', '7♭5', 'Dominant ♭5', [0, 4, 6, 10], 'Altered', 4, 'Tritone colour.'),
  ct('7s11', '7♯11', 'Dominant ♯11', [0, 4, 7, 10, 14, 18], 'Altered', 5, 'Bright tritone-substitute sound.'),
  ct('7alt', '7alt', 'Altered dominant', [0, 4, 10, 13, 15, 20], 'Altered', 5, 'Maximum tension before home.'),
  ct('13b9', '13♭9', 'Dominant 13 ♭9', [0, 4, 7, 10, 13, 21], 'Altered', 5, 'Classic gospel turnaround.'),
  ct('quartal', '7sus(4ths)', 'Quartal stack', [0, 5, 10, 15, 19], 'Special', 5, 'Stacked fourths, the “So What” voicing.'),
]
export const CHORD_BY_ID: Record<string, ChordType> = Object.fromEntries(CHORD_TYPES.map(c => [c.id, c]))

export interface Chord { root: number; type: string; bass?: number }
export const chordName = (c: Chord, flats: Spelling = true) =>
  pcName(c.root, flats) + (CHORD_BY_ID[c.type]?.symbol ?? '') +
  (c.bass !== undefined && c.bass !== c.root ? '/' + pcName(c.bass, flats) : '')
export const chordPcs = (c: Chord) => [...new Set(CHORD_BY_ID[c.type].intervals.map(i => mod12(c.root + i)))]
export const transposeChord = (c: Chord, n: number): Chord =>
  ({ ...c, root: mod12(c.root + n), bass: c.bass === undefined ? undefined : mod12(c.bass + n) })
export const sameChord = (a?: Chord | null, b?: Chord | null) =>
  !!a && !!b && a.root === b.root && a.type === b.type && (a.bass ?? a.root) === (b.bass ?? b.root)

const SIMPLE: Record<string, string> = { dim: 'dim', dim7: 'dim', m7b5: 'dim', aug: 'aug', aug7: 'aug', '5': '5' }
/** Reduce any chord to a beginner-friendly triad. */
export function simplify(c: Chord): Chord {
  const iv = CHORD_BY_ID[c.type].intervals
  return { root: c.root, type: SIMPLE[c.type] ?? (iv.includes(3) && !iv.includes(4) ? 'min' : 'maj') }
}

/** Name the chord formed by a set of MIDI notes. Best match first. */
export function identifyChord(midis: number[]): Chord[] {
  if (midis.length < 2) return []
  const bass = mod12(Math.min(...midis))
  const pcs = new Set(midis.map(mod12))
  if (pcs.size < 2) return []
  const out: { c: Chord; s: number }[] = []
  for (const root of pcs) {
    for (const t of CHORD_TYPES) {
      if (t.id === 'quartal') continue
      const want = new Set(t.intervals.map(i => mod12(root + i)))
      let missing = 0, missingFifth = false
      for (const p of want) if (!pcs.has(p)) { if (p === mod12(root + 7) && want.size > 3) missingFifth = true; else missing++ }
      let extra = 0
      for (const p of pcs) if (!want.has(p)) extra++
      if (missing || extra) continue
      const s = 10 - (missingFifth ? 1.5 : 0) + (root === bass ? 2 : 0) - t.level * 0.25
      out.push({ c: { root, type: t.id, bass: root === bass ? undefined : bass }, s })
    }
  }
  return out.sort((a, b) => b.s - a.s).map(o => o.c)
}

// ───────────────────────── Scales ─────────────────────────
export interface ScaleType { id: string; name: string; intervals: number[]; group: string; level: 1 | 2 | 3 | 4 | 5; use: string }
const st = (id: string, name: string, intervals: number[], group: string, level: ScaleType['level'], use: string): ScaleType => ({ id, name, intervals, group, level, use })
export const SCALES: ScaleType[] = [
  st('major', 'Major', [0, 2, 4, 5, 7, 9, 11], 'Essentials', 1, 'The reference for every other scale, and most songs.'),
  st('minor', 'Natural minor', [0, 2, 3, 5, 7, 8, 10], 'Essentials', 1, 'Minor-key pop, rock and film.'),
  st('harmonicMinor', 'Harmonic minor', [0, 2, 3, 5, 7, 8, 11], 'Essentials', 2, 'Gives minor keys a strong V7 chord.'),
  st('melodicMinor', 'Melodic minor', [0, 2, 3, 5, 7, 9, 11], 'Essentials', 3, 'Jazz minor, smooth ascending lines.'),
  st('majorPent', 'Major pentatonic', [0, 2, 4, 7, 9], 'Pentatonic & blues', 1, 'Runs in country, gospel, highlife and pop.'),
  st('minorPent', 'Minor pentatonic', [0, 3, 5, 7, 10], 'Pentatonic & blues', 1, 'Rock, blues and R&B solos.'),
  st('blues', 'Blues', [0, 3, 5, 6, 7, 10], 'Pentatonic & blues', 2, 'Minor pentatonic plus the blue note.'),
  st('majorBlues', 'Major blues', [0, 2, 3, 4, 7, 9], 'Pentatonic & blues', 3, 'Gospel and country licks.'),
  st('dorian', 'Dorian', [0, 2, 3, 5, 7, 9, 10], 'Modes', 3, 'Funk, soul, and minor jazz vamps.'),
  st('phrygian', 'Phrygian', [0, 1, 3, 5, 7, 8, 10], 'Modes', 3, 'Spanish and dark cinematic colour.'),
  st('lydian', 'Lydian', [0, 2, 4, 6, 7, 9, 11], 'Modes', 3, 'Film wonder, over maj7♯11.'),
  st('mixolydian', 'Mixolydian', [0, 2, 4, 5, 7, 9, 10], 'Modes', 3, 'Rock, praise breaks, dominant chords.'),
  st('locrian', 'Locrian', [0, 1, 3, 5, 6, 8, 10], 'Modes', 4, 'Over half-diminished chords.'),
  st('bebop', 'Bebop dominant', [0, 2, 4, 5, 7, 9, 10, 11], 'Jazz & beyond', 4, 'Keeps chord tones on the beat in swing lines.'),
  st('altered', 'Altered', [0, 1, 3, 4, 6, 8, 10], 'Jazz & beyond', 5, 'Over altered dominants.'),
  st('lydianDom', 'Lydian dominant', [0, 2, 4, 6, 7, 9, 10], 'Jazz & beyond', 5, 'Over tritone substitutes.'),
  st('wholeTone', 'Whole tone', [0, 2, 4, 6, 8, 10], 'Jazz & beyond', 4, 'Dreamy runs over augmented chords.'),
  st('dimHW', 'Diminished (half-whole)', [0, 1, 3, 4, 6, 7, 9, 10], 'Jazz & beyond', 5, 'Over 13♭9 chords.'),
  st('chromatic', 'Chromatic', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 'Jazz & beyond', 2, 'Finger fluency and passing notes.'),
  st('hungarian', 'Hungarian minor', [0, 2, 3, 6, 7, 8, 11], 'World', 4, 'Dramatic Eastern European colour.'),
  st('hijaz', 'Hijaz (Phrygian dominant)', [0, 1, 4, 5, 7, 8, 10], 'World', 4, 'Middle Eastern and flamenco melodies.'),
  st('hirajoshi', 'Hirajoshi', [0, 2, 3, 7, 8], 'World', 4, 'Japanese pentatonic.'),
]
export const SCALE_BY_ID: Record<string, ScaleType> = Object.fromEntries(SCALES.map(s => [s.id, s]))
export const keyScale = (k: Key) => SCALE_BY_ID[k.mode].intervals.map(i => mod12(k.tonic + i))

/** Standard one-octave fingerings (including the top note), indexed by tonic pitch class. */
const MAJ_RH = ['12312345', '23123412', '12312345', '31234123', '12312345', '12341234', '23412312', '12312345', '34123123', '12312345', '41231234', '12312345']
const MAJ_LH = ['54321321', '32143213', '54321321', '32143213', '54321321', '54321321', '43213214', '54321321', '32143213', '54321321', '32143213', '43214321']
const MIN_RH = ['12312345', '34123123', '12312345', '31234123', '12312345', '12341234', '34123123', '12312345', '34123123', '12312345', '41231234', '12312345']
const MIN_LH = ['54321321', '32143213', '54321321', '21432132', '54321321', '54321321', '43213214', '54321321', '32143213', '54321321', '21321432', '43214321']
export function scaleFingering(tonic: number, scaleId: string, hand: 'R' | 'L'): number[] | null {
  const t = scaleId === 'major' ? (hand === 'R' ? MAJ_RH : MAJ_LH)
    : scaleId === 'minor' || scaleId === 'harmonicMinor' ? (hand === 'R' ? MIN_RH : MIN_LH) : null
  return t ? [...t[mod12(tonic)]].map(Number) : null
}

// ─────────────────── Harmony inside a key ───────────────────
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII']
const MAJ_DEG = [0, 2, 4, 5, 7, 9, 11]
/** Roman numeral of a chord, measured against the major scale of the tonic. */
export function roman(c: Chord, k: Key) {
  const iv = mod12(c.root - k.tonic)
  const ref = SCALE_BY_ID[k.mode].intervals
  let i = ref.indexOf(iv), acc = ''
  if (i < 0) {
    i = MAJ_DEG.indexOf(iv)
    if (i < 0) { i = ref.indexOf(mod12(iv + 1)); acc = '♭'; if (i < 0) { i = ref.indexOf(mod12(iv - 1)); acc = '♯' } }
    else if (k.mode === 'minor') acc = '♮'
  }
  const t = CHORD_BY_ID[c.type]
  const minorish = t.intervals.includes(3) && !t.intervals.includes(4)
  const sym = minorish ? t.symbol.replace(/^m(?!aj)/, '') : t.symbol
  return acc + (minorish ? ROMAN[i].toLowerCase() : ROMAN[i]) + sym
}

const DIA: Record<Mode, { tri: string[]; sev: string[]; role: string[] }> = {
  major: { tri: ['maj', 'min', 'min', 'maj', 'maj', 'min', 'dim'], sev: ['maj7', 'm7', 'm7', 'maj7', '7', 'm7', 'm7b5'], role: ['Home', 'Away', 'Home-ish', 'Away', 'Tension', 'Home-ish', 'Tension'] },
  minor: { tri: ['min', 'dim', 'maj', 'min', 'min', 'maj', 'maj'], sev: ['m7', 'm7b5', 'maj7', 'm7', 'm7', 'maj7', '7'], role: ['Home', 'Away', 'Home-ish', 'Away', 'Tension', 'Away', 'Tension'] },
}
export const diatonic = (k: Key, sevenths = false) =>
  SCALE_BY_ID[k.mode].intervals.map((iv, i) => {
    const chord: Chord = { root: mod12(k.tonic + iv), type: DIA[k.mode][sevenths ? 'sev' : 'tri'][i] }
    return { chord, roman: roman(chord, k), role: DIA[k.mode].role[i] }
  })

// ───────────────────────── Voicings ─────────────────────────
export type Voicing = 'close' | 'inv1' | 'inv2' | 'inv3' | 'open' | 'shell' | 'rootlessA' | 'rootlessB' | 'drop2' | 'twoHand'
export const VOICINGS: { id: Voicing; name: string; about: string; minTones: number }[] = [
  { id: 'close', name: 'Root position', about: 'Notes stacked from the root.', minTones: 2 },
  { id: 'inv1', name: '1st inversion', about: 'Third on the bottom.', minTones: 3 },
  { id: 'inv2', name: '2nd inversion', about: 'Fifth on the bottom.', minTones: 3 },
  { id: 'inv3', name: '3rd inversion', about: 'Seventh on the bottom.', minTones: 4 },
  { id: 'twoHand', name: 'Two hands', about: 'Root and fifth in the left, colour in the right.', minTones: 3 },
  { id: 'open', name: 'Open spread', about: 'Root, fifth, then the third an octave up. Ballads.', minTones: 3 },
  { id: 'shell', name: 'Shell', about: 'Root, third and seventh only. Start of jazz comping.', minTones: 4 },
  { id: 'rootlessA', name: 'Rootless A', about: 'From the third: 3-5-7-9. Let the bass play the root.', minTones: 4 },
  { id: 'rootlessB', name: 'Rootless B', about: 'From the seventh: 7-9-3-5.', minTones: 4 },
  { id: 'drop2', name: 'Drop 2', about: 'Second note from the top moved down an octave.', minTones: 4 },
]
/** MIDI notes for a chord in the given voicing, rooted near `base`. */
export function voice(c: Chord, v: Voicing = 'close', base = 60): number[] {
  const iv = CHORD_BY_ID[c.type].intervals
  let r = base + mod12(c.root - base)
  if (r - base > 6) r -= 12
  const close = iv.map(i => r + i)
  const has = (...xs: number[]) => xs.find(x => iv.some(i => mod12(i) === x))
  const third = has(4, 3, 5, 2) ?? 7, fifth = has(7, 6, 8) ?? 7, sev = has(11, 10, 9) ?? 12, nine = has(2, 1, 3) ?? 2
  const sorted = (a: number[]) => [...new Set(a)].sort((x, y) => x - y)
  const invert = (n: number) => {
    const pcs = sorted(iv.map(i => r + mod12(i)))
    for (let i = 0; i < n; i++) pcs.push(pcs.shift()! + 12)
    return pcs
  }
  let notes: number[]
  switch (v) {
    case 'inv1': notes = invert(1); break
    case 'inv2': notes = invert(2); break
    case 'inv3': notes = invert(3); break
    case 'open': notes = sorted([r - 12, r - 12 + fifth, r + third, ...(iv.length > 3 ? [r + sev] : [])]); break
    case 'shell': notes = sorted([r - 12, r - 12 + third, r - 12 + sev]); break
    case 'rootlessA': notes = sorted([r + third, r + fifth, r + sev, r + 12 + nine]); break
    case 'rootlessB': notes = sorted([r - 12 + sev, r + nine, r + third, r + fifth]); break
    case 'drop2': { const a = invert(0); if (a.length > 2) a[a.length - 2] -= 12; notes = sorted(a); break }
    case 'twoHand': notes = sorted([r - 24, r - 24 + fifth, ...iv.filter(i => i !== 0).map(i => (i > 12 ? r + i - 12 : r + i))]); break
    default: notes = close
  }
  if (c.bass !== undefined && c.bass !== c.root) {
    let b = Math.min(...notes) - 1
    while (mod12(b) !== c.bass) b--
    notes = [b, ...notes]
  }
  return notes
}
/** Pick the inversion that moves the hand least from the previous chord. */
export function voiceLead(c: Chord, prev: number[] | null, base = 60): number[] {
  const n = new Set(CHORD_BY_ID[c.type].intervals.map(mod12)).size
  const plain = { root: c.root, type: c.type }
  const opts: number[][] = []
  for (const v of (['close', 'inv1', 'inv2', 'inv3'] as Voicing[]).slice(0, Math.max(1, n)))
    for (const sh of [-12, 0, 12]) opts.push(voice(plain, v, base).map(x => x + sh))
  const target = prev ?? [base, base + 4, base + 7]
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length
  const cost = (o: number[]) =>
    o.reduce((s, x) => s + Math.min(...target.map(t => Math.abs(t - x))), 0) +
    Math.abs(mean(o) - mean(target)) + Math.abs(mean(o) - (base + 4)) * 0.4 + (o[o.length - 1] - o[0] > 14 ? 6 : 0)
  return opts.sort((a, b) => cost(a) - cost(b))[0]
}

export const midiToFreq = (m: number) => 440 * 2 ** ((m - 69) / 12)
export const freqToMidi = (f: number) => 69 + 12 * Math.log2(f / 440)
