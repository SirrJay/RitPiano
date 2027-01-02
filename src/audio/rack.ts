// The live instrument under the on-screen piano: layers, splits, effects and presets, built on the studio's mixer.
import { createStore, say, settings } from '../state'
import { keepIn, remember } from '../services/store'
import { Rig } from '../studio/engine'
import { makeFx } from '../studio/fx'
import { newTrack, type Fx, type Project, type Track } from '../studio/model'
import { addFont, patchOf } from '../studio/sounds'
import { fontShelf } from '../studio/sf2'
import { isReady, play, prepare } from '../studio/synth'
import { audio, bus, metro, pianoNote, ready } from './engine'
import { setBase } from './input'

export interface Layer { id: string; sound: string; vol: number; pan: number; oct: number; lo: number; hi: number; rev: number; del: number; sus: boolean; on: boolean }
export interface Preset { id: string; name: string; cat: string; layers: Layer[]; fx: Fx[] }
export const GRAND = 'local-grand.natural'
export const layer = (sound: string, x: Partial<Layer> = {}): Layer => ({ id: crypto.randomUUID().slice(0, 8), sound, vol: 0, pan: 0, oct: 0, lo: 0, hi: 127, rev: 0, del: 0, sus: true, on: true, ...x })
const F = 'FluidR3_GM-', M = 'MusyngKite-', n = (s: string, v = 'natural') => `${s}.${v}`, o = (s: string) => `${s}.original`
type Row = [name: string, cat: string, layers: [string, Partial<Layer>?][], fx?: [string, string?][]]
const ROWS: Row[] = [
  ['Concert grand', 'Piano', [[GRAND]]], ['Grand in a hall', 'Piano', [[GRAND, { rev: 0.5 }]]], ['Upright piano', 'Piano', [[n(F + 'bright_acoustic_piano', 'warm'), { rev: 0.06 }]], [['eq', 'Warm piano']]], ['Worship grand', 'Piano', [[n(M + 'acoustic_grand_piano'), { rev: 0.35, del: 0.12 }]], [['comp', 'Glue']]], ['Honky-tonk', 'Piano', [[n(F + 'honkytonk_piano')]]], ['Felt piano', 'Piano', [[n('local-grand', 'warm'), { rev: 0.3 }]], [['tape', 'Studio reel']]], ['Electric grand', 'Piano', [[n(F + 'electric_grand_piano'), { rev: 0.1 }]], [['chorus', 'Juno']]],
  ['Rhodes-style tine', 'Electric piano', [[n(F + 'electric_piano_1'), { rev: 0.1 }]], [['pan', 'Suitcase']]], ['Wurlitzer-style reed', 'Electric piano', [[o('reed-electric-piano')]], [['sat', 'Tube warmth']]], ['DX ballad keys', 'Electric piano', [[o('dx-ballad-keys'), { rev: 0.15 }]]], ['Seventies phase keys', 'Electric piano', [[n(F + 'electric_piano_1')]], [['phase', 'Seventies keys']]], ['Neo-soul suitcase', 'Electric piano', [[o('neo-soul-suitcase'), { rev: 0.15 }]]], ['Clavinet', 'Electric piano', [[n(F + 'clavinet'), { vol: 8 }]], [['wah', 'Funk wah']]],
  ['Hammond-style drawbars', 'Organ', [[n(F + 'drawbar_organ'), { rev: 0.1 }]], [['chorus', 'Rotary fast']]], ['Gospel full organ', 'Organ', [[o('gospel-full-drawbars'), { rev: 0.12 }]]], ['Shouting organ', 'Organ', [[n(F + 'rock_organ')]], [['sat', 'Tube warmth'], ['chorus', 'Rotary fast']]], ['Cathedral organ', 'Organ', [[n(M + 'church_organ'), { rev: 0.6 }]]], ['Jazz percussion organ', 'Organ', [[o('jazz-percussion-organ')]]],
  ['Saw lead', 'Synth', [[o('supersaw')]]], ['Talk box lead', 'Synth', [[o('talk-lead'), { rev: 0.1 }]]], ['Gospel mono lead', 'Synth', [[o('mono-portamento-lead'), { del: 0.15 }]]], ['Warm pad', 'Synth', [[o('analog-warm-pad')]]], ['Heavenly shimmer', 'Synth', [[o('heaven-shimmer')]]], ['Ambient glass', 'Synth', [[o('glass-pad'), { rev: 0.5, del: 0.3, vol: -5 }]]], ['Synth brass', 'Synth', [[o('synth-brass-stack')]]],
  ['Solo violin', 'Strings', [[n(M + 'violin'), { rev: 0.25 }]]], ['Solo cello', 'Strings', [[n(M + 'cello'), { rev: 0.25 }]]], ['String ensemble', 'Strings', [[n(M + 'string_ensemble_1'), { rev: 0.35 }]]], ['Pizzicato', 'Strings', [[n(M + 'pizzicato_strings'), { rev: 0.3 }]]], ['Full orchestra strings', 'Strings', [[n(M + 'string_ensemble_1'), { rev: 0.4 }], [n(M + 'cello'), { oct: -1, vol: -7, rev: 0.3 }], [n(M + 'tremolo_strings'), { vol: -14, oct: 1, rev: 0.4 }]]],
  ['Choir pad', 'Choir', [[n(M + 'choir_aahs', 'swell'), { rev: 0.4 }]]], ['Gospel choir', 'Choir', [[n(F + 'choir_aahs'), { rev: 0.3, pan: -0.25, vol: -4 }], [n(M + 'voice_oohs'), { rev: 0.3, pan: 0.25, vol: -3 }], [n(F + 'choir_aahs'), { oct: 1, vol: -10, rev: 0.4 }]], [['double', 'Chorus lift']]], ['Soft oohs', 'Choir', [[n(M + 'voice_oohs'), { rev: 0.35, vol: -4 }]]],
  ['Fingered bass', 'Bass', [[n(F + 'electric_bass_finger'), { vol: -5 }]], [['comp', 'Steady bass']]], ['Slap bass', 'Bass', [[n(F + 'slap_bass_1')]]], ['Round synth bass', 'Bass', [[o('moody-round-bass')]]], ['Upright bass', 'Bass', [[n(F + 'acoustic_bass')]]], ['Log drum', 'Bass', [[o('log-drum')]]],
  ['Piano and strings', 'Layers', [[GRAND, { rev: 0.15 }], [n(M + 'string_ensemble_1', 'swell'), { vol: -9, rev: 0.35 }]]], ['Piano and warm pad', 'Layers', [[GRAND, { rev: 0.2 }], [o('analog-warm-pad'), { vol: -12 }]]], ['Piano and shimmer', 'Layers', [[GRAND, { rev: 0.35, del: 0.15 }], [o('heaven-shimmer'), { vol: -13 }]]], ['Piano and choir', 'Layers', [[GRAND, { rev: 0.2 }], [n(M + 'choir_aahs', 'swell'), { vol: -9, rev: 0.4 }]]], ['Tine piano and pad', 'Layers', [[n(F + 'electric_piano_1'), { rev: 0.15 }], [o('glass-pad'), { vol: -11 }]]], ['DX and strings', 'Layers', [[o('dx-ballad-keys')], [n(M + 'string_ensemble_1', 'swell'), { vol: -10, rev: 0.35 }]]], ['Piano, organ and choir', 'Layers', [[GRAND, { rev: 0.15 }], [n(F + 'drawbar_organ'), { vol: -13 }], [n(M + 'choir_aahs', 'swell'), { vol: -12, rev: 0.4 }]]],
  ['Bass left, piano right', 'Splits', [[n(F + 'electric_bass_finger'), { hi: 52, vol: 1, sus: false }], [GRAND, { lo: 53, rev: 0.12 }]]], ['Bass left, organ right', 'Splits', [[n(F + 'electric_bass_finger'), { hi: 52, sus: false }], [o('gospel-full-drawbars'), { lo: 53 }]]], ['Organ left, lead right', 'Splits', [[n(F + 'drawbar_organ'), { hi: 59, vol: -3 }], [o('mono-portamento-lead'), { lo: 60, del: 0.15 }]]], ['Pad left, piano right', 'Splits', [[o('analog-warm-pad'), { hi: 56, oct: 1, vol: -5 }], [GRAND, { lo: 57, rev: 0.2 }]]], ['Strings left, brass right', 'Splits', [[n(M + 'string_ensemble_1'), { hi: 59 }], [n(F + 'brass_section'), { lo: 60 }]]],
  ['Highlife guitar', 'World', [[o('highlife-clean'), { vol: 6 }]]], ['Kora', 'World', [[o('modelled-kora')]]], ['Marimba', 'World', [[n(F + 'marimba')]]], ['Kalimba', 'World', [[n(F + 'kalimba'), { rev: 0.15 }]]], ['Brass section', 'World', [[n(F + 'brass_section'), { rev: 0.15 }]]], ['Tenor sax', 'World', [[n(F + 'tenor_sax'), { rev: 0.2 }]]],
]
export const PRESETS: Preset[] = ROWS.map(([name, cat, ls, fx = []], i) => ({ id: 'r' + i, name, cat, layers: ls.map(([s, x]) => layer(s, x)), fx: fx.map(([t, p]) => makeFx(t, p)) }))
export const PRESET_CATS = [...new Set(PRESETS.map(p => p.cat))]

export interface Rack { id: string; name: string; layers: Layer[]; fx: Fx[]; touch: 'light' | 'normal' | 'heavy' | 'fixed'; own: Preset[]; busy: boolean }
const was = remember('rit.rack', { id: 'r0', name: 'Concert grand', layers: PRESETS[0].layers, fx: [] as Fx[], touch: 'normal' as Rack['touch'], own: [] as Preset[] })
export const rack = createStore<Rack>({ ...was, busy: false })
export const pedals = createStore({ sustain: false, sostenuto: false, soft: false })

/** The live sound as studio tracks, so performances can be rendered or opened in the studio. */
export const rackTracks = (r: Pick<Rack, 'layers'> = rack.get()): Track[] => r.layers.filter(l => l.on).map((l, i) => ({ ...newTrack('inst', i, l.sound), id: l.id, vol: l.vol, pan: l.pan, rev: l.rev, del: l.del }))
const asProject = (r: Rack): Project => ({ id: 'rack', name: r.name, bpm: metro.get().bpm, meter: 4, swing: 0, key: settings.get().key, tracks: rackTracks(r), chords: [], master: { vol: 0, fx: r.fx }, loop: [0, 4], loopOn: false, updated: 0 })
const plain = (r: Rack) => r.layers.length === 1 && !r.fx.some(f => f.on) && r.layers[0].sound === GRAND && ((l: Layer) => l.on && !l.vol && !l.pan && !l.oct && !l.rev && !l.del && l.lo === 0 && l.hi === 127)(r.layers[0])

let rig: Rig | null = null, opening: Promise<void> | null = null
const open = () => (opening ??= (async () => { await ready(); const c = audio(), g = c.createGain(); g.gain.value = 1.7; g.connect(bus.piano); rig = new Rig(c, g); rig.sync(asProject(rack.get())) })().catch(e => { opening = null; throw e }))
async function load() {
  const r = rack.get()
  if (plain(r)) return
  await open(); rig!.sync(asProject(r))
  const need = r.layers.map(l => patchOf(l.sound)).filter(p => !isReady(p))
  if (!need.length) return
  rack.set({ busy: true })
  const res = await Promise.allSettled(need.map(prepare))
  rack.set({ busy: false })
  if (res.some(x => x.status === 'rejected')) say('That instrument couldn’t be downloaded. Check your connection, or pick a synth sound, which works offline.')
}
let seen = rack.get()
rack.sub(() => { const r = rack.get(), ch = r.layers !== seen.layers || r.fx !== seen.fx; if (ch || r.touch !== seen.touch || r.own !== seen.own || r.name !== seen.name) keepIn('rit.rack', { id: r.id, name: r.name, layers: r.layers, fx: r.fx, touch: r.touch, own: r.own }); seen = r; if (ch) void load() })
metro.sub(() => rig?.sync(asProject(rack.get())))
export const usePreset = (p: Preset) => { const l = p.layers.map(x => ({ ...x, id: crypto.randomUUID().slice(0, 8) })); allOff(); rack.set({ id: p.id, name: p.name, layers: l, fx: p.fx }) }
export const editLayer = (id: string, f: Partial<Layer>) => rack.set(r => ({ layers: r.layers.map(l => (l.id === id ? { ...l, ...f } : l)) }))
export const rackSound = (sound: string) => { allOff(); rack.set({ id: '', name: '', layers: [layer(sound)], fx: [] }) }

// ── Playing ──
interface On { stop(t: number): void; sus: boolean }
const keys = new Map<number, On[]>(), up = new Set<number>(), held = new Set<number>(), sost = new Set<number>()
const CURVE = { light: 0.65, normal: 1, heavy: 1.5, fixed: 1 }
function on(m: number, v0: number) {
  const r = rack.get(), c = audio(), t = c.currentTime, v = (r.touch === 'fixed' ? 0.75 : v0 ** CURVE[r.touch]) * (pedals.get().soft ? 0.55 : 1)
  keys.get(m)?.forEach(x => x.stop(t)); up.delete(m); held.add(m)
  if (plain(r)) { const p = pianoNote(m, v); keys.set(m, [{ stop: x => p.stop(x), sus: true }]); return }
  if (!rig) { void load(); const p = pianoNote(m, v); keys.set(m, [{ stop: x => p.stop(x), sus: true }]); return }
  keys.set(m, r.layers.filter(l => l.on && m >= l.lo && m <= l.hi).flatMap(l => {
    const p = patchOf(l.sound), s = rig!.strips.get(l.id), x = s && play(c, s.in, p, m + l.oct * 12, t, v)
    return x ? [{ stop: (y: number) => x.release(y), sus: l.sus }] : []
  }))
}
const end = (m: number) => { keys.get(m)?.forEach(x => x.stop(audio().currentTime)); keys.delete(m); up.delete(m) }
function off(m: number) {
  held.delete(m)
  if (!pedals.get().sustain && !sost.has(m)) return end(m)
  up.add(m); const k = keys.get(m), dry = k?.filter(x => !x.sus)
  if (dry?.length && !sost.has(m)) { dry.forEach(x => x.stop(audio().currentTime)); keys.set(m, k!.filter(x => x.sus)) }
}
export function setPedals(p: Partial<{ sustain: boolean; sostenuto: boolean; soft: boolean }>) {
  const b = pedals.get(); pedals.set(p)
  if (p.sostenuto && !b.sostenuto) held.forEach(m => sost.add(m))
  if (p.sostenuto === false) sost.clear()
  if (p.sustain === false || p.sostenuto === false) [...up].forEach(m => { if (!pedals.get().sustain && !sost.has(m)) end(m) })
}
export const allOff = () => { [...keys.keys()].forEach(end); held.clear() }
setBase({ on, off, pedal: sustain => setPedals({ sustain }), cc: (n, x) => { if (n === 66) setPedals({ sostenuto: x >= 64 }); else if (n === 67) setPedals({ soft: x >= 64 }); else if (n === 7 || n === 11) settings.set({ piano: (x / 127) * 1.1 }) } })

/** Put saved SoundFonts back in the library, then load the last used sound. */
export const fontsReady = fontShelf.all().then(l => l.forEach(addFont)).catch(() => {}).then(() => { if (!plain(rack.get())) setTimeout(() => void load().catch(() => {}), 1200) })
