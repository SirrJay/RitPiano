// Stretch: plays a song with independent tempo and pitch (WSOLA). Tap: streams captured audio to the page.
class Stretch extends AudioWorkletProcessor {
  constructor() {
    super()
    this.ch = null; this.pos = 0; this.last = 0; this.playing = false; this.tempo = 1; this.pitch = 1
    this.loop = null; this.H = 1536; this.buf = [new Float32Array(1536), new Float32Array(1536)]; this.r = 1536; this.tick = 0
    this.port.onmessage = ({ data: m }) => {
      if (m.load) { this.ch = m.load; this.pos = this.last = 0; this.r = this.H }
      if (m.seek !== undefined) { this.pos = this.last = Math.max(0, m.seek * sampleRate); this.r = this.H }
      if (m.play !== undefined) this.playing = m.play
      if (m.tempo) this.tempo = m.tempo
      if (m.pitch) this.pitch = m.pitch
      if (m.loop !== undefined) this.loop = m.loop
      if (m.close) this.ch = null
    }
  }
  read(x, p) { const i = Math.floor(p), f = p - i; return i < 0 || i + 1 >= x.length ? 0 : x[i] + (x[i + 1] - x[i]) * f }
  grain() {
    const { H, ch, pitch: p } = this, x = ch[0]
    if (this.loop && this.pos >= this.loop[1] * sampleRate) { this.pos = this.loop[0] * sampleRate; this.port.postMessage({ looped: true }) }
    const nat = this.last
    let start = this.pos
    if (Math.abs(nat - this.pos) < 2) start = nat
    else {
      // Slide the new grain until its waveform lines up with what would have come next.
      const S = 720
      let best = -Infinity, bd = 0
      const score = (d, st) => {
        let c = 0, e = 1e-9
        for (let i = 0; i < H; i += st) { const a = x[(nat + i * p) | 0] || 0, b = x[(this.pos + d + i * p) | 0] || 0; c += a * b; e += b * b }
        return c / Math.sqrt(e)
      }
      for (let d = -S; d <= S; d += 6) { const s = score(d, 8); if (s > best) { best = s; bd = d } }
      const c = bd
      for (let d = c - 5; d <= c + 5; d++) { const s = score(d, 4); if (s > best) { best = s; bd = d } }
      start = this.pos + bd
    }
    for (let k = 0; k < 2; k++) {
      const s = ch[k] || ch[0], o = this.buf[k]
      if (start === nat) for (let i = 0; i < H; i++) o[i] = this.read(s, start + i * p)
      else for (let i = 0; i < H; i++) { const w = 0.5 - 0.5 * Math.cos((Math.PI * i) / H); o[i] = this.read(s, nat + i * p) * (1 - w) + this.read(s, start + i * p) * w }
    }
    this.last = start + H * p
    this.pos += H * this.tempo
    this.r = 0
  }
  process(_, [out]) {
    if (!this.ch || !this.playing) return true
    const n = out[0].length
    for (let i = 0; i < n; i++) {
      if (this.r >= this.H) this.grain()
      out[0][i] = this.buf[0][this.r]
      if (out[1]) out[1][i] = this.buf[1][this.r]
      this.r++
    }
    if (++this.tick % 6 === 0) this.port.postMessage({ t: (this.pos - (this.H - this.r) * this.tempo) / sampleRate })
    if (this.pos >= this.ch[0].length) { this.playing = false; this.port.postMessage({ ended: true }) }
    return true
  }
}
registerProcessor('stretch', Stretch)

class Tap extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(1024); this.i = 0 }
  process([inp]) {
    const a = inp[0], b = inp[1]
    if (!a) return true
    for (let i = 0; i < a.length; i++) {
      this.b[this.i++] = b ? (a[i] + b[i]) / 2 : a[i]
      if (this.i === 1024) { this.port.postMessage(this.b); this.i = 0 }
    }
    return true
  }
}
registerProcessor('tap', Tap)
