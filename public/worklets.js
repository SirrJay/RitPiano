// Stretch: plays a song with independent tempo and pitch (WSOLA). Tap: streams captured audio to the page.
class Stretch extends AudioWorkletProcessor {
  constructor(o) {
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
    if (o?.processorOptions) this.port.onmessage({ data: o.processorOptions }) // ready at once, for offline rendering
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

// ── Studio processors ──
class Crusher extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'bits', defaultValue: 8 }, { name: 'down', defaultValue: 4 }, { name: 'mix', defaultValue: 1 }] }
  constructor() { super(); this.h = [0, 0]; this.n = 0 }
  process([i], [o], p) {
    const q = 2 ** (p.bits[0] - 1), d = Math.max(1, p.down[0]), m = p.mix[0], N = o[0].length
    for (let k = 0; k < N; k++) {
      this.n++
      const take = this.n >= d
      if (take) this.n -= d
      for (let c = 0; c < o.length; c++) { const x = (i[c] || i[0] || [])[k] || 0; if (take) this.h[c] = Math.round(x * q) / q; o[c][k] = x * (1 - m) + this.h[c] * m }
    }
    return true
  }
}
registerProcessor('crusher', Crusher)

class Gate extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'thr', defaultValue: -45 }, { name: 'rel', defaultValue: 0.15 }] }
  constructor() { super(); this.e = 0; this.g = 0 }
  process([i], [o], p) {
    const thr = 10 ** (p.thr[0] / 20), up = 1 - Math.exp(-1 / (sampleRate * 0.002)), dn = 1 - Math.exp(-1 / (sampleRate * p.rel[0])), N = o[0].length
    for (let k = 0; k < N; k++) {
      const a = Math.abs((i[0] || [])[k] || 0)
      this.e = a > this.e ? a : this.e * 0.9995
      const t = this.e > thr ? 1 : 0
      this.g += (t - this.g) * (t ? up : dn)
      for (let c = 0; c < o.length; c++) o[c][k] = ((i[c] || i[0] || [])[k] || 0) * this.g
    }
    return true
  }
}
registerProcessor('gate', Gate)

// Pitch correction: finds the sung pitch, then shifts it to the nearest note of the chosen scale.
class Tune extends AudioWorkletProcessor {
  // `mask` has one bit per allowed pitch class. Parameters, unlike messages, also arrive in time when exporting.
  static get parameterDescriptors() { return [{ name: 'amount', defaultValue: 1 }, { name: 'speed', defaultValue: 0.02 }, { name: 'shift', defaultValue: 0 }, { name: 'mask', defaultValue: 2741 }] }
  constructor() {
    super()
    this.L = 8192; this.b = new Float32Array(this.L); this.w = 0; this.ph = 0; this.ratio = 1; this.target = 1; this.per = 0; this.n = 0
    this.D = 4; this.ds = new Float32Array(1024); this.di = 0; this.acc = 0
  }
  find() {
    // Normalised autocorrelation on a quarter-rate copy of the input.
    const N = 512, sr = sampleRate / this.D, x = new Float32Array(1024)
    for (let i = 0; i < 1024; i++) x[i] = this.ds[(this.di + i) & 1023]
    const lo = Math.floor(sr / 900), hi = Math.min(400, Math.floor(sr / 70)), s = 1024 - N - hi
    const d = new Float32Array(hi + 2)
    let e0 = 1e-9, top = 0
    for (let i = 0; i < N; i++) e0 += x[s + hi + i] ** 2
    if (e0 / N < 1e-5) return 0
    for (let l = lo; l <= hi; l++) { let c = 0, e = 1e-9; for (let i = 0; i < N; i++) { const b = x[s + hi + i - l]; c += x[s + hi + i] * b; e += b * b } d[l] = c / Math.sqrt(e0 * e); top = Math.max(top, d[l]) }
    if (top < 0.75) return 0
    for (let l = lo + 1; l < hi; l++) if (d[l] > top * 0.93 && d[l] >= d[l - 1] && d[l] > d[l + 1]) {
      const peak = q => { const a = d[q - 1], b = d[q], c = d[q + 1]; return q + (0.5 * (a - c)) / (a - 2 * b + c || 1) }
      // Measure across more and more periods: the error shrinks with each one.
      let per = peak(l)
      for (let k = 2; k * per + 2 < hi; k++) { let q = Math.round(k * per); if (d[q + 1] > d[q]) q++; else if (d[q - 1] > d[q]) q--; if (d[q] < top * 0.8) break; per = peak(q) / k }
      return sr / per
    }
    return 0
  }
  process([i], [o], p) {
    const x = i[0], N = o[0].length, M = this.L - 1, mask = p.mask[0], amount = p.amount[0], shift = p.shift[0], glide = 1 - Math.exp(-1 / (sampleRate * Math.max(0.001, p.speed[0])))
    for (let k = 0; k < N; k++) {
      const v = x ? x[k] : 0
      this.b[this.w & M] = v
      this.acc += v
      if (++this.n % this.D === 0) { this.ds[this.di] = this.acc / this.D; this.di = (this.di + 1) & 1023; this.acc = 0 }
      if (this.n % 512 === 0) {
        const f = this.find()
        if (f) {
          this.per = sampleRate / f
          const m = 69 + 12 * Math.log2(f / 440)
          let best = m, dist = 99
          for (let q = Math.floor(m) - 3; q <= m + 3; q++) if ((mask >> (((q % 12) + 12) % 12)) & 1 && Math.abs(q - m) < dist) { dist = Math.abs(q - m); best = q }
          this.target = 2 ** (((best - m) * amount + shift) / 12)
        } else this.target = 2 ** (shift / 12)
      }
      this.ratio += (this.target - this.ratio) * glide
      // Two crossfading read heads, spaced by whole voice periods so they stay in phase.
      const W = this.per ? this.per * Math.max(2, Math.round((sampleRate * 0.022) / this.per)) : sampleRate * 0.022
      this.ph += (1 - this.ratio) / W
      this.ph -= Math.floor(this.ph)
      const rd = d => { const p = this.w - 2 - d, a = Math.floor(p), f = p - a; return this.b[a & M] * (1 - f) + this.b[(a + 1) & M] * f }
      const p2 = (this.ph + 0.5) % 1, g = 0.5 - 0.5 * Math.cos(2 * Math.PI * this.ph), y = rd(this.ph * W) * g + rd(p2 * W) * (1 - g)
      for (let c = 0; c < o.length; c++) o[c][k] = y
      this.w++
    }
    return true
  }
}
registerProcessor('tune', Tune)

class Rec extends AudioWorkletProcessor {
  process([i]) { if (i[0]) this.port.postMessage({ t: currentFrame / sampleRate, x: i[0].slice(), y: i[1] && i[1].slice() }); return true }
}
registerProcessor('rec', Rec)
