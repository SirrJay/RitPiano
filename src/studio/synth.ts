// Plays patches on any audio context: live, or offline when exporting.
import { midiToFreq } from '../music/theory'
import { pianoSamples } from '../audio/engine'
import { openFont, type Font, type Zone as FontZone } from './sf2'
import KIT from '../drums/acoustic.json'
import { BANK_URL, type Color, type DrumPatch, type FontPatch, type KitPatch, type Patch, type PluckPatch, type SamplePatch, type SynthPatch } from './sounds'

export interface Voice { release(t: number): void; kill(t: number): void }
const noiseOf = new WeakMap<BaseAudioContext, AudioBuffer>()
export function noise(c: BaseAudioContext) {
  let b = noiseOf.get(c)
  if (!b) { b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = b.getChannelData(0); let s = 1; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 1073741823.5) - 1 } noiseOf.set(c, b) }
  return b
}
const curves = new Map<string, Float32Array<ArrayBuffer>>()
export function driveCurve(k: number) {
  const id = k.toFixed(2)
  let c = curves.get(id)
  if (!c) { c = new Float32Array(1025); const g = 1 + k * k * 24; for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; c[i] = Math.tanh(x * g) / Math.tanh(g) } curves.set(id, c) }
  return c
}

// ── Sampled instruments, downloaded once and kept for offline use ──
type Zone = Map<number, AudioBuffer>
/** How many instruments stay in memory. A big project raises it. */
export const keep = { n: 14 }
const zones = new Map<string, Promise<Zone>>(), loaded = new Map<string, Zone>()
const gains = new Map<string, number>()
/** Sample sets are recorded at very different volumes. Measure a few notes and bring every instrument to the same level. */
function leveller(z: Zone) {
  const r = [...z.values()].map(b => { const x = b.getChannelData(0), w = Math.floor(b.sampleRate * 0.2); let top = 0; for (let a = 0; a + w < x.length && a < b.sampleRate * 1.2; a += w >> 1) { let e = 0; for (let i = a; i < a + w; i += 4) e += x[i] * x[i]; top = Math.max(top, e / (w / 4)) } return Math.sqrt(top) }).sort((a, b) => a - b)
  return Math.max(0.5, Math.min(12, 0.13 / (r[r.length >> 1] || 0.13)))
}
const NOTE: Record<string, number> = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 }
export function loadSamples(p: SamplePatch): Promise<Zone> {
  const key = p.bank + '/' + p.inst
  let z = zones.get(key)
  if (!z) {
    z = p.bank === 'local' ? pianoSamples().then(m => { loaded.set(key, m); gains.set(key, leveller(m)); return m }) : (async () => {
      const url = `${BANK_URL}/${key}-mp3.js`, cache = 'caches' in globalThis ? await caches.open('rit-instruments').catch(() => null) : null
      let r = await cache?.match(url)
      if (!r) { r = await fetch(url); if (!r.ok) throw new Error(String(r.status)); await cache?.put(url, r.clone()).catch(() => {}) }
      const text = await r.text(), out: Zone = new Map(), dec = new OfflineAudioContext(1, 1, 44100), jobs: Promise<void>[] = []
      for (const m of text.matchAll(/"([A-G]b?)(-?\d)":\s*"data:audio\/mp3;base64,([^"]+)"/g)) {
        const midi = NOTE[m[1]] + (+m[2] + 1) * 12
        if (midi % 3 || midi < 24 || midi > 102) continue // one sample every three semitones is plenty and saves memory
        const s = atob(m[3]), b = new Uint8Array(s.length)
        for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i)
        jobs.push(dec.decodeAudioData(b.buffer).then(a => { out.set(midi, a) }, () => {}))
      }
      await Promise.all(jobs)
      if (!out.size) throw new Error('empty')
      loaded.set(key, out); gains.set(key, leveller(out))
      // Keep memory in check on phones: drop the instrument loaded longest ago.
      if (loaded.size > keep.n) { const old = [...loaded.keys()].find(k => k !== 'local/grand')!; loaded.delete(old); zones.delete(old) }
      return out
    })()
    z.catch(() => zones.delete(key)); zones.set(key, z)
  }
  return z
}
export const prepare = (p: Patch): Promise<unknown> => (p.k === 'sample' ? loadSamples(p) : p.k === 'kit' ? loadKit() : p.k === 'font' ? loadFont(p) : Promise.resolve())
export const isReady = (p: Patch) => (p.k === 'sample' ? loaded.has(p.bank + '/' + p.inst) : p.k === 'kit' ? !!kit : p.k === 'font' ? fonts.has(fontId(p)) : true)

// ── Recorded drum kit: every hit lives in one file ──
let kit: { b: AudioBuffer; shift: number } | null = null, kitP: Promise<void> | null = null
const loadKit = () => (kitP ??= (async () => {
  const r = await fetch(import.meta.env.BASE_URL + 'drums/acoustic.pno')
  if (!r.ok) throw new Error(String(r.status))
  const b = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await r.arrayBuffer()), x = b.getChannelData(0)
  // Decoders pad MP3 differently. The file opens with a click at a known place, which gives the exact shift. Stop before the first drum, which is louder.
  let at = 0; for (let i = 0; i < 5200; i++) if (Math.abs(x[i]) > Math.abs(x[at])) at = i
  kit = { b, shift: at - 2205 }
})().catch(e => { kitP = null; throw e }))
type Hit = [piece: keyof typeof KIT, rate: number, gain: number, pan: number, d?: number]
const HITS: Record<number, Hit> = {
  35: ['kick', 0.92, 1, 0], 36: ['kick', 1, 1, 0], 38: ['snare', 1, 0.85, 0.05], 40: ['rimshot', 1, 0.85, 0.05], 37: ['cross', 1, 0.6, 0.05], 42: ['hatc', 1, 0.42, -0.28], 22: ['hatc', 1, 0.5, -0.28], 44: ['hatp', 1, 0.4, -0.28], 46: ['hato', 1, 0.45, -0.28], 26: ['hath', 1, 0.45, -0.28],
  50: ['tomh', 1.12, 0.85, -0.2], 48: ['tomh', 1, 0.85, -0.12], 47: ['tomh', 0.84, 0.9, 0.05], 45: ['toml', 1.2, 0.9, 0.18], 43: ['toml', 1, 0.95, 0.28], 41: ['toml', 0.86, 1, 0.34], 49: ['crash', 1, 0.6, -0.34], 57: ['crash2', 1, 0.6, 0.36], 55: ['crash', 1.5, 0.5, -0.1, 0.35], 52: ['crash2', 0.82, 0.55, 0.2, 0.7], 51: ['ride', 1, 0.45, 0.32], 59: ['ride', 1, 0.5, 0.32], 53: ['bell', 1, 0.45, 0.32],
  54: ['tamb', 1, 0.4, 0.2], 56: ['cowbell', 1, 0.45, -0.1], 60: ['slap', 1.35, 0.55, -0.15], 61: ['conga', 1.35, 0.6, -0.05], 62: ['slap', 1, 0.6, 0.12], 63: ['conga', 1, 0.7, 0.15], 64: ['tumba', 1, 0.75, 0.25], 65: ['tomh', 1.5, 0.7, -0.1, 0.5], 66: ['tomh', 1.3, 0.7, 0, 0.6], 67: ['agogoh', 1, 0.4, -0.2], 68: ['agogol', 1, 0.4, -0.2], 69: ['shaker', 1.2, 0.35, 0.25], 70: ['shaker', 1, 0.4, 0.25], 75: ['claves', 1, 0.45, 0.1], 76: ['claves', 0.72, 0.5, 0.1], 77: ['claves', 0.55, 0.5, 0.1],
}
const turn = new Map<string, number>()
function recorded(c: BaseAudioContext, out: AudioNode, p: KitPatch, n: number, t: number, vel: number): Voice | null {
  if (!kit) { void loadKit().catch(() => {}); return null }
  const h = HITS[n]
  if (!h) return drum(c, out, CLAP, n, t, vel)
  const [id, rate, gain, pan, short = 1] = h, all = KIT[id] as number[][], top = Math.max(...all.map(x => x[2])), lv = Math.max(1, Math.min(top, Math.ceil(vel * top))), set = all.filter(x => x[2] === lv), k = (turn.get(id) ?? -1) + 1, [at, len] = set[k % set.length]
  turn.set(id, k)
  const s = c.createBufferSource(), g = c.createGain(), q = c.createStereoPanner(), r = rate * 2 ** ((p.tune ?? 0) / 12), sec = (len / 44100 / r), v = gain * vel ** 1.5 * 0.95, cymbal = /hat|crash|ride|bell/.test(id)
  s.buffer = kit.b; s.playbackRate.value = cymbal ? rate : r; q.pan.value = pan; g.gain.setValueAtTime(v, t)
  const d = (cymbal ? Math.max(0.7, p.d ?? 1) : p.d ?? 1) * short
  if (d < 1) g.gain.setTargetAtTime(0, t + sec * d * 0.3, sec * d * 0.16)
  let into: AudioNode = g
  if (p.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = p.lp; f.connect(g); into = f }
  s.connect(into); g.connect(q).connect(out); s.start(t, Math.max(0, (at + kit.shift) / 44100), len / 44100)
  return { release() {}, kill(x) { g.gain.cancelScheduledValues(x); g.gain.setTargetAtTime(0, x, 0.025); try { s.stop(x + 0.2) } catch { /* ended */ } } }
}
const CLAP: DrumPatch = { k: 'drum', kick: { f: 52, sweep: 90, d: 0.26, click: 0.5, drive: 0.15 }, snare: { f: 190, tone: 0.5, d: 0.18, snap: 0.7 }, clap: { d: 0.16, c: 1500 }, hat: { c: 7500, d: 0.05, metal: 0.5 }, tom: { f: 130, d: 0.3 }, perc: { f: 420, d: 0.18 } }

// ── SoundFonts ──
interface Loaded { z: FontZone[]; f: Font; bufs: Map<string, AudioBuffer> }
const fonts = new Map<string, Loaded>(), fontId = (p: FontPatch) => [p.file, p.bank, p.prog].join()
async function loadFont(p: FontPatch) {
  const id = fontId(p); if (fonts.has(id)) return
  const f = await openFont(p.file), z = f.zones(p.bank, p.prog), bufs = new Map<string, AudioBuffer>()
  for (const x of z) { const k = [x.s, x.e].join(); if (bufs.has(k)) continue; const d = f.pcm(x), b = new AudioBuffer({ length: d.length, numberOfChannels: 1, sampleRate: Math.max(3000, Math.min(192000, x.rate || 44100)) }); b.copyToChannel(d, 0); bufs.set(k, b) }
  fonts.set(id, { z, f, bufs })
}
function font(c: BaseAudioContext, out: AudioNode, p: FontPatch, m: number, t: number, vel: number): Voice | null {
  const L = fonts.get(fontId(p))
  if (!L) { void loadFont(p).catch(() => {}); return null }
  const v7 = Math.max(1, Math.round(vel * 127)), zs = L.z.filter(z => m >= z.lo && m <= z.hi && v7 >= z.vlo && v7 <= z.vhi), all: { g: GainNode; s: AudioBufferSourceNode; r: number }[] = []
  for (const z of zs.slice(0, 8)) {
    const s = c.createBufferSource(), g = c.createGain(), q = c.createStereoPanner(), f = c.createBiquadFilter(), v = vel ** 1.6 * z.att * 0.7, t1 = t + Math.max(0.001, z.a), t2 = t1 + z.h
    s.buffer = L.bufs.get([z.s, z.e].join())!; s.detune.value = (m - z.root) * z.scale + z.tune; q.pan.value = z.pan; f.type = 'lowpass'; f.frequency.value = Math.min(z.fc, c.sampleRate / 2 - 100)
    if (z.loop && z.le > z.ls + 4) { s.loop = true; s.loopStart = z.ls / s.buffer.sampleRate; s.loopEnd = z.le / s.buffer.sampleRate }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t1); g.gain.setValueAtTime(v, t2); g.gain.setTargetAtTime(v * z.sus, t2, Math.max(0.005, z.d / 5))
    s.connect(f).connect(g).connect(q).connect(out); s.start(t); all.push({ g, s, r: z.r })
  }
  if (!all.length) return null
  return { release(x) { if (p.bank === 128) return; for (const { g, s, r } of all) { const a = Math.max(x, t + 0.005); g.gain.cancelAndHoldAtTime?.(a); g.gain.setTargetAtTime(0, a, Math.max(0.01, r / 5)); try { s.stop(a + r + 0.15) } catch { /* ended */ } } }, kill(x) { for (const { g, s } of all) { g.gain.cancelScheduledValues(x); g.gain.setTargetAtTime(0, x, 0.01); try { s.stop(x + 0.08) } catch { /* ended */ } } } }
}
/** A closed or pedalled hi-hat stops an open one, as on a real kit. */
const ringing = new WeakMap<AudioNode, Voice>()
function hat(out: AudioNode, n: number, t: number, v: Voice | null) { if (n === 42 || n === 44 || n === 46 || n === 22 || n === 26) { ringing.get(out)?.kill(t); if (v && (n === 46 || n === 26)) ringing.set(out, v); else ringing.delete(out) } return v }

// ── Plucked strings (Karplus–Strong), rendered once per note ──
const plucks = new Map<string, Float32Array<ArrayBuffer>>()
function pluck(p: PluckPatch, midi: number, sr: number) {
  const id = [p.bright, p.damp, p.body, midi, sr].join()
  let y = plucks.get(id)
  if (y) return y
  const f = midiToFreq(midi), N = sr / f - 0.5, L = Math.floor(N), frac = N - L, len = Math.floor(sr * Math.min(5, 1.2 + (1 - p.damp) * 4)), ring = new Float32Array(L + 1)
  let s = midi * 7919 + 1, lp = 0
  for (let i = 0; i <= L; i++) { s = (s * 16807) % 2147483647; lp += (s / 1073741823.5 - 1 - lp) * (0.15 + 0.85 * p.bright); ring[i] = lp }
  const mean = ring.reduce((a, b) => a + b, 0) / ring.length
  for (let i = 0; i <= L; i++) ring[i] -= mean
  y = new Float32Array(len)
  const loss = Math.exp(-(0.4 + p.damp * 9) / f), blend = 0.5 + 0.48 * p.bright * (1 - p.damp * 0.5)
  let k = 0, prev = 0, peak = 0, b1 = 0, b2 = 0
  const w = (2 * Math.PI * 210) / sr, R = 0.985, a1 = 2 * R * Math.cos(w), a2 = -R * R
  for (let i = 0; i < len; i++) {
    const a = ring[k], n = ring[(k + 1) % (L + 1)], v = a + (n - a) * (1 - frac), o = (v * blend + prev * (1 - blend)) * loss
    prev = v; ring[k] = o; k = (k + 1) % (L + 1)
    const body = v + a1 * b1 + a2 * b2; b2 = b1; b1 = body // wooden body resonance
    y[i] = v + (p.body ?? 0) * body * 0.03; peak = Math.max(peak, Math.abs(y[i]))
  }
  for (let i = 0; i < len; i++) y[i] *= (0.9 / (peak || 1)) * Math.min(1, (len - i) / (sr * 0.05))
  if (plucks.size > 400) plucks.clear()
  plucks.set(id, y)
  return y
}

/** Start a note. Call `release` when the key goes up. */
export function play(c: BaseAudioContext, out: AudioNode, p: Patch, midi: number, t: number, vel: number): Voice | null {
  if (p.k === 'drum') return hat(out, midi, t, drum(c, out, p, midi, t, vel))
  if (p.k === 'kit') return hat(out, midi, t, recorded(c, out, p, midi, t, vel))
  if (p.k === 'font') return font(c, out, p, midi, t, vel)
  midi += (p.oct ?? 0) * 12
  const g = c.createGain(), srcs: AudioScheduledSourceNode[] = []
  g.connect(out)
  const touch = vel ** 1.4, amp = touch * (p.k === 'sample' ? 1 : (p.lvl ?? 1))
  const end = (rel: number): Voice => ({
    release(at) { const x = Math.max(at, t + 0.005); g.gain.cancelAndHoldAtTime?.(x); g.gain.setTargetAtTime(0, x, Math.max(0.008, rel / 4)); srcs.forEach(s => { try { s.stop(x + rel * 1.6 + 0.06) } catch { /* already ended */ } }) },
    kill(at) { g.gain.cancelScheduledValues(at); g.gain.setTargetAtTime(0, at, 0.008); srcs.forEach(s => { try { s.stop(at + 0.06) } catch { /* already ended */ } }) },
  })
  if (p.k === 'pluck') {
    const data = pluck(p, midi, c.sampleRate), b = c.createBuffer(1, data.length, c.sampleRate)
    b.copyToChannel(data, 0)
    for (const det of p.det ? [-p.det / 2, p.det / 2] : [0]) { const s = c.createBufferSource(); s.buffer = b; s.detune.value = det; s.connect(g); s.start(t); srcs.push(s) }
    const v = amp * (p.det ? 0.5 : 0.8)
    if (p.a) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + p.a) } else g.gain.setValueAtTime(v, t)
    return end(p.r)
  }
  if (p.k === 'sample') {
    const z = loaded.get(p.bank + '/' + p.inst), loud = amp * 1.3 * (gains.get(p.bank + '/' + p.inst) ?? 1)
    if (!z) { void loadSamples(p).catch(() => {}); return null }
    let into: AudioNode = g
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(p.lp ?? 18000, 1800 + 17000 * vel); lp.connect(into); into = lp
    if (p.hp) { const h = c.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = p.hp; h.connect(into); into = h }
    for (const [semi, det, gain] of [[0, p.det ? -p.det : 0, 1], ...(p.det ? [[0, p.det, 0.9]] : []), ...(p.layer ? [[p.layer, 0, 0.45]] : [])]) {
      let near = -1
      for (const m of z.keys()) if (near < 0 || Math.abs(m - midi - semi) < Math.abs(near - midi - semi)) near = m
      const s = c.createBufferSource(), sg = c.createGain()
      s.buffer = z.get(near)!; s.detune.value = (midi + semi - near) * 100 + det; sg.gain.value = gain * (p.det ? 0.65 : 1)
      if (p.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 0.9; lg.gain.value = p.vib; l.connect(lg).connect(s.detune); l.start(t); srcs.push(l) }
      s.connect(sg).connect(into); s.start(t); srcs.push(s)
    }
    if (p.a) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + p.a) } else g.gain.setValueAtTime(loud, t)
    return end(p.r ?? 0.22)
  }
  return synth(c, g, p, midi, t, amp, touch, srcs, end)
}

function synth(c: BaseAudioContext, g: GainNode, p: SynthPatch, midi: number, t: number, amp: number, touch: number, srcs: AudioScheduledSourceNode[], end: (r: number) => Voice): Voice {
  const f0 = midiToFreq(midi), uni = p.uni ?? 1, total = p.osc.reduce((s, o) => s + (o.g ?? 1), 0) * Math.sqrt(uni), mix = c.createGain()
  mix.gain.value = 0.55 / total
  let into: AudioNode = g, flt: BiquadFilterNode | null = null
  if (p.f) {
    flt = c.createBiquadFilter(); flt.type = p.f.t ?? 'lowpass'; flt.Q.value = p.f.q ?? 0.7
    const base = Math.min(18000, p.f.c * 2 ** (((midi - 60) / 12) * (p.f.key ?? 0.15))), peak = Math.min(19000, base + (p.f.env ?? 0) * (0.5 + touch / 2))
    flt.frequency.setValueAtTime(peak, t); if (p.f.env) flt.frequency.setTargetAtTime(base, t, (p.f.d ?? 0.2) / 1.5)
    flt.connect(g); into = flt
  }
  mix.connect(into)
  const pitched: AudioParam[] = []
  p.osc.forEach(o => {
    for (let u = 0; u < uni; u++) {
      const s = c.createOscillator(), og = c.createGain(), pos = uni > 1 ? (u / (uni - 1)) * 2 - 1 : 0
      s.type = o.w; s.frequency.value = f0 * 2 ** ((o.semi ?? 0) / 12); s.detune.value = (o.det ?? 0) + pos * (p.spread ?? 0); og.gain.value = o.g ?? 1
      if (uni > 1) { const pan = c.createStereoPanner(); pan.pan.value = pos * 0.7; s.connect(og).connect(pan).connect(mix) } else s.connect(og).connect(mix)
      s.start(t); srcs.push(s); pitched.push(s.detune)
      if (p.bend) { const b = s.detune.value; s.detune.setValueAtTime(b + p.bend.from * 100, t); s.detune.setTargetAtTime(b, t, p.bend.t / 3) }
      if (p.fm) { const m = c.createOscillator(), mg = c.createGain(); m.frequency.value = f0 * p.fm.r; mg.gain.setValueAtTime(f0 * p.fm.i * (0.4 + touch * 0.6), t); mg.gain.setTargetAtTime(f0 * p.fm.i * 0.06, t, p.fm.d); m.connect(mg).connect(s.frequency); m.start(t); srcs.push(m) }
    }
  })
  if (p.noise) { const n = c.createBufferSource(), ng = c.createGain(); n.buffer = noise(c); n.loop = true; ng.gain.value = p.noise * total; n.connect(ng).connect(mix); n.start(t); srcs.push(n) }
  if (p.lfo) {
    const l = c.createOscillator(); l.frequency.value = p.lfo.hz; l.start(t); srcs.push(l)
    const to = (d: number, a: AudioParam[]) => { const lg = c.createGain(); lg.gain.value = d; l.connect(lg); a.forEach(x => lg.connect(x)) }
    if (p.lfo.pitch) to(p.lfo.pitch, pitched)
    if (p.lfo.cut && flt) to(Math.min(p.lfo.cut, flt.frequency.value * 0.9 || p.lfo.cut), [flt.frequency])
    if (p.lfo.amp) { mix.gain.value *= 1 - p.lfo.amp / 2; to((mix.gain.value * p.lfo.amp) / 2, [mix.gain]) }
  }
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + Math.max(0.001, p.a)); g.gain.setTargetAtTime(amp * p.s, t + Math.max(0.001, p.a), p.d / 3)
  return end(p.r)
}

function drum(c: BaseAudioContext, out: AudioNode, p: DrumPatch, n: number, t: number, vel: number): Voice {
  const v = vel ** 1.3, master = c.createGain(), srcs: AudioScheduledSourceNode[] = []
  master.connect(out)
  const env = (g: GainNode, a: number, d: number) => { g.gain.setValueAtTime(a * v, t); g.gain.exponentialRampToValueAtTime(0.0006, t + d) }
  const tone = (f: number, from: number, sweep: number, d: number, a: number, w: Wave2 = 'sine', dest: AudioNode = master) => { const o = c.createOscillator(), g = c.createGain(); o.type = w; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(f, t + sweep); env(g, a, d); o.connect(g).connect(dest); o.start(t); o.stop(t + d + 0.02); srcs.push(o) }
  const hiss = (type: BiquadFilterType, f: number, d: number, a: number, q = 0.7, at = 0) => { const s = c.createBufferSource(), g = c.createGain(), b = c.createBiquadFilter(); s.buffer = noise(c); b.type = type; b.frequency.value = Math.min(f, 19000); b.Q.value = q; g.gain.setValueAtTime(0, t); g.gain.setValueAtTime(a * v, t + at); g.gain.exponentialRampToValueAtTime(0.0006, t + at + d); s.connect(b).connect(g).connect(master); s.start(t, (n * 0.037) % 1); s.stop(t + at + d + 0.02); srcs.push(s) }
  const metal = (d: number, a: number, c0: number) => { const f = c.createBiquadFilter(), g = c.createGain(); f.type = 'highpass'; f.frequency.value = c0; env(g, a, d); f.connect(g).connect(master); for (const r of [2, 3, 4.16, 5.43, 6.79, 8.21]) { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 205 * r * (c0 / 7800); o.connect(f); o.start(t); o.stop(t + d + 0.02); srcs.push(o) } }
  switch (n) {
    case 35: case 36: { const sh = c.createWaveShaper(); sh.curve = driveCurve(p.kick.drive); sh.connect(master); tone(p.kick.f, p.kick.f + p.kick.sweep, 0.07, p.kick.d, 0.95, 'sine', sh); if (p.kick.click) hiss('bandpass', 3200, 0.012, p.kick.click * 0.5, 0.8); break }
    case 38: case 40: tone(p.snare.f, p.snare.f * 1.5, 0.025, p.snare.d * 0.7, p.snare.tone * 0.6, 'triangle'); hiss('highpass', 1700, p.snare.d, p.snare.snap * 0.5); hiss('bandpass', 4200, p.snare.d * 0.5, p.snare.snap * 0.3, 0.6); break
    case 37: tone(p.snare.f * 2.2, p.snare.f * 3.4, 0.01, 0.045, 0.5, 'triangle'); hiss('bandpass', 2600, 0.03, 0.5, 3); break
    case 39: for (const at of [0, 0.011, 0.023]) hiss('bandpass', p.clap.c, at === 0.023 ? p.clap.d : 0.02, 0.8, 1.4, at); break
    case 42: case 44: metal(p.hat.d, p.hat.metal * 0.07, p.hat.c); hiss('highpass', p.hat.c, p.hat.d, 0.28); break
    case 46: metal(p.hat.d * 7, p.hat.metal * 0.07, p.hat.c); hiss('highpass', p.hat.c, p.hat.d * 7, 0.26); break
    case 49: case 57: metal(1.3, p.hat.metal * 0.07, p.hat.c * 0.6); hiss('highpass', p.hat.c * 0.65, 1.5, 0.32); break
    case 51: case 59: metal(0.8, 0.07, p.hat.c * 0.75); tone(p.hat.c * 0.42, p.hat.c * 0.42, 0.01, 0.2, 0.06); break
    case 70: case 69: hiss('bandpass', p.hat.c * 1.05, 0.06, 0.35, 2, 0.012); break
    case 54: metal(0.16, 0.05, p.hat.c * 1.05); hiss('bandpass', 9000, 0.14, 0.3, 2); break
    case 56: for (const f of [562, 845]) tone(f, f, 0.01, 0.22, 0.16, 'square'); break
    case 63: case 62: tone(p.perc.f * 0.9, p.perc.f * 1.15, 0.02, p.perc.d * 1.4, 0.55); hiss('bandpass', 1800, 0.012, 0.25, 1); break
    case 64: tone(p.perc.f * 0.6, p.perc.f * 0.78, 0.03, p.perc.d * 2, 0.6); hiss('bandpass', 1200, 0.012, 0.2, 1); break
    default: { const k = n >= 50 || n === 48 ? 1.7 : n >= 45 ? 1.3 : 1; tone(p.tom.f * k, p.tom.f * k * 1.6, 0.06, p.tom.d * 1.3, 0.7); hiss('bandpass', 900, 0.03, 0.12) }
  }
  return { release() {}, kill(at) { master.gain.setTargetAtTime(0, at, 0.008) } }
}
type Wave2 = OscillatorType
export const hasColor = (c?: Color) => !!c && Object.values(c).some(Boolean)
