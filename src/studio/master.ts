// Finishing a mix: measured loudness (ITU-R BS.1770) and a look-ahead limiter, so songs come out as loud as released music without clipping.
type Ch = Float32Array<ArrayBuffer>
function biquad(x: Float32Array, [b0, b1, b2, a1, a2]: number[]) { const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v } return y }
function weights(sr: number) {
  let K = Math.tan((Math.PI * 1681.974450955533) / sr), Q = 0.7071752369554196; const Vh = 10 ** (3.999843853973347 / 20), Vb = Vh ** 0.4996667741545416, a = 1 + K / Q + K * K
  const shelf = [(Vh + (Vb * K) / Q + K * K) / a, (2 * (K * K - Vh)) / a, (Vh - (Vb * K) / Q + K * K) / a, (2 * (K * K - 1)) / a, (1 - K / Q + K * K) / a]
  K = Math.tan((Math.PI * 38.13547087602444) / sr); Q = 0.5003270373238773; const d = 1 + K / Q + K * K
  return [shelf, [1, -2, 1, (2 * (K * K - 1)) / d, (1 - K / Q + K * K) / d]]
}
/** Integrated loudness in LUFS. */
export function lufs(ch: Float32Array[], sr: number): number {
  const [s, h] = weights(sr), y = ch.map(c => biquad(biquad(c, s), h)), W = Math.round(sr * 0.4), H = Math.round(sr * 0.1), L: number[] = []
  for (let a = 0; a + W <= y[0].length || (!a && y[0].length); a += H) { let e = 0; for (const c of y) { let q = 0; for (let i = a; i < Math.min(a + W, c.length); i++) q += c[i] * c[i]; e += q / W } L.push(e * (ch.length === 1 ? 2 : 1)) }
  const db = (e: number) => -0.691 + 10 * Math.log10(e + 1e-12), mean = (x: number[]) => x.reduce((p, q) => p + q, 0) / Math.max(1, x.length), loud = L.filter(e => db(e) > -70)
  if (!loud.length) return -70
  const gate = db(mean(loud)) - 10
  return db(mean(loud.filter(e => db(e) > gate)))
}
/** Raise by `gain` and hold every peak under `top`, turning down just before each one. */
export function limit(ch: Float32Array[], sr: number, gain: number, top = 0.89): Ch[] {
  const n = ch[0].length, W = Math.max(8, Math.round(sr * 0.004)), need = new Float32Array(n), q = new Int32Array(n), rel = 1 - Math.exp(-1 / (sr * 0.09)), g = new Float32Array(n)
  for (let i = 0; i < n; i++) { let m = 0; for (const c of ch) m = Math.max(m, Math.abs(c[i] * gain)); need[i] = m > top ? top / m : 1 }
  let a = 0, b = 0, env = 1, sum = W
  const ring = new Float32Array(W).fill(1)
  for (let i = 0; i < n + W; i++) { // the lowest gain needed in the next W samples, eased in over that time
    if (i < n) { while (b > a && need[q[b - 1]] >= need[i]) b--; q[b++] = i }
    const at = i - W + 1; while (b > a && q[a] < at) a++
    const low = b > a ? need[q[a]] : 1; env = low < env ? low : env + (low - env) * rel
    const k = i % W; sum += env - ring[k]; ring[k] = env
    if (at >= 0 && at < n) g[at] = Math.min(need[at], sum / W)
  }
  return ch.map(c => { const y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = c[i] * gain * g[i]; return y })
}
export type Loud = 'none' | 'peak' | 'stream' | 'loud'
export const TARGET: Record<'stream' | 'loud', number> = { stream: -14, loud: -9 }
/** Returns the finished audio and how loud it ended up. */
export function finish(b: AudioBuffer, how: Loud): { b: AudioBuffer; lufs: number } {
  let ch: Float32Array[] = Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i))
  const sr = b.sampleRate
  if (how === 'peak') { let m = 0; for (const c of ch) for (const v of c) m = Math.max(m, Math.abs(v)); if (m) ch = ch.map(c => c.map(v => (v * 0.97) / m)) }
  else if (how !== 'none') { const was = lufs(ch, sr), src = ch; if (was > -69) { let g = TARGET[how] - was; ch = limit(src, sr, 10 ** (g / 20)); const now = lufs(ch, sr); g = Math.min(g + TARGET[how] - now, g + 4); ch = limit(src, sr, 10 ** (g / 20)) } }
  const o = new AudioBuffer({ length: b.length, numberOfChannels: ch.length, sampleRate: sr }); ch.forEach((c, i) => o.copyToChannel(c as Ch, i))
  return { b: o, lufs: lufs(ch, sr) }
}
/** A new length and pitch for a stretch of a recording. `rate` above 1 is faster. */
export async function stretch(b: AudioBuffer, off: number, sec: number, rate: number, semi: number): Promise<AudioBuffer> {
  const sr = b.sampleRate, s = Math.floor(off * sr), e = Math.min(b.length, Math.ceil((off + sec) * sr)), x = Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, i) => b.getChannelData(i).slice(s, e)), c = new OfflineAudioContext(2, Math.max(1, Math.ceil((e - s) / rate)), sr)
  await c.audioWorklet.addModule(import.meta.env.BASE_URL + 'worklets.js')
  new AudioWorkletNode(c, 'stretch', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { load: x, tempo: rate, pitch: 2 ** (semi / 12), play: true } }).connect(c.destination)
  return c.startRendering()
}
