// Shared studio pieces: frame loop, clip pictures, labels.
import { memo, useEffect, useMemo, useRef } from 'react'
import { createStore } from '../../state'
import { takeOf, type Clip, type Line, type Project } from '../model'

export type Tab = 'edit' | 'sound' | 'fx' | 'mix'
export const ui = createStore<{ ppb: number; snap: number; tab: Tab | null; tool: 'draw' | 'select' | 'hand'; grid: number; line: boolean; lane: 'vol' | Line; bus: boolean; group: string }>({ ppb: 26, snap: 1, tab: 'edit', tool: 'draw', grid: 0.25, line: false, lane: 'vol', bus: false, group: '' })
export const SNAPS: [number, string][] = [[0, 'Off'], [0.125, '1/32'], [0.25, '1/16'], [1 / 3, '1/8 triplet'], [0.5, '1/8'], [1, 'Beat'], [4, 'Bar']]
export const snapOf = (v: number, p: Project) => (v === 4 ? p.meter : v)
export const barBeat = (b: number, meter: number) => `${Math.floor(b / meter + 1e-6) + 1}.${Math.floor((b % meter) + 1e-6) + 1}.${Math.floor(((b % 1) * 4) + 1e-6) + 1}`
export const clockOf = (b: number, bpm: number) => { const s = (b * 60) / bpm; return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}` }
/** Runs every animation frame with the newest closure. */
export function useFrame(f: () => void) { const r = useRef(f); r.current = f; useEffect(() => { let id = 0; const g = () => { r.current(); id = requestAnimationFrame(g) }; id = requestAnimationFrame(g); return () => cancelAnimationFrame(id) }, []) }

const peaks = new Map<string, Float32Array>()
/** Loudest point in every 5 ms of a recording. */
export function peaksOf(ref: string) {
  let p = peaks.get(ref)
  const b = takeOf(ref)
  if (!p && b) { const x = b.getChannelData(0), y = b.numberOfChannels > 1 ? b.getChannelData(1) : x, w = b.sampleRate / 200; p = new Float32Array(Math.ceil(b.duration * 200)); for (let i = 0; i < p.length; i++) { let m = 0; for (let k = Math.floor(i * w), e = Math.min(x.length, (i + 1) * w); k < e; k += 2) m = Math.max(m, Math.abs(x[k]), Math.abs(y[k])); p[i] = m } peaks.set(ref, p) }
  return p
}
export function wave(c: Clip, spb: number, n: number) {
  const p = peaksOf(c.audio!.ref), g = 10 ** (c.audio!.gain / 20)
  if (!p) return ''
  const a = c.audio!.off * 200, w = (c.len * spb * 200) / n, top: string[] = [], low: string[] = []
  for (let i = 0; i < n; i++) { let m = 0; for (let k = Math.floor(a + i * w); k < a + (i + 1) * w; k++) m = Math.max(m, p[k] ?? 0); const h = Math.max(0.012, Math.min(1, m * g)) * 0.48; top.push(`${i} ${(0.5 - h).toFixed(3)}`); low.unshift(`${i} ${(0.5 + h).toFixed(3)}`) }
  return 'M' + top.join('L') + 'L' + low.join('L') + 'Z'
}
export const ClipPic = memo(function ClipPic({ c, spb }: { c: Clip; spb: number }) {
  const d = useMemo(() => {
    if (c.audio) return { box: '0 0 300 1', d: wave(c, spb, 300) }
    const n = (c.notes ?? []).filter(x => x.t < c.len); if (!n.length) return { box: '0 0 1 1', d: '' }
    let lo = Math.min(...n.map(x => x.m)), hi = Math.max(...n.map(x => x.m)); const pad = Math.max(0, 11 - (hi - lo)) / 2; lo -= pad; hi += pad
    const h = 1 / (hi - lo + 1); return { box: `0 0 ${c.len} 1`, d: n.map(x => `M${x.t.toFixed(3)} ${((hi - x.m) * h).toFixed(3)}h${Math.max(0.06, Math.min(x.d, c.len - x.t) * 0.94).toFixed(3)}v${(h * 0.82).toFixed(3)}H${x.t.toFixed(3)}z`).join('') }
  }, [c.notes, c.audio, c.len, spb])
  return <svg viewBox={d.box} preserveAspectRatio="none" aria-hidden="true"><path d={d.d} /></svg>
})
