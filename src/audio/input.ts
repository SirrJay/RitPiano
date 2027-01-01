// Everything that counts as "playing": touch, mouse, computer keys, MIDI keyboards, and a mic beside an acoustic piano.
import { createStore, say } from '../state'
import { noteOn, noteOff, setPedal, audio, ready } from './engine'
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
export interface Router { on(midi: number, vel: number): void; off(midi: number): void; pedal(on: boolean): void }
let router: Router | null = null
export const setRouter = (r: Router | null) => { [...input.get().held].forEach(release); router = r }

export function press(midi: number, vel = 0.7) {
  const { held, shift } = input.get()
  if (held.has(midi)) release(midi)
  shiftOf.set(midi, shift)
  if (router) router.on(midi, vel); else noteOn(midi + shift, vel)
  input.set(s => ({ held: new Set(s.held).add(midi) }))
  ons.forEach(f => f(midi, vel))
}
export function release(midi: number) {
  if (!input.get().held.has(midi)) return
  if (router) router.off(midi); else noteOff(midi + (shiftOf.get(midi) ?? 0))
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
addEventListener('keydown', e => {
  if (e.repeat || typing(e) || e.ctrlKey || e.metaKey || e.altKey) return
  const k = e.key.toLowerCase(), i = KEYS.indexOf(k)
  if (k === 'z' || k === 'x') input.set(s => ({ octave: Math.max(-2, Math.min(2, s.octave + (k === 'z' ? -1 : 1))) }))
  else if (i >= 0) { const m = 60 + i + input.get().octave * 12; down.set(k, m); press(m, 0.68) }
})
addEventListener('keyup', e => { const k = e.key.toLowerCase(), m = down.get(k); if (m !== undefined) { down.delete(k); release(m) } })
addEventListener('blur', () => { down.clear(); [...input.get().held].forEach(release) })

// ── MIDI ──
export async function connectMidi(quiet = false) {
  if (!navigator.requestMIDIAccess) { input.set({ midiState: 'none' }); if (!quiet) say('This browser can’t connect MIDI keyboards. Use Chrome, Edge or the desktop app.'); return }
  try {
    input.set({ midiState: 'ask' })
    const acc = await navigator.requestMIDIAccess()
    const bind = () => {
      const names: string[] = []
      acc.inputs.forEach(p => {
        names.push(p.name ?? 'MIDI keyboard')
        p.onmidimessage = e => {
          const [st, n, v] = e.data!, cmd = st & 0xf0
          if (cmd === 0x90 && v > 0) press(n, 0.15 + (v / 127) * 0.85)
          else if (cmd === 0x80 || cmd === 0x90) release(n)
          else if (cmd === 0xb0 && n === 64) { if (router) router.pedal(v >= 64); else setPedal(v >= 64) }
        }
      })
      input.set({ midi: names, midiState: 'on' })
    }
    bind(); acc.onstatechange = bind
    if (!quiet) say(input.get().midi.length ? `Connected: ${input.get().midi.join(', ')}` : 'No MIDI keyboard found yet. Plug one in and it will connect by itself.')
  } catch { input.set({ midiState: 'off' }); if (!quiet) say('MIDI access was blocked. Allow it in the browser’s site settings.') }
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
