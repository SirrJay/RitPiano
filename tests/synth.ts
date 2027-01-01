// Renders test songs with known chords: piano-like tones, bass, melody and drums.
import { SR } from '../src/analysis/dsp'
import type { Chord } from '../src/music/theory'
import { CHORD_BY_ID, mod12, midiToFreq } from '../src/music/theory'

export function rng(seed: number) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) }
function tone(out: Float32Array, midi: number, t: number, d: number, g: number, decay: number, det = 0) {
  const f0 = midiToFreq(midi + det), a = Math.floor(t * SR), n = Math.floor((d + 0.12) * SR)
  for (let h = 1; h <= 8; h++) {
    const f = f0 * h * Math.sqrt(1 + 0.0003 * h * h)
    if (f > SR * 0.45) break
    const w = (2 * Math.PI * f) / SR, amp = (g * 0.75 ** (h - 1)) / (h > 4 ? 1.5 : 1)
    for (let i = 0; i < n && a + i < out.length; i++) {
      const s = i / SR, env = Math.min(1, s / 0.006) * Math.exp(-s * decay * (1 + h * 0.2)) * (s > d ? Math.exp(-(s - d) * 40) : 1)
      out[a + i] += amp * env * Math.sin(w * i + h)
    }
  }
}
export interface Opts { bpm: number; beatsPer: number; drums?: boolean; melody?: boolean; detune?: number; seed?: number; repeats?: number; pad?: boolean; scale?: number[] }
export function render(chords: Chord[], o: Opts) {
  const R = rng(o.seed ?? 1), reps = o.repeats ?? 2, spb = 60 / o.bpm, seq = Array.from({ length: reps }, () => chords).flat()
  const x = new Float32Array(Math.ceil((seq.length * o.beatsPer * spb + 0.3) * SR)), truth: { t0: number; t1: number; c: Chord }[] = []
  seq.forEach((c, i) => {
    const t = i * o.beatsPer * spb, d = o.beatsPer * spb, iv = CHORD_BY_ID[c.type].intervals
    truth.push({ t0: t, t1: t + d, c })
    const inv = Math.floor(R() * 3), notes = iv.map((v, k) => { let m = 60 + c.root + (v % 12); if (m > 71 - inv * 2 && k) m -= 12; return m })
    const hits = o.pad ? 1 : o.beatsPer
    for (let b = 0; b < hits; b++) for (const m of notes) tone(x, m, t + (b * d) / hits, d / hits, 0.09 * (0.8 + R() * 0.4), o.pad ? 0.3 : 2.5, o.detune)
    for (let b = 0; b < o.beatsPer; b += 2) tone(x, 36 + mod12(c.bass ?? c.root), t + b * spb, spb * 1.8, 0.22, 1.5, o.detune)
    if (o.melody) for (let b = 0; b < o.beatsPer * 2; b++) if (R() < 0.7) {
      const sc = o.scale ?? [0, 2, 4, 5, 7, 9, 11], m = b % 2 === 0 ? c.root + iv[Math.floor(R() * 3)] : sc[Math.floor(R() * sc.length)]
      tone(x, 72 + mod12(m), t + (b * spb) / 2, spb * 0.45, 0.13, 1, o.detune)
    }
    if (o.drums) for (let b = 0; b < o.beatsPer * 2; b++) {
      const a = Math.floor((t + (b * spb) / 2) * SR), beat = b / 2
      for (let k = 0; k < 2200 && a + k < x.length; k++) {
        const s = k / SR
        x[a + k] += (R() - 0.5) * 0.16 * Math.exp(-s * 70)
        if (b % 2 === 0 && beat % 2 === 0) x[a + k] += 0.55 * Math.sin(2 * Math.PI * (48 * s + 9 * (1 - Math.exp(-s * 28)))) * Math.exp(-s * 14)
        if (b % 2 === 0 && beat % 2 === 1) x[a + k] += (R() - 0.5) * 0.5 * Math.exp(-s * 22)
      }
    }
  })
  return { x, truth }
}
