/** Encode a mix as MP3, a slice at a time so the screen keeps responding. */
export async function mp3(b: AudioBuffer, kbps = 256, gain = 1, onStep: (f: number) => void = () => {}): Promise<Blob> {
  const { Mp3Encoder } = await import('@breezystack/lamejs'), L = b.getChannelData(0), R = b.numberOfChannels > 1 ? b.getChannelData(1) : L, e = new Mp3Encoder(2, b.sampleRate, kbps), out: BlobPart[] = [], W = 1152
  const pcm = (x: Float32Array, a: number) => { const n = Math.min(W, x.length - a), y = new Int16Array(n); for (let i = 0; i < n; i++) y[i] = Math.max(-1, Math.min(1, x[a + i] * gain)) * 32767; return y }
  let beat = performance.now()
  for (let a = 0; a < L.length; a += W) {
    const d = e.encodeBuffer(pcm(L, a), pcm(R, a)); if (d.length) out.push(new Uint8Array(d))
    if (performance.now() - beat > 40) { onStep(a / L.length); await new Promise(r => setTimeout(r)); beat = performance.now() }
  }
  out.push(new Uint8Array(e.flush()))
  return new Blob(out, { type: 'audio/mpeg' })
}
