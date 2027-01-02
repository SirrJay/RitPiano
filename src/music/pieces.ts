// Public-domain repertoire. Melody and chords are stored once; the left hand is arranged to the player's level.
import { CHORD_TYPES, mod12, voice, type Chord, type Key } from './theory'
import { GENRE_OF, MORE, type Genre } from './more'

export interface RollNote { m: number; t: number; d: number; hand: 'L' | 'R'; v?: number }
export interface Score { title: string; bpm: number; meter: number; notes: RollNote[]; length: number; chords: { t: number; c: Chord }[]; /** Beats before the first full bar. */ pickup?: number }
export type LeftHand = 'none' | 'root' | 'block' | 'broken' | 'alberti' | 'octaves' | 'stride'
export const LEFT_HANDS: { id: LeftHand; name: string; level: number }[] = [
  { id: 'none', name: 'Melody only', level: 1 }, { id: 'root', name: 'Single bass notes', level: 1 }, { id: 'block', name: 'Block chords', level: 2 },
  { id: 'broken', name: 'Broken chords', level: 2 }, { id: 'alberti', name: 'Alberti bass', level: 3 }, { id: 'octaves', name: 'Octaves', level: 3 }, { id: 'stride', name: 'Stride', level: 4 },
]
export interface Piece { id: string; title: string; by: string; level: 1 | 2 | 3 | 4 | 5; key: Key; meter: 3 | 4; bpm: number; pickup?: number; melody?: string; chords?: string; lh?: LeftHand; raw?: () => RollNote[]; teaches: string }

const LET: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
export function parseNote(s: string) { const m = /^([A-G])([#b]?)(-?\d)$/.exec(s)!; return LET[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] + 1) * 12 }
const TYPE_ALIAS: Record<string, string> = { '': 'maj', m: 'min', '7': '7', maj7: 'maj7', m7: 'm7', dim: 'dim', '7b9': '7b9' }
export function parseChord(s: string): Chord | null {
  const m = /^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?$/.exec(s)
  if (!m) return null
  const pc = (l: string, a: string) => mod12(LET[l] + (a === '#' ? 1 : a === 'b' ? -1 : 0))
  return { root: pc(m[1], m[2]), type: TYPE_ALIAS[m[3]] ?? CHORD_TYPES.find(t => t.symbol === m[3] || t.id === m[3])?.id ?? 'maj', bass: m[4] ? pc(m[4], m[5]) : undefined }
}
const seq = (rows: string[], each: (n: number[], i: number) => RollNote[]) => rows.flatMap((r, i) => each(r.split(' ').map(parseNote), i))

export const PIECES: Piece[] = [
  { id: 'mary', title: 'Mary Had a Little Lamb', by: 'Traditional', level: 1, key: { tonic: 0, mode: 'major' }, meter: 4, bpm: 92, teaches: 'Three neighbouring fingers',
    melody: 'E4 D4 C4 D4 E4 E4 E4:2 D4 D4 D4:2 E4 G4 G4:2 E4 D4 C4 D4 E4 E4 E4 E4 D4 D4 E4 D4 C4:4', chords: 'C|C|G|C|C|C|G|C' },
  { id: 'ode', title: 'Ode to Joy', by: 'Beethoven', level: 1, key: { tonic: 0, mode: 'major' }, meter: 4, bpm: 96, teaches: 'Five-finger position',
    melody: 'E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4:1.5 D4:.5 D4:2 E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4:1.5 C4:.5 C4:2', chords: 'C|G|C|G|C|G|C|G C' },
  { id: 'twinkle', title: 'Twinkle, Twinkle', by: 'Traditional', level: 1, key: { tonic: 0, mode: 'major' }, meter: 4, bpm: 92, teaches: 'Reaching a fifth, chord changes',
    melody: 'C4 C4 G4 G4 A4 A4 G4:2 F4 F4 E4 E4 D4 D4 C4:2 G4 G4 F4 F4 E4 E4 D4:2 G4 G4 F4 F4 E4 E4 D4:2 C4 C4 G4 G4 A4 A4 G4:2 F4 F4 E4 E4 D4 D4 C4:2', chords: 'C|F C|F C|G C|C F|C G|C F|C G|C|F C|F C|G C' },
  { id: 'jingle', title: 'Jingle Bells', by: 'J. Pierpont', level: 1, key: { tonic: 0, mode: 'major' }, meter: 4, bpm: 112, teaches: 'Repeated notes, dotted rhythm',
    melody: 'E4 E4 E4:2 E4 E4 E4:2 E4 G4 C4:1.5 D4:.5 E4:4 F4 F4 F4:1.5 F4:.5 F4 E4 E4 E4:.5 E4:.5 E4 D4 D4 E4 D4:2 G4:2 E4 E4 E4:2 E4 E4 E4:2 E4 G4 C4:1.5 D4:.5 E4:4 F4 F4 F4:1.5 F4:.5 F4 E4 E4 E4:.5 E4:.5 G4 G4 F4 D4 C4:4', chords: 'C|C|C|C|F|C|D7|G|C|C|C|C|F|C|G7|C' },
  { id: 'saints', title: 'When the Saints', by: 'Traditional', level: 2, key: { tonic: 0, mode: 'major' }, meter: 4, bpm: 120, pickup: 3, teaches: 'Pickup notes, I–IV–V',
    melody: 'C4 E4 F4 G4:4 r C4 E4 F4 G4:4 r C4 E4 F4 G4:2 E4:2 C4:2 E4:2 D4:4 r E4 E4 D4 C4:3 C4 E4:2 G4 G4 F4:4 F4:2 E4 F4 G4:2 E4:2 C4:2 D4:2 C4:4 r:4', chords: 'C|C|C|C|C|C|G7|G7|C|C7|F|F|C|G7|C|C' },
  { id: 'grace', title: 'Amazing Grace', by: 'Traditional', level: 2, key: { tonic: 7, mode: 'major' }, meter: 3, bpm: 84, pickup: 1, teaches: 'Triple time, singing tone',
    melody: 'D4 G4:2 B4:.5 G4:.5 B4:2 A4 G4:2 E4 D4:2 D4 G4:2 B4:.5 G4:.5 B4:2 A4 D5:3 r:2 B4 D5:2 B4:.5 G4:.5 B4:2 A4 G4:2 E4 D4:2 D4 G4:2 B4:.5 G4:.5 B4:2 A4 G4:3 r:3', chords: 'G|G7|C|G|G|Em|D|D7|G|G7|C|G|Em|D7|G|G', lh: 'broken' },
  { id: 'silent', title: 'Silent Night', by: 'F. X. Gruber', level: 2, key: { tonic: 0, mode: 'major' }, meter: 3, bpm: 92, teaches: 'Lilting dotted rhythm, wide reach',
    melody: 'G4:1.5 A4:.5 G4 E4:3 G4:1.5 A4:.5 G4 E4:3 D5:2 D5 B4:3 C5:2 C5 G4:3 A4:2 A4 C5:1.5 B4:.5 A4 G4:1.5 A4:.5 G4 E4:3 A4:2 A4 C5:1.5 B4:.5 A4 G4:1.5 A4:.5 G4 E4:3 D5:2 D5 F5:1.5 D5:.5 B4 C5:3 E5:3 C5 G4 E4 G4:1.5 F4:.5 D4 C4:3 r:3', chords: 'C|C|C|C|G7|G7|C|C|F|F|C|C|F|F|C|C|G7|G7|C|C|C|G7|C|C', lh: 'broken' },
  { id: 'minuet', title: 'Minuet in G', by: 'C. Petzold', level: 3, key: { tonic: 7, mode: 'major' }, meter: 3, bpm: 112, teaches: 'Eighth-note runs, hand shifts',
    melody: 'D5 G4:.5 A4:.5 B4:.5 C5:.5 D5 G4 G4 E5 C5:.5 D5:.5 E5:.5 F#5:.5 G5 G4 G4 C5 D5:.5 C5:.5 B4:.5 A4:.5 B4 C5:.5 B4:.5 A4:.5 G4:.5 F#4 G4:.5 A4:.5 B4:.5 G4:.5 A4:3 D5 G4:.5 A4:.5 B4:.5 C5:.5 D5 G4 G4 E5 C5:.5 D5:.5 E5:.5 F#5:.5 G5 G4 G4 C5 D5:.5 C5:.5 B4:.5 A4:.5 B4 C5:.5 B4:.5 A4:.5 G4:.5 A4 B4:.5 A4:.5 G4:.5 F#4:.5 G4:3', chords: 'G|G|C|G|C|G|D|D|G|G|C|G|C|G|D7|G' },
  { id: 'greensleeves', title: 'Greensleeves', by: 'Traditional', level: 3, key: { tonic: 9, mode: 'minor' }, meter: 3, bpm: 126, pickup: 1, teaches: 'Minor key, raised 7th',
    melody: 'A4 C5:2 D5 E5:1.5 F5:.5 E5 D5:2 B4 G4:1.5 A4:.5 B4 C5:2 A4 A4:1.5 G#4:.5 A4 B4:2 G#4 E4:2 A4 C5:2 D5 E5:1.5 F5:.5 E5 D5:2 B4 G4:1.5 A4:.5 B4 C5:1.5 B4:.5 A4 G#4:1.5 F#4:.5 G#4 A4:3 r:3', chords: 'Am|C|G|Em|Am|F|E|E|Am|C|G|Em|Am|E|Am|Am', lh: 'broken' },
  { id: 'canon', title: 'Canon in D', by: 'J. Pachelbel', level: 3, key: { tonic: 2, mode: 'major' }, meter: 4, bpm: 76, teaches: 'Eight-chord cycle, legato',
    melody: 'F#5:2 E5:2 D5:2 C#5:2 B4:2 A4:2 B4:2 C#5:2 D5:2 C#5:2 B4:2 A4:2 G4:2 F#4:2 G4:2 E4:2 D5 F#5 A5 G5 F#5 D5 F#5 E5 D5 B4 D5 A5 G5 B5 A5 G5 F#5:4', chords: 'D A|Bm F#m|G D|G A|D A|Bm F#m|G D|G A|D A|Bm F#m|G D|G A|D', lh: 'broken' },
  { id: 'elise', title: 'Für Elise (opening)', by: 'Beethoven', level: 3, key: { tonic: 9, mode: 'minor' }, meter: 3, bpm: 132, pickup: 1, teaches: 'Hand-to-hand arpeggios',
    melody: 'E5:.5 D#5:.5 E5:.5 D#5:.5 E5:.5 B4:.5 D5:.5 C5:.5 A4 r:.5 C4:.5 E4:.5 A4:.5 B4 r:.5 E4:.5 G#4:.5 B4:.5 C5 r:.5 E4:.5 E5:.5 D#5:.5 E5:.5 D#5:.5 E5:.5 B4:.5 D5:.5 C5:.5 A4 r:.5 C4:.5 E4:.5 A4:.5 B4 r:.5 E4:.5 C5:.5 B4:.5 A4:3', chords: '-|Am|E|Am|-|Am|E|Am', lh: 'broken' },
  { id: 'gymno', title: 'Gymnopédie No. 1 (opening)', by: 'E. Satie', level: 3, key: { tonic: 2, mode: 'major' }, meter: 3, bpm: 76, teaches: 'Maj7 colour, quiet leaps',
    melody: 'r:3 r:3 r:3 r:3 r F#5 A5 G5 F#5 C#5 B4 C#5 D5 A4:3 F#4:12', chords: 'Gmaj7|Dmaj7|Gmaj7|Dmaj7|Gmaj7|Dmaj7|Gmaj7|Dmaj7|Gmaj7|Dmaj7|Gmaj7|Dmaj7', lh: 'stride' },
  { id: 'prelude', title: 'Prelude in C (opening)', by: 'J. S. Bach', level: 4, key: { tonic: 0, mode: 'major' }, meter: 4, bpm: 66, teaches: 'Flowing broken chords across both hands',
    raw: () => [...seq(['C4 E4 G4 C5 E5', 'C4 D4 A4 D5 F5', 'B3 D4 G4 D5 F5', 'C4 E4 G4 C5 E5', 'C4 E4 A4 E5 A5', 'C4 D4 F#4 A4 D5', 'B3 D4 G4 D5 G5', 'B3 C4 E4 G4 C5', 'A3 C4 E4 G4 C5', 'D3 A3 D4 F#4 C5', 'G3 B3 D4 G4 B4'], (n, b) =>
      [0, 2].flatMap(h => [0, 1, 2, 3, 4, 2, 3, 4].map((x, i): RollNote => ({ m: n[x], t: b * 4 + h + i / 4, d: i === 0 ? 2 : i === 1 ? 1.75 : 0.25, hand: i < 2 ? 'L' : 'R' }))))] },
  { id: 'entertainer', title: 'The Entertainer (theme)', by: 'Scott Joplin', level: 4, key: { tonic: 0, mode: 'major' }, meter: 4, bpm: 108, pickup: 1, teaches: 'Syncopation over stride',
    melody: 'D4:.5 D#4:.5 E4:.5 C5 E4:.5 C5 E4:.5 C5:.5 C5:2.5 C5:.5 D5:.5 D#5:.5 E5:.5 C5:.5 D5:.5 E5 B4:.5 D5 C5:3 D4:.5 D#4:.5 E4:.5 C5 E4:.5 C5 E4:.5 C5:.5 C5:3 A4:.5 G4:.5 F#4:.5 A4:.5 C5:.5 E5 D5:.5 C5:.5 A4:.5 D5:3 D4:.5 D#4:.5 E4:.5 C5 E4:.5 C5 E4:.5 C5:.5 C5:2.5 C5:.5 D5:.5 D#5:.5 E5:.5 C5:.5 D5:.5 E5 B4:.5 D5 C5:4', chords: 'C C7|F C|C G7|C|C C7|F C|D7|G7|C C7|F C|C G7|C', lh: 'stride' },
  { id: 'moonlight', title: 'Moonlight Sonata (opening)', by: 'Beethoven', level: 4, key: { tonic: 1, mode: 'minor' }, meter: 4, bpm: 54, teaches: 'Even triplets over deep octaves',
    raw: () => {
      const bars: [string[], [string, number][]][] = [
        [['G#3 C#4 E4', 'G#3 C#4 E4', 'G#3 C#4 E4', 'G#3 C#4 E4'], [['C#2 C#3', 4]]], [['G#3 C#4 E4', 'G#3 C#4 E4', 'G#3 C#4 E4', 'G#3 C#4 E4'], [['B1 B2', 4]]],
        [['A3 C#4 E4', 'A3 C#4 E4', 'A3 D4 F#4', 'A3 D4 F#4'], [['A1 A2', 2], ['F#1 F#2', 2]]], [['G#3 C4 F#4', 'G#3 C#4 E4', 'G#3 C#4 D#4', 'F#3 C4 D#4'], [['G#1 G#2', 4]]], [['E3 G#3 C#4', 'G#3 C#4 E4', 'G#3 C#4 E4', 'G#3 C#4 E4'], [['C#2 C#3', 4]]]]
      return bars.flatMap(([tr, bs], b) => {
        let t = b * 4
        return [...tr.flatMap((g, i) => g.split(' ').map((n, k): RollNote => ({ m: parseNote(n), t: b * 4 + i + k / 3, d: 1 / 3, hand: 'R' }))),
          ...bs.flatMap(([n, d]) => { const r = n.split(' ').map((x): RollNote => ({ m: parseNote(x), t, d, hand: 'L' })); t += d; return r })]
      })
    } },
  { id: 'boogie', title: 'Twelve-Bar Boogie', by: 'RitPiano', level: 5, key: { tonic: 0, mode: 'major' }, meter: 4, bpm: 132, teaches: 'Boogie left hand against blues riffs',
    raw: () => [0, 0, 0, 0, 5, 5, 0, 0, 7, 5, 0, 0].flatMap((r, b) => [
      ...[0, 4, 7, 9, 10, 9, 7, 4].map((x, i): RollNote => ({ m: 36 + r + x, t: b * 4 + i / 2, d: 0.5, hand: 'L' })),
      ...(b % 2 === 0 ? [[75, 0, 0.5], [76, 0.5, 0.5], [79, 1, 1], [82, 2.5, 0.5], [79, 3, 1]] : [[72, 0, 0.5], [75, 0.5, 0.5], [72, 1.5, 0.5], [70, 2, 1], [72, 3, 1]]).map(([m, t, d]): RollNote => ({ m: m + (r === 5 && b % 2 === 0 ? -7 + 5 : 0) + (r === 7 ? -5 : 0), t: b * 4 + t, d, hand: 'R' })),
    ]) },
  ...MORE,
]
export const genreOf = (p: Piece): Genre => (p as { genre?: Genre }).genre ?? GENRE_OF[p.id]

export function leftHand(c: Chord, t: number, d: number, meter: number, style: LeftHand): RollNote[] {
  const close = voice({ root: c.root, type: c.type }, 'close', 50).slice(0, 4), r = close[0], low = (c.bass === undefined ? r : 36 + c.bass) - (r > 47 ? 12 : 0)
  const N = (m: number, a: number, b: number): RollNote => ({ m, t: t + a, d: b, hand: 'L', v: 0.5 })
  const three = [close[0], close[1], close[close.length - 1]], out: RollNote[] = []
  switch (style) {
    case 'none': return []
    case 'root': return [N(r, 0, d)]
    case 'block': return close.map(m => N(m, 0, d))
    case 'octaves': for (let b = 0; b < d; b += 2) out.push(N(low, b, Math.min(2, d - b)), N(low + 12, b, Math.min(2, d - b))); return out
    case 'broken': for (let b = 0; b < d; b++) out.push(N(meter === 3 ? three[b % 3] : [three[0], three[2], three[1], three[2]][b % 4], b, 1)); return out
    case 'alberti': for (let i = 0; i < d * 2; i++) out.push(N([three[0], three[2], three[1], three[2]][i % 4], i / 2, 0.5)); return out
    case 'stride': for (let b = 0; b < d; b++) if (meter === 3 ? b % 3 === 0 : b % 2 === 0) out.push(N(low > 47 ? low - 12 : low, b, 1)); else close.forEach(m => out.push(N(m, b, 1))); return out
  }
}

/** Arrange a piece in the chosen key with the chosen left hand. */
export function arrange(p: Piece, tonic: number, lh: LeftHand = p.lh ?? 'block'): Score {
  let sh = mod12(tonic - p.key.tonic)
  if (sh > 6) sh -= 12
  const pick = p.pickup ?? 0
  if (p.raw) {
    const notes = p.raw().map(n => ({ ...n, m: n.m + sh }))
    return { title: p.title, bpm: p.bpm, meter: p.meter, notes, length: Math.max(...notes.map(n => n.t + n.d)), chords: [] }
  }
  const notes: RollNote[] = [], chords: Score['chords'] = []
  let t = 0
  for (const k of p.melody!.split(' ')) { const [n, d = '1'] = k.split(':'); if (n !== 'r') notes.push({ m: parseNote(n) + sh, t, d: +d, hand: 'R' }); t += +d }
  const length = t
  p.chords!.split('|').forEach((bar, i) => {
    const cs = bar.split(' ')
    cs.forEach((s, k) => {
      const c = parseChord(s), d = p.meter / cs.length, at = pick + i * p.meter + k * d
      if (!c || at >= length) return
      const tc: Chord = { root: mod12(c.root + sh), type: c.type, bass: c.bass === undefined ? undefined : mod12(c.bass + sh) }
      chords.push({ t: at, c: tc })
      // Keep the left hand below the melody so the hands never fight for a key.
      const top = Math.min(...notes.filter(n => n.hand === 'R' && n.t < at + d && n.t + n.d > at).map(n => n.m), 127), L = leftHand(tc, at, d, p.meter, lh), drop = Math.max(...L.map(n => n.m), 0) >= top && Math.min(...L.map(n => n.m)) >= 36 ? 12 : 0
      notes.push(...L.map(n => ({ ...n, m: n.m - drop })))
    })
  })
  return { title: p.title, bpm: p.bpm, meter: p.meter, notes: notes.sort((a, b) => a.t - b.t), length, chords, ...(pick ? { pickup: pick } : {}) }
}

// ───────────────────────── MIDI files ─────────────────────────
export function readMidi(buf: ArrayBuffer, title: string): Score {
  const d = new DataView(buf)
  const str = (o: number) => String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3))
  if (buf.byteLength < 14 || str(0) !== 'MThd') throw new Error('This isn’t a MIDI file.')
  const nt = d.getUint16(10), div = d.getUint16(12)
  if (div & 0x8000) throw new Error('This MIDI file uses a film timecode format that isn’t supported.')
  let o = 8 + d.getUint32(4), bpm = 120, gotTempo = false, meter = 4
  const tracks: RollNote[][] = []
  for (let k = 0; k < nt && o + 8 <= buf.byteLength; k++) {
    const end = Math.min(buf.byteLength, o + 8 + d.getUint32(o + 4))
    let p = o + 8, t = 0, st = 0
    const open = new Map<number, { t: number; v: number }>(), notes: RollNote[] = []
    const vl = () => { let v = 0, b; do { b = d.getUint8(p++); v = (v << 7) | (b & 127) } while (b & 128); return v }
    while (p < end) {
      t += vl()
      const b = d.getUint8(p)
      if (b & 128) { st = b; p++ }
      if (st === 0xff) {
        const type = d.getUint8(p++), len = vl()
        if (type === 0x51 && !gotTempo) { bpm = Math.round(6e7 / ((d.getUint8(p) << 16) | d.getUint16(p + 1))); gotTempo = true }
        if (type === 0x58 && d.getUint8(p) === 3) meter = 3
        p += len
      } else if (st === 0xf0 || st === 0xf7) p += vl()
      else {
        const cmd = st & 0xf0, a = d.getUint8(p++), v = cmd === 0xc0 || cmd === 0xd0 ? 0 : d.getUint8(p++)
        if ((st & 15) === 9) continue // drums
        if (cmd === 0x90 && v) open.set(a, { t, v })
        else if (cmd === 0x80 || cmd === 0x90) { const s = open.get(a); if (s) { notes.push({ m: a, t: s.t / div, d: Math.max(0.1, (t - s.t) / div), hand: 'R', v: s.v / 127 }); open.delete(a) } }
      }
    }
    if (notes.length) tracks.push(notes)
    o = end
  }
  if (!tracks.length) throw new Error('This MIDI file has no piano notes in it.')
  const avg = (n: RollNote[]) => n.reduce((s, x) => s + x.m, 0) / n.length
  if (tracks.length === 2) { const low = avg(tracks[0]) < avg(tracks[1]) ? 0 : 1; tracks[low].forEach(n => (n.hand = 'L')) }
  else tracks.flat().forEach(n => (n.hand = n.m < 60 ? 'L' : 'R'))
  const notes = tracks.flat().filter(n => n.m >= 21 && n.m <= 108).sort((a, b) => a.t - b.t), first = Math.floor(notes[0].t)
  notes.forEach(n => (n.t -= first))
  return { title, bpm, meter, notes, length: Math.max(...notes.map(n => n.t + n.d)), chords: [] }
}
/** Write chords out as a standard MIDI file. */
export function writeMidi(ev: { t0: number; t1: number; notes: number[] }[], bpm: number): Blob {
  const TPQ = 480, tk = (s: number) => Math.round((s * bpm * TPQ) / 60), e: [number, number[]][] = []
  for (const x of ev) for (const n of x.notes) e.push([tk(x.t0), [0x90, n, 80]], [tk(x.t1) - 5, [0x80, n, 0]])
  e.sort((a, b) => a[0] - b[0] || a[1][0] - b[1][0])
  const vl = (v: number) => { const o = [v & 127]; while ((v >>= 7)) o.unshift((v & 127) | 128); return o }
  const us = Math.round(6e7 / bpm), tr = [0, 0xff, 0x51, 3, us >> 16, (us >> 8) & 255, us & 255]
  let last = 0
  for (const [t, b] of e) { tr.push(...vl(Math.max(0, t - last)), ...b); last = Math.max(t, last) }
  tr.push(0, 0xff, 0x2f, 0)
  const u32 = (n: number) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255]
  return new Blob([new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, TPQ >> 8, TPQ & 255, 0x4d, 0x54, 0x72, 0x6b, ...u32(tr.length), ...tr])], { type: 'audio/midi' })
}
