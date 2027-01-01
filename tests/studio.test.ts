import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
vi.hoisted(() => { Object.assign(globalThis, { location: { hash: '' }, addEventListener() {}, localStorage: { getItem: () => null, setItem() {} } }) })
import { GENRES, GROUPS, SOUNDS, TONES, patchOf, soundOf } from '../src/studio/sounds'
import { arpeggiate, autoBand, eventsOf, newProject, newTrack, quantize, splitClip, spread, type Project } from '../src/studio/model'
import { midiFile } from '../src/studio/engine'
import { CHAINS, PLUGIN, PLUGINS, defaults } from '../src/studio/fx'
import { STYLES } from '../src/music/styles'
import { chordPcs, keyScale, mod12, type Key } from '../src/music/theory'
import { detectPitch } from '../src/analysis/dsp'
import { readMidi } from '../src/music/pieces'

// The app's modules expect a browser; the parts tested here only need it to exist.
const C: Key = { tonic: 0, mode: 'major' }, proj = (): Project => ({ ...newProject('t'), key: C, tracks: [] })

describe('sound library', () => {
  it('has thousands of distinct tones in groups and genres', () => {
    expect(TONES).toBeGreaterThan(5000); expect(GROUPS.length).toBeGreaterThan(12); expect(GENRES.length).toBeGreaterThan(40)
    const ids = SOUNDS.flatMap(s => s.variations.map(v => v.id)); expect(new Set(ids).size).toBe(ids.length); expect(ids.length).toBe(TONES)
    expect(new Set(ids.map(i => JSON.stringify(patchOf(i)))).size).toBeGreaterThan(TONES * 0.99)
  })
})
describe('plugins', () => {
  it('keeps every preset and chain inside the knob ranges', () => {
    for (const p of PLUGINS) for (const [n, o] of p.presets) for (const [k, v] of Object.entries(o)) { const a = p.params.find(x => x.k === k); expect(a, `${p.name} ${n} ${k}`).toBeTruthy(); expect(v >= a!.min && v <= a!.max, `${p.name} ${n} ${k}=${v}`).toBe(true) }
    for (const [, c] of CHAINS) for (const [t, pr] of c) { expect(PLUGIN[t]).toBeTruthy(); if (pr) expect(PLUGIN[t].presets.map(x => x[0]), t).toContain(pr) }
    expect(Object.keys(defaults('eq')).length).toBe(9)
  })
})
describe('auto band', () => {
  for (const s of STYLES) it(`${s.name} plays in key, in time, with real sounds`, () => {
    for (const key of [C, { tonic: 6, mode: 'major' }, { tonic: 9, mode: 'minor' }] as Key[]) {
      const p = { ...proj(), key, meter: s.meter ?? 4 }, q = { ...p, ...autoBand(p, s.id, 0, 8) } as Project, len = 8 * p.meter
      expect(q.tracks.length).toBeGreaterThan(1); expect(q.chords.at(-1)!.t + q.chords.at(-1)!.len).toBe(len)
      for (const t of q.tracks) {
        expect(soundOf(t.sound), t.sound).toBeTruthy()
        for (const n of t.clips[0].notes!) {
          expect(n.t >= 0 && n.t < len && n.d > 0 && n.t + n.d <= len + 1e-6 || t.kind === 'drum').toBe(true); expect(n.v > 0 && n.v <= 1).toBe(true)
          if (t.kind === 'inst') { const c = q.chords.find(x => n.t >= x.t && n.t < x.t + x.len)!; expect([...chordPcs(c.c), mod12((c.c.bass ?? c.c.root) + 7), c.c.bass ?? -1]).toContain(mod12(n.m)) }
        }
      }
    }
  })
})
describe('editing', () => {
  it('splits clips without losing or doubling notes', () => {
    const [a, b] = splitClip({ id: 'x', name: '', t: 4, len: 8, notes: [{ m: 60, t: 0, d: 4, v: 1 }, { m: 62, t: 3, d: 1, v: 1 }] }, 6, 0.5)!
    expect([a.len, b.t, b.len]).toEqual([2, 6, 6]); expect(a.notes![0].d).toBe(2); expect(b.notes).toEqual([{ m: 62, t: 1, d: 1, v: 1 }])
    const [, d] = splitClip({ id: 'x', name: '', t: 4, len: 8, audio: { ref: 'r', off: 1, gain: 0, fi: 0, fo: 0 } }, 6, 0.5)!; expect(d.audio!.off).toBe(2)
  })
  it('quantises, arpeggiates, spreads and follows chords', () => {
    expect(quantize([{ m: 60, t: 0.93, d: 1, v: 1 }], 0.25)[0].t).toBe(1)
    const t = { ...newTrack('inst', 0), chord: 'seventh' as const }; expect(spread(t, C, 62)).toEqual([62, 65, 69, 72])
    expect(arpeggiate([60, 64, 67].map(m => ({ m, t: 0, d: 1, v: 1 })), 'updown', 0.25).map(n => n.m)).toEqual([60, 64, 67, 64])
    const f = { ...newTrack('inst', 0), follow: true, clips: [{ id: 'a', name: '', t: 0, len: 8, notes: [0, 4].map(x => ({ m: 64, t: x, d: 2, v: 1 })) }] }, p = { ...proj(), tracks: [f], chords: [{ t: 0, len: 4, c: { root: 0, type: 'maj' } }, { t: 4, len: 4, c: { root: 5, type: 'maj' } }] }
    expect(eventsOf(p, f).map(n => n.m)).toEqual([64, 65])
  })
  it('exports MIDI other programs can read', async () => {
    const p = { ...proj(), bpm: 93, ...autoBand(proj(), 'pop', 0, 4) } as Project, want = p.tracks.filter(t => t.kind === 'inst').reduce((s, t) => s + t.clips[0].notes!.length, 0)
    const s = readMidi(await midiFile(p).arrayBuffer(), 'x'); expect(s.bpm).toBe(93); expect(s.notes.length).toBe(want)
  })
})
describe('Key Tune', () => {
  const load = (sr: number) => { const reg: Record<string, any> = {}; class P { port = {} } new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', 'currentFrame', readFileSync('public/worklets.js', 'utf8'))(P, (n: string, c: unknown) => (reg[n] = c), sr, 0); return reg }
  const run = (f: number, sr = 44100, mask = keyScale(C).reduce((m, x) => m | (1 << x), 0), shift = 0) => {
    const T = load(sr).tune, t = new T(), out = new Float32Array(sr), par = { amount: [1], speed: [0.002], shift: [shift], mask: [mask] }
    for (let i = 0; i + 128 <= sr; i += 128) { const x = Float32Array.from({ length: 128 }, (_, k) => [1, 2, 3, 4].reduce((s, h) => s + Math.sin((2 * Math.PI * f * h * (i + k)) / sr) / h, 0) * 0.3), y = new Float32Array(128); t.process([[x]], [[y]], par); out.set(y, i) }
    return 12 * Math.log2(detectPitch(out.subarray(sr / 2, sr / 2 + 2048), sr)!.freq / 440) + 69
  }
  it('pulls off-key singing to the nearest note of the key', () => {
    expect(Math.abs(run(226) - 57)).toBeLessThan(0.08); expect(Math.abs(run(440 * 2 ** (0.35 / 12)) - 69)).toBeLessThan(0.08); expect(Math.abs(run(880 * 2 ** (-0.4 / 12)) - 81)).toBeLessThan(0.1)
    expect(Math.abs(run(126, 48000) - 47)).toBeLessThan(0.1); expect(Math.abs(run(220, 44100, 4095, -5) - 52)).toBeLessThan(0.1)
  })
})
