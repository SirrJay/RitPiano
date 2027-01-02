// The beat maker: patterns, song order, a live player with queued changes, and exports.
import { createStore, say } from '../state'
import { keepIn, remember, shelf } from '../services/store'
import { Clock, atTime, audio, click, drumOut, ready } from '../audio/engine'
import { midi, send } from '../audio/input'
import { Rig, render } from '../studio/engine'
import { newProject, newTrack, saveProject, type Fx, type Note, type Project, type Track } from '../studio/model'
import { patchOf, soundName } from '../studio/sounds'
import { isReady, play, prepare } from '../studio/synth'
import { LIVE, PADS, kit, onStrike } from './kit'
import type { Loop } from './loops'

export interface Pat { name: string; steps: number; v: Record<number, number[]>; roll: Record<number, number[]>; chance: Record<number, number[]> }
export interface LaneMix { vol: number; pan: number; rev: number; mute: boolean; solo: boolean }
export interface Beat { id: string; name: string; bpm: number; swing: number; spb: 3 | 4; kit: string; lanes: number[]; pats: Pat[]; chain: number[]; mix: Record<number, LaneMix>; fx: Fx[]; at: number }
export const NO_MIX: LaneMix = { vol: 0, pan: 0, rev: 0, mute: false, solo: false }
export const LANES = [49, 51, 46, 42, 70, 54, 56, 63, 64, 48, 47, 43, 39, 37, 38, 36]
export const laneName = (n: number) => PADS.find(p => p.n === n)?.name ?? `Note ${n}`
export const pat = (steps = 16, name = 'A'): Pat => ({ name, steps, v: {}, roll: {}, chance: {} })
export const newBeat = (name = 'New beat'): Beat => ({ id: 'b' + crypto.randomUUID().slice(0, 8), name, bpm: 100, swing: 0, spb: 4, kit: LIVE, lanes: LANES, pats: [pat()], chain: [0], mix: {}, fx: [], at: Date.now() })
export function fromLoop(l: Loop): Beat {
  const used = Object.keys(l.v).map(Number), b = newBeat(l.name)
  return { ...b, bpm: l.bpm, swing: l.swing, spb: l.spb, kit: l.kit, lanes: [...new Set([...used.filter(n => !LANES.includes(n)), ...LANES])], pats: [{ ...pat(l.steps), v: l.v }] }
}
/** Repeat or cut a pattern to a new length. */
export const resize = (p: Pat, steps: number): Pat => { const f = (r: Record<number, number[]>) => Object.fromEntries(Object.entries(r).map(([n, a]) => [n, Array.from({ length: steps }, (_, i) => a[i % p.steps] ?? 0)])); return { ...p, steps, v: f(p.v), roll: f(p.roll), chance: f(p.chance) } }

const group = (n: number) => ([22, 26, 42, 44, 46].includes(n) ? 42 : n)
/** Every hit of one pattern, in beats, with swing, rolls and chance applied. */
export function hitsOf(p: Pat, spb: number, swing: number, r: () => number = Math.random): { n: number; t: number; v: number }[] {
  const out: { n: number; t: number; v: number }[] = []
  for (const [k, a] of Object.entries(p.v)) a.forEach((v, i) => { if (i < p.steps && v) out.push(...stepHits(p, +k, i, spb, swing, r)) })
  return out.sort((a, b) => a.t - b.t)
}
function stepHits(p: Pat, n: number, i: number, spb: number, swing: number, r: () => number) {
  const v = p.v[n]?.[i] ?? 0, ch = p.chance[n]?.[i] ?? 0, k = Math.max(1, p.roll[n]?.[i] ?? 1)
  if (!v || (ch && r() > ch)) return []
  const t = i / spb + (spb === 4 && i % 2 ? (swing * 0.34) / spb : 0)
  return Array.from({ length: k }, (_, j) => ({ n, t: t + j / k / spb, v: k > 1 ? v * (0.7 + (0.3 * (j + 1)) / k) : v }))
}
/** The beat as a studio project: one mixer track per drum, hi-hats together so they choke. */
export function beatProject(b: Beat, chain: number[] = b.chain.length ? b.chain : [0], r?: () => number): Project {
  const by = new Map<number, Note[]>()
  let at = 0
  for (const i of chain) { const p = b.pats[i]; if (!p) continue; for (const h of hitsOf(p, b.spb, b.swing, r)) { const g = group(h.n); if (!by.has(g)) by.set(g, []); by.get(g)!.push({ m: h.n, t: at + h.t, d: 0.2, v: Math.min(1, h.v) }) } at += p.steps / b.spb }
  const tracks = [...by].map(([g, notes], i): Track => { const m = b.mix[g] ?? NO_MIX; return { ...newTrack('drum', i, b.kit, g === 42 ? 'Hi-hats' : laneName(g)), id: 'g' + g, vol: m.vol, pan: m.pan, rev: m.rev, mute: m.mute, solo: m.solo, clips: [{ id: 'c' + g, name: b.name, t: 0, len: at, notes }] } })
  return { ...newProject(b.name), bpm: b.bpm, meter: b.spb === 3 ? 4 : 4, swing: 0, tracks, chords: [], master: { vol: 0, fx: b.fx }, loop: [0, at] }
}

// ── Storage ──
const box = shelf<Beat>('beats')
export const beats = createStore<{ cur: Beat; list: Beat[]; pat: number; past: Beat[]; future: Beat[] }>({ cur: newBeat(), list: [], pat: 0, past: [], future: [] })
export const loadBeats = async () => { const l = (await box.all().catch(() => [])).sort((a, b) => b.at - a.at), last = remember('rit.beat', { id: '' }).id; beats.set(s => ({ list: l, ...(s.past.length ? {} : { cur: l.find(x => x.id === last) ?? l[0] ?? s.cur, pat: 0 }) })) }
let saveT = 0
const store = (b: Beat) => { clearTimeout(saveT); saveT = window.setTimeout(() => void box.put(b).then(() => beats.set(s => ({ list: [b, ...s.list.filter(x => x.id !== b.id)] }))).catch(() => say('This beat couldn’t be saved. Storage may be full.')), 500); keepIn('rit.beat', { id: b.id }) }
let tag = '', tagAt = 0
export function edit(f: Partial<Beat> | ((b: Beat) => Partial<Beat>), t = '') { const s = beats.get(), b = { ...s.cur, ...(typeof f === 'function' ? f(s.cur) : f), at: Date.now() }, now = Date.now(), same = t && t === tag && now - tagAt < 800; tag = t; tagAt = now; beats.set({ cur: b, past: same ? s.past : [...s.past.slice(-60), s.cur], future: [] }); store(b) }
export const editPat = (f: (p: Pat) => Partial<Pat>, t = '') => edit(b => ({ pats: b.pats.map((p, i) => (i === beats.get().pat ? { ...p, ...f(p) } : p)) }), t)
export const openBeat = (b: Beat) => { beats.set({ cur: b, pat: 0, past: [], future: [] }); store(b) }
export const undoBeat = () => { const s = beats.get(), p = s.past[s.past.length - 1]; if (p) { beats.set({ cur: p, past: s.past.slice(0, -1), future: [s.cur, ...s.future], pat: Math.min(s.pat, p.pats.length - 1) }); store(p) } }
export const redoBeat = () => { const s = beats.get(), p = s.future[0]; if (p) { beats.set({ cur: p, past: [...s.past, s.cur], future: s.future.slice(1), pat: Math.min(s.pat, p.pats.length - 1) }); store(p) } }
export const removeBeat = async (id: string) => { await box.del(id); const l = beats.get().list.filter(x => x.id !== id); beats.set({ list: l }); if (beats.get().cur.id === id) openBeat(l[0] ?? newBeat()) }

// ── Live player ──
export const deck = createStore({ on: false, step: -1, mode: 'pattern' as 'pattern' | 'song', slot: 0, rec: false, click: false, loop: '', queue: '', bpm: 0, vol: 0, count: 0, ...remember('rit.beatdeck', { clock: false }) })
deck.sub(() => keepIn('rit.beatdeck', { clock: deck.get().clock }))
interface Part { b: Beat; p: Pat; loop: string }
let rig: Rig | null = null, out: GainNode | null = null, now: Part | null = null, next: Part | null = null, origin = 0, slot = 0, skip = new Set<string>(), count = 0
export const tempo = () => deck.get().bpm || now?.b.bpm || beats.get().cur.bpm
const stepSec = () => 60 / tempo() / (now?.b.spb ?? 4)
const live = (): Part => { const { cur, pat: i } = beats.get(), song = deck.get().mode === 'song', k = song ? cur.chain[slot % Math.max(1, cur.chain.length)] ?? 0 : i; return { b: cur, p: cur.pats[k] ?? cur.pats[0], loop: '' } }
async function sync(b: Beat) {
  await ready(); const c = audio()
  if (!rig) { out = c.createGain(); out.connect(drumOut()); rig = new Rig(c, out) }
  out!.gain.setTargetAtTime(1.6 * 10 ** (deck.get().vol / 20), c.currentTime, 0.02)
  const groups = [...new Set([...b.lanes, ...b.pats.flatMap(p => Object.keys(p.v).map(Number))].map(group))]
  rig.sync({ ...newProject(), bpm: deck.get().bpm || b.bpm, chords: [], master: { vol: 0, fx: b.fx }, tracks: groups.map((g, i): Track => { const m = b.mix[g] ?? NO_MIX; return { ...newTrack('drum', i, b.kit), id: 'g' + g, vol: m.vol, pan: m.pan, rev: m.rev, mute: m.mute, solo: m.solo } }) })
  if (!isReady(patchOf(b.kit))) await prepare(patchOf(b.kit)).catch(() => say('That kit couldn’t be loaded.'))
}
beats.sub(() => { if (rig && !now?.loop) void sync(beats.get().cur) })
const wallclock = (t: number) => performance.now() + (t - audio().currentTime) * 1000
let si = 0
const clock = new Clock(stepSec, (_, t) => {
  if (!now) return
  if (count > 0) { if ((count - 1) % now.b.spb === 0) click(t, count === 4 * now.b.spb); count--; const left = Math.ceil(count / now.b.spb); atTime(t, () => deck.set({ count: left })); return }
  if (si >= now.p.steps) {
    si = 0; skip.clear()
    if (next) { now = next; next = null; slot = 0; void sync(now.b); atTime(t, () => deck.set({ loop: now?.loop ?? '', queue: '' })) } else { slot++; if (!now.loop) now = live() }
  } else if (!now.loop) now = live()
  const i = si++, { b, p } = now, c = audio(), m = midi.get().out, d = deck.get(), beat = 60 / tempo()
  if (i === 0) { origin = t; const sl = slot; atTime(t, () => deck.get().on && deck.set({ slot: sl })) }
  atTime(t, () => deck.get().on && deck.set({ step: i }))
  if (d.click && i % b.spb === 0) click(t, i === 0)
  if (d.clock && m) for (let q = 0; q < 24 / b.spb; q++) send([0xf8], wallclock(t + (q / 24) * beat))
  const solo = Object.values(b.mix).some(x => x.solo)
  for (const k of Object.keys(p.v)) {
    const n = +k, g = group(n), mx = b.mix[g] ?? NO_MIX
    if (mx.mute || (solo && !mx.solo) || skip.delete(`${n}:${i}`)) continue
    for (const h of stepHits(p, n, i, b.spb, b.swing, Math.random)) { const at = t + (h.t - i / b.spb) * beat, s = rig?.strips.get('g' + g); if (s) play(c, s.in, patchOf(b.kit), n, at, Math.min(1, h.v)); if (kit.get().out) send([0x99, n, Math.round(Math.min(1, h.v) * 127)], wallclock(at)) }
  }
})
export async function startBeat(part?: { loop: Loop }) {
  const P: Part = part ? { b: fromLoop(part.loop), p: fromLoop(part.loop).pats[0], loop: part.loop.id } : live()
  if (deck.get().on) { deck.set({ queue: P.loop || 'beat' }); await prepare(patchOf(P.b.kit)).catch(() => {}); if (deck.get().on) next = P; return } // changes land on the next bar
  slot = 0; si = 0; skip.clear(); next = null; now = P.loop ? P : live(); count = deck.get().rec ? 4 * now.b.spb : 0
  await sync(now.b); deck.set({ on: true, step: -1, loop: P.loop, queue: '', slot: 0, count: count ? 4 : 0 }); clock.start(0.1)
  if (deck.get().clock) send([0xfa])
}
export function stopBeat() { clock.stop(); if (deck.get().on && deck.get().clock) send([0xfc]); now = null; next = null; deck.set({ on: false, step: -1, loop: '', queue: '', count: 0, rec: false }) }
export const queueLoop = (l: Loop) => startBeat({ loop: l })
export const setVol = (vol: number) => { deck.set({ vol }); if (out) out.gain.setTargetAtTime(1.6 * 10 ** (vol / 20), audio().currentTime, 0.02) }
/** Hits on the kit land in the pattern while recording. */
onStrike((n, v, t) => {
  const d = deck.get()
  if (!d.on || !d.rec || !now || now.loop || count > 0) return
  const c = audio(), heard = t - (c.outputLatency || c.baseLatency || 0), x = (heard - origin) / stepSec(), p = now.p
  let i = Math.round(x); if (i < 0) i += p.steps
  i %= p.steps
  if (i >= si || (i === 0 && Math.round(x) >= p.steps)) skip.add(`${n}:${i}`) // you just played it, so don't play it again
  const idx = beats.get().cur.pats.indexOf(p)
  edit(b => ({ lanes: b.lanes.includes(n) ? b.lanes : [n, ...b.lanes], pats: b.pats.map((q, k) => (k === (idx < 0 ? beats.get().pat : idx) ? { ...q, v: { ...q.v, [n]: Array.from({ length: q.steps }, (_, j) => (j === i ? Math.round(v * 100) / 100 : q.v[n]?.[j] ?? 0)) } } : q)) }), 'rec')
})

// ── Export ──
/** Cut so the end flows into the start: the tail of the last bar is folded onto the first. */
export async function renderLoop(b: Beat, i: number, onStep?: (f: number) => void): Promise<AudioBuffer> {
  const sec = (b.pats[i].steps / b.spb) * (60 / b.bpm), a = await render(beatProject(b, [i, i], () => 0), undefined, onStep), n = Math.round(sec * a.sampleRate), o = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: a.sampleRate })
  for (let c = 0; c < 2; c++) { const x = new Float32Array(n), s = a.getChannelData(c); x.set(s.subarray(n, Math.min(s.length, 2 * n))); o.copyToChannel(x, c) }
  return o
}
export const renderSong = (b: Beat, only?: string, onStep?: (f: number) => void) => render(beatProject(b), only, onStep)
export async function toStudio(b: Beat) { const p = beatProject(b), q = { ...p, tracks: p.tracks.map(t => ({ ...t, id: crypto.randomUUID().slice(0, 8), clips: t.clips.map(c => ({ ...c, id: crypto.randomUUID().slice(0, 8) })) })), loopOn: false }; await saveProject(q); return q.id }
export const kitName = soundName
