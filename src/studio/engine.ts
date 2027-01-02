// The studio's audio engine: one mixer graph that runs live or offline, a looping scheduler, and recording.
import { audio, click, ready } from '../audio/engine'
import { input, setRouter } from '../audio/input'
import { createStore, say } from '../state'
import { PLUGIN, echo, verb, type Env, type Unit } from './fx'
import { addTake, edit, editTrack, endOf, eventsOf, newTrack, spread, studio, takeOf, uid, type Clip, type Fx, type Note, type Project, type Track } from './model'
import { patchOf, type Color, type Patch } from './sounds'
import { isReady, keep, play as sound, prepare, type Voice } from './synth'

const isDrum = (p: Patch) => p.k === 'drum' || p.k === 'kit' || (p.k === 'font' && p.bank === 128)
const lin = (d: number) => (d <= -60 ? 0 : 10 ** (d / 20))
/** The tone's own character, expressed as plugins. Its reverb and echo use the shared sends. */
function colourFx(c: Color = {}): Fx[] {
  const f = (type: string, p: Record<string, number>): Fx => ({ id: 'c-' + type, type, on: true, p })
  return [
    ...(c.hp || c.lp ? [f('filter', { hp: c.hp ?? 10, lp: c.lp ?? 20000 })] : []), ...(c.drv ? [f('sat', { drive: c.drv, tone: 16000, mix: 1 })] : []), ...(c.crush ? [f('crush', { bits: 16 - c.crush * 11, down: 1 + c.crush * 8, mix: 1 })] : []),
    ...(c.cho ? [f('chorus', { rate: 0.6, depth: 0.5, mix: c.cho * 0.7 })] : []), ...(c.trem ? [f('pan', { div: 2, pan: c.trem * 0.4, trem: c.trem * 0.6 })] : []),
  ]
}
function filterUnit(c: BaseAudioContext): Unit { const h = c.createBiquadFilter(), l = c.createBiquadFilter(); h.type = 'highpass'; l.type = 'lowpass'; h.connect(l); return { in: h, out: l, set(p) { h.frequency.value = p.hp; l.frequency.value = Math.min(p.lp, c.sampleRate / 2 - 100) } } }
const makeUnit = (c: BaseAudioContext, t: string) => (t === 'filter' ? filterUnit(c) : PLUGIN[t].make(c))

interface Chain { sig: string; units: [Fx, Unit][] }
class Strip {
  cut: BiquadFilterNode; duck: GainNode; private to: AudioNode; lined = new Set<string>();
  in: GainNode; auto: GainNode; fader: GainNode; pan: StereoPannerNode; an: AnalyserNode; rev: GainNode; del: GainNode; chain: Chain = { sig: '', units: [] }
  constructor(private c: BaseAudioContext, out: AudioNode, rev: AudioNode, del: AudioNode) {
    const g = () => c.createGain()
    this.in = g(); this.auto = g(); this.fader = g(); this.pan = c.createStereoPanner(); this.an = c.createAnalyser(); this.an.fftSize = 1024; this.rev = g(); this.del = g(); this.rev.gain.value = this.del.gain.value = 0
    this.to = out; this.cut = c.createBiquadFilter(); this.cut.frequency.value = c.sampleRate / 2; this.cut.Q.value = 0.5; this.duck = g() // wide open until a line or ducking uses them
    this.in.connect(this.auto); this.auto.connect(this.cut).connect(this.duck).connect(this.fader).connect(this.pan).connect(out); this.pan.connect(this.an); this.pan.connect(this.rev).connect(rev); this.pan.connect(this.del).connect(del)
  }
  route(out: AudioNode) { if (out === this.to) return; this.pan.disconnect(this.to); this.pan.connect(out); this.to = out }
  /** Rebuild only when plugins are added, removed, moved or switched. Knob turns just update values. */
  fx(list: Fx[], e: Env, force: boolean) {
    const on = list.filter(f => f.on && (f.type === 'filter' || PLUGIN[f.type])), sig = on.map(f => f.id + f.type).join()
    if (sig !== this.chain.sig) {
      this.in.disconnect(); for (const [, u] of this.chain.units) { u.out.disconnect(); u.stop?.() }
      this.chain = { sig, units: on.map(f => [f, makeUnit(this.c, f.type)]) }
      let n: AudioNode = this.in
      for (const [f, u] of this.chain.units) { u.set(f.p, e); n.connect(u.in); n = u.out }
      n.connect(this.auto)
      return
    }
    on.forEach((f, i) => { const u = this.chain.units[i]; if (force || u[0].p !== f.p) { u[0] = f; u[1].set(f.p, e) } })
  }
  drop() { this.in.disconnect(); this.pan.disconnect(); this.chain.units.forEach(([, u]) => u.stop?.()) }
}

/** Everything between the instruments and the output, for one audio context. */
export class Rig {
  strips = new Map<string, Strip>(); master: Strip; private sum: GainNode; private revU: Unit; private delU: Unit; private last: Project | null = null; private nul: GainNode
  voices: { v: Voice; end: number }[] = []; clips = new Map<string, { s: AudioBufferSourceNode; g: GainNode; c: Clip }>(); private ev = new WeakMap<Track, { k: unknown[]; e: Note[] }>()
  constructor(public c: BaseAudioContext, out: AudioNode) {
    this.sum = c.createGain(); this.sum.gain.value = 0.6 // headroom for many tracks
    const nul = (this.nul = c.createGain()), safe = c.createWaveShaper(), k = new Float32Array(4097)
    for (let i = 0; i < k.length; i++) { const x = i / 2048 - 1, a = Math.abs(x); k[i] = Math.sign(x) * (a < 0.85 ? a : 0.85 + 0.14 * Math.tanh((a - 0.85) / 0.14)) }
    safe.curve = k; safe.connect(out)
    this.master = new Strip(c, safe, nul, nul); this.sum.connect(this.master.in)
    this.revU = verb(c); this.delU = echo(c); this.revU.out.connect(this.sum); this.delU.out.connect(this.sum)
  }
  sync(p: Project, only?: string) {
    const l = this.last, e: Env = { bpm: p.bpm, key: p.key }, force = !l || l.bpm !== p.bpm || l.key !== p.key, solo = p.tracks.some(t => t.solo), now = this.c.currentTime
    const to = (a: AudioParam, v: number) => { if (now === 0) a.value = v; else a.setTargetAtTime(v, now, 0.012) }
    if (force) { this.revU.set({ size: 2.4, damp: 0.45, pre: 0.02, cut: 180, mix: 1 }, e); this.delU.set({ div: 3, fb: 0.5, tone: 4200, wide: 0.8, mix: 1 }, e) }
    for (const g of p.groups ?? []) { let s = this.strips.get(g.id); if (!s) { s = new Strip(this.c, this.sum, this.nul, this.nul); this.strips.set(g.id, s) } s.fx(g.fx, e, force); to(s.fader.gain, g.mute ? 0 : lin(g.vol)); to(s.pan.pan, g.pan) }
    for (const t of p.tracks) this.strips.get(t.id)?.route(this.strips.get(t.group ?? '')?.in ?? this.sum)
    for (const [id, s] of this.strips) if (!p.tracks.some(t => t.id === id) && !p.groups?.some(g => g.id === id)) { s.drop(); this.strips.delete(id) }
    for (const t of p.tracks) {
      let s = this.strips.get(t.id)
      if (!s) { s = new Strip(this.c, this.sum, this.revU.in, this.delU.in); this.strips.set(t.id, s); s.route(this.strips.get(t.group ?? '')?.in ?? this.sum) }
      const col = t.kind === 'audio' ? undefined : patchOf(t.sound).color
      s.fx([...colourFx(col), ...t.fx], e, force)
      to(s.fader.gain, t.mute || p.groups?.find(g => g.id === t.group)?.mute || (solo && !t.solo) || (only && t.id !== only) ? 0 : lin(t.vol)); if (!t.lines?.pan?.length) { if (s.lined.delete('pan')) s.pan.pan.cancelScheduledValues(now); to(s.pan.pan, t.pan) } if (!t.lines?.rev?.length) { if (s.lined.delete('rev')) s.rev.gain.cancelScheduledValues(now); to(s.rev.gain, Math.min(1, t.rev + (col?.rev ?? 0) * 0.6)) } if (!t.lines?.cut?.length && s.lined.delete('cut')) { s.cut.frequency.cancelScheduledValues(now); s.cut.frequency.value = this.c.sampleRate / 2 } if (!t.duck && s.lined.delete('duck')) { s.duck.gain.cancelScheduledValues(now); to(s.duck.gain, 1) } to(s.del.gain, Math.min(1, t.del + (col?.del ?? 0) * 0.7))
      if (!t.auto.length) { s.auto.gain.cancelScheduledValues(now); to(s.auto.gain, 1) }
    }
    this.master.fx(only ? [] : p.master.fx, e, force); to(this.master.fader.gain, only ? 1 : lin(p.master.vol))
    this.last = p
  }
  events(p: Project, t: Track) { const k = [p.chords, p.key, p.swing], h = this.ev.get(t); if (h && h.k.every((x, i) => x === k[i])) return h.e; const e = eventsOf(p, t); this.ev.set(t, { k, e }); return e }
  /** Schedule beats [a, b). `at` maps beats to context time; `fresh` also picks up sounds already under way; nothing rings past `stop`. */
  schedule(p: Project, a: number, b: number, at: (beat: number) => number, fresh: boolean, stop = Infinity) {
    const spb = 60 / p.bpm, now = this.c.currentTime, solo = p.tracks.some(t => t.solo)
    this.voices = this.voices.filter(v => v.end > now)
    for (const t of p.tracks) {
      const s = this.strips.get(t.id)!
      if (t.auto.length) { if (fresh) { s.auto.gain.cancelScheduledValues(at(a)); s.auto.gain.setValueAtTime(autoAt(t.auto, a), at(a)) } for (let x = a; x < b;) { const n = Math.min(b, t.auto.find(q => q.t > x + 1e-6)?.t ?? b); s.auto.gain.linearRampToValueAtTime(autoAt(t.auto, n), at(n)); x = n } }
      for (const k of ['pan', 'cut', 'rev'] as const) { const q = t.lines?.[k]; if (!q?.length) continue; const pr = k === 'pan' ? s.pan.pan : k === 'cut' ? s.cut.frequency : s.rev.gain, f = (x: number) => { const v = lineAt(q, x); return k === 'pan' ? v * 2 - 1 : k === 'rev' ? v : Math.min(this.c.sampleRate / 2, 80 * 275 ** v) }; s.lined.add(k); if (fresh) { pr.cancelScheduledValues(at(a)); pr.setValueAtTime(f(a), at(a)) } for (let x = a; x < b - 1e-6;) { x = Math.min(b, x + 0.125); pr.linearRampToValueAtTime(f(x), at(x)) } }
      const from = t.duck && p.tracks.find(x => x.id === t.duck!.from)
      if (from && from.kind !== 'audio') { s.lined.add('duck'); for (const n of this.events(p, from)) if (n.t >= a && n.t < b && (from.kind === 'inst' || n.m === 35 || n.m === 36)) { const x = at(n.t); s.duck.gain.setTargetAtTime(1 - t.duck!.amt, x, 0.004); s.duck.gain.setTargetAtTime(1, x + 0.04, t.duck!.rel / 3) } }
      if (t.mute || (solo && !t.solo)) continue
      if (t.kind === 'audio') { for (const c of t.clips) if ((c.t >= a && c.t < b) || (fresh && c.t < a && c.t + c.len > a)) this.startClip(s, c, Math.max(a, c.t), at, spb, stop); continue }
      const patch = patchOf(t.sound)
      for (const n of this.events(p, t)) {
        if (n.t >= b) break
        const late = n.t < a
        if (late && !(fresh && t.kind === 'inst' && n.t + n.d > a + 0.3)) continue
        const t0 = at(late ? a : n.t), end = at(Math.min(n.t + n.d, stop)), v = sound(this.c, s.in, patch, n.m, t0, n.v)
        if (v) { v.release(Math.max(t0 + 0.03, end)); this.voices.push({ v, end: end + 2 }) }
      }
    }
    if (this.voices.length > 150 && 'outputLatency' in this.c) this.voices.splice(0, this.voices.length - 150).forEach(x => x.v.kill(now))
    for (let q = Math.ceil(a - 1e-6); q < b; q++) for (const s of [...this.strips.values(), this.master]) for (const [, u] of s.chain.units) u.beat?.(at(q), { bpm: p.bpm, key: p.key })
  }
  startClip(s: Strip, c: Clip, from: number, at: (b: number) => number, spb: number, stop = Infinity) {
    const buf = takeOf(c.audio!.ref)
    if (!buf) return
    const t0 = at(from), skip = (from - c.t) * spb, dur = (Math.min(c.t + c.len, stop) - from) * spb, g = this.c.createGain(), src = this.c.createBufferSource(), o = c.audio!.off + skip, v = lin(c.audio!.gain), fi = Math.max(0.004, c.audio!.fi), fo = Math.max(0.004, c.audio!.fo)
    if (dur <= 0.01 || o >= buf.duration) return
    src.buffer = buf; src.connect(g).connect(s.in)
    g.gain.setValueAtTime(skip >= fi ? 0 : (skip / fi) * v, t0); g.gain.linearRampToValueAtTime(v, t0 + (skip >= fi ? 0.004 : fi - skip))
    if (dur > fo + 0.01) { g.gain.setValueAtTime(v, t0 + Math.max(dur - fo, skip >= fi ? 0.005 : fi - skip + 0.001)); g.gain.linearRampToValueAtTime(0, t0 + dur) }
    src.start(t0, Math.max(0, o), dur); this.clips.get(c.id)?.s.stop(t0); this.clips.set(c.id, { s: src, g, c })
    src.onended = () => { if (this.clips.get(c.id)?.s === src) this.clips.delete(c.id) }
  }
  silence() { const t = this.c.currentTime; for (const s of this.strips.values()) if (s.lined.has('duck')) { s.duck.gain.cancelScheduledValues(t); s.duck.gain.setTargetAtTime(1, t, 0.02) } this.voices.forEach(x => x.v.kill(t)); this.voices = []; for (const x of this.clips.values()) { x.g.gain.cancelScheduledValues(t); x.g.gain.setTargetAtTime(0, t, 0.008); x.s.stop(t + 0.06) } this.clips.clear() }
}
export function lineAt(a: { t: number; v: number }[], t: number) { const i = a.findIndex(x => x.t > t); if (i < 0) return a[a.length - 1].v; if (!i) return a[0].v; const p = a[i - 1], q = a[i]; return p.v + ((q.v - p.v) * (t - p.t)) / (q.t - p.t) }
export function autoAt(a: Track['auto'], t: number) {
  const i = a.findIndex(x => x.t > t)
  if (i < 0) return a[a.length - 1].v ** 2
  if (i === 0) return a[0].v ** 2
  const p = a[i - 1], q = a[i]
  return (p.v + ((q.v - p.v) * (t - p.t)) / (q.t - p.t)) ** 2
}

// ── Live transport ──
const pref = (() => { try { return JSON.parse(localStorage.getItem('rit.deck') ?? '{}') } catch { return {} } })()
export const deck = createStore<{ playing: boolean; rec: 'off' | 'count' | 'on'; click: boolean; count: boolean; dev: string; devs: { id: string; name: string }[]; offset: number; busy: string; at: number }>({ playing: false, rec: 'off', click: false, count: true, dev: '', offset: 0, ...pref, devs: [], busy: '', at: 0 })
deck.sub(() => { const { click, count, dev, offset } = deck.get(); localStorage.setItem('rit.deck', JSON.stringify({ click, count, dev, offset })) })
let rig: Rig | null = null, timer = 0, fb = 0, ft = 0, fresh = true, anchors: { b: number; t: number }[] = [], unsub: (() => void) | null = null
const spb = () => 60 / studio.get().p!.bpm
const heard = () => { const c = audio(); return c.currentTime - (c.outputLatency || c.baseLatency || 0) }
const beatAt = (t: number) => { let a = anchors[0]; for (const x of anchors) if (x.t <= t) a = x; return a ? a.b + (t - a.t) / spb() : deck.get().at }
/** Where the music is now, in beats, as the listener hears it. */
export const position = () => (deck.get().playing ? Math.max(0, beatAt(heard())) : deck.get().at)

export async function openRig() {
  const c = audio()
  await ready()
  const p = studio.get().p
  if (!p) return
  rig ??= new Rig(c, c.destination)
  rig.sync(p); void prepareAll(p)
  let was = p
  unsub?.()
  unsub = studio.sub(() => {
    const q = studio.get().p
    if (!q || q === was || !rig) return
    const old = was; was = q; rig.sync(q)
    if (old.tracks !== q.tracks && q.tracks.some((t, i) => t.sound !== old.tracks[i]?.sound)) void prepareAll(q)
    if (!deck.get().playing) return
    if (old.bpm !== q.bpm) { const at = beatAtTempo(old.bpm); start(at); return }
    for (const t of q.tracks) if (t.kind === 'audio') for (const k of t.clips) { const on = rig.clips.get(k.id); if (on && on.c !== k) { const n = audio().currentTime, b = Math.max(k.t, beatAt(n)); on.g.gain.setTargetAtTime(0, n, 0.005); on.s.stop(n + 0.03); rig.clips.delete(k.id); if (b < k.t + k.len && b < fb) rig.startClip(rig.strips.get(t.id)!, k, b, x => n + 0.01 + (x - b) * spb(), spb(), loopStop(q)) } }
    for (const [id, x] of rig.clips) if (!q.tracks.some(t => t.clips.some(k => k.id === id))) { x.s.stop(); rig.clips.delete(id) }
  })
  setRouter({ on: keyOn, off: keyOff, pedal: on => { pedal = on; if (!on) { const s = [...sus]; sus.clear(); s.forEach(keyOff) } } })
}
const beatAtTempo = (bpm: number) => { const n = audio().currentTime; let a = anchors[0]; for (const x of anchors) if (x.t <= n) a = x; return Math.max(0, a.b + ((n - a.t) * bpm) / 60) }
export function closeRig() { void stopRec(); stop(); setRouter(null); keys.forEach(v => v.forEach(x => x.release(audio().currentTime))); keys.clear(); clearInterval(arpId); arpId = 0; arpHeld.clear(); unsub?.(); unsub = null; if (rig) { rig.strips.forEach(s => s.drop()); rig.master.drop(); rig = null } closeMic() }
export async function prepareAll(p: Project) {
  const need = p.tracks.filter(t => t.kind !== 'audio').map(t => patchOf(t.sound)), todo = need.filter(x => !isReady(x))
  keep.n = Math.max(14, new Set(need.flatMap(x => (x.k === 'sample' ? [x.bank + x.inst] : []))).size + 4)
  if (!todo.length) return
  deck.set({ busy: todo.length > 1 ? `Loading ${todo.length} instruments` : 'Loading instrument' })
  const r = await Promise.allSettled(todo.map(prepare))
  deck.set({ busy: '' })
  if (r.some(x => x.status === 'rejected')) say('An instrument couldn’t be downloaded. Check your connection, or choose a synth sound, which works offline.')
}
export const level = (id: string) => { const a = id === 'master' ? rig?.master.an : rig?.strips.get(id)?.an; if (!a) return 0; const b = new Float32Array(512); a.getFloatTimeDomainData(b); let m = 0; for (const x of b) m = Math.max(m, Math.abs(x)); return m }
export const reduction = (track: string, fx: string) => (track === 'master' ? rig?.master : rig?.strips.get(track))?.chain.units.find(([f]) => f.id === fx)?.[1].reduction?.() ?? 0

const loopStop = (p: Project) => (p.loopOn && p.loop[1] > p.loop[0] && fb < p.loop[1] ? p.loop[1] : Infinity)
function pump() {
  const p = studio.get().p
  if (!p || !rig) return
  const c = audio(), ahead = document.hidden ? 1.6 : 0.16
  if (ft < c.currentTime - 0.5) { fb = beatAt(c.currentTime); ft = c.currentTime + 0.03; fresh = true } // woke from sleep
  while (ft < c.currentTime + ahead) {
    const end = loopStop(p), b0 = fb, t0 = ft, b1 = Math.min(end, b0 + ahead / spb()), at = (b: number) => Math.max(c.currentTime, t0 + (b - b0) * spb())
    rig.schedule(p, b0, b1, at, fresh, end); fresh = false
    if (deck.get().click || deck.get().rec !== 'off') for (let q = Math.ceil(b0 - 1e-6); q < b1; q++) click(at(q), q % p.meter === 0)
    fb = b1; ft = t0 + (b1 - b0) * spb()
    if (b1 === end) { fb = p.loop[0]; fresh = true; anchors.push({ b: fb, t: ft }); if (anchors.length > 8) anchors.shift() }
  }
  if (deck.get().rec === 'off' && !p.loopOn && beatAt(c.currentTime) > Math.max(endOf(p), deck.get().at) + 8) stop()
}
function start(from: number, delay = 0.06) { clearInterval(timer); rig!.silence(); fb = from; ft = audio().currentTime + delay; fresh = true; anchors = [{ b: from, t: ft }]; pump(); timer = window.setInterval(pump, 30) }
export async function playFrom(from = deck.get().at) {
  if (!studio.get().p) return
  if (!rig) await openRig()
  const p = studio.get().p!
  if (p.tracks.some(t => t.kind !== 'audio' && t.clips.length && !isReady(patchOf(t.sound)))) await prepareAll(p)
  deck.set({ playing: true, at: from }); start(from)
}
export function stop(rewind = true) { if (!deck.get().playing) return; const b = position(); clearInterval(timer); rig?.silence(); deck.set({ playing: false, at: rewind ? deck.get().at : b }); anchors = [] }
export const pause = () => stop(false)
export function seek(b: number) { const at = Math.max(0, b); if (deck.get().rec !== 'off') return; deck.set({ at }); if (deck.get().playing) start(at) }

// ── Live playing ──
const keys = new Map<number, Voice[]>(), sus = new Set<number>(), arpHeld = new Map<number, number>()
let pedal = false, arpId = 0, arpN = 0, arpT = 0
const target = () => { const { p, track } = studio.get(); return p?.tracks.find(t => t.id === track) }
function keyOn(m: number, v: number) {
  const { p } = studio.get(), t = target(), c = audio()
  sus.delete(m)
  if (!p || !t || !rig || t.kind === 'audio') return
  noteRec(m, v)
  if (t.kind === 'inst' && t.arp !== 'off') {
    arpHeld.set(m, v)
    if (!arpId) {
      arpN = 0; arpT = c.currentTime + 0.02
      if (deck.get().playing) { const b = beatAt(arpT), n = Math.ceil(b / t.arpRate) * t.arpRate; arpT += (n - b) * spb() }
      arpId = window.setInterval(() => {
        const q = target()
        if (!arpHeld.size || !q || !rig || q.arp === 'off') { clearInterval(arpId); arpId = 0; return }
        for (; arpT < c.currentTime + 0.08; arpT += q.arpRate * spb(), arpN++) {
          const ms = [...new Set([...arpHeld.keys()].flatMap(k => spread(q, studio.get().p!.key, k)))].sort((a, b) => a - b), s = q.arp === 'down' ? ms.reverse() : q.arp === 'updown' && ms.length > 2 ? [...ms, ...ms.slice(1, -1).reverse()] : ms
          sound(c, rig.strips.get(q.id)!.in, patchOf(q.sound), s[q.arp === 'random' ? Math.floor(Math.random() * s.length) : arpN % s.length], arpT, [...arpHeld.values()][0])?.release(arpT + q.arpRate * spb() * 0.85)
        }
      }, 20)
    }
    return
  }
  keys.get(m)?.forEach(x => x.release(c.currentTime))
  const s = rig.strips.get(t.id)
  if (!s) return
  if (!isReady(patchOf(t.sound))) void prepareAll(p)
  keys.set(m, spread(t, p.key, m).flatMap(n => sound(c, s.in, patchOf(t.sound), n, c.currentTime, v) ?? []))
}
function keyOff(m: number) { noteRecOff(m); arpHeld.delete(m); if (pedal) { sus.add(m); return } keys.get(m)?.forEach(x => x.release(audio().currentTime)); keys.delete(m) }
/** Let the user hear a sound: a chord, or a short drum pattern. */
export async function audition(id: string, track = studio.get().track, notes?: number[]) {
  const c = audio(), p = patchOf(id)
  await prepare(p).catch(() => say('This instrument couldn’t be downloaded. Check your connection.'))
  const s = rig?.strips.get(track)
  if (!s || !isReady(p)) return
  const t = c.currentTime + 0.03
  if (isDrum(p) && !notes) [[36, 0], [42, 0], [42, 0.5], [38, 1], [42, 1], [42, 1.5], [36, 1.5], [36, 2], [46, 2.5], [38, 3]].forEach(([m, b]) => sound(c, s.in, p, m, t + b * 0.28, 0.8))
  else (notes ?? [60, 64, 67, 72]).forEach((m, i) => sound(c, s.in, p, m, t + (notes ? 0 : i * 0.16), 0.72)?.release(t + (notes ? 0.35 : 1.3)))
}

// ── Recording ──
let recFrom = 0, notes: Note[] = [], open = new Map<number, Note>(), recTrack = '', take: { chunks: Float32Array[]; t0: number; lat: number } | null = null
/** What the arranger draws while recording. */
export const live = { peaks: [] as number[], notes: () => notes, from: () => recFrom, track: () => recTrack }
function noteRec(m: number, v: number) {
  if (deck.get().rec === 'off') return
  let t = beatAt(heard() - deck.get().offset / 1000)
  if (t < recFrom - 0.3) return
  t = Math.max(recFrom, t)
  const n = { m, t, d: 0.1, v }
  notes.push(n); open.set(m, n)
}
function noteRecOff(m: number) { const n = open.get(m); if (!n) return; open.delete(m); const t = beatAt(heard() - deck.get().offset / 1000); n.d = Math.max(0.06, t > n.t ? t - n.t : studio.get().p!.loop[1] - n.t) }

let mic: { s: MediaStream; src: MediaStreamAudioSourceNode; node: AudioWorkletNode; dev: string } | null = null
async function openMic() {
  const { dev } = deck.get()
  if (mic && mic.dev === dev && mic.s.active) return mic
  closeMic()
  if (!navigator.mediaDevices) throw new Error('Recording needs a secure (https) page or the installed app.')
  const c = audio(), s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, ...(dev ? { deviceId: { ideal: dev } } : {}) } })
  await ready()
  const src = c.createMediaStreamSource(s), node = new AudioWorkletNode(c, 'rec', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' })
  src.connect(node)
  node.port.onmessage = e => {
    const { t, x } = e.data as { t: number; x: Float32Array }
    let pk = 0; for (const v of x) pk = Math.max(pk, Math.abs(v))
    micLevel = Math.max(pk, micLevel * 0.97)
    if (!take || t + x.length / c.sampleRate <= take.t0) return
    take.chunks.push(x); const i = take.chunks.length >> 4; live.peaks[i] = Math.max(live.peaks[i] ?? 0, pk)
  }
  mic = { s, src, node, dev }
  deck.set({ devs: (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId).map((d, i) => ({ id: d.deviceId, name: d.label || `Input ${i + 1}` })) })
  return mic
}
let micLevel = 0
export const inputLevel = () => { micLevel *= 0.9; return micLevel }
function closeMic() { if (!mic) return; mic.node.port.onmessage = null; mic.src.disconnect(); mic.s.getTracks().forEach(t => t.stop()); mic = null; micLevel = 0 }
export const readyMic = () => openMic().then(() => monitor(), e => say(micError(e)))
export const releaseMic = () => { if (deck.get().rec === 'off') closeMic() }
const micError = (e: unknown) => (e instanceof DOMException ? (e.name === 'NotFoundError' ? 'No microphone or audio input was found.' : 'Microphone access was blocked. Allow it in your browser or system settings.') : (e as Error).message)
/** Hear yourself through the track's effects. Use headphones. */
export function monitor() { if (!mic || !rig) return; mic.src.disconnect(); mic.src.connect(mic.node); const t = target(); if (t?.kind === 'audio' && t.monitor) { const s = rig.strips.get(t.id); if (s) mic.src.connect(s.in) } }

export async function record() {
  const { p } = studio.get(), t = target()
  if (!p || !t) return
  if (deck.get().rec !== 'off') { await stopRec(); return }
  const at = position()
  stop(false)
  try { if (t.kind === 'audio') { await openMic(); monitor() } } catch (e) { say(micError(e)); return }
  if (!rig) await openRig()
  await prepareAll(p)
  const c = audio(), lead = deck.get().count ? p.meter * spb() : 0, from = p.loopOn && (at < p.loop[0] || at >= p.loop[1]) ? p.loop[0] : at
  recTrack = t.id; recFrom = from; notes = []; open = new Map(); live.peaks = []
  deck.set({ playing: true, rec: lead ? 'count' : 'on', at: from })
  start(from, lead + 0.1)
  const t0 = anchors[0].t
  for (let i = 0; i < (lead ? p.meter : 0); i++) click(t0 - lead + i * spb(), i === 0)
  if (lead) setTimeout(() => deck.get().rec === 'count' && deck.set({ rec: 'on' }), (t0 - c.currentTime) * 1000)
  if (t.kind === 'audio') { const st = mic!.s.getAudioTracks()[0].getSettings() as { latency?: number }; take = { chunks: [], t0, lat: Math.max(0, (c.outputLatency || c.baseLatency || 0) + (st.latency ?? 0.01) + deck.get().offset / 1000) } }
}
export async function stopRec() {
  if (deck.get().rec === 'off') return
  const p = studio.get().p!, t = p.tracks.find(x => x.id === recTrack), c = audio(), started = c.currentTime > (anchors[0]?.t ?? Infinity), endB = Math.max(recFrom, beatAt(heard())), k = take, beat = spb(), L = p.loopOn ? p.loop[1] - p.loop[0] : 0
  if (k && started) await new Promise(r => setTimeout(r, Math.min(400, k.lat * 1000 + 60))) // catch the tail still travelling through the input
  take = null; deck.set({ rec: 'off' }); stop(true)
  if (!t) return
  if (!started) { say('Recording cancelled during the count-in.'); return }
  if (k) {
    const n = k.chunks.reduce((a, b) => a + b.length, 0)
    if (!n) { say('Nothing came in from the microphone.'); return }
    const x = new Float32Array(n); let o = 0; for (const b of k.chunks) { x.set(b, o); o += b.length }
    const buf = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: c.sampleRate }); buf.copyToChannel(x, 0)
    const ref = await addTake(buf), total = (n / c.sampleRate - k.lat) / beat, name = t.name
    const clip = (at: number, len: number, skip: number): Clip => ({ id: uid(), name, t: at, len, audio: { ref, off: k.lat + skip * beat, gain: 0, fi: 0.005, fo: 0.01 } })
    const takes: Clip[] = []
    if (L && total > p.loop[1] - recFrom + 0.5) { let sk = 0, at = recFrom; while (sk < total - 0.25) { const len = Math.min(p.loop[1] - at, total - sk); takes.push(clip(at, len, sk)); sk += p.loop[1] - at; at = p.loop[0] } if (takes.length > 1 && takes[takes.length - 1].len < L * 0.5) takes.pop() } else takes.push(clip(recFrom, Math.max(0.25, total), 0))
    const main = takes.pop()!
    edit(q => { const i = q.tracks.findIndex(y => y.id === t.id), extra = takes.map((z, j): Track => ({ ...newTrack('audio', i + j + 1, '', `${name}, take ${j + 1}`), mute: true, clips: [z] })); return { tracks: [...q.tracks.slice(0, i), { ...q.tracks[i], clips: [...q.tracks[i].clips, main] }, ...extra, ...q.tracks.slice(i + 1)] } })
    studio.set({ clip: main.id })
    if (takes.length) say(`Kept your last take. ${takes.length} earlier ${takes.length > 1 ? 'takes are' : 'take is'} on muted tracks below.`)
    let pk = 0; for (const v of x) pk = Math.max(pk, Math.abs(v))
    if (pk < 0.003) say('That take is almost silent. Check that the right input is chosen.'); else if (pk > 0.985) say('That take was too loud and may distort. Turn your input down a little.')
    return
  }
  for (const [, n] of open) n.d = Math.max(0.1, endB - n.t)
  open.clear()
  if (!notes.length) { say('No notes were played. Use the on-screen piano, a MIDI keyboard or your computer keys.'); return }
  const m = p.meter, a = L ? p.loop[0] : Math.floor(recFrom / m) * m, b = L ? p.loop[1] : Math.max(a + m, Math.ceil((Math.max(endB, ...notes.map(n => n.t + 0.01)) - 0.05) / m) * m), got = notes
  let id = ''
  editTrack(t.id, q => {
    const into = q.clips.find(z => z.notes && z.t <= a && z.t + z.len >= b)
    if (into) { id = into.id; return { clips: q.clips.map(z => (z === into ? { ...z, notes: [...z.notes!, ...got.map(n => ({ ...n, t: n.t - z.t }))].sort((x, y) => x.t - y.t) } : z)) } }
    id = uid(); return { clips: [...q.clips, { id, name: q.name, t: a, len: b - a, notes: got.map(n => ({ ...n, t: n.t - a })) }] }
  })
  studio.set({ clip: id }); notes = []
}

// ── Export ──
/** Render the project, or one track of it, faster than real time. */
export async function render(p: Project, only?: string, onStep: (f: number) => void = () => {}): Promise<AudioBuffer> {
  await prepareAll(p)
  const sr = 44100, beats = endOf(p), sec = beats * (60 / p.bpm) + 4, c = new OfflineAudioContext(2, Math.ceil(Math.max(1, sec) * sr), sr)
  await c.audioWorklet.addModule(import.meta.env.BASE_URL + 'worklets.js')
  const r = new Rig(c, c.destination), q = only ? { ...p, tracks: p.tracks.map(t => ({ ...t, solo: false })) } : p, at = (b: number) => (b * 60) / p.bpm
  r.sync(q, only)
  const view = only ? { ...q, tracks: q.tracks.filter(t => t.id === only) } : q, chunk = 4
  const feed = (i: number) => { const a = (i * chunk * p.bpm) / 60, b = Math.min(beats + 0.01, ((i + 1) * chunk * p.bpm) / 60); if (a < b) r.schedule(view, a, b, at, i === 0); onStep(Math.min(1, (i * chunk) / sec)) }
  feed(0)
  // Hand over the music in slices, so long songs don't need every note in memory at once.
  if (typeof c.suspend === 'function') for (let i = 1; i * chunk < sec; i++) void c.suspend(Math.floor(((i * chunk - 0.5) * sr) / 128) * 128 / sr).then(() => { feed(i); void c.resume() })
  else for (let i = 1; i * chunk < sec; i++) feed(i)
  const out = await c.startRendering()
  // Trim the silent tail.
  let end = out.length; const L = out.getChannelData(0), R = out.getChannelData(1), min = Math.ceil(at(beats) * sr)
  while (end > Math.max(min, 1) && Math.abs(L[end - 1]) < 0.0004 && Math.abs(R[end - 1]) < 0.0004) end--
  const cut = new AudioBuffer({ length: Math.min(out.length, Math.max(1, end)), numberOfChannels: 2, sampleRate: sr })
  cut.copyToChannel(L.slice(0, cut.length), 0); cut.copyToChannel(R.slice(0, cut.length), 1)
  return cut
}
export function wav(b: AudioBuffer, bits: 16 | 24 = 24, gain = 1): Blob {
  const n = b.length, ch = b.numberOfChannels, by = bits / 8, d = new DataView(new ArrayBuffer(44 + n * ch * by)), str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); d.setUint32(4, 36 + n * ch * by, true); str(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, ch, true); d.setUint32(24, b.sampleRate, true); d.setUint32(28, b.sampleRate * ch * by, true); d.setUint16(32, ch * by, true); d.setUint16(34, bits, true); str(36, 'data'); d.setUint32(40, n * ch * by, true)
  const c = Array.from({ length: ch }, (_, i) => b.getChannelData(i))
  for (let i = 0, o = 44; i < n; i++) for (let k = 0; k < ch; k++, o += by) { const x = Math.max(-1, Math.min(1, c[k][i] * gain)); if (bits === 16) d.setInt16(o, Math.round(x * 32767), true); else { const v = Math.round(x * 8388607); d.setUint8(o, v & 255); d.setUint8(o + 1, (v >> 8) & 255); d.setUint8(o + 2, (v >> 16) & 255) } }
  return new Blob([d.buffer as ArrayBuffer], { type: 'audio/wav' })
}
/** Standard multi-track MIDI file. */
export function midiFile(p: Project): Blob {
  const PQ = 480, vl = (n: number) => { const o = [n & 127]; while ((n >>= 7)) o.unshift((n & 127) | 128); return o }, chunk = (id: string, b: number[]) => [...id].map(c => c.charCodeAt(0)).concat([b.length >>> 24, (b.length >> 16) & 255, (b.length >> 8) & 255, b.length & 255], b)
  const us = Math.round(6e7 / p.bpm), ts = p.tracks.filter(t => t.kind !== 'audio'), name = (s: string) => { const b = [...new TextEncoder().encode(s)]; return [0, 255, 3, ...vl(b.length), ...b] }
  const out = [chunk('MThd', [0, 1, 0, ts.length + 1, PQ >> 8, PQ & 255]), chunk('MTrk', [...name(p.name), 0, 255, 81, 3, us >> 16, (us >> 8) & 255, us & 255, 0, 255, 88, 4, p.meter, 2, 24, 8, 0, 255, 47, 0])]
  let ch = -1
  for (const t of ts) {
    if (t.kind === 'inst') { ch = (ch + 1) % 15; if (ch === 9) ch = 10 }
    const c = t.kind === 'drum' ? 9 : ch, ev = eventsOf(p, t).flatMap(n => [[Math.round(n.t * PQ), 1, n.m, Math.max(1, Math.round(n.v * 127))], [Math.round((n.t + n.d) * PQ), 0, n.m, 0]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), b = name(t.name)
    let last = 0; for (const [at, on, m, v] of ev) { b.push(...vl(at - last), (on ? 0x90 : 0x80) | c, m & 127, v); last = at }
    out.push(chunk('MTrk', [...b, 0, 255, 47, 0]))
  }
  return new Blob([new Uint8Array(out.flat())], { type: 'audio/midi' })
}
export const heldKeys = () => input.get().held
