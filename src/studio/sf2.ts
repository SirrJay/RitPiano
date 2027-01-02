// SoundFont 2 reader: turns any .sf2 file into instruments the app can play, live or in an export.
import { shelf } from '../services/store'

export interface Zone { lo: number; hi: number; vlo: number; vhi: number; sample: number; root: number; tune: number; scale: number; loop: boolean; s: number; e: number; ls: number; le: number; rate: number; att: number; pan: number; a: number; h: number; d: number; sus: number; r: number; fc: number; excl: number }
export interface Preset { name: string; bank: number; prog: number }
export interface Font { presets: Preset[]; zones(bank: number, prog: number): Zone[]; pcm(z: Zone): Float32Array<ArrayBuffer> }

const tc = (v: number | undefined, d: number) => Math.min(20, 2 ** ((v ?? d) / 1200))
export function readFont(buf: ArrayBuffer): Font {
  const d = new DataView(buf), id = (o: number) => String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3))
  if (buf.byteLength < 12 || id(0) !== 'RIFF' || id(8) !== 'sfbk') throw new Error('This isn’t a SoundFont (.sf2) file.')
  const C: Record<string, [number, number]> = {}
  for (let o = 12; o + 8 <= buf.byteLength;) { const n = d.getUint32(o + 4, true); if (id(o) === 'LIST') for (let p = o + 12; p + 8 <= o + 8 + n && p + 8 <= buf.byteLength;) { const m = d.getUint32(p + 4, true); C[id(p)] = [p + 8, m]; p += 8 + m + (m & 1) } o += 8 + n + (n & 1) }
  for (const k of ['smpl', 'phdr', 'pbag', 'pgen', 'inst', 'ibag', 'igen', 'shdr']) if (!C[k]) throw new Error('This SoundFont is damaged or uses a format that isn’t supported.')
  const u16 = (o: number) => d.getUint16(o, true), i16 = (o: number) => d.getInt16(o, true), u32 = (o: number) => d.getUint32(o, true), str = (o: number, n: number) => { let s = ''; for (let i = 0; i < n && d.getUint8(o + i); i++) s += String.fromCharCode(d.getUint8(o + i)); return s.trim() }
  const P: (Preset & { bag: number })[] = []
  for (let o = C.phdr[0]; o + 38 <= C.phdr[0] + C.phdr[1]; o += 38) P.push({ name: str(o, 20), prog: u16(o + 20), bank: u16(o + 22), bag: u16(o + 24) })
  const samples = Math.floor(C.shdr[1] / 46) - 1
  if (samples > 0 && u16(C.shdr[0] + 44) & 0x10) throw new Error('This is a compressed SoundFont (.sf3). Convert it to .sf2 first.')
  const gens = (bag: [number, number], gen: [number, number], i: number) => { const a = u16(bag[0] + i * 4), b = u16(bag[0] + i * 4 + 4), g = new Map<number, number>(); for (let k = a; k < b; k++) { const o = gen[0] + k * 4, op = u16(o); g.set(op, op === 43 || op === 44 || op === 41 || op === 53 ? u16(o + 2) : i16(o + 2)) } return g }
  const merge = (a: Map<number, number>, b: Map<number, number>) => new Map([...a, ...b]), ADD = [8, 17, 33, 34, 35, 36, 37, 38, 48, 51, 52]
  const list = P.slice(0, -1)
  return {
    presets: list.map(({ name, bank, prog }) => ({ name, bank, prog })).sort((a, b) => a.bank - b.bank || a.prog - b.prog),
    zones(bank, prog) {
      const pi = P.findIndex((p, i) => i < P.length - 1 && p.bank === bank && p.prog === prog), out: Zone[] = []
      if (pi < 0) return out
      let pg = new Map<number, number>()
      for (let b = P[pi].bag; b < P[pi + 1].bag; b++) {
        const g = gens(C.pbag, C.pgen, b)
        if (!g.has(41)) { if (b === P[pi].bag) pg = g; continue }
        const pz = merge(pg, g), ii = pz.get(41)!, io = C.inst[0] + ii * 22
        let ig = new Map<number, number>()
        for (let k = u16(io + 20); k < u16(io + 42); k++) {
          const q = gens(C.ibag, C.igen, k)
          if (!q.has(53)) { if (k === u16(io + 20)) ig = q; continue }
          const z = merge(ig, q); ADD.forEach(a => pz.has(a) && z.set(a, (z.get(a) ?? (a === 8 ? 13500 : a >= 33 && a !== 37 && a <= 38 ? -12000 : 0)) + pz.get(a)!))
          const si = z.get(53)!, so = C.shdr[0] + si * 46, kr = z.get(43) ?? 0x7f00, pk = pz.get(43) ?? 0x7f00, vr = z.get(44) ?? 0x7f00, pv = pz.get(44) ?? 0x7f00, lo = Math.max(kr & 255, pk & 255), hi = Math.min(kr >> 8, pk >> 8), vlo = Math.max(vr & 255, pv & 255), vhi = Math.min(vr >> 8, pv >> 8)
          if (lo > hi || vlo > vhi || si >= samples || u16(so + 44) & 0x8000) continue
          const off = (x: number, c: number) => (z.get(x) ?? 0) + 32768 * (z.get(c) ?? 0), s = u32(so + 20) + off(0, 4), pitch = d.getUint8(so + 40)
          out.push({ lo, hi, vlo, vhi, sample: si, root: (z.get(58) ?? -1) >= 0 ? z.get(58)! : pitch > 127 ? 60 : pitch, tune: (z.get(51) ?? 0) * 100 + (z.get(52) ?? 0) + d.getInt8(so + 41), scale: z.get(56) ?? 100, loop: ((z.get(54) ?? 0) & 1) === 1, s, e: u32(so + 24) + off(1, 12), ls: u32(so + 28) + off(2, 45) - s, le: u32(so + 32) + off(3, 50) - s, rate: u32(so + 36),
            att: 10 ** (-(z.get(48) ?? 0) * 0.4 / 200), pan: Math.max(-1, Math.min(1, (z.get(17) ?? 0) / 500)), a: tc(z.get(34), -12000), h: tc(z.get(35), -12000), d: tc(z.get(36), -12000), sus: 10 ** (-Math.max(0, Math.min(1440, z.get(37) ?? 0)) / 200), r: tc(z.get(38), -12000), fc: Math.min(20000, 8.176 * 2 ** ((z.get(8) ?? 13500) / 1200)), excl: z.get(57) ?? 0 })
        }
      }
      return out
    },
    pcm(z) { const a = C.smpl[0] + z.s * 2, n = Math.max(1, Math.min(z.e - z.s, Math.floor((C.smpl[1] - z.s * 2) / 2))), y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = i16(a + i * 2) / 32768; return y },
  }
}

// ── Library: fonts the user has added ──
export interface FontFile { id: string; name: string; presets: Preset[]; blob: Blob; size: number }
export const fontShelf = shelf<FontFile>('fonts')
const open = new Map<string, Promise<Font>>()
export const openFont = (id: string) => { let f = open.get(id); if (!f) { f = fontShelf.get(id).then(async x => { if (!x) throw new Error('This SoundFont is no longer on this device.'); return readFont(await x.blob.arrayBuffer()) }); f.catch(() => open.delete(id)); open.set(id, f) } return f }
export const closeFont = (id: string) => { open.delete(id) }
