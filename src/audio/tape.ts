// Performances: what you play (notes and pedals), your voice, and a backing track, kept as one take.
import { createStore, say } from '../state'
import { shelf } from '../services/store'
import { audio, click, drumOut, metro, ready } from './engine'
import { onNote, onPedal, onRelease } from './input'
import { rack, rackTracks, type Layer } from './rack'
import { Rig, render } from '../studio/engine'
import { addTake, newProject, newTrack, saveProject, uid, type Fx, type Note, type Project, type Track } from '../studio/model'
import { prepare } from '../studio/synth'
import { patchOf } from '../studio/sounds'

export interface Pcm { sr: number; ch: Float32Array<ArrayBuffer>[] }
export interface Take {
  id: string; name: string; at: number; bpm: number; beats: number; /** Seconds. */ dur: number; trim: [number, number]
  notes: Note[]; layers: Layer[]; fx: Fx[]; vol: number; voice?: Pcm; voiceVol: number; back?: Pcm; backName?: string; backVol: number; kind: 'piano' | 'drums'; piece?: string; score?: number
}
export const takes = shelf<Take>('takes')
export const toPcm = (b: AudioBuffer): Pcm => ({ sr: b.sampleRate, ch: Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, i) => b.getChannelData(i).slice()) })
export const toBuf = (p: Pcm) => { const b = new AudioBuffer({ length: Math.max(1, p.ch[0].length), numberOfChannels: p.ch.length, sampleRate: p.sr }); p.ch.forEach((c, i) => b.copyToChannel(c, i)); return b }

/** Collects sound from any node, sample-accurate. */
export class Tap {
  private n: AudioWorkletNode; private l: Float32Array[] = []; private r: Float32Array[] = []; t0 = -1; peak = 0
  constructor(private src: AudioNode, stereo = true) {
    this.n = new AudioWorkletNode(audio(), 'rec', { numberOfOutputs: 0, channelCount: stereo ? 2 : 1, channelCountMode: 'explicit' })
    this.n.port.onmessage = e => { const { t, x, y } = e.data as { t: number; x: Float32Array; y?: Float32Array }; if (this.t0 < 0) this.t0 = t; this.l.push(x); if (stereo) this.r.push(y ?? x); let m = 0; for (let i = 0; i < x.length; i += 2) m = Math.max(m, Math.abs(x[i])); this.peak = Math.max(m, this.peak * 0.9) }
    src.connect(this.n)
  }
  get seconds() { return (this.l.length * 128) / audio().sampleRate }
  stop(from = -Infinity): Pcm | null {
    this.n.port.onmessage = null; try { this.src.disconnect(this.n) } catch { /* gone */ }
    const sr = audio().sampleRate, join = (a: Float32Array[]) => { const o = new Float32Array(a.reduce((s, x) => s + x.length, 0)); let k = 0; for (const x of a) { o.set(x, k); k += x.length } return o }
    if (!this.l.length) return null
    const skip = Math.max(0, Math.round((from - this.t0) * sr)), pad = Math.max(0, Math.round((this.t0 - from) * sr))
    const fit = (a: Float32Array) => { if (skip) return a.slice(skip); if (!pad || !Number.isFinite(pad)) return Float32Array.from(a); const o = new Float32Array(a.length + pad); o.set(a, pad); return o }
    return { sr, ch: [fit(join(this.l)), ...(this.r.length ? [fit(join(this.r))] : [])] }
  }
}

// ── Recording ──
export const tape = createStore<{ state: 'idle' | 'count' | 'rec' | 'play'; mic: boolean; click: boolean; count: boolean; backVol: number; back: { name: string; buf: AudioBuffer } | null; playing: string; busy: string }>({ state: 'idle', mic: false, click: false, count: true, backVol: 0.7, back: null, playing: '', busy: '' })
let stream: MediaStream | null = null, tap: Tap | null = null, t0 = 0, notes: Note[] = [], open = new Map<number, Note>(), ringing = new Set<Note>(), down = false, offs: (() => void)[] = [], backSrc: AudioBufferSourceNode | null = null, backGain: GainNode | null = null, clickId = 0
export const recTime = () => Math.max(0, audio().currentTime - t0)
export const recNotes = () => notes
export const micPeak = () => tap?.peak ?? 0
export async function startTake() {
  const c = audio(), s = tape.get()
  await ready(); stopTake(false); stopPlay()
  if (s.mic) try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }) } catch { say('The microphone couldn’t be opened. Allow it in your browser or system settings, or switch it off.'); return }
  const { bpm, beats } = metro.get(), lead = s.count ? (beats * 60) / bpm : 0
  t0 = c.currentTime + 0.12 + lead; notes = []; open.clear(); ringing.clear(); down = false
  if (stream) tap = new Tap(c.createMediaStreamSource(stream), false)
  for (let i = 0; i < (lead ? beats : 0); i++) click(t0 - lead + (i * 60) / bpm, i === 0)
  if (s.click) { let n = 0; clickId = window.setInterval(() => { for (let t = t0 + (n * 60) / bpm; t < c.currentTime + 0.2; t = t0 + (n * 60) / bpm) { if (t >= c.currentTime) click(t, n % beats === 0); n++ } }, 50) }
  if (s.back) { backSrc = c.createBufferSource(); backGain = c.createGain(); backSrc.buffer = s.back.buf; backGain.gain.value = s.backVol; backSrc.connect(backGain).connect(c.destination); backSrc.start(t0) }
  const at = () => c.currentTime - t0
  offs = [onNote((m, v) => { const t = at(); if (t < -0.25) return; const n = { m, t: Math.max(0, t), d: 0.1, v }; for (const x of ringing) if (x.m === m) { x.d = Math.max(0.05, n.t - x.t); ringing.delete(x) } notes.push(n); open.set(m, n) }),
    onRelease(m => { const n = open.get(m); if (!n) return; open.delete(m); if (down) ringing.add(n); n.d = Math.max(0.05, at() - n.t) }),
    onPedal((cc, on) => { if (cc !== 64) return; down = on; if (!on) { ringing.forEach(n => (n.d = Math.max(n.d, at() - n.t))); ringing.clear() } })]
  tape.set({ state: lead ? 'count' : 'rec', playing: '' })
  if (lead) setTimeout(() => tape.get().state === 'count' && tape.set({ state: 'rec' }), (t0 - c.currentTime) * 1000)
}
export function stopTake(keep = true): Take | null {
  const was = tape.get().state, c = audio()
  offs.forEach(f => f()); offs = []; clearInterval(clickId); try { backSrc?.stop() } catch { /* ended */ } backSrc = null; backGain = null
  const lat = (c.outputLatency || c.baseLatency || 0) + 0.01, voice = tap?.stop(t0 + lat) ?? null; tap = null; stream?.getTracks().forEach(t => t.stop()); stream = null
  if (was !== 'rec' && was !== 'count') return null
  const dur = recTime(); [...open.values(), ...ringing].forEach(n => (n.d = Math.max(0.05, dur - n.t))); open.clear(); ringing.clear(); tape.set({ state: 'idle' })
  if (!keep || was === 'count') return null
  if (!notes.length && !voice) { say('Nothing was played, so there’s nothing to keep.'); return null }
  const r = rack.get(), s = tape.get(), end = Math.max(dur, ...notes.map(n => n.t + 0.1))
  return { id: 't' + uid() + uid(), name: `Take, ${new Date().toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`, at: Date.now(), bpm: metro.get().bpm, beats: metro.get().beats, dur: end, trim: [0, end], notes, layers: r.layers, fx: r.fx, vol: 0, voice: voice ?? undefined, voiceVol: 0, back: s.back ? toPcm(s.back.buf) : undefined, backName: s.back?.name, backVol: s.backVol > 0 ? Math.round(20 * Math.log10(s.backVol)) : -60, kind: 'piano' }
}
export const setBackVol = (v: number) => { tape.set({ backVol: v }); if (backGain) backGain.gain.value = v }

/** Record everything the drum kit and beat player are putting out. */
let jam: Tap | null = null
export const jamming = createStore({ on: false })
export async function toggleJam(): Promise<Take | null> {
  await ready()
  if (!jam) { jam = new Tap(drumOut()); jamming.set({ on: true }); return null }
  const pcm = jam.stop(); jam = null; jamming.set({ on: false })
  if (!pcm || pcm.ch[0].every(x => Math.abs(x) < 0.0005)) { say('Nothing was played, so there’s nothing to keep.'); return null }
  const dur = pcm.ch[0].length / pcm.sr, t: Take = { id: 't' + uid() + uid(), name: `Drums, ${new Date().toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`, at: Date.now(), bpm: metro.get().bpm, beats: 4, dur, trim: [0, dur], notes: [], layers: [], fx: [], vol: 0, voice: pcm, voiceVol: 0, backVol: 0, kind: 'drums' }
  await takes.put(t); return t
}

// ── Playing back, rendering, sharing ──
const gainOf = (d: number) => (d <= -40 ? -60 : d)
/** A take as a studio project, with time in real beats so MIDI files open at the right tempo. */
export async function takeProject(t: Take): Promise<Project> {
  const [a, b] = t.trim, k = t.bpm / 60, len = (b - a) * k, N = t.notes.filter(n => n.t < b && n.t + n.d > a + 0.03 && n.t >= a - 0.02)
  const tracks: Track[] = N.length ? rackTracks(t).map(x => { const l = t.layers.find(y => y.id === x.id)!; return { ...x, vol: x.vol + gainOf(t.vol), clips: [{ id: uid(), name: t.name, t: 0, len, notes: N.filter(n => n.m >= l.lo && n.m <= l.hi).map(n => ({ m: n.m + l.oct * 12, t: Math.max(0, n.t - a) * k, d: Math.min(n.d, b - n.t) * k, v: n.v })) }] } }) : []
  for (const [pcm, vol, name] of [[t.voice, t.voiceVol, t.kind === 'drums' ? 'Drums' : 'Microphone'], [t.back, t.backVol, t.backName ?? 'Backing track']] as const) {
    if (!pcm || vol <= -40) continue
    const ref = 'take-' + t.id + name, buf = toBuf(pcm); if (buf.duration <= a) continue
    await addTake(buf, ref); tracks.push({ ...newTrack('audio', tracks.length, '', name), rev: 0, vol, clips: [{ id: uid(), name, t: 0, len: Math.min(b - a, buf.duration - a) * k, audio: { ref, off: a, gain: 0, fi: 0.004, fo: 0.02 } }] })
  }
  return { ...newProject(t.name), bpm: t.bpm, meter: Math.max(2, Math.min(7, t.beats)), tracks, master: { vol: 2, fx: t.fx }, loop: [0, Math.max(1, Math.ceil(len))] }
}
export const renderTake = async (t: Take, onStep?: (f: number) => void) => render(await takeProject(t), undefined, onStep)
export const takeToStudio = async (t: Take) => { const p = await takeProject(t); await saveProject(p); return p.id }

let rig: Rig | null = null, playAt0 = 0, playFrom = 0, playEnd = 0, playId = 0
export const playTime = () => (tape.get().state === 'play' ? Math.min(playEnd, playFrom + Math.max(0, audio().currentTime - playAt0)) : 0)
export async function playTake(t: Take, from = t.trim[0]) {
  stopPlay(); tape.set({ busy: t.id })
  try {
    await ready(); await Promise.all(t.layers.map(l => prepare(patchOf(l.sound))))
    const c = audio(), p = await takeProject(t), k = p.bpm / 60; rig = new Rig(c, c.destination); rig.sync(p)
    playAt0 = c.currentTime + 0.08; playFrom = from; playEnd = t.trim[1]
    let b = (from - t.trim[0]) * k, fresh = true; const end = (t.trim[1] - t.trim[0]) * k, b0 = b, r = rig, at = (x: number) => Math.max(c.currentTime, playAt0 + (x - b0) / k)
    const pump = () => { const to = Math.min(end, b0 + (c.currentTime + 0.3 - playAt0) * k); if (to > b) { r.schedule(p, b, to, at, fresh, end); fresh = false; b = to } if (c.currentTime > playAt0 + (end - b0) / k + 0.3) stopPlay() }
    tape.set({ state: 'play', playing: t.id, busy: '' }); pump(); playId = window.setInterval(pump, 50)
  } catch { tape.set({ busy: '' }); say('This take couldn’t be played. Its instrument may need a connection the first time.') }
}
export function stopPlay() { clearInterval(playId); if (rig) { const r = rig; r.silence(); setTimeout(() => { r.strips.forEach(s => s.drop()); r.master.drop() }, 400); rig = null } if (tape.get().state === 'play') tape.set({ state: 'idle', playing: '' }) }

/** How two performances of the same thing differ. */
export function compare(a: Take, b: Take) {
  const shape = (t: Take) => { const n = [...t.notes].filter(x => x.t >= t.trim[0] && x.t <= t.trim[1]).sort((x, y) => x.t - y.t || x.m - y.m), groups: number[] = []; for (const x of n) if (!groups.length || x.t - groups[groups.length - 1] > 0.06) groups.push(x.t); const beat = 60 / t.bpm / 4, t0 = n[0]?.t ?? 0, off = n.map(x => Math.abs(x.t - t0 - Math.round((x.t - t0) / beat) * beat) * 1000); const vs = n.map(x => x.v), mean = (q: number[]) => q.reduce((s, y) => s + y, 0) / Math.max(1, q.length), mv = mean(vs); return { notes: n.length, length: (n.at(-1)?.t ?? 0) - t0, timing: Math.round(mean(off)), loud: Math.round(mv * 100), range: Math.round(Math.sqrt(mean(vs.map(v => (v - mv) ** 2))) * 100), seq: n.map(x => x.m) } }
  const A = shape(a), B = shape(b), x = A.seq.slice(0, 1500), y = B.seq.slice(0, 1500)
  let row = new Uint16Array(y.length + 1)
  for (const m of x) { const nx = new Uint16Array(y.length + 1); for (let j = 1; j <= y.length; j++) nx[j] = m === y[j - 1] ? row[j - 1] + 1 : Math.max(row[j], nx[j - 1]); row = nx }
  return { a: A, b: B, same: Math.round((100 * row[y.length]) / Math.max(1, x.length, y.length)) }
}
