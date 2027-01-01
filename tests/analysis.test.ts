import { expect, it } from 'vitest'
import { analyse, detectPitch, LiveChords, resample, SR } from '../src/analysis/dsp'
import { render } from './synth'

it('follows a live chord', () => {
  const l = new LiveChords(), { x } = render([{ root: 2, type: 'min' }], { bpm: 90, beatsPer: 4, repeats: 1 })
  let r = null
  for (let e = 8192; e < 20000; e += 1024) r = l.push(x.subarray(e - 8192, e))
  expect(r).toMatchObject({ root: 2, type: 'min' })
})
it('hears silence as no chord', () => {
  expect(analyse(new Float32Array(SR * 5)).chords.every(c => c.root < 0)).toBe(true)
  expect(new LiveChords().push(new Float32Array(8192))).toBeNull()
})
it('tracks a sung pitch', () => {
  for (const f of [98, 220, 440, 880]) {
    const x = Float32Array.from({ length: 2048 }, (_, i) => 0.3 * Math.sin((2 * Math.PI * f * i) / 44100) + 0.2 * Math.sin((4 * Math.PI * f * i) / 44100))
    expect(Math.abs(1200 * Math.log2(detectPitch(x, 44100)!.freq / f))).toBeLessThan(10)
  }
})
it('resamples without aliasing', () => {
  const x = Float32Array.from({ length: 44100 }, (_, i) => Math.sin((2 * Math.PI * 9000 * i) / 44100))
  const y = resample(x, 44100, SR)
  expect(Math.max(...y.slice(200, -200).map(Math.abs))).toBeLessThan(0.02)
})
