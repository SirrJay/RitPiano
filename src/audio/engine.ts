// Sampled piano, drum and bass synths, metronome and backing band.
import { settings, createStore } from '../state'
import { midiToFreq, voiceLead, mod12, type Chord } from '../music/theory'
import type { Groove } from '../music/styles'

let ctx: AudioContext | null = null
let master: DynamicsCompressorNode
export const bus: Record<'piano' | 'song' | 'band', GainNode> = {} as never
let worklets: Promise<void> | null = null
const SAMPLED = [21, ...Array.from({ length: 28 }, (_, i) => 24 + i * 3), 108]
// The samples are MP3 data. The neutral extension stops download managers (IDM, FDM) from hijacking them.
const FILE = ['C', '', '', 'Ds', '', '', 'Fs', '', '', 'A', '', '']
const samples = new Map<number, AudioBuffer>()
export const engine = createStore({ loaded: 0, total: SAMPLED.length })

export function audio(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' })
    master = ctx.createDynamicsCompressor()
    master.threshold.value = -10; master.ratio.value = 4; master.release.value = 0.2
    master.connect(ctx.destination)
    for (const k of ['piano', 'song', 'band'] as const) { bus[k] = ctx.createGain(); bus[k].gain.value = settings.get()[k]; bus[k].connect(master) }
    settings.sub(() => { const s = settings.get(); for (const k of ['piano', 'song', 'band'] as const) bus[k].gain.setTargetAtTime(s[k], ctx!.currentTime, 0.02) })
    grand = loadSamples()
  }
  if (ctx.state !== 'running') void ctx.resume()
  return ctx
}
let drumBus: GainNode | null = null
/** Drums and beats meet here, past the piano's compressor, so a live kit keeps its punch and can be recorded. */
export const drumOut = () => { if (!drumBus) { const c = audio(); drumBus = c.createGain(); drumBus.connect(c.destination) } return drumBus }
export const ready = () => (worklets ??= audio().audioWorklet.addModule(import.meta.env.BASE_URL + 'worklets.js'))

async function loadSamples() {
  await Promise.all(SAMPLED.map(async m => {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}samples/${FILE[m % 12]}${Math.floor(m / 12) - 1}.pno`)
      samples.set(m, await ctx!.decodeAudioData(await r.arrayBuffer()))
      engine.set(s => ({ loaded: s.loaded + 1 }))
    } catch { /* the synth fallback covers missing samples */ }
  }))
}

let grand: Promise<void> | null = null
/** The built-in piano, for the sound library and exports. */
export const pianoSamples = async () => { audio(); await grand; if (!samples.size) throw new Error('no piano'); return samples }
interface Voice { g: GainNode; stop(t: number): void }
function strike(midi: number, when: number, vel: number, out: AudioNode): Voice {
  const c = ctx!, g = c.createGain()
  g.connect(out)
  let near = -1
  for (const m of samples.keys()) if (near < 0 || Math.abs(m - midi) < Math.abs(near - midi)) near = m
  let src: AudioScheduledSourceNode
  if (near >= 0 && Math.abs(near - midi) < 7) {
    const b = c.createBufferSource(), lp = c.createBiquadFilter()
    b.buffer = samples.get(near)!; b.playbackRate.value = 2 ** ((midi - near) / 12)
    lp.type = 'lowpass'; lp.frequency.value = 900 + 15000 * vel ** 1.6 // softer touch, darker tone
    b.connect(lp).connect(g); src = b
    g.gain.setValueAtTime(vel ** 1.3 * 1.1, when)
  } else {
    const o = c.createOscillator()
    o.type = 'triangle'; o.frequency.value = midiToFreq(midi); o.connect(g); src = o
    g.gain.setValueAtTime(vel * 0.4, when); g.gain.setTargetAtTime(0, when, 0.6)
  }
  src.start(when)
  return { g, stop(t) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.07); src.stop(t + 0.6) } }
}

/** One live note on the built-in piano. */
export const pianoNote = (midi: number, vel: number) => strike(midi, audio().currentTime, vel, bus.piano)

const scheduled = new Set<Voice>()
export function playAt(midi: number, when: number, dur: number, vel = 0.6, out: AudioNode = bus.piano) {
  const v = strike(midi, Math.max(when, ctx!.currentTime), vel, out)
  v.stop(Math.max(when, ctx!.currentTime) + dur)
  scheduled.add(v)
  setTimeout(() => scheduled.delete(v), (when - ctx!.currentTime + dur + 1) * 1000)
}
/** Play chords or single notes one after another. Returns total seconds. */
export function playSeq(groups: number[][], gap = 0.5, dur = gap * 1.2, roll = 0) {
  const t = audio().currentTime + 0.04
  groups.forEach((g, i) => g.forEach((n, k) => playAt(n, t + i * gap + k * roll, dur, 0.62)))
  return groups.length * gap
}
export function hush() { const t = audio().currentTime; scheduled.forEach(v => v.g.gain.setTargetAtTime(0, t, 0.03)); scheduled.clear() }

// ── Drums, bass and click ──
let noise: AudioBuffer | null = null
function hit(kind: 'kick' | 'snare' | 'hat' | 'click' | 'accent', t: number, v = 1, out: AudioNode = bus.band) {
  const c = ctx!, g = c.createGain()
  g.connect(out)
  if (kind === 'kick' || kind === 'click' || kind === 'accent') {
    const o = c.createOscillator(), k = kind === 'kick'
    o.frequency.setValueAtTime(k ? 130 : kind === 'accent' ? 1760 : 1170, t)
    if (k) o.frequency.exponentialRampToValueAtTime(44, t + 0.11)
    g.gain.setValueAtTime(k ? v : 0.35 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + (k ? 0.28 : 0.05))
    o.connect(g); o.start(t); o.stop(t + 0.3)
    return
  }
  if (!noise) { noise = c.createBuffer(1, c.sampleRate / 2, c.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 }
  const n = c.createBufferSource(), f = c.createBiquadFilter(), len = kind === 'hat' ? 0.05 : 0.16
  n.buffer = noise; f.type = 'highpass'; f.frequency.value = kind === 'hat' ? 8000 : 1400
  g.gain.setValueAtTime((kind === 'hat' ? 0.16 : 0.42) * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + len)
  n.connect(f).connect(g); n.start(t); n.stop(t + len)
}
function bassNote(midi: number, t: number, d: number) {
  const c = ctx!, g = c.createGain(), f = c.createBiquadFilter(), o = c.createOscillator(), s = c.createOscillator()
  o.type = 'sawtooth'; s.type = 'sine'; o.frequency.value = s.frequency.value = midiToFreq(midi)
  f.type = 'lowpass'; f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(180, t + 0.25)
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.42, t + 0.008); g.gain.setTargetAtTime(0, t + d, 0.04)
  o.connect(f); s.connect(f); f.connect(g).connect(bus.band)
  for (const x of [o, s]) { x.start(t); x.stop(t + d + 0.3) }
}

/** Runs `step(i, time)` on an even grid, scheduled ahead so timing never depends on the UI. */
export class Clock {
  private id = 0; private i = 0; private next = 0
  constructor(private stepSec: () => number, private step: (i: number, t: number) => void) {}
  get running() { return this.id !== 0 }
  start(delay = 0.08) {
    this.stop()
    const c = audio()
    this.i = 0; this.next = c.currentTime + delay
    const run = () => { while (this.next < c.currentTime + 0.14) { this.step(this.i++, this.next); this.next += this.stepSec() } }
    run(); this.id = window.setInterval(run, 30)
  }
  stop() { clearInterval(this.id); this.id = 0 }
}
/** Call back on the animation side when scheduled time `t` is heard. */
export const atTime = (t: number, f: () => void) => setTimeout(f, Math.max(0, (t - ctx!.currentTime + (ctx!.outputLatency || 0)) * 1000))

export const metro = createStore({ on: false, bpm: 80, beats: 4, beat: -1, sub: 1, vol: 1, mute: 0 })
let tick = { n: 0, sub: 1 }
const metroClock = new Clock(() => 60 / metro.get().bpm / metro.get().sub, (i, t) => {
  const m = metro.get(); if (i === 0) tick = { n: 0, sub: m.sub }
  if (m.sub !== tick.sub) tick = { n: Math.ceil(tick.n / tick.sub) * m.sub, sub: m.sub }
  const k = tick.n++, b = Math.floor(k / m.sub) % m.beats, bar = Math.floor(k / m.sub / m.beats), on = k % m.sub === 0
  // `mute` n: after every n bars heard, n bars stay silent so you keep the pulse yourself.
  if (!(m.mute && Math.floor(bar / m.mute) % 2)) hit(on && b === 0 && m.beats > 1 ? 'accent' : 'click', t, m.vol * (on ? 1 : 0.4))
  if (on) atTime(t, () => metro.get().on && metro.set({ beat: b }))
})
const beats: number[] = []
/** Tap along to set a tempo. Returns the tempo once there are enough taps. */
export function tapTempo(now = performance.now()): number | null { if (beats.length && now - beats[beats.length - 1] > 2200) beats.length = 0; beats.push(now); if (beats.length > 8) beats.shift(); if (beats.length < 3) return null; return Math.max(30, Math.min(260, Math.round(60000 / ((beats[beats.length - 1] - beats[0]) / (beats.length - 1))))) }
export const toggleMetro = () => { const on = !metro.get().on; metro.set({ on, beat: -1 }); if (on) metroClock.start(); else metroClock.stop() }
export const click = (t: number, accent = false) => hit(accent ? 'accent' : 'click', t)

export interface BandOpts { chords: Chord[]; groove: Groove; bpm: number; swing: number; beats: number; meter: number; comp: boolean; drums: boolean; bass: boolean; onChord(i: number): void; onBeat(b: number): void }
/** Loops a progression with drums, bass and piano comping. */
export class Band {
  private clock: Clock; private prev: number[] | null = null; private from = 0
  constructor(public o: BandOpts) {
    this.clock = new Clock(() => 15 / this.o.bpm, (i, t) => this.step(i, t))
  }
  private step(i: number, t0: number) {
    const o = this.o, bar = o.meter * 4, count = bar
    if (i < count) { if (i % 4 === 0) { hit(i ? 'click' : 'accent', t0); atTime(t0, () => o.onBeat(-o.meter + i / 4)) } return }
    i -= count
    const s = i % bar, per = o.beats * 4, ci = Math.floor(i / per) % o.chords.length, c = o.chords[ci]
    const t = t0 + (s % 4 === 2 ? 1 : s % 2 ? 0.5 : 0) * o.swing * (10 / o.bpm) * 0.5
    if (i % per === 0) { atTime(t, () => o.onChord(ci)); this.prev = voiceLead(c, this.prev, 58); this.from = i }
    if (s % 4 === 0) atTime(t, () => o.onBeat(s / 4))
    const on = (p: string) => p[s % p.length]
    if (o.drums) for (const k of ['kick', 'snare', 'hat'] as const) { const h = on(o.groove[k]); if (h === 'x' || h === 'o') hit(k, t, h === 'x' ? 1 : 0.35) }
    const fresh = i === this.from
    if (o.bass && (on(o.groove.bass) === 'x' || fresh)) {
      const root = 36 + mod12((c.bass ?? c.root)), up = s >= 8 && s % 8 === 4 ? 7 : 0
      bassNote((root > 43 ? root - 12 : root) + (c.type.includes('dim') || c.type.includes('b5') ? 0 : up), t, 22 / o.bpm)
    }
    if (o.comp && (on(o.groove.comp) === 'x' || fresh)) this.prev!.forEach(n => playAt(n, t, 26 / o.bpm, 0.42, bus.band))
  }
  start() { this.prev = null; this.clock.start() }
  stop() { this.clock.stop(); hush() }
}
