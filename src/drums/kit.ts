// The live drum kit: pads, velocity, choke groups, electronic-drum mapping and your own samples.
import { createStore, say } from '../state'
import { shelf, keepIn, remember } from '../services/store'
import { audio, drumOut, metro, ready } from '../audio/engine'
import { grabKeys, grabMidi, midi, send } from '../audio/input'
import { Rig } from '../studio/engine'
import { newTrack, type Fx, type Project } from '../studio/model'
import { patchOf, type DrumPatch, type Patch } from '../studio/sounds'
import { isReady, play, prepare, type Voice } from '../studio/synth'

export interface Pad { n: number; name: string; /** Incoming MIDI notes that strike it. */ midi: number[]; key: string; vol: number; pan: number; tune: number; decay: number; sound: string; smp: string; choke: number }
export const LIVE = 'recorded-live-kit.original'
const P = (n: number, name: string, midi: number[], key = '', choke = 0): Pad => ({ n, name, midi, key, vol: 0, pan: 0, tune: 0, decay: 1, sound: '', smp: '', choke })
// Notes cover General MIDI plus the defaults of common Roland, Yamaha and Alesis modules.
export const PADS: Pad[] = [
  P(36, 'Kick', [36, 35], 'x'), P(38, 'Snare', [38], 's'), P(40, 'Rimshot', [40], 'd'), P(37, 'Cross-stick', [37], 'a'), P(42, 'Closed hat', [42, 22], 'j', 1), P(46, 'Open hat', [46], 'k', 1), P(44, 'Hat pedal', [44, 23], 'm', 1), P(26, 'Half-open hat', [26], 'h', 1),
  P(48, 'High tom', [48, 50], 't'), P(47, 'Mid tom', [45, 47], 'y'), P(43, 'Floor tom', [43, 58], 'u'), P(41, 'Low floor tom', [41], 'i'), P(49, 'Crash', [49], 'q'), P(57, 'Crash 2', [57], 'p'), P(51, 'Ride', [51, 59], 'l'), P(53, 'Ride bell', [53], 'o'), P(55, 'Splash', [55], 'w'), P(52, 'China', [52], 'e'),
  P(39, 'Clap', [39], 'c'), P(54, 'Tambourine', [54], 'v'), P(56, 'Cowbell', [56], 'b'), P(70, 'Shaker', [70, 69, 82], 'n'), P(62, 'Conga slap', [62], 'g'), P(63, 'High conga', [63], 'f'), P(64, 'Low conga', [64], 'r'), P(60, 'Bongo', [60, 61], ''), P(67, 'High agogo', [67], ''), P(68, 'Low agogo', [68], ''), P(75, 'Claves', [75], ''), P(65, 'Timbale', [65, 66], ''),
]
export interface Kit { kit: string; pads: Pad[]; vol: number; room: number; fx: Fx[]; touch: 'soft' | 'normal' | 'hard' | 'full'; out: boolean; busy: boolean; learn: number; last: string; hat: number }
const was = remember<Partial<Kit>>('rit.kit', {})
export const kit = createStore<Kit>({ kit: LIVE, vol: 0, room: 0.12, fx: [], touch: 'normal', out: false, ...was, pads: PADS.map(p => ({ ...p, ...(was.pads?.find(x => x.n === p.n) ?? {}) })), busy: false, learn: 0, last: '', hat: -1 })
kit.sub(() => { const { kit: k, pads, vol, room, fx, touch, out } = kit.get(); keepIn('rit.kit', { kit: k, pads, vol, room, fx, touch, out }) })
export const editPad = (n: number, f: Partial<Pad>) => kit.set(s => ({ pads: s.pads.map(p => (p.n === n ? { ...p, ...f } : p)) }))
export const resetPads = () => kit.set({ pads: PADS })
export const setKit = (id: string) => { kit.set({ kit: id }); void load().catch(() => {}) }

// ── Own samples ──
export interface Hit { id: string; name: string; blob: Blob }
const hits = shelf<Hit>('hits'), bufs = new Map<string, AudioBuffer>()
export async function addSample(n: number, f: File) {
  try { const b = await audio().decodeAudioData(await f.arrayBuffer()); if (b.duration > 30) { say('Choose a sound shorter than 30 seconds.'); return } const id = crypto.randomUUID().slice(0, 8); await hits.put({ id, name: f.name.replace(/\.[^.]+$/, ''), blob: f }); bufs.set(id, b); editPad(n, { smp: id }); strike(n, 0.8) } catch { say('That sound couldn’t be opened. Try WAV, MP3, OGG, M4A or FLAC.') }
}
export const sampleBuffer = (id: string) => bufs.get(id)

// ── Engine ──
let rig: Rig | null = null
const project = (): Project => { const k = kit.get(), t = { ...newTrack('drum', 0, k.kit), id: 'drums', vol: k.vol, rev: k.room, fx: k.fx }; return { id: 'kit', name: 'Kit', bpm: metro.get().bpm, meter: 4, swing: 0, key: { tonic: 0, mode: 'major' }, tracks: [t], chords: [], master: { vol: 0, fx: [] }, loop: [0, 4], loopOn: false, updated: 0 } }
export async function load() {
  await ready(); const c = audio()
  if (!rig) { const g = c.createGain(); g.gain.value = 1.6; g.connect(drumOut()); rig = new Rig(c, g) }
  rig.sync(project())
  const k = kit.get(), need = [k.kit, ...k.pads.map(p => p.sound).filter(Boolean)].map(patchOf).filter(p => !isReady(p))
  for (const p of k.pads) if (p.smp && !bufs.has(p.smp)) { const h = await hits.get(p.smp).catch(() => undefined); if (h) bufs.set(p.smp, await c.decodeAudioData(await h.blob.arrayBuffer())) }
  if (!need.length) return
  kit.set({ busy: true })
  const r = await Promise.allSettled(need.map(prepare)); kit.set({ busy: false })
  if (r.some(x => x.status === 'rejected')) say('That kit couldn’t be loaded. Check your connection.')
}
let prev = kit.get()
kit.sub(() => { const k = kit.get(); if (rig && (k.vol !== prev.vol || k.room !== prev.room || k.fx !== prev.fx || k.kit !== prev.kit)) rig.sync(project()); prev = k })
/** Retune or shorten one drum of a kit. */
export function shaped(p: Patch, tune: number, decay: number): Patch {
  if (!tune && decay === 1) return p
  if (p.k === 'kit') return { ...p, tune: (p.tune ?? 0) + tune, d: (p.d ?? 1) * decay }
  if (p.k !== 'drum') return p
  const r = 2 ** (tune / 12), q: DrumPatch = { ...p, kick: { ...p.kick, f: p.kick.f * r, d: p.kick.d * decay }, snare: { ...p.snare, f: p.snare.f * r, d: p.snare.d * decay }, clap: { c: p.clap.c * r, d: p.clap.d * decay }, hat: { ...p.hat, c: Math.min(14000, p.hat.c * r), d: p.hat.d * decay }, tom: { f: p.tom.f * r, d: p.tom.d * decay }, perc: { f: p.perc.f * r, d: p.perc.d * decay } }
  return q
}
const ring = new Map<number, Voice[]>(), strikes = new Set<(n: number, v: number, t: number) => void>()
/** Hear about every strike, with its time on the audio clock. */
export const onStrike = (f: (n: number, v: number, t: number) => void) => { strikes.add(f); return () => { strikes.delete(f) } }
const TOUCH = { soft: 0.6, normal: 1, hard: 1.6, full: 0 }
export function strike(n: number, v0: number, echo = true) {
  const k = kit.get(), p = k.pads.find(x => x.n === n)
  if (!p) return
  const c = audio(), t = c.currentTime, v = k.touch === 'full' ? 1 : Math.max(0.05, Math.min(1, v0)) ** TOUCH[k.touch]
  strikes.forEach(f => f(n, v, t))
  if (echo && k.out) send([0x99, n, Math.round(v * 127)])
  const s = rig?.strips.get('drums')
  if (!s) { void load().then(() => audio().currentTime - t < 0.15 && strike(n, v0, false)); return }
  // A new hit silences anything that shares its choke group: closing the hi-hat stops its ring.
  if (p.choke) k.pads.forEach(q => { if (q.choke === p.choke) choke(q.n) })
  const g = c.createGain(), q = c.createStereoPanner(); g.gain.value = 10 ** (p.vol / 20); q.pan.value = p.pan; g.connect(q).connect(s.in)
  const own = p.smp && bufs.get(p.smp)
  let voice: Voice | null
  if (own) { const b = c.createBufferSource(), e = c.createGain(); b.buffer = own; b.playbackRate.value = 2 ** (p.tune / 12); e.gain.value = v ** 1.3; if (p.decay < 1) e.gain.setTargetAtTime(0, t + own.duration * p.decay * 0.4, own.duration * p.decay * 0.2); b.connect(e).connect(g); b.start(t); voice = { release() {}, kill: x => { e.gain.cancelScheduledValues(x); e.gain.setTargetAtTime(0, x, 0.02); b.stop(x + 0.15) } } }
  else voice = play(c, g, shaped(patchOf(p.sound || k.kit), p.tune, p.decay), n, t, v)
  if (voice) ring.set(n, [...(ring.get(n) ?? []).slice(-5), voice])
}
export function choke(n: number) { const t = audio().currentTime; ring.get(n)?.forEach(v => v.kill(t)); ring.delete(n) }

// ── Electronic kits and pads over MIDI ──
let pedalSeen = false
function drumMidi(d: Uint8Array | number[]): boolean {
  const [st, n, v] = d, cmd = st & 0xf0, k = kit.get()
  if (cmd === 0xb0 && n === 4) { pedalSeen = true; kit.set({ hat: v }); if (v >= 100) { choke(46); choke(26) } return true }
  if (cmd === 0xa0) { if (v > 50) { const p = k.pads.find(x => x.midi.includes(n)); if (p) choke(p.n) } return true } // grabbing a cymbal
  if (cmd !== 0x90) return cmd === 0x80
  if (!v) return true
  if (k.learn) { const to = k.learn; kit.set(s => ({ learn: 0, pads: s.pads.map(p => ({ ...p, midi: p.n === to ? [...new Set([n, ...p.midi])].slice(0, 4) : p.midi.filter(x => x !== n) })) })); say(`Note ${n} now plays ${k.pads.find(p => p.n === to)?.name}.`); strike(to, v / 127, false); return true }
  let p = k.pads.find(x => x.midi.includes(n))
  kit.set({ last: p ? `Note ${n} plays ${p.name}` : `Note ${n} isn’t mapped. Use Learn to give it a drum.` })
  // The pedal position decides how open a hi-hat hit sounds.
  if (p && pedalSeen && (p.n === 46 || p.n === 42 || p.n === 26)) p = k.pads.find(x => x.n === (k.hat >= 100 ? 42 : k.hat >= 40 ? 26 : 46))
  if (p) strike(p.n, v / 127, false)
  return true
}
let full = false
/** While the drum page is open everything hits the kit. Otherwise only channel 10 does, if that's switched on. */
const route = () => grabMidi(d => (full || (midi.get().drums && (d[0] & 15) === 9) ? drumMidi(d) : false))
route()
export function openDrums() {
  full = true; route(); void load().catch(() => {})
  const off = grabKeys(k => { const p = kit.get().pads.find(x => x.key === k); if (p) strike(p.n, 0.82); return !!p || k === 'z' })
  return () => { full = false; kit.set({ learn: 0 }); off() }
}
