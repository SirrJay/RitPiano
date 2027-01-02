// Studio projects: immutable data, undo, storage, and musical editing tools.
import { createStore, say, settings } from '../state'
import { chordPcs, keyScale, mod12, pcHue, voiceLead, type Chord, type Key } from '../music/theory'
import { STYLES, progressionChords } from '../music/styles'
import { detectPitch, resample } from '../analysis/dsp'
import { soundName } from './sounds'

export interface Note { m: number; t: number; d: number; v: number }
export interface AudioRef { ref: string; off: number; gain: number; fi: number; fo: number }
/** `t` and `len` are in beats; a clip holds either notes or audio. */
export interface Clip { id: string; name: string; t: number; len: number; notes?: Note[]; audio?: AudioRef }
export interface Fx { id: string; type: string; on: boolean; p: Record<string, number> }
export interface Track {
  id: string; name: string; kind: 'inst' | 'drum' | 'audio'; hue: number; sound: string; vol: number; pan: number; mute: boolean; solo: boolean
  rev: number; del: number; fx: Fx[]; clips: Clip[]; auto: { t: number; v: number }[]
  arp: 'off' | 'up' | 'down' | 'updown' | 'random'; arpRate: number; chord: 'off' | 'triad' | 'seventh'; lock: boolean; follow: boolean; monitor: boolean
  /** Group this track plays through. */ group?: string
  /** Turn down whenever another track plays, such as the kick. */ duck?: { from: string; amt: number; rel: number }
  lines?: Partial<Record<Line, { t: number; v: number }[]>>
}
/** Things that can change over time, besides volume. Values run from 0 to 1. */
export type Line = 'pan' | 'cut' | 'rev'
export interface Group { id: string; name: string; hue: number; vol: number; pan: number; mute: boolean; fx: Fx[] }
export interface MarkAt { id: string; t: number; name: string }
export interface ChordMark { t: number; len: number; c: Chord }
export interface Project { id: string; name: string; bpm: number; meter: number; swing: number; key: Key; tracks: Track[]; chords: ChordMark[]; master: { vol: number; fx: Fx[] }; loop: [number, number]; loopOn: boolean; updated: number; groups?: Group[]; marks?: MarkAt[] }

export const uid = () => crypto.randomUUID().slice(0, 8)
export const TRACK_HUES = [70, 190, 330, 130, 260, 20, 220, 100, 300, 160]
export const newTrack = (kind: Track['kind'], n: number, sound = kind === 'drum' ? 'pop-studio-kit.original' : 'FluidR3_GM-acoustic_grand_piano.natural', name?: string): Track => ({
  id: uid(), name: name ?? (kind === 'audio' ? `Audio ${n + 1}` : soundName(sound).replace(/ \(.*?\)/, '')), kind, hue: TRACK_HUES[n % TRACK_HUES.length], sound, vol: 0, pan: 0, mute: false, solo: false,
  rev: kind === 'audio' ? 0.15 : 0.1, del: 0, fx: [], clips: [], auto: [], arp: 'off', arpRate: 0.25, chord: 'off', lock: false, follow: false, monitor: false,
})
export const newProject = (name = 'New song'): Project => ({ id: 'p-' + uid(), name, bpm: 100, meter: 4, swing: 0, key: settings.get().key, tracks: [newTrack('inst', 0)], chords: [], master: { vol: 0, fx: [] }, loop: [0, 16], loopOn: false, updated: Date.now() })

export const studio = createStore<{ p: Project | null; track: string; clip: string; past: Project[]; future: Project[]; saved: boolean }>({ p: null, track: '', clip: '', past: [], future: [], saved: true })
let tag = '', tagAt = 0
/** Change the project. Repeated changes with the same tag (dragging a fader) undo as one step. */
export function edit(f: (p: Project) => Partial<Project>, t = '') {
  const s = studio.get()
  if (!s.p) return
  const now = Date.now(), merge = t !== '' && t === tag && now - tagAt < 900
  tag = t; tagAt = now
  studio.set({ p: { ...s.p, ...f(s.p), updated: now }, past: merge ? s.past : [...s.past.slice(-99), s.p], future: [], saved: false })
}
export const editTrack = (id: string, f: Partial<Track> | ((t: Track) => Partial<Track>), t = '') => edit(p => ({ tracks: p.tracks.map(x => (x.id === id ? { ...x, ...(typeof f === 'function' ? f(x) : f) } : x)) }), t && t + id)
export const editGroup = (id: string, f: Partial<Group>, t = '') => edit(p => ({ groups: p.groups?.map(g => (g.id === id ? { ...g, ...f } : g)) }), t && t + id)
export const editClip = (id: string, f: Partial<Clip> | ((c: Clip) => Partial<Clip>), t = '') => edit(p => ({ tracks: p.tracks.map(x => (x.clips.some(c => c.id === id) ? { ...x, clips: x.clips.map(c => (c.id === id ? { ...c, ...(typeof f === 'function' ? f(c) : f) } : c)) } : x)) }), t && t + id)
export const undo = () => { const s = studio.get(); if (s.p && s.past.length) { tag = ''; studio.set({ p: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.p, ...s.future], saved: false }) } }
export const redo = () => { const s = studio.get(); if (s.p && s.future.length) { tag = ''; studio.set({ p: s.future[0], past: [...s.past, s.p], future: s.future.slice(1), saved: false }) } }
export const findClip = (p: Project | null, id: string) => { for (const t of p?.tracks ?? []) { const c = t.clips.find(x => x.id === id); if (c) return { t, c } } return null }
export const endOf = (p: Project) => Math.max(0, ...p.tracks.flatMap(t => t.clips.map(c => c.t + c.len)))

// ── Storage ──
export interface Take { sr: number; ch: Float32Array<ArrayBuffer>[] }
let dbp: Promise<IDBDatabase> | null = null
const db = () => (dbp ??= new Promise((ok, no) => { const r = indexedDB.open('ritstudio', 1); r.onupgradeneeded = () => { r.result.createObjectStore('projects', { keyPath: 'id' }); r.result.createObjectStore('audio') }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) }))
const tx = async <T,>(store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => { const d = await db(); return new Promise<T>((ok, no) => { const r = f(d.transaction(store, mode).objectStore(store)); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) }) }
export const listProjects = async () => (await tx<Project[]>('projects', 'readonly', s => s.getAll())).sort((a, b) => b.updated - a.updated)
export const saveProject = (p: Project) => tx('projects', 'readwrite', s => s.put(p))
const takes = new Map<string, AudioBuffer>()
export const takeOf = (ref: string) => takes.get(ref)
export async function addTake(b: AudioBuffer, ref = uid() + uid()) {
  takes.set(ref, b)
  const t: Take = { sr: b.sampleRate, ch: Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i).slice()) }
  await tx('audio', 'readwrite', s => s.put(t, ref)).catch(() => say('Storage is full, so this recording will be lost when you close the app. Export it now.'))
  return ref
}
export const toBuffer = (t: Take) => { const b = new AudioBuffer({ length: Math.max(1, t.ch[0].length), numberOfChannels: t.ch.length, sampleRate: t.sr }); t.ch.forEach((c, i) => b.copyToChannel(c, i)); return b }
export async function loadTakes(p: Project) { for (const c of p.tracks.flatMap(t => t.clips)) if (c.audio && !takes.has(c.audio.ref)) { const t = await tx<Take | undefined>('audio', 'readonly', s => s.get(c.audio!.ref)); if (t) takes.set(c.audio.ref, toBuffer(t)) } }
export async function openProject(p: Project) {
  await loadTakes(p)
  tag = ''; studio.set({ p, past: [], future: [], track: p.tracks[0]?.id ?? '', clip: '', saved: true }); localStorage.setItem('rit.studio', p.id)
}
export async function removeProject(p: Project) {
  const rest = (await listProjects()).filter(x => x.id !== p.id), used = new Set(rest.flatMap(x => x.tracks.flatMap(t => t.clips.map(c => c.audio?.ref))))
  await tx('projects', 'readwrite', s => s.delete(p.id))
  for (const c of p.tracks.flatMap(t => t.clips)) if (c.audio && !used.has(c.audio.ref)) await tx('audio', 'readwrite', s => s.delete(c.audio!.ref))
}
let timer = 0
studio.sub(() => { if (studio.get().saved) return; clearTimeout(timer); timer = window.setTimeout(() => { const p = studio.get().p; if (p) saveProject(p).then(() => studio.get().p === p && studio.set({ saved: true })).catch(() => say('This project couldn’t be saved. Storage may be full.')) }, 700) })

/** One file holding the whole project, recordings included. */
export async function packProject(p: Project): Promise<Blob> {
  const refs = [...new Set(p.tracks.flatMap(t => t.clips.flatMap(c => (c.audio ? [c.audio.ref] : []))))], parts: BlobPart[] = [], index: object[] = []
  for (const ref of refs) { const b = takes.get(ref); if (!b) continue; index.push({ ref, sr: b.sampleRate, n: b.length, ch: b.numberOfChannels }); for (let i = 0; i < b.numberOfChannels; i++) parts.push(Float32Array.from(b.getChannelData(i))) }
  const head = new TextEncoder().encode(JSON.stringify({ rit: 1, p, index })), pad = new Uint8Array((4 - (head.length % 4)) % 4).fill(32)
  return new Blob([new Uint32Array([0x50544952, head.length + pad.length]), head, pad, ...parts])
}
export async function unpackProject(buf: ArrayBuffer): Promise<Project> {
  const u = new Uint32Array(buf, 0, 2)
  if (u[0] !== 0x50544952) throw new Error('This isn’t a RitPiano project file.')
  const { p, index } = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, u[1])))
  let o = 8 + u[1]
  for (const x of index) { const ch: Float32Array<ArrayBuffer>[] = []; for (let i = 0; i < x.ch; i++) { ch.push(new Float32Array(buf.slice(o, o + x.n * 4))); o += x.n * 4 } await addTake(toBuffer({ sr: x.sr, ch }), x.ref) }
  return { ...p, id: 'p-' + uid(), updated: Date.now() }
}

// ── Editing tools ──
export const snapTo = (t: number, g: number) => (g ? Math.round(t / g) * g : t)
export const quantize = (n: Note[], g: number, strength = 1, ends = false): Note[] => n.map(x => { const t = Math.max(0, x.t + (Math.round(x.t / g) * g - x.t) * strength); return { ...x, t, d: ends ? Math.max(g, Math.round(x.d / g) * g) : x.d } })
export const humanize = (n: Note[], r = Math.random): Note[] => n.map(x => ({ ...x, t: Math.max(0, x.t + (r() - 0.5) * 0.04), v: Math.max(0.1, Math.min(1, x.v + (r() - 0.5) * 0.16)) }))
export function splitClip(c: Clip, at: number, spb: number): [Clip, Clip] | null {
  const k = at - c.t
  if (k < 0.05 || k > c.len - 0.05) return null
  const a: Clip = { ...c, len: k }, b: Clip = { ...c, id: uid(), t: at, len: c.len - k }
  if (c.notes) { a.notes = c.notes.filter(n => n.t < k).map(n => ({ ...n, d: Math.min(n.d, k - n.t) })); b.notes = c.notes.filter(n => n.t >= k).map(n => ({ ...n, t: n.t - k })) }
  if (c.audio) { a.audio = { ...c.audio, fo: 0.005 }; b.audio = { ...c.audio, off: c.audio.off + k * spb, fi: 0.005 } }
  return [a, b]
}
export const nearestIn = (m: number, pcs: number[]) => { for (let d = 0; d < 7; d++) { if (pcs.includes(mod12(m - d))) return m - d; if (pcs.includes(mod12(m + d))) return m + d } return m }
export const chordAt = (p: Project, t: number) => p.chords.find(c => t >= c.t - 1e-6 && t < c.t + c.len - 1e-6)
/** One key press → the notes that sound (scale lock, one-finger chords). */
export function spread(t: Track, k: Key, m: number): number[] {
  if (t.kind !== 'inst') return [m]
  const s = keyScale(k), b = t.lock || t.chord !== 'off' ? nearestIn(m, s) : m
  if (t.chord === 'off') return [b]
  const i = s.indexOf(mod12(b)), up = (n: number) => b + mod12(s[(i + n) % 7] - b) + (n >= 7 ? 12 : 0)
  return [b, up(2), up(4), ...(t.chord === 'seventh' ? [up(6)] : [])]
}
/** Everything a track will play, in project time, after its MIDI tools. */
export function eventsOf(p: Project, t: Track): Note[] {
  const out: Note[] = []
  for (const c of t.clips) for (const n of c.notes ?? []) {
    if (n.t >= c.len) continue
    const at = c.t + n.t, d = Math.min(n.d, c.len - n.t), ch = t.follow && t.kind === 'inst' ? chordAt(p, at) : undefined
    for (const m of spread(t, p.key, n.m)) out.push({ m: ch ? nearestIn(m, d >= 0.4 ? chordPcs(ch.c) : [...new Set([...keyScale(p.key), ...chordPcs(ch.c)])]) : m, t: at, d, v: n.v })
  }
  out.sort((a, b) => a.t - b.t || a.m - b.m)
  const ev = t.arp === 'off' || t.kind !== 'inst' ? out : arpeggiate(out, t.arp, t.arpRate)
  return p.swing ? ev.map(n => { const f = mod1(n.t * 2); return Math.abs(f - 0.5) < 0.02 ? { ...n, t: n.t + p.swing * 0.08 } : Math.abs(mod1(n.t) - 0.5) < 0.02 ? { ...n, t: n.t + p.swing * 0.16 } : n }) : ev
}
const mod1 = (x: number) => x - Math.floor(x)
export function arpeggiate(n: Note[], mode: Track['arp'], rate: number): Note[] {
  const out: Note[] = []
  for (let i = 0; i < n.length;) {
    let j = i + 1
    while (j < n.length && n[j].t - n[i].t < 0.06) j++
    const g = n.slice(i, j), end = Math.max(...g.map(x => x.t + x.d)), ms = [...new Set(g.map(x => x.m))].sort((a, b) => a - b)
    const seq = mode === 'down' ? [...ms].reverse() : mode === 'updown' && ms.length > 2 ? [...ms, ...ms.slice(1, -1).reverse()] : ms
    for (let k = 0, t = g[0].t; t < end - 0.02; k++, t += rate) out.push({ m: mode === 'random' ? seq[(k * 7 + Math.floor(t * 13)) % seq.length] : seq[k % seq.length], t, d: rate * 0.85, v: g[0].v * (k % 4 === 0 ? 1 : 0.82) })
    i = j
  }
  return out
}
/** Turn a hummed or sung recording into notes. */
export function melodyOf(b: AudioBuffer, off: number, sec: number, bpm: number): Note[] {
  const from = Math.floor(off * b.sampleRate), x = resample(b.getChannelData(0).slice(from, from + Math.floor(sec * b.sampleRate)), b.sampleRate, 11025), hop = 220, out: Note[] = []
  let cur = -1, t0 = 0, n = 0, loud = 0, quiet = 0
  const close = (i: number) => { if (cur >= 0 && n >= 4) out.push({ m: cur, t: ((t0 * hop) / 11025) * (bpm / 60), d: (((i - t0) * hop) / 11025) * (bpm / 60), v: Math.max(0.35, Math.min(1, loud * 3.5)) }); cur = -1; n = 0; loud = 0 }
  let i = 0, cand = -1, run = 0
  for (; i * hop + 768 < x.length; i++) {
    const w = x.subarray(i * hop, i * hop + 768), p = detectPitch(w, 11025, 70, 1000)
    if (!p) { if (++quiet > 2) close(i - 2); continue }
    quiet = 0
    const f = 69 + 12 * Math.log2(p.freq / 440), m = Math.round(f)
    if (cur < 0) { cur = m; t0 = i; n = 1; continue }
    if (Math.abs(f - cur) < 0.7) { n++; run = 0; let s = 0; for (const v of w) s += v * v; loud = Math.max(loud, Math.sqrt(s / w.length)) }
    else if (m === cand) { if (++run >= 3) { close(i - run); cur = m; t0 = i - run; n = run; run = 0 } } else { cand = m; run = 1 }
  }
  close(i)
  return out
}

// ── Auto band ──
const BAND: Record<string, [kit: string, bass: string, comp: string, pad?: string]> = {
  pop: ['pop-studio-kit', 'FluidR3_GM-electric_bass_finger', 'FluidR3_GM-acoustic_grand_piano', 'analog-warm-pad'], ballad: ['pop-studio-kit', 'FluidR3_GM-electric_bass_finger', 'MusyngKite-acoustic_grand_piano', 'MusyngKite-string_ensemble_1'], worship: ['gospel-live-kit', 'FluidR3_GM-electric_bass_finger', 'MusyngKite-acoustic_grand_piano', 'heaven-shimmer'],
  gospel: ['gospel-live-kit', 'FluidR3_GM-electric_bass_finger', 'dx-ballad-keys', 'gospel-full-drawbars'], jazz: ['jazz-brush-kit', 'FluidR3_GM-acoustic_bass', 'MusyngKite-acoustic_grand_piano'], blues: ['vintage-soul-kit', 'FluidR3_GM-electric_bass_finger', 'reed-electric-piano', 'FluidR3_GM-drawbar_organ'], neosoul: ['vintage-soul-kit', 'moody-round-bass', 'neo-soul-suitcase', 'glass-pad'],
  rock: ['arena-rock-kit', 'FluidR3_GM-electric_bass_pick', 'FluidR3_GM-overdriven_guitar'], country: ['country-train-kit', 'FluidR3_GM-electric_bass_finger', 'FluidR3_GM-acoustic_guitar_steel'], reggae: ['reggae-one-drop-kit', 'modelled-finger-bass', 'reggae-bubble-organ'], afrobeats: ['afrobeats-kit', 'log-drum', 'afro-pluck', 'glass-pad'], highlife: ['highlife-kit', 'modelled-finger-bass', 'highlife-clean', 'FluidR3_GM-brass_section'],
  amapiano: ['amapiano-kit', 'log-drum', 'neo-soul-suitcase', 'glass-pad'], bossa: ['jazz-brush-kit', 'FluidR3_GM-acoustic_bass', 'modelled-nylon'], salsa: ['latin-percussion-kit', 'FluidR3_GM-acoustic_bass', 'FluidR3_GM-bright_acoustic_piano'], funk: ['funk-tight-kit', 'FluidR3_GM-slap_bass_1', 'FluidR3_GM-clavinet'], house: ['909-house-kit', 'house-organ-bass', 'house-m-piano', 'breathing-sidechain-pad'],
  lofi: ['lo-fi-dust-kit', 'sub-sine', 'neo-soul-suitcase', 'vox-formant-pad'], waltz: ['jazz-brush-kit', 'FluidR3_GM-acoustic_bass', 'MusyngKite-acoustic_grand_piano'], cinematic: ['cinematic-thunder-kit', 'FluidR3_GM-contrabass', 'MusyngKite-string_ensemble_1', 'dark-drone'], classical: ['jazz-brush-kit', 'FluidR3_GM-cello', 'MusyngKite-acoustic_grand_piano'],
}
const first = (s: string) => s + (/^(FluidR3_GM|MusyngKite|FatBoy)-/.test(s) ? '.natural' : '.original')
/** Write drum, bass, chord and pad parts in a style, following the project's chord track. */
export function autoBand(p: Project, styleId: string, from: number, bars: number): Partial<Project> {
  const st = STYLES.find(s => s.id === styleId)!, [kit, bass, comp, pad] = BAND[styleId] ?? BAND.pop, m = p.meter, len = bars * m, mix = { drum: -3, bass: -3, comp: -8, pad: -14 }
  let chords = p.chords
  if (!chords.some(c => c.t < from + len && c.t + c.len > from)) {
    const pr = st.progressions.find(x => x.mode === p.key.mode) ?? st.progressions[0], seq = progressionChords(pr, p.key), per = (pr.beats ?? 4) >= m ? m : pr.beats!, add: ChordMark[] = []
    for (let t = 0, i = 0; t < len; t += per, i++) add.push({ t: from + t, len: Math.min(per, len - t), c: seq[i % seq.length] })
    chords = [...chords, ...add].sort((a, b) => a.t - b.t)
  }
  const at = (t: number) => chordAt({ ...p, chords }, t)?.c, dn: Note[] = [], bn: Note[] = [], cn: Note[] = [], pn: Note[] = [], pat = (s: string, i: number) => s[i % s.length], G = st.groove, H = [0.02, -0.03, 0.04, -0.01, 0, 0.03, -0.04, 0.01]
  let prev: number[] | null = null, last: Chord | undefined
  for (let i = 0; i < len * 4; i++) {
    const t = i / 4, bar = Math.floor(t / m), s = i % (m * 4), c = at(from + t), vel = (x: string, v: number) => (x === 'x' ? v : v * 0.5) + H[i % 8], fill = bar % 4 === 3 && s >= m * 4 - 4 && bars > 3
    for (const [k, n, v] of [['kick', 36, 0.9], ['snare', styleId === 'house' || styleId === 'amapiano' ? 39 : 38, 0.82], ['hat', 42, 0.5]] as const) { const x = pat(G[k], s); if ((x === 'x' || x === 'o') && !(fill && k !== 'kick')) dn.push({ m: n, t, d: 0.2, v: vel(x, v) }) }
    if (fill && /x/.test(G.snare)) dn.push({ m: [50, 47, 47, 43][s % 4], t, d: 0.2, v: 0.6 + (s % 4) * 0.1 })
    if (i === 0 && /x/.test(G.hat) || (bar % 8 === 0 && s === 0 && bar)) dn.push({ m: 49, t, d: 1, v: 0.55 })
    if (!c) continue
    const fresh = c !== last
    if (fresh) { prev = voiceLead(c, prev, 60); last = c; const hold = chords.find(x => x.c === c && from + t >= x.t - 0.01 && from + t < x.t + x.len)!; pn.push(...prev.map(n => ({ m: n + (pad?.includes('brass') ? 0 : 12), t, d: Math.min(hold.t + hold.len - from, len) - t, v: 0.5 }))) }
    const root = 36 + mod12(c.bass ?? c.root), low = root > 43 ? root - 12 : root
    if (pat(G.bass, s) === 'x' || fresh) bn.push({ m: low + (s >= 8 && s % 8 === 4 && !/dim|b5/.test(c.type) ? 7 : 0), t, d: 0.5, v: 0.8 + H[(i + 3) % 8] })
    if (pat(G.comp, s) === 'x' || fresh) cn.push(...prev!.map(n => ({ m: n, t, d: 0.45, v: 0.58 + H[(i + 5) % 8] })))
  }
  // Notes ring until the next one, up to the length that suits the part.
  const ring = (n: Note[], max: number) => { const ts = [...new Set(n.map(x => x.t))].sort((a, b) => a - b); return n.map(x => ({ ...x, d: Math.min(max, (ts[ts.indexOf(x.t) + 1] ?? len) - x.t) * 0.94 })) }
  const N = p.tracks.length, mk = (k: 'drum' | 'inst', i: number, s: string, name: string, notes: Note[], vol: number): Track => ({ ...newTrack(k, N + i, first(s), name), vol, clips: [{ id: uid(), name: st.name, t: from, len, notes }] })
  const tr = [mk('drum', 0, kit, 'Drums', dn, mix.drum), mk('inst', 1, bass, 'Bass', ring(bn, 1.5), mix.bass), mk('inst', 2, comp, 'Chords', ring(cn, 2), mix.comp), ...(pad ? [mk('inst', 3, pad, 'Pad', pn, mix.pad)] : [])].filter(t => t.clips[0].notes!.length)
  return { chords, tracks: [...p.tracks, ...tr] }
}
export const trackTint = (t: Track) => ({ 'data-h': '', style: { '--h': t.hue } as React.CSSProperties })
export const keyHue = pcHue
