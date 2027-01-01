// Audio → key, beats and chords. Pure DSP with no DOM, so it runs in a worker, live, and in tests.
import type { Key, Mode } from '../music/theory'
import { mod12 } from '../music/theory'

export const SR = 11025
export const HOP = 1024

// ───────────────────────── FFT ─────────────────────────
export class FFT {
  private cos: Float32Array; private sin: Float32Array; private rev: Uint32Array
  re: Float32Array; im: Float32Array
  constructor(public n: number) {
    this.cos = new Float32Array(n / 2); this.sin = new Float32Array(n / 2); this.rev = new Uint32Array(n)
    this.re = new Float32Array(n); this.im = new Float32Array(n)
    const bits = Math.log2(n)
    for (let i = 0; i < n / 2; i++) { this.cos[i] = Math.cos((2 * Math.PI * i) / n); this.sin[i] = Math.sin((2 * Math.PI * i) / n) }
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); this.rev[i] = r }
  }
  /** Magnitude spectrum of x[start … start+n), windowed. Samples outside x read as zero. */
  mag(x: Float32Array, start: number, win: Float32Array, out: Float32Array) {
    const { n, re, im, rev, cos, sin } = this
    for (let i = 0; i < n; i++) { const j = start + i; re[rev[i]] = j >= 0 && j < x.length ? x[j] * win[i] : 0; im[i] = 0 }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, step = n / size
      for (let i = 0; i < n; i += size)
        for (let j = 0, k = 0; j < half; j++, k += step) {
          const a = i + j, b = a + half, c = cos[k], s = sin[k]
          const tr = re[b] * c + im[b] * s, ti = im[b] * c - re[b] * s
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti
        }
    }
    for (let i = 0; i < n / 2; i++) out[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i])
  }
}
export const hann = (n: number) => Float32Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n))

/** Band-limited resampling with a windowed sinc. */
export function resample(x: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return x
  const ratio = from / to, cut = Math.min(1, 1 / ratio) * 0.92, zc = 8, half = Math.ceil(zc / cut), RES = 256
  const tab = new Float32Array(half * RES + 2)
  for (let i = 0; i < tab.length; i++) {
    const t = i / RES, a = Math.PI * t * cut
    tab[i] = t >= half ? 0 : (a === 0 ? 1 : Math.sin(a) / a) * cut * (0.5 + 0.5 * Math.cos((Math.PI * t) / half))
  }
  const out = new Float32Array(Math.floor(x.length / ratio))
  for (let i = 0; i < out.length; i++) {
    const c = i * ratio, lo = Math.max(0, Math.ceil(c - half)), hi = Math.min(x.length - 1, Math.floor(c + half))
    let s = 0
    for (let j = lo; j <= hi; j++) s += x[j] * tab[(Math.abs(j - c) * RES) | 0]
    out[i] = s
  }
  return out
}

// ─────────────── Note salience (non-negative least squares) ───────────────
const LO = 28, HI = 96 // E1 … C7
const NN = HI - LO
const BPS = 3 // bins per semitone
const NB = NN * BPS
const N1 = 4096, N2 = 8192
const SPLIT = (52 - LO) * BPS // below E3 use the long window

/** Turns audio frames into per-note energy, explaining overtones instead of counting them as notes. */
export class NoteAnalyser {
  private f1 = new FFT(N1); private f2 = new FFT(N2)
  private w1 = hann(N1); private w2 = hann(N2)
  private m1 = new Float32Array(N1 / 2); private m2 = new Float32Array(N2 / 2)
  private idx: { b: Int32Array; w: Float32Array }[] = []
  private A: Float32Array; private AtA: Float32Array
  private logf = new Float32Array(NB)
  notes = new Float32Array(NN)
  constructor(tuning = 0) {
    for (let b = 0; b < NB; b++) {
      const n = b < SPLIT ? N2 : N1
      const f = 440 * 2 ** ((LO + (b - 1) / BPS + tuning - 69) / 12), c = (f * n) / SR
      const width = Math.max(1, (c * (2 ** (1 / (12 * BPS)) - 1)))
      const lo = Math.max(1, Math.floor(c - width)), hi = Math.min(n / 2 - 1, Math.ceil(c + width))
      const bs: number[] = [], ws: number[] = []
      for (let k = lo; k <= hi; k++) { const w = 1 - Math.abs(k - c) / (width + 1e-6); if (w > 0) { bs.push(k); ws.push(w) } }
      const sum = ws.reduce((a, x) => a + x, 0) || 1
      this.idx.push({ b: Int32Array.from(bs), w: Float32Array.from(ws.map(w => w / sum)) })
    }
    // Dictionary: each note is a decaying harmonic series blurred by the window's main lobe.
    this.A = new Float32Array(NN * NB)
    for (let p = 0; p < NN; p++) {
      for (let h = 1; h <= 10; h++) {
        const pos = (p + 12 * Math.log2(h)) * BPS + 1
        if (pos > NB + 3) break
        const f = 440 * 2 ** ((LO + p - 69) / 12) * h, n = pos < SPLIT ? N2 : N1
        const sig = Math.max(0.6, (BPS * 12 * Math.log2(1 + (1.1 * SR) / n / f)))
        const amp = 0.72 ** (h - 1)
        for (let b = Math.max(0, Math.floor(pos - 4 * sig)); b < Math.min(NB, pos + 4 * sig); b++)
          this.A[p * NB + b] += amp * Math.exp(-0.5 * ((b - pos) / sig) ** 2)
      }
    }
    this.AtA = new Float32Array(NN * NN)
    for (let i = 0; i < NN; i++) for (let j = i; j < NN; j++) {
      let s = 0
      for (let b = 0; b < NB; b++) s += this.A[i * NB + b] * this.A[j * NB + b]
      this.AtA[i * NN + j] = this.AtA[j * NN + i] = s
    }
  }
  /** Analyse the frame centred on sample `c`. Returns loudness; note energies land in `this.notes`. */
  frame(x: Float32Array, c: number): number {
    this.f1.mag(x, c - N1 / 2, this.w1, this.m1)
    this.f2.mag(x, c - N2 / 2, this.w2, this.m2)
    const s = this.logf
    let energy = 0
    for (let b = 0; b < NB; b++) {
      const { b: bi, w } = this.idx[b], m = b < SPLIT ? this.m2 : this.m1, g = b < SPLIT ? 0.5 : 1
      let v = 0
      for (let i = 0; i < bi.length; i++) v += m[bi[i]] * w[i]
      s[b] = v * g; energy += v * g
    }
    energy /= NB
    // Spectral whitening over ±1 octave, so drums and bright mixes don't swamp the harmony.
    const R = 18, out = new Float32Array(NB)
    for (let b = 0; b < NB; b++) {
      let m = 0, q = 0, n = 0
      for (let j = Math.max(0, b - R); j <= Math.min(NB - 1, b + R); j++) { m += s[j]; q += s[j] * s[j]; n++ }
      m /= n
      const sd = Math.sqrt(Math.max(1e-12, q / n - m * m))
      out[b] = s[b] > m ? ((s[b] - m) / (sd + energy * 0.15 + 1e-7)) : 0
    }
    // Multiplicative updates for min‖A·x − out‖, x ≥ 0
    const atb = new Float32Array(NN), nx = this.notes
    for (let p = 0; p < NN; p++) {
      let v = 0
      for (let b = p * BPS > 6 ? p * BPS - 6 : 0; b < NB; b++) v += this.A[p * NB + b] * out[b]
      atb[p] = v; nx[p] = v > 0 ? 0.3 : 0
    }
    for (let it = 0; it < 18; it++)
      for (let p = 0; p < NN; p++) {
        if (nx[p] < 1e-5) { nx[p] = 0; continue }
        let d = 1e-6 + 0.05
        for (let q = 0, o = p * NN; q < NN; q++) d += this.AtA[o + q] * nx[q]
        nx[p] *= atb[p] / d
      }
    return energy
  }
  /** Fold note energies into a harmony chroma and a bass chroma. */
  chroma(tre: Float32Array, bas: Float32Array, off = 0) {
    for (let i = 0; i < 12; i++) { tre[off + i] = 0; bas[off + i] = 0 }
    for (let p = 0; p < NN; p++) {
      const m = LO + p, pc = off + (m % 12), v = this.notes[p]
      tre[pc] += v * Math.exp(-0.5 * ((m - 62) / 13) ** 2)
      if (m < 56) bas[pc] += v * (m < 48 ? 1 : (56 - m) / 8)
    }
  }
}

/** Offset of the recording from A=440, in semitones (−0.5 … 0.5). */
export function estimateTuning(x: Float32Array): number {
  const f = new FFT(N1), w = hann(N1), m = new Float32Array(N1 / 2)
  let cx = 0, cy = 0
  const frames = Math.min(150, Math.floor(x.length / N1))
  for (let i = 0; i < frames; i++) {
    f.mag(x, Math.floor((i * (x.length - N1)) / Math.max(1, frames)), w, m)
    let mx = 0
    for (let k = 40; k < 700; k++) mx = Math.max(mx, m[k])
    for (let k = 40; k < 700; k++) if (m[k] > mx * 0.1 && m[k] > m[k - 1] && m[k] >= m[k + 1]) {
      const a = m[k - 1], b = m[k], c = m[k + 1], d = (0.5 * (a - c)) / (a - 2 * b + c || 1)
      const midi = 69 + 12 * Math.log2((((k + d) * SR) / N1) / 440), fr = midi - Math.round(midi)
      cx += Math.cos(2 * Math.PI * fr) * b; cy += Math.sin(2 * Math.PI * fr) * b
    }
  }
  return cx || cy ? Math.atan2(cy, cx) / (2 * Math.PI) : 0
}

// ───────────────────────── Chord vocabulary ─────────────────────────
/** Chord qualities the recogniser can output, with a prior that keeps rare ones rare. */
const Q: [string, number[], number[], number][] = [
  // id, pitch classes, weights, prior
  ['maj', [0, 4, 7], [1, 0.95, 0.9], 0],
  ['min', [0, 3, 7], [1, 0.95, 0.9], 0],
  ['7', [0, 4, 7, 10], [1, 0.9, 0.7, 0.75], -0.045],
  ['maj7', [0, 4, 7, 11], [1, 0.9, 0.8, 0.75], -0.045],
  ['m7', [0, 3, 7, 10], [1, 0.9, 0.8, 0.75], -0.045],
  ['sus4', [0, 5, 7], [1, 0.95, 0.95], -0.07],
  ['sus2', [0, 2, 7], [1, 0.95, 0.95], -0.08],
  ['add9', [0, 2, 4, 7], [1, 0.6, 0.9, 0.9], -0.07],
  ['dim', [0, 3, 6], [1, 1, 1], -0.07],
  ['dim7', [0, 3, 6, 9], [1, 1, 1, 1], -0.07],
  ['m7b5', [0, 3, 6, 10], [1, 0.95, 0.95, 0.85], -0.065],
  ['aug', [0, 4, 8], [1, 1, 1], -0.08],
  ['m6', [0, 3, 7, 9], [1, 0.9, 0.8, 0.7], -0.09],
]
const NQ = Q.length, NS = NQ * 12
const TPL = new Float32Array(NS * 12)
for (let r = 0; r < 12; r++) Q.forEach(([, iv, w], q) => {
  const n = Math.hypot(...w)
  iv.forEach((i, k) => { TPL[(q * 12 + r) * 12 + mod12(r + i)] = w[k] / n })
})
const DIATONIC: Record<Mode, number[]> = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] }

/** How well each chord explains one chroma vector. */
export function scoreChords(tre: Float32Array, bas: Float32Array, off: number, key: Key | null, out: Float32Array) {
  const c = new Float32Array(12)
  let n = 0, bn = 1e-6
  for (let i = 0; i < 12; i++) { c[i] = Math.sqrt(tre[off + i]); n += c[i] * c[i]; bn = Math.max(bn, bas[off + i]) }
  n = Math.sqrt(n) || 1
  const scale = key ? DIATONIC[key.mode].map(i => mod12(key.tonic + i)) : null
  for (let q = 0; q < NQ; q++) for (let r = 0; r < 12; r++) {
    const s = q * 12 + r
    let d = 0
    for (let i = 0; i < 12; i++) d += TPL[s * 12 + i] * c[i]
    d = d / n + Q[q][3]
    d += 0.11 * (bas[off + r] / bn) + 0.03 * (bas[off + mod12(r + Q[q][1][1])] / bn) + 0.02 * (bas[off + mod12(r + 7)] / bn)
    if (scale) { let outN = 0; for (const i of Q[q][1]) if (!scale.includes(mod12(r + i))) outN++; d -= outN * 0.022 }
    out[s] = d
  }
}
export const stateChord = (s: number) => ({ root: s % 12, type: Q[Math.floor(s / 12)][0] })
export const NUM_STATES = NS

// ───────────────────────── Key finding ─────────────────────────
const PROF: Record<Mode, number[]> = {
  // Temperley–Kostka–Payne
  major: [0.748, 0.06, 0.488, 0.082, 0.67, 0.46, 0.096, 0.715, 0.104, 0.366, 0.057, 0.4],
  minor: [0.712, 0.084, 0.474, 0.618, 0.049, 0.46, 0.105, 0.747, 0.404, 0.067, 0.133, 0.33],
}
function corr(a: ArrayLike<number>, b: number[], rot: number) {
  let ma = 0, mb = 0
  for (let i = 0; i < 12; i++) { ma += a[i]; mb += b[i] }
  ma /= 12; mb /= 12
  let n = 0, da = 0, db = 0
  for (let i = 0; i < 12; i++) { const x = a[mod12(i + rot)] - ma, y = b[i] - mb; n += x * y; da += x * x; db += y * y }
  return n / (Math.sqrt(da * db) || 1)
}
export interface KeyGuess { key: Key; score: number }
/** Rank all 24 keys for a pitch-class histogram. */
export function rankKeys(hist: ArrayLike<number>): KeyGuess[] {
  const out: KeyGuess[] = []
  for (const mode of ['major', 'minor'] as Mode[]) for (let t = 0; t < 12; t++) out.push({ key: { tonic: t, mode }, score: corr(hist, PROF[mode], t) })
  return out.sort((a, b) => b.score - a.score)
}
/** 0…1: how clearly the best key beats the best key with different notes. */
export function keyConfidence(r: KeyGuess[]) {
  if (r[0].score <= 0) return 0
  return Math.max(0.05, Math.min(1, (r[0].score - r[1].score) * 5 + Math.max(0, r[0].score - 0.6) * 0.9))
}

// ───────────────────────── Beat tracking ─────────────────────────
export function trackBeats(x: Float32Array): { bpm: number; beats: number[]; env: Float32Array; fps: number } {
  const n = 1024, hop = 128, fps = SR / hop, T = Math.max(1, Math.floor(x.length / hop))
  const f = new FFT(n), w = hann(n), m = new Float32Array(n / 2), prev = new Float32Array(40), env = new Float32Array(T)
  const edges = Array.from({ length: 41 }, (_, i) => Math.round(2 + (n / 2 - 3) * ((2 ** ((i / 40) * 5) - 1) / 31)))
  for (let t = 0; t < T; t++) {
    f.mag(x, t * hop - n / 2, w, m)
    let fl = 0
    for (let b = 0; b < 40; b++) {
      let s = 0
      for (let k = edges[b]; k <= Math.max(edges[b], edges[b + 1] - 1); k++) s += m[k]
      const v = Math.log(1 + 20 * s)
      if (t) fl += Math.max(0, v - prev[b])
      prev[b] = v
    }
    env[t] = fl
  }
  // Remove the local mean, then normalise.
  const W = Math.round(fps * 0.5), pre = new Float32Array(T + 1)
  for (let i = 0; i < T; i++) pre[i + 1] = pre[i] + env[i]
  const e = new Float32Array(T)
  let sd = 0
  for (let i = 0; i < T; i++) { const a = Math.max(0, i - W), b = Math.min(T, i + W); e[i] = Math.max(0, env[i] - (pre[b] - pre[a]) / (b - a)); sd += e[i] * e[i] }
  sd = Math.sqrt(sd / T) || 1
  for (let i = 0; i < T; i++) e[i] /= sd
  // Tempo from autocorrelation with a preference for ~105 BPM.
  const maxLag = Math.round((fps * 60) / 50), ac = new Float32Array(maxLag * 4 + 4)
  for (let l = 1; l < ac.length; l++) { let s = 0; for (let i = l; i < T; i++) s += e[i] * e[i - l]; ac[l] = s / Math.max(1, T - l) }
  let best = Math.round(fps * 0.57), bs = -1
  for (let l = Math.round((fps * 60) / 190); l <= maxLag; l++) {
    const near = (k: number) => Math.max(ac[k] ?? 0, ac[k - 1] ?? 0, ac[k + 1] ?? 0)
    const s = (ac[l] + 0.5 * near(2 * l) + 0.25 * near(4 * l)) * Math.exp(-0.5 * (Math.log2((60 * fps) / l / 105) / 0.75) ** 2)
    if (s > bs) { bs = s; best = l }
  }
  const a0 = ac[best - 1], b0 = ac[best], c0 = ac[best + 1], den = a0 - 2 * b0 + c0
  const period = best + (den < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a0 - c0)) / den)) : 0)
  // Dynamic programming: beats sit on onsets and stay evenly spaced.
  const D = new Float32Array(T), P = new Int32Array(T).fill(-1)
  for (let t = 0; t < T; t++) {
    let mv = 0, mp = -1
    for (let l = Math.round(period * 0.6); l <= Math.round(period * 1.6); l++) {
      if (t - l < 0) break
      const v = D[t - l] - 90 * Math.log(l / period) ** 2
      if (v > mv) { mv = v; mp = t - l }
    }
    D[t] = e[t] + mv; P[t] = mp
  }
  let end = T - 1
  for (let t = Math.max(0, T - Math.ceil(period * 1.5)); t < T; t++) if (D[t] > D[end]) end = t
  const beats: number[] = []
  for (let t = end; t >= 0; t = P[t]) beats.push(t / fps)
  beats.reverse()
  // Extend the grid to both ends of the recording.
  const per = period / fps, dur = x.length / SR
  if (!beats.length) beats.push(0)
  while (beats[0] - per > -0.05) beats.unshift(Math.max(0, beats[0] - per))
  while (beats[beats.length - 1] + per < dur) beats.push(beats[beats.length - 1] + per)
  const d = beats.slice(1).map((b, i) => b - beats[i]).sort((p, q) => p - q)
  return { bpm: d.length ? 60 / (d.reduce((s, v) => s + v, 0) / d.length) : 60 / per, beats, env: e, fps }
}

// ───────────────────────── Full analysis ─────────────────────────
export interface ChordSeg { t0: number; t1: number; root: number; type: string; bass?: number; conf: number }
export interface Analysis {
  duration: number; bpm: number; beats: number[]; beatsPerBar: number; downbeat: number
  /** root −1 marks "no chord". */
  chords: ChordSeg[]
  key: Key; keyConf: number; keyAlts: KeyGuess[]
  keySegs: { t0: number; t1: number; key: Key }[]
  tuning: number; peaks: number[]
}

export function analyse(x: Float32Array, onProgress: (p: number, stage: string) => void = () => {}): Analysis {
  const dur = x.length / SR
  let pk = 0
  for (let i = 0; i < x.length; i++) pk = Math.max(pk, Math.abs(x[i]))
  if (pk > 0) { const y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) y[i] = x[i] / pk; x = y }
  onProgress(0.03, 'Checking tuning')
  const tuning = estimateTuning(x)
  onProgress(0.08, 'Finding the beat')
  const { bpm, beats, env, fps } = trackBeats(x)
  // Frames → chroma
  const F = Math.max(1, Math.floor(x.length / HOP)), tre = new Float32Array(F * 12), bas = new Float32Array(F * 12), loud = new Float32Array(F)
  const na = new NoteAnalyser(tuning)
  for (let i = 0; i < F; i++) {
    loud[i] = na.frame(x, i * HOP + HOP / 2)
    na.chroma(tre, bas, i * 12)
    if (i % 40 === 0) onProgress(0.15 + (0.7 * i) / F, 'Listening to the notes')
  }
  onProgress(0.87, 'Working out the chords')
  const medLoud = [...loud].sort((a, b) => a - b)[F >> 1] || 1e-6
  // Average frames between beats; skip the first instant, where the old chord still rings.
  const cuts = [...beats]
  if (cuts[0] > 0.12) cuts.unshift(0)
  cuts.push(dur)
  const B = cuts.length - 1, bt = new Float32Array(B * 12), bb = new Float32Array(B * 12), bl = new Float32Array(B)
  for (let b = 0; b < B; b++) {
    const len = cuts[b + 1] - cuts[b]
    const f0 = Math.min(F - 1, Math.max(0, Math.floor(((cuts[b] + len * 0.12) * SR) / HOP))), f1 = Math.max(f0 + 1, Math.min(F, Math.round((cuts[b + 1] * SR) / HOP)))
    for (let f = f0; f < f1; f++) { bl[b] += loud[f] / (f1 - f0); for (let i = 0; i < 12; i++) { bt[b * 12 + i] += tre[f * 12 + i] / (f1 - f0); bb[b * 12 + i] += bas[f * 12 + i] / (f1 - f0) } }
  }
  const hist = new Float32Array(12)
  for (let b = 0; b < B; b++) { let n = 1e-6; for (let i = 0; i < 12; i++) n += bt[b * 12 + i]; for (let i = 0; i < 12; i++) hist[i] += (bt[b * 12 + i] + 0.5 * bb[b * 12 + i]) / n }

  const decode = (key: Key | null) => {
    const S = NS + 1, N = NS, em = new Float32Array(NS), sharp = 22, change = 3.1
    let prev = new Float32Array(S), cur = new Float32Array(S)
    const back = new Int16Array(B * S), ems = new Float32Array(B * S)
    for (let b = 0; b < B; b++) {
      scoreChords(bt, bb, b * 12, key, em)
      const quiet = bl[b] < medLoud * 0.06
      let m = 0
      for (let s = 1; s < S; s++) if (prev[s] > prev[m]) m = s
      for (let s = 0; s < S; s++) {
        const e = (s === N ? (quiet ? 1.3 : 0.52) : em[s]) * sharp
        ems[b * S + s] = e
        const stay = prev[s], move = prev[m] - change
        cur[s] = (b ? Math.max(stay, move) : 0) + e
        back[b * S + s] = !b || stay >= move ? s : m
      }
      const t = prev; prev = cur; cur = t
    }
    let s = 0
    for (let i = 1; i < S; i++) if (prev[i] > prev[s]) s = i
    const path = new Int16Array(B)
    for (let b = B - 1; b >= 0; b--) { path[b] = s; s = back[b * S + s] }
    return { path, ems, S }
  }
  const pickKey = (h: Float32Array, path: Int16Array, from = 0, to = B) => {
    const r = rankKeys(h), total = Math.max(1, to - from), endSong = to === B
    // Chords settle what the note histogram leaves open, mainly major versus relative minor.
    for (const g of r) {
      const ton = g.key.mode === 'major' ? [0, 2, 3, 7] : [1, 4, 12]
      const dom = mod12(g.key.tonic + 7)
      const scale = DIATONIC[g.key.mode].map(i => mod12(g.key.tonic + i))
      let home = 0, v = 0, cad = 0, foreign = 0
      for (let b = from; b < to; b++) {
        if (path[b] === NS) continue
        const { root, type } = stateChord(path[b]), isTon = root === g.key.tonic && ton.includes(Math.floor(path[b] / 12))
        if (isTon) home++
        else if (!(root === dom && type !== 'min')) {
          const third = Q[Math.floor(path[b] / 12)][1][1]
          if (!scale.includes(root)) foreign++
          else if (!scale.includes(mod12(root + third))) foreign += 0.7
        }
        if (root === dom && (type === 'maj' || type === '7')) { v++; if (b + 1 < to && path[b + 1] !== NS && path[b + 1] % 12 === g.key.tonic) cad++ }
      }
      const at = (b: number) => path[b] !== undefined && path[b] !== NS && path[b] % 12 === g.key.tonic && ton.includes(Math.floor(path[b] / 12))
      let last = to - 1, first = from
      while (last > from && path[last] === NS) last--
      while (first < last && path[first] === NS) first++
      g.score += 0.35 * (home / total) - 0.6 * (foreign / total) + 0.1 * Math.min(1, (v / total) * 4) + 0.12 * Math.min(1, (cad * 12) / total) + (endSong && at(last) ? 0.07 : 0) + (from === 0 && at(first) ? 0.08 : 0)
    }
    return r.sort((a, b) => b.score - a.score)
  }
  const first = decode(null)
  let keys = pickKey(hist, first.path)
  const { path, ems, S } = decode(keys[0].key)
  keys = pickKey(hist, path)
  const key = keys[0].key

  // Where the bass note isn't the root but is a chord tone, call it a slash chord.
  const chords: ChordSeg[] = []
  for (let b = 0; b < B;) {
    let e = b + 1
    while (e < B && path[e] === path[b]) e++
    const s = path[b]
    if (s === NS) chords.push({ t0: cuts[b], t1: cuts[e], root: -1, type: 'maj', conf: 1 })
    else {
      // Split a held chord where its bass moves.
      const { root, type } = stateChord(s), tones = Q[Math.floor(s / 12)][1].map(i => mod12(root + i))
      const bassOf = (k: number) => {
        let bi = root, bv = bb[k * 12 + root] * 1.6 + 1e-6
        for (const t of tones) if (bb[k * 12 + t] > bv) { bv = bb[k * 12 + t]; bi = t }
        return bi
      }
      const bs: number[] = []
      for (let k = b; k < e; k++) bs.push(bassOf(k))
      for (let k = 1; k < bs.length - 1; k++) if (bs[k] !== bs[k - 1] && bs[k] !== bs[k + 1]) bs[k] = bs[k - 1]
      for (let k = 0; k < bs.length;) {
        let j = k + 1
        while (j < bs.length && bs[j] === bs[k]) j++
        const solo = j - k === 1 && bs.length > 1 && bs[k] !== root
        let conf = 0
        for (let q = b + k; q < b + j; q++) {
          let alt = -1e9
          for (let z = 0; z < NS; z++) if (z % 12 !== root && ems[q * S + z] > alt) alt = ems[q * S + z]
          conf += 1 / (1 + Math.exp(-(ems[q * S + s] - alt) * 0.9))
        }
        const seg: ChordSeg = { t0: cuts[b + k], t1: cuts[b + j], root, type, bass: bs[k] === root || solo ? undefined : bs[k], conf: conf / (j - k) }
        const pr = chords[chords.length - 1]
        if (pr && pr.root === root && pr.type === type && pr.bass === seg.bass && Math.abs(pr.t1 - seg.t0) < 1e-6) pr.t1 = seg.t1
        else chords.push(seg)
        k = j
      }
    }
    b = e
  }

  // Bar length and phase: chord changes, strong onsets and bass attacks favour downbeats.
  const onBeat = beats.map(t => { const i = Math.round(t * fps); return Math.max(env[i] ?? 0, env[i - 1] ?? 0, env[i + 1] ?? 0) })
  const mo = onBeat.reduce((a, v) => a + v, 0) / (onBeat.length || 1) || 1
  const starts = chords.filter(c => c.root >= 0).map(c => c.t0)
  const ch = beats.map(t => (starts.some(s => Math.abs(s - t) < 0.06) ? 1 : 0))
  let bpb = 4, phase = 0, bestS = -1e9
  for (const m of [4, 3]) for (let p = 0; p < m; p++) {
    let on = 0, n = 0, off = 0, k = 0
    beats.forEach((_, i) => { const v = ch[i] * 2 + 0.25 * Math.min(3, onBeat[i] / mo); if (i % m === p) { on += v; n++ } else { off += v; k++ } })
    const s = on / Math.max(1, n) - off / Math.max(1, k) - (m === 3 ? 0.35 : 0)
    if (s > bestS) { bestS = s; bpb = m; phase = p }
  }

  // Key changes: windows of ~16 bars, switching only on strong evidence.
  const W = 32, step = 8, wins: { b: number; r: number[] }[] = []
  const idOf = (k: Key) => k.tonic + (k.mode === 'minor' ? 12 : 0)
  for (let b = 0; b + W <= B; b += step) {
    const h = new Float32Array(12)
    for (let q = b; q < b + W; q++) for (let i = 0; i < 12; i++) h[i] += bt[q * 12 + i]
    const r = new Array(24).fill(0)
    for (const g of pickKey(h, path, b, b + W)) r[idOf(g.key)] = g.score
    wins.push({ b, r })
  }
  const keySegs: Analysis['keySegs'] = []
  if (wins.length > 2) {
    let prev = wins[0].r.map((v, i) => v + (i === idOf(key) ? 0.1 : 0))
    const bk: number[][] = []
    for (let i = 1; i < wins.length; i++) {
      const m = prev.indexOf(Math.max(...prev)), back: number[] = []
      prev = prev.map((v, k) => { const mv = prev[m] - 0.8; back.push(v >= mv ? k : m); return Math.max(v, mv) + wins[i].r[k] })
      bk.push(back)
    }
    let s = prev.indexOf(Math.max(...prev))
    const seq = [s]
    for (let i = bk.length - 1; i >= 0; i--) { s = bk[i][s]; seq.unshift(s) }
    seq.forEach((k, i) => {
      const t0 = i ? cuts[wins[i].b + W / 2 - step / 2] : 0, kk: Key = { tonic: k % 12, mode: k >= 12 ? 'minor' : 'major' }, l = keySegs[keySegs.length - 1]
      if (l && idOf(l.key) === k) return
      if (l) l.t1 = t0
      keySegs.push({ t0, t1: dur, key: kk })
    })
  }
  if (keySegs.length < 2) { keySegs.length = 0; keySegs.push({ t0: 0, t1: dur, key }) }

  const NP = 1200, peaks: number[] = []
  for (let i = 0; i < NP; i++) { let m = 0; for (let j = Math.floor((i * x.length) / NP); j < ((i + 1) * x.length) / NP; j += 4) m = Math.max(m, Math.abs(x[j] ?? 0)); peaks.push(Math.round(m * 100) / 100) }
  onProgress(1, 'Done')
  return { duration: dur, bpm: Math.round(bpm * 10) / 10, beats, beatsPerBar: bpb, downbeat: phase, chords, key, keyConf: keyConfidence(keys), keyAlts: keys.slice(0, 4), keySegs, tuning, peaks }
}

// ───────────────────────── Live recogniser ─────────────────────────
/** Streaming chord detection: feed the latest audio, get a smoothed current chord. */
export class LiveChords {
  private na = new NoteAnalyser(); private score = new Float32Array(NS)
  private tre = new Float32Array(12); private bas = new Float32Array(12)
  st = new Float32Array(12); sb = new Float32Array(12)
  hist = new Float32Array(12)
  private cur = -1; private cand = -1; private run = 0
  constructor(public key: Key | null = null) {}
  /** `x` holds at least the last 8192 samples at 11025 Hz. */
  push(x: Float32Array): { root: number; type: string; conf: number } | null {
    let r = 0
    for (let i = x.length - 4096; i < x.length; i++) r += x[i] * x[i]
    r = Math.sqrt(r / 4096)
    if (r < 0.0025) { for (let i = 0; i < 12; i++) { this.st[i] *= 0.6; this.sb[i] *= 0.6 } this.cur = -1; return null }
    const y = new Float32Array(x.length)
    for (let i = 0; i < x.length; i++) y[i] = x[i] / r / 8
    this.na.frame(y, x.length - 2048)
    this.na.chroma(this.tre, this.bas)
    for (let i = 0; i < 12; i++) { this.st[i] = this.st[i] * 0.62 + this.tre[i] * 0.38; this.sb[i] = this.sb[i] * 0.62 + this.bas[i] * 0.38; this.hist[i] = this.hist[i] * 0.9985 + this.tre[i] }
    scoreChords(this.st, this.sb, 0, this.key, this.score)
    let b = 0
    for (let s = 1; s < NS; s++) if (this.score[s] > this.score[b]) b = s
    if (this.cur < 0) this.cur = b
    else if (b !== this.cur && this.score[b] > this.score[this.cur] + 0.02) {
      if (b === this.cand) this.run++; else { this.cand = b; this.run = 1 }
      if (this.run >= 2) { this.cur = b; this.run = 0 }
    } else this.run = 0
    let alt = -1
    for (let s = 0; s < NS; s++) if (s % 12 !== this.cur % 12) alt = Math.max(alt, this.score[s])
    const conf = 1 / (1 + Math.exp(-(this.score[this.cur] - alt) * 20))
    return this.score[this.cur] < 0.55 ? null : { ...stateChord(this.cur), conf }
  }
}

// ───────────────────────── Voice pitch (McLeod method) ─────────────────────────
/** Fundamental frequency of a single voice, or null if unvoiced. */
export function detectPitch(x: Float32Array, sr: number, fMin = 65, fMax = 1100): { freq: number; clarity: number } | null {
  const n = x.length, maxL = Math.min(n >> 1, Math.floor(sr / fMin)), minL = Math.floor(sr / fMax)
  let e = 0
  for (let i = 0; i < n; i++) e += x[i] * x[i]
  if (Math.sqrt(e / n) < 0.006) return null
  const d = new Float32Array(maxL + 1)
  for (let l = 0; l <= maxL; l++) {
    let ac = 0, m = 0
    for (let i = 0; i < n - l; i++) { ac += x[i] * x[i + l]; m += x[i] * x[i] + x[i + l] * x[i + l] }
    d[l] = m ? (2 * ac) / m : 0
  }
  let l = 1
  while (l < maxL && d[l] > 0) l++
  let top = 0
  const pk: number[] = []
  for (l = Math.max(l, minL); l < maxL; l++) if (d[l] > d[l - 1] && d[l] >= d[l + 1]) { pk.push(l); top = Math.max(top, d[l]) }
  if (top < 0.82) return null
  const p = pk.find(i => d[i] >= top * 0.92)!
  const a = d[p - 1], b = d[p], c = d[p + 1], sh = (0.5 * (a - c)) / (a - 2 * b + c || 1)
  return { freq: sr / (p + sh), clarity: b }
}
