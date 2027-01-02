import { describe, expect, it, vi } from 'vitest'
vi.hoisted(() => { Object.assign(globalThis, { location: { hash: '' }, addEventListener() {}, localStorage: { getItem: () => null, setItem() {} } }) })
import { ALL_LESSONS, Ctx, text, type Lesson } from '../src/music/curriculum'
import { COURSES, GOSPEL, GOSPEL_LESSONS, THIRTY, TWELVE } from '../src/music/gospel'
import { EXERCISES, twoHands } from '../src/music/exercises'
import { PIECES } from '../src/music/pieces'
import { STYLES } from '../src/music/styles'
import { NUMBER_PRESETS, parseNumbers } from '../src/music/numbers'
import { PATTERNS, markTaps } from '../src/music/rhythm'
import { assess } from '../src/music/assess'
import { chordName, type Key } from '../src/music/theory'
import { readInvidious, readPiped, ytId } from '../src/services/youtube'
import { bleMessages } from '../src/audio/input'
import { LOOPS } from '../src/drums/loops'
import { PADS } from '../src/drums/kit'
import { beatProject, fromLoop, hitsOf, newBeat, pat } from '../src/drums/beat'
import { compare, type Take } from '../src/audio/tape'
import { readFont } from '../src/studio/sf2'

const C: Key = { tonic: 0, mode: 'major' }, every: Lesson[] = [...ALL_LESSONS, ...GOSPEL_LESSONS]
describe('academy', () => {
  it('has unique lessons and courses that only point at real ones', () => {
    const ids = every.map(l => l.id); expect(new Set(ids).size).toBe(ids.length)
    COURSES.forEach(c => { expect(new Set(c.lessons).size, c.id).toBe(c.lessons.length); c.lessons.forEach(l => expect(ids, `${c.id}: ${l}`).toContain(l)) })
    expect(THIRTY).toHaveLength(30); expect(new Set(TWELVE.map(l => l.tonic)).size).toBe(12); expect(GOSPEL.flatMap(u => u.lessons).length).toBeGreaterThanOrEqual(24)
  })
  it('renders every step in all twelve keys inside the keyboard', () => {
    for (const l of every) for (let t = 0; t < 12; t++) { const c = new Ctx({ tonic: l.tonic ?? t, mode: l.mode ?? 'major' }); for (const s of l.steps) {
      const notes = s.t === 'play' ? s.seq(c) : s.t === 'read' ? [...(s.hear?.(c) ?? []), ...(s.show ? [s.show(c)] : [])] : s.t === 'quiz' ? s.hear?.(c) ?? [] : []
      notes.flat().forEach(n => { if (!(Number.isInteger(n) && n >= 21 && n <= 108)) throw new Error(`${l.id} in ${t}: ${n}`) })
      if (s.t === 'play') { expect(notes.length, l.id).toBeGreaterThan(0); notes.forEach(g => expect(g.length, l.id).toBeGreaterThan(0)); const f = s.fingers?.(c); if (f) expect(f.length, l.id).toBe(notes.length) }
      for (const x of s.t === 'quiz' ? [s.q, s.why, ...s.a] : [s.h, s.p]) expect(text(x, c), l.id).not.toMatch(/undefined|NaN|^$/)
      if (s.t === 'quiz') { expect(s.a[s.c]).toBeDefined(); expect(new Set(s.a.map(a => text(a, c))).size, l.id).toBe(s.a.length) }
    } }
  })
  it('only links to pages that exist', () => {
    const tools = ['pieces', 'scales', 'chords', 'styles', 'ear', 'reading', 'notation', 'rhythm', 'free', 'technique', 'progressions', 'chordquiz'], tops = ['home', 'songs', 'learn', 'practice', 'drums', 'sounds', 'record', 'studio', 'key', 'connect', 'piece']
    for (const l of every) for (const s of l.steps) if (s.t === 'go') { const [a, b, c] = s.to.split('/'); expect(tops, s.to).toContain(a); if (a === 'practice') { expect(tools, s.to).toContain(b); if (b === 'styles' && c) expect(STYLES.map(x => x.id)).toContain(c) } if (a === 'piece') expect(PIECES.map(p => p.id)).toContain(b) }
  })
})
describe('practice', () => {
  it('reads progressions by number in any key', () => {
    const n = (t: string, k: Key = C, r: 0 | 1 | 2 = 0) => parseNumbers(t, k, r)?.map(c => chordName(c))
    expect(n('1 4 5 1')).toEqual(['C', 'F', 'G', 'C']); expect(n('1 5 6 4', { tonic: 2, mode: 'major' })).toEqual(['D', 'A', 'Bm', 'G']); expect(n('6 2 5 1', C, 1)).toEqual(['Am7', 'Dm7', 'G7', 'Cmaj7']); expect(n('1/3')).toEqual(['C/E']); expect(n('9 x')).toBeUndefined()
    NUMBER_PRESETS.forEach(p => { for (let t = 0; t < 12; t++) expect(parseNumbers(p[1], { tonic: t, mode: 'major' }), p[0]).toBeTruthy() })
  })
  it('gives each exercise a playable fingering', () => {
    for (const e of EXERCISES) for (let t = 0; t < 12; t++) for (const h of ['L', 'R'] as const) for (const mode of ['major', 'minor'] as const) { const n = e.make({ tonic: t, mode }, h); if (!n) continue; expect(n.length).toBeGreaterThan(2); n.forEach(x => { expect(x.m.length, e.id).toBe(x.f.length); expect(new Set(x.f).size).toBe(x.f.length); x.f.forEach(f => expect(f >= 1 && f <= 5, `${e.id} ${t} ${h}`).toBe(true)); x.m.forEach(m => expect(m >= 21 && m <= 108, e.id).toBe(true)); expect(x.d).toBeGreaterThan(0) }) }
    for (const p of ['parallel', 'contrary', 'two-one', 'three-two'] as const) for (let t = 0; t < 12; t++) { const s = twoHands({ tonic: t, mode: 'major' }, p); expect(s.notes.some(n => n.hand === 'L') && s.notes.some(n => n.hand === 'R'), p).toBe(true) }
  })
  it('scores tapping', () => {
    PATTERNS.forEach(p => p.hits.forEach(h => expect(h >= 0 && h < p.meter, p.id).toBe(true)))
    const w = [0, 1, 2, 3]; expect(markTaps(w, w, 90).score).toBe(100); const late = markTaps(w, w.map(x => x + 0.06), 60); expect(late.mean).toBe(60); expect(late.score).toBeLessThan(90); expect(markTaps(w, [], 90).score).toBe(0); expect(markTaps(w, [0, 1, 2, 3, 2.5], 60).extra).toBe(1)
  })
  it('scores a performance by notes, timing and hands', () => {
    const notes = [0, 1, 2, 3].flatMap(t => [{ m: 60, t, d: 1, hand: 'R' as const }, { m: 48, t, d: 1, hand: 'L' as const }]), o = { timed: true, bps: 1, meter: 4 }, full = new Map(notes.map(n => [n, { dt: 0, held: 1 }]))
    expect(assess(notes, full, [], o).score).toBe(100)
    const noLeft = assess(notes, new Map([...full].filter(([n]) => n.hand === 'R')), [], o); expect(noLeft.L.pct).toBe(0); expect(noLeft.R.pct).toBe(100); expect(noLeft.advice.join()).toContain('left hand')
    const late = assess(notes, new Map(notes.map(n => [n, { dt: 0.12, held: 1 }])), [], o); expect(late.timing!.mean).toBe(120); expect(late.score).toBeLessThan(90); expect(assess(notes, full, [1, 2], o).wrong).toBe(2)
  })
  it('compares two takes', () => {
    const t = (shift: number, ms: number[]): Take => ({ id: 'x', name: 'x', at: 0, dur: 9, bpm: 60, meter: 4, trim: [0, 9], notes: ms.map((m, i) => ({ m, t: i + 0.5 + (i % 2) * shift, d: 0.5, v: 0.7 })) }) as unknown as Take
    const r = compare(t(0, [60, 62, 64, 65]), t(0.05, [60, 62, 64, 67])); expect(r.same).toBe(75); expect(r.a.timing).toBeLessThan(r.b.timing)
  })
})
describe('YouTube', () => {
  it('reads both kinds of search answer and every link form', () => {
    expect(readPiped({ items: [{ type: 'stream', url: '/watch?v=abcdefghijk', title: 'T', uploaderName: 'U', duration: 61 }, { type: 'channel', url: '/channel/x' }, { type: 'stream', url: '/watch?v=abcdefghijk', title: 'dup' }] })).toEqual([{ id: 'abcdefghijk', title: 'T', by: 'U', sec: 61 }])
    expect(readInvidious([{ type: 'video', videoId: 'abcdefghijk', title: 'T', author: 'A', lengthSeconds: 5 }, { type: 'playlist' }])).toHaveLength(1); expect(readPiped(null)).toEqual([]); expect(readInvidious({ error: 'x' })).toEqual([])
    for (const u of ['https://youtu.be/abcdefghijk?si=1', 'https://www.youtube.com/watch?app=desktop&v=abcdefghijk', 'https://youtube.com/shorts/abcdefghijk', 'https://m.youtube.com/watch?v=abcdefghijk&t=3']) expect(ytId(u)).toBe('abcdefghijk'); expect(ytId('https://example.com')).toBeNull()
  })
})
describe('devices and drums', () => {
  it('unpacks Bluetooth MIDI, including running status', () => {
    expect(bleMessages(new Uint8Array([0x80, 0x80, 0x90, 60, 100]))).toEqual([[0x90, 60, 100]]); expect(bleMessages(new Uint8Array([0x80, 0x80, 0x90, 60, 100, 64, 90]))).toEqual([[0x90, 60, 100], [0x90, 64, 90]]); expect(bleMessages(new Uint8Array([0x80, 0x80, 0x90, 60, 100, 0x81, 0x80, 60, 0]))).toEqual([[0x90, 60, 100], [0x80, 60, 0]]); expect(bleMessages(new Uint8Array([0x80]))).toEqual([])
  })
  it('has loops that stay on the grid and use real drums', () => {
    expect(LOOPS.length).toBeGreaterThan(80); expect(new Set(LOOPS.map(l => l.id)).size).toBe(LOOPS.length); const known = new Set(PADS.flatMap(p => [p.n, ...p.midi]))
    LOOPS.forEach(l => { expect(l.steps % l.spb, l.name).toBe(0); const e = Object.entries(l.v); expect(e.length, l.name).toBeGreaterThan(1); e.forEach(([n, a]) => { expect(a.length, `${l.name} ${n}`).toBe(l.steps); expect(known.has(+n), `${l.name} ${n}`).toBe(true); a.forEach(v => expect(v >= 0 && v <= 1).toBe(true)) }) })
  })
  it('turns patterns into hits, rolls, swing and a song', () => {
    const p = { ...pat(16), v: { 36: [1, 0, 0, 0, 0, 0.5] }, roll: { 36: [3] } }, h = hitsOf(p, 4, 0, () => 0); expect(h).toHaveLength(4); expect(h[0].t).toBe(0); expect(hitsOf(p, 4, 1, () => 0).at(-1)!.t).toBeGreaterThan(1.25); expect(hitsOf({ ...p, chance: { 36: [0, 0, 0, 0, 0, 0.5] } }, 4, 0, () => 0.9)).toHaveLength(3)
    const b = { ...fromLoop(LOOPS[0]), chain: [0, 0] }, pr = beatProject(b, undefined, () => 0); expect(pr.tracks.length).toBeGreaterThan(1); const end = Math.max(...pr.tracks.flatMap(t => t.clips.map(c => c.t + c.len))); expect(end).toBeCloseTo((LOOPS[0].steps / LOOPS[0].spb) * 2, 5); expect(beatProject(newBeat()).tracks).toBeDefined()
  })
  it('reads a SoundFont built by hand', () => {
    const str = (s: string, n: number) => [...s.padEnd(n, '\0')].map(c => c.charCodeAt(0)), u16 = (n: number) => [n & 255, (n >> 8) & 255], u32 = (n: number) => [...u16(n & 65535), ...u16(n >>> 16)], ck = (id: string, d: number[]) => [...str(id, 4), ...u32(d.length), ...d, ...(d.length & 1 ? [0] : [])], list = (t: string, d: number[]) => ck('LIST', [...str(t, 4), ...d])
    const pcm = Array.from({ length: 200 }, (_, i) => Math.round(Math.sin(i / 5) * 20000)).flatMap(v => u16(v & 65535)), ph = (n: string, p: number, b: number) => [...str(n, 20), ...u16(p), ...u16(0), ...u16(b), ...Array(12).fill(0)], sh = (n: string, a: number, b: number) => [...str(n, 20), ...u32(a), ...u32(b), ...u32(20), ...u32(180), ...u32(22050), 60, 0, ...u16(0), ...u16(1)]
    const body = [...str('sfbk', 4), ...list('INFO', []), ...list('sdta', ck('smpl', pcm)), ...list('pdta', [...ck('phdr', [...ph('Test organ', 16, 0), ...ph('EOP', 0, 1)]), ...ck('pbag', [...u16(0), ...u16(0), ...u16(1), ...u16(0)]), ...ck('pgen', [...u16(41), ...u16(0)]), ...ck('inst', [...str('I', 20), ...u16(0), ...str('EOI', 20), ...u16(1)]), ...ck('ibag', [...u16(0), ...u16(0), ...u16(3), ...u16(0)]), ...ck('igen', [...u16(43), 40, 80, ...u16(54), ...u16(1), ...u16(53), ...u16(0)]), ...ck('shdr', [...sh('S', 0, 200), ...sh('EOS', 0, 0)])])]
    const f = readFont(new Uint8Array([...str('RIFF', 4), ...u32(body.length), ...body]).buffer); expect(f.presets).toEqual([{ name: 'Test organ', bank: 0, prog: 16 }]); const [z] = f.zones(0, 16); expect(z).toMatchObject({ lo: 40, hi: 80, root: 60, loop: true, rate: 22050, ls: 20, le: 180 }); const a = f.pcm(z); expect(a.length).toBe(200); expect(Math.max(...a)).toBeCloseTo(20000 / 32768, 1); expect(() => readFont(new ArrayBuffer(50))).toThrow()
  })
})
