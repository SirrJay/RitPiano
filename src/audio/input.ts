// Everything that counts as "playing": touch, mouse, computer keys, MIDI keyboards, and a mic beside an acoustic piano.
import { createStore, say } from '../state'
import { keepIn, remember } from '../services/store'
import { audio, ready } from './engine'
import { LiveChords, detectPitch, resample, SR } from '../analysis/dsp'
import { chordPcs, freqToMidi, mod12, type Key } from '../music/theory'

export const input = createStore<{ held: Set<number>; midi: string[]; midiState: 'off' | 'ask' | 'on' | 'none'; mic: boolean; micPcs: number[]; shift: number; octave: number }>({
  held: new Set(), midi: [], midiState: 'off', mic: false, micPcs: [], shift: 0, octave: 0,
})
type Listener = (midi: number, vel: number) => void
const ons = new Set<Listener>()
/** Subscribe to key presses. `midi` is the physical key, before any easy-key shift. */
export const onNote = (f: Listener) => { ons.add(f); return () => { ons.delete(f) } }
const shiftOf = new Map<number, number>()
/** While the studio is open, keys play the selected track instead of the piano. */
export interface Router { on(midi: number, vel: number): void; off(midi: number): void; pedal(on: boolean): void; cc?(n: number, v: number): void }
let router: Router | null = null, base: Router | null = null
/** The live instrument that plays whenever nothing else has taken over the keys. */
export const setBase = (r: Router) => { base = r }
const offs = new Set<(midi: number) => void>(), pedalSubs = new Set<(cc: number, on: boolean) => void>()
export const onRelease = (f: (midi: number) => void) => { offs.add(f); return () => { offs.delete(f) } }
export const onPedal = (f: (cc: number, on: boolean) => void) => { pedalSubs.add(f); return () => { pedalSubs.delete(f) } }
export function pedal(cc: number, v: number) {
  const r = router ?? base
  if (cc === 64) r?.pedal(v >= 64); else r?.cc?.(cc, v)
  send([0xb0, cc, v]); if (cc === 64 || cc === 66 || cc === 67) pedalSubs.forEach(f => f(cc, v >= 64))
}
export const setRouter = (r: Router | null) => { [...input.get().held].forEach(release); router = r }

export function press(midi: number, vel = 0.7) {
  const { held, shift } = input.get()
  if (held.has(midi)) release(midi)
  shiftOf.set(midi, shift)
  if (router) router.on(midi, vel); else base?.on(midi + shift, vel)
  send([0x90, midi + shift, Math.max(1, Math.round(vel * 127))])
  input.set(s => ({ held: new Set(s.held).add(midi) }))
  ons.forEach(f => f(midi, vel))
}
export function release(midi: number) {
  if (!input.get().held.has(midi)) return
  const sh = shiftOf.get(midi) ?? 0
  if (router) router.off(midi); else base?.off(midi + sh)
  send([0x80, midi + sh, 0]); offs.forEach(f => f(midi))
  input.set(s => { const h = new Set(s.held); h.delete(midi); return { held: h } })
}

/** Is the player holding exactly these pitch classes (any octave), by any input? */
export function holding(pcs: number[], strict = true): boolean {
  const want = new Set(pcs.map(mod12)), { held, mic, micPcs } = input.get()
  const ok = (got: Set<number>) => got.size > 0 && [...want].every(p => got.has(p)) && (!strict || [...got].every(p => want.has(p)))
  return ok(new Set([...held].map(mod12))) || (mic && ok(new Set(micPcs)))
}

// ── Computer keyboard: A = C, W = C♯ … ; Z / X change octave ──
const KEYS = 'awsedftgyhujkolp;'
const typing = (e: Event) => e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)
const down = new Map<string, number>()
let keyGrab: ((k: string) => boolean) | null = null
/** Let another instrument take the computer keys while it's on screen. */
export const grabKeys = (f: (k: string) => boolean) => { keyGrab = f; return () => { if (keyGrab === f) keyGrab = null } }
addEventListener('keydown', e => {
  if (e.repeat || typing(e) || e.ctrlKey || e.metaKey || e.altKey) return
  const k = e.key.toLowerCase(), i = KEYS.indexOf(k)
  if (keyGrab) { keyGrab(k); return }
  if (k === 'z' || k === 'x') input.set(s => ({ octave: Math.max(-2, Math.min(2, s.octave + (k === 'z' ? -1 : 1))) }))
  else if (i >= 0) { const m = 60 + i + input.get().octave * 12; down.set(k, m); press(m, 0.68) }
})
addEventListener('keyup', e => { const k = e.key.toLowerCase(), m = down.get(k); if (m !== undefined) { down.delete(k); release(m) } })
addEventListener('blur', () => { down.clear(); [...input.get().held].forEach(release) })

addEventListener('keydown', e => { if (e.code === 'ShiftLeft' && !e.repeat && !typing(e)) pedal(64, 127) })
addEventListener('keyup', e => { if (e.code === 'ShiftLeft') pedal(64, 0) })

// ── MIDI ──
export interface Port { id: string; name: string; maker: string }
export const midi = createStore<{ ins: Port[]; outs: Port[]; off: string[]; out: string; channel: number; shift: number; log: { t: number; from: string; text: string }[]; ble: string; drums: boolean }>({ ins: [], outs: [], off: [], out: '', channel: 0, shift: 0, drums: false, ...remember('rit.midi', {}), log: [], ble: '' })
midi.sub(() => { const { off, out, channel, shift, drums } = midi.get(); keepIn('rit.midi', { off, out, channel, shift, drums }) })
let access: MIDIAccess | null = null, grab: ((d: Uint8Array | number[]) => boolean) | null = null, logging = false
/** The drum page takes pads and electronic kits before they reach the piano. Return true to keep a message. */
export const grabMidi = (f: typeof grab) => { grab = f; return () => { if (grab === f) grab = null } }
export const watchMidi = (on: boolean) => { logging = on; if (!on) midi.set({ log: [] }) }
/** Send to the chosen MIDI output, if any. */
export function send(d: number[], at?: number) { const id = midi.get().out; if (!id || !access) return; try { access.outputs.get(id)?.send(d, at) } catch { /* unplugged */ } }
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
function receive(d: Uint8Array | number[], from: string) {
  const [st, n, v] = d, cmd = st & 0xf0, ch = (st & 15) + 1, { channel, shift } = midi.get()
  if (st >= 0xf0) return
  if (logging) { const text = cmd === 0x90 && v ? `${NAMES[n % 12]}${Math.floor(n / 12) - 1} on, strength ${v}` : cmd === 0x80 || cmd === 0x90 ? `${NAMES[n % 12]}${Math.floor(n / 12) - 1} off` : cmd === 0xb0 ? `Control ${n}: ${v}` : cmd === 0xe0 ? `Pitch bend ${((v << 7) | n) - 8192}` : cmd === 0xc0 ? `Program ${n + 1}` : `Message ${cmd.toString(16)}`; midi.set(s => ({ log: [{ t: performance.now(), from, text: `Ch ${ch}: ${text}` }, ...s.log].slice(0, 12) })) }
  if (channel && ch !== channel) return
  if (grab?.(d)) return
  const k = n + shift
  if (cmd === 0x90 && v > 0) press(k, 0.15 + (v / 127) * 0.85)
  else if (cmd === 0x80 || cmd === 0x90) release(k)
  else if (cmd === 0xb0) pedal(n, v)
}
const names = () => input.set({ midi: [...midi.get().ins.filter(p => !midi.get().off.includes(p.id)).map(p => p.name), ...(midi.get().ble ? [midi.get().ble] : [])] })
export function bindMidi() {
  if (!access) return
  const ins: Port[] = [], outs: Port[] = [], port = (p: MIDIPort): Port => ({ id: p.id, name: p.name ?? 'MIDI device', maker: p.manufacturer ?? '' })
  access.inputs.forEach(p => { if (p.state === 'disconnected') return; const x = port(p); ins.push(x); p.onmidimessage = midi.get().off.includes(p.id) ? null : e => receive(e.data!, x.name) })
  access.outputs.forEach(p => { if (p.state !== 'disconnected') outs.push(port(p)) })
  midi.set({ ins, outs }); names()
}
export async function connectMidi(quiet = false) {
  if (!navigator.requestMIDIAccess) { input.set({ midiState: 'none' }); if (!quiet) say('This browser can’t connect MIDI keyboards. Use Chrome, Edge or the desktop app.'); return }
  try {
    input.set({ midiState: 'ask' })
    access = await navigator.requestMIDIAccess(); bindMidi(); input.set({ midiState: 'on' })
    access.onstatechange = () => { const before = midi.get().ins.length; bindMidi(); const now = midi.get().ins; if (now.length > before) say(`${now[now.length - 1].name} connected.`) }
    if (!quiet) say(input.get().midi.length ? `Connected: ${input.get().midi.join(', ')}` : 'No MIDI keyboard found yet. Plug one in and it will connect by itself.')
  } catch { input.set({ midiState: 'off' }); if (!quiet) say('MIDI access was blocked. Allow it in the browser’s site settings.') }
}

// ── Bluetooth MIDI ──
const BLE_S = '03b80e5a-ede8-4b33-a751-6ce34ec4c700', BLE_C = '7772e5db-3868-4112-a1a9-f2669d106bf3'
/* eslint-disable @typescript-eslint/no-explicit-any */
export const canBluetooth = () => !!(navigator as any).bluetooth?.requestDevice
/** Split a Bluetooth MIDI packet into ordinary messages (timestamps removed, running status restored). */
export function bleMessages(b: Uint8Array): number[][] {
  const out: number[][] = []
  let i = 1, st = 0
  while (i < b.length) {
    if (b[i] & 128) { i++; if (i < b.length && b[i] & 128) st = b[i++] } // timestamp, then maybe a new status
    if (st >= 0xf0) { while (i < b.length && !(b[i] & 128)) i++; if (st >= 0xf8 || i >= b.length) { st = 0; if (i >= b.length) break } continue }
    if (!st || i >= b.length) break
    const n = (st & 0xf0) === 0xc0 || (st & 0xf0) === 0xd0 ? 1 : 2
    if (i + n > b.length) break
    out.push([st, ...b.slice(i, i + n)]); i += n
  }
  return out
}
export async function connectBluetooth() {
  if (!canBluetooth()) { say('Bluetooth MIDI works in Chrome, Edge and the desktop app. On other devices, pair the keyboard in the system’s Bluetooth settings first.'); return }
  try {
    const dev = await (navigator as any).bluetooth.requestDevice({ filters: [{ services: [BLE_S] }] }), s = await dev.gatt.connect(), ch = await (await s.getPrimaryService(BLE_S)).getCharacteristic(BLE_C), name = dev.name || 'Bluetooth keyboard'
    ch.addEventListener('characteristicvaluechanged', (e: any) => { const v = e.target.value as DataView; bleMessages(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)).forEach(m => receive(m, name)) })
    await ch.startNotifications(); midi.set({ ble: name }); names(); say(`${name} connected.`)
    dev.addEventListener('gattserverdisconnected', () => { midi.set({ ble: '' }); names(); say(`${name} disconnected.`) })
  } catch (e) { if ((e as Error).name !== 'NotFoundError') say('That Bluetooth keyboard couldn’t be connected. Check that it’s on and not in use by another app.'); else say('No Bluetooth MIDI keyboard was chosen.') }
}

// ── Captured audio (mic, tab or computer sound) ──
export type Source = 'mic' | 'computer'
export const canCaptureComputer = () => !!navigator.mediaDevices?.getDisplayMedia && !/Android|iPhone|iPad/i.test(navigator.userAgent)
export interface Capture { sampleRate: number; stop(): void; onEnd?: () => void }
export async function capture(source: Source, onChunk: (c: Float32Array) => void): Promise<Capture> {
  if (!navigator.mediaDevices) throw new Error('Audio capture needs a secure (https) page or the installed app.')
  const c = audio()
  await ready()
  let stream: MediaStream
  const raw = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
  if (source === 'mic') stream = await navigator.mediaDevices.getUserMedia({ audio: raw })
  else {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { ...raw, suppressLocalAudioPlayback: false }, preferCurrentTab: true, selfBrowserSurface: 'include', systemAudio: 'include' } as never)
    if (!stream.getAudioTracks().length) { stream.getTracks().forEach(t => t.stop()); throw new Error('No sound was shared. Try again and switch on “Share tab audio”.') }
    stream.getVideoTracks().forEach(t => (t.enabled = false))
  }
  const src = c.createMediaStreamSource(new MediaStream(stream.getAudioTracks())), tap = new AudioWorkletNode(c, 'tap', { numberOfOutputs: 0 })
  tap.port.onmessage = e => onChunk(e.data)
  src.connect(tap)
  const cap: Capture = { sampleRate: c.sampleRate, stop() { tap.port.onmessage = null; src.disconnect(); stream.getTracks().forEach(t => t.stop()) } }
  stream.getAudioTracks()[0].onended = () => { cap.stop(); cap.onEnd?.() }
  return cap
}

/** Keeps the latest audio and reports chords about ten times a second. */
export class LiveEar {
  private ring: Float32Array; private since = 0
  chords: LiveChords
  constructor(private sr: number, key: Key | null, private out: (c: ReturnType<LiveChords['push']>, ear: LiveEar) => void) {
    this.ring = new Float32Array(Math.ceil((8600 * sr) / SR)); this.chords = new LiveChords(key)
  }
  feed(c: Float32Array) {
    this.ring.copyWithin(0, c.length); this.ring.set(c, this.ring.length - c.length); this.since += c.length
    if (this.since < this.sr * 0.09) return
    this.since = 0
    this.out(this.chords.push(resample(this.ring, this.sr, SR)), this)
  }
  pitch() { const p = detectPitch(this.ring.subarray(this.ring.length - 2048), this.sr, 60, 1400); return p && { midi: freqToMidi(p.freq), clarity: p.clarity } }
}

let micCap: Capture | null = null
/** Let an acoustic piano answer exercises through the microphone. */
export async function toggleMic() {
  if (micCap) { micCap.stop(); micCap = null; input.set({ mic: false, micPcs: [] }); return }
  try {
    let ear: LiveEar | null = null, last = ''
    micCap = await capture('mic', c => ear?.feed(c))
    ear = new LiveEar(micCap.sampleRate, null, (ch, e) => {
      const p = e.pitch()
      const top = Math.max(...e.chords.st), strong = [...e.chords.st].filter(v => v > top * 0.45).length
      const pcs = !ch && !p ? [] : p && p.clarity > 0.93 && strong <= 2 ? [mod12(Math.round(p.midi))] : ch ? chordPcs(ch) : []
      const k = pcs.join()
      if (k !== last) { last = k; input.set({ micPcs: pcs }); if (pcs.length === 1) ons.forEach(f => f(60 + pcs[0], 0.5)) }
    })
    micCap.onEnd = () => { micCap = null; input.set({ mic: false, micPcs: [] }) }
    input.set({ mic: true }); say('Listening. Play your piano near this device.')
  } catch (e) { say(e instanceof DOMException ? 'Microphone access was blocked.' : (e as Error).message) }
}
