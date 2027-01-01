import { describe, expect, it } from 'vitest'
import { CHORD_TYPES, SCALES, VOICINGS, chordName, chordPcs, diatonic, identifyChord, keyName, mod12, pcName, roman, spelling, scaleFingering, signature, voice, voiceLead } from '../src/music/theory'
import { PIECES, LEFT_HANDS, arrange, readMidi, writeMidi } from '../src/music/pieces'
import { ALL_LESSONS, Ctx, text } from '../src/music/curriculum'
import { STYLES, progressionChords } from '../src/music/styles'

const KEYS = [...Array(12).keys()].flatMap(t => [{ tonic: t, mode: 'major' as const }, { tonic: t, mode: 'minor' as const }])
describe('theory', () => {
  it('names every chord it can build, in every key', () => {
    for (let r = 0; r < 12; r++) for (const t of CHORD_TYPES) if (t.id !== 'quartal') {
      const ids = identifyChord(voice({ root: r, type: t.id })).map(c => chordPcs(c).sort().join())
      expect(ids, chordName({ root: r, type: t.id })).toContain(chordPcs({ root: r, type: t.id }).sort().join())
    }
  })
  it('recognises inversions', () => expect(chordName(identifyChord([64, 67, 72])[0])).toBe('C/E'))
  it('keeps voicings to chord tones', () => {
    for (let r = 0; r < 12; r++) for (const id of ['maj', 'min', 'maj9', 'm9', '13', '7'])
      for (const v of VOICINGS) { const pcs = chordPcs({ root: r, type: id }), vo = voice({ root: r, type: id }, v.id); if (!v.id.startsWith('rootless')) for (const n of vo) expect(pcs).toContain(mod12(n)) }
  })
  it('moves little between chords', () => { const a = voiceLead({ root: 0, type: 'maj' }, null), b = voiceLead({ root: 5, type: 'maj' }, a); expect(Math.max(...b.map(n => Math.min(...a.map(m => Math.abs(m - n)))))).toBeLessThanOrEqual(2) })
  it('spells and numbers keys', () => {
    expect(keyName({ tonic: 3, mode: 'major' })).toBe('E♭ major'); expect(keyName({ tonic: 6, mode: 'minor' })).toBe('F♯ minor')
    expect(signature({ tonic: 2, mode: 'major' })).toBe(2); expect(signature({ tonic: 0, mode: 'minor' })).toBe(-3)
    expect(diatonic({ tonic: 0, mode: 'major' }).map(d => d.roman)).toEqual(['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'])
    expect(roman({ root: 10, type: 'maj' }, { tonic: 0, mode: 'major' })).toBe('♭VII')
  })
  it('never puts a thumb on a black key in major scales that start on white', () => {
    for (const t of [0, 2, 4, 5, 7, 9, 11]) scaleFingering(t, 'major', 'R')!.forEach((f, i) => { if (f === 1) expect([1, 3, 6, 8, 10]).not.toContain(mod12(t + [...SCALES[0].intervals, 12][i])) })
  })
})
describe('content', () => {
  it('fills every bar of every piece', () => {
    for (const p of PIECES) for (const l of LEFT_HANDS) {
      const s = arrange(p, 5, l.id)
      for (const n of s.notes) { expect(n.m).toBeGreaterThanOrEqual(21); expect(n.m).toBeLessThanOrEqual(108) }
      if (p.chords) { const want = (p.pickup ?? 0) + p.chords.split('|').length * p.meter; expect(Math.abs(s.length - want), p.id).toBeLessThanOrEqual(p.id === 'gymno' ? 0 : 0.01) }
    }
  })
  it('builds every lesson in all 24 keys', () => {
    for (const k of KEYS) for (const l of ALL_LESSONS) { const c = new Ctx({ tonic: k.tonic, mode: l.mode ?? 'major' }); for (const s of l.steps) {
      if (s.t === 'play') for (const g of s.seq(c)) { expect(g.length, l.id).toBeGreaterThan(0); for (const n of g) { expect(n, `${l.id} ${text(s.h, c)}`).toBeGreaterThanOrEqual(21); expect(n).toBeLessThanOrEqual(108) } }
      if (s.t === 'read') { s.show?.(c); s.hear?.(c); text(s.p, c) }
      if (s.t === 'quiz') expect(s.a[s.c]).toBeTruthy()
    } }
  })
  it('uses only known chords and scales in styles', () => {
    for (const s of STYLES) { for (const c of s.palette) expect(CHORD_TYPES.some(t => t.id === c), s.id + c).toBe(true); for (const c of s.scales) expect(SCALES.some(t => t.id === c), s.id + c).toBe(true)
      const L = (s.meter ?? 4) * 4; for (const g of Object.values(s.groove)) expect(g.length, s.id).toBe(L)
      for (const p of s.progressions) for (const c of progressionChords(p, { tonic: 11, mode: p.mode })) expect(voice(c).length).toBeGreaterThan(1) }
  })
  it('round-trips MIDI', async () => {
    const s = readMidi(await writeMidi([{ t0: 0, t1: 2, notes: [60, 64, 67] }, { t0: 2, t1: 4, notes: [65, 69, 72] }], 120).arrayBuffer(), 'x')
    expect(s.notes.map(n => n.m).sort()).toEqual([60, 64, 65, 67, 69, 72]); expect(s.bpm).toBe(120)
  })
})
it('spells borrowed notes the way musicians do', () => {
  const n = (t: number, m: 'major' | 'minor', pc: number) => pcName(pc, spelling({ tonic: t, mode: m }))
  expect([n(0, 'major', 10), n(0, 'major', 3), n(9, 'minor', 8), n(7, 'major', 3), n(4, 'major', 8), n(5, 'major', 10), n(7, 'minor', 6)]).toEqual(['B♭', 'E♭', 'G♯', 'E♭', 'G♯', 'B♭', 'F♯'])
})
