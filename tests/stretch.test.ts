import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { detectPitch } from '../src/analysis/dsp'

type Proc = { port: { onmessage: (e: { data: object }) => void; postMessage(m: { t?: number }): void }; process(i: unknown, o: Float32Array[][]): boolean }
/** Runs the real worklet source outside the browser. */
function load() {
  const out: Record<string, new () => Proc> = {}
  class Base { port = { onmessage: null, postMessage() {} } }
  new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', readFileSync('public/worklets.js', 'utf8'))(Base, (n: string, c: new () => Proc) => (out[n] = c), 44100)
  return new out.stretch()
}
it.each([[0, 1], [3, 1], [-5, 1], [0, 0.6], [4, 0.75], [6, 1.25]])('moves pitch by %i semitones at %f× speed without affecting the other', (semi, tempo) => {
  const p = load(), x = Float32Array.from({ length: 44100 * 4 }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 220 * i) / 44100) + 0.1 * Math.sin((2 * Math.PI * 660 * i) / 44100))
  let pos = 0
  p.port.postMessage = m => { if (m.t !== undefined) pos = m.t }
  for (const m of [{ load: [x] }, { tempo }, { pitch: 2 ** (semi / 12) }, { play: true }]) p.port.onmessage({ data: m })
  const y = new Float32Array(44100)
  for (let i = 0; i + 128 <= y.length; i += 128) { const o = [new Float32Array(128), new Float32Array(128)]; p.process(null, [o]); y.set(o[0], i) }
  for (const at of [12000, 30000]) expect(Math.abs(1200 * Math.log2(detectPitch(y.subarray(at, at + 2048), 44100)!.freq / (220 * 2 ** (semi / 12))))).toBeLessThan(12)
  expect(pos).toBeCloseTo(tempo, 1)
  for (let i = 9000; i < y.length - 200; i++) expect(Math.abs(y[i] - y[i - 1])).toBeLessThan(0.08) // no clicks
})
