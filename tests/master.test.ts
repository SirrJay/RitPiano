import { expect, it } from 'vitest'
import { limit, lufs } from '../src/studio/master'
const sr = 48000, sine = (amp: number, f = 997, s = 3) => Float32Array.from({ length: sr * s }, (_, i) => amp * Math.sin((2 * Math.PI * f * i) / sr))
it('measures loudness like the standard: a full-scale 997 Hz tone in one channel of two is -3.01 LUFS', () => {
  const x = sine(1); expect(lufs([x, new Float32Array(x.length)], sr)).toBeCloseTo(-3.01, 1); expect(lufs([x, x], sr)).toBeCloseTo(0, 1); expect(lufs([sine(0.1), sine(0.1)], sr)).toBeCloseTo(-20, 1); expect(lufs([new Float32Array(sr), new Float32Array(sr)], sr)).toBe(-70)
})
it('ignores silence between phrases', () => { const x = new Float32Array(sr * 9); x.set(sine(0.25), 0); expect(Math.abs(lufs([x, x], sr) - lufs([sine(0.25), sine(0.25)], sr))).toBeLessThan(0.6) })
it('limits without ever passing the ceiling or touching quiet sound', () => {
  const x = sine(0.05); for (let i = 40000; i < 42000; i++) x[i] = Math.sin(i) * 0.9; x[90000] = 1
  const [y] = limit([x], sr, 3); let m = 0; for (const v of y) m = Math.max(m, Math.abs(v)); expect(m).toBeLessThanOrEqual(0.8901); expect(y[1000]).toBeCloseTo(x[1000] * 3, 5); expect(y[130000]).toBeCloseTo(x[130000] * 3, 2)
})
