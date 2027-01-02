// The drum kit seen from above. Every surface is a separate zone, and harder hits are nearer the middle.
import { useEffect, useRef } from 'react'
import { kit, onStrike, strike } from './kit'

type Z = { n: number; x: number; y: number; r: number; t: 'drum' | 'cym' | 'kick' | 'bar'; rim?: number; bell?: number; edge?: number; label: string }
const ZONES: Z[] = [
  { n: 36, x: 500, y: 438, r: 112, t: 'kick', label: 'Kick' }, { n: 38, x: 292, y: 392, r: 88, t: 'drum', rim: 40, label: 'Snare' }, { n: 48, x: 402, y: 205, r: 74, t: 'drum', label: 'High tom' }, { n: 47, x: 585, y: 205, r: 80, t: 'drum', label: 'Mid tom' }, { n: 43, x: 725, y: 392, r: 98, t: 'drum', label: 'Floor tom' }, { n: 41, x: 912, y: 440, r: 84, t: 'drum', label: 'Low floor' },
  { n: 42, x: 112, y: 292, r: 86, t: 'cym', edge: 46, label: 'Hi-hat' }, { n: 49, x: 228, y: 118, r: 100, t: 'cym', label: 'Crash' }, { n: 55, x: 400, y: 68, r: 52, t: 'cym', label: 'Splash' }, { n: 57, x: 640, y: 78, r: 84, t: 'cym', label: 'Crash 2' }, { n: 51, x: 815, y: 192, r: 118, t: 'cym', bell: 53, label: 'Ride' }, { n: 52, x: 940, y: 78, r: 62, t: 'cym', label: 'China' },
  { n: 37, x: 292, y: 522, r: 40, t: 'bar', label: 'Cross-stick' }, { n: 44, x: 112, y: 440, r: 40, t: 'bar', label: 'Hat pedal' }, { n: 39, x: 112, y: 522, r: 40, t: 'bar', label: 'Clap' }, { n: 56, x: 494, y: 296, r: 34, t: 'bar', label: 'Cowbell' }]
/** Flash whatever was struck, by any input. */
export function useFlash(root: React.RefObject<Element | null>) {
  useEffect(() => onStrike((n, v) => root.current?.querySelectorAll(`[data-n="${n}"]`).forEach(e => e.animate([{ filter: `brightness(${1.25 + v * 0.9})`, transform: `scale(${1 + 0.03 * v})` }, { filter: 'none', transform: 'none' }], { duration: 130 + v * 160, easing: 'ease-out' }))), [root])
}
export const force = (e: React.PointerEvent, near: number) => (e.pointerType !== 'mouse' && e.pressure > 0 && e.pressure !== 0.5 && e.pressure !== 1 ? 0.3 + e.pressure * 0.7 : 0.45 + 0.55 * (1 - Math.min(1, near)))
export function KitArt({ onEdit }: { onEdit?: (n: number) => void }) {
  const ref = useRef<SVGSVGElement>(null), pads = kit.use(s => s.pads), name = (n: number) => pads.find(p => p.n === n)?.key.toUpperCase()
  useFlash(ref)
  const hit = (n: number, z: Z) => (e: React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation()
    if (onEdit) { onEdit(n); return }
    const b = ref.current!.getScreenCTM()!, x = (e.clientX - b.e) / b.a, y = (e.clientY - b.f) / b.d
    strike(n, force(e, Math.hypot(x - z.x, y - z.y) / z.r))
  }
  return <svg ref={ref} className={'kitart' + (onEdit ? ' edit' : '')} viewBox="0 0 1010 570" role="group" aria-label="Drum kit">
    <defs>
      <radialGradient id="head" cx=".42" cy=".36"><stop offset="0" stopColor="#fbfaf6" /><stop offset=".75" stopColor="#dedbd2" /><stop offset="1" stopColor="#bdb9ae" /></radialGradient>
      <radialGradient id="brass" cx=".4" cy=".34"><stop offset="0" stopColor="#f6e2a0" /><stop offset=".45" stopColor="#d5ac4f" /><stop offset="1" stopColor="#8d6a25" /></radialGradient>
      <radialGradient id="kickh" cx=".45" cy=".38"><stop offset="0" stopColor="#3b3f4a" /><stop offset="1" stopColor="#15171c" /></radialGradient></defs>
    {ZONES.map(z => { const k = name(z.n), key = k ? <text x={z.x} y={z.y + (z.t === 'bar' ? 30 : z.bell ? 62 : 22)} className="kk">{k}</text> : null
      const P = (n: number) => ({ 'data-n': n, onPointerDown: hit(n, z), style: { transformOrigin: `${z.x}px ${z.y}px` } })
      if (z.t === 'bar') return <g key={z.n} className="zone" {...P(z.n)} role="button" aria-label={z.label}><rect x={z.x - 62} y={z.y - 21} width="124" height="42" rx="12" fill="var(--raised)" stroke="var(--line)" /><text x={z.x} y={z.y + 1} className="kn">{z.label}</text></g>
      if (z.t === 'cym') return <g key={z.n}>
        <g className="zone" {...P(z.edge ?? z.n)} role="button" aria-label={z.edge ? 'Open hi-hat' : z.label}><circle cx={z.x} cy={z.y} r={z.r} fill="url(#brass)" />{[0.9, 0.78, 0.66, 0.54].map(f => <circle key={f} cx={z.x} cy={z.y} r={z.r * f} fill="none" stroke="#6e5118" strokeOpacity=".4" strokeWidth="1" />)}{!z.edge && <circle cx={z.x} cy={z.y} r={z.r * 0.2} fill="#e9cd80" stroke="#7b5b1d" strokeOpacity=".6" />}</g>
        {z.edge && <g className="zone" {...P(z.n)} role="button" aria-label="Closed hi-hat"><circle cx={z.x} cy={z.y} r={z.r * 0.62} fill="#c99d42" stroke="#6e5118" /><circle cx={z.x} cy={z.y} r={z.r * 0.18} fill="#ead088" /></g>}
        {z.bell && <g className="zone" {...P(z.bell)} role="button" aria-label="Ride bell"><circle cx={z.x} cy={z.y} r={z.r * 0.3} fill="#f1db98" stroke="#7b5b1d" /></g>}
        <text x={z.x} y={z.y + (z.bell ? 48 : z.edge ? -2 : 4)} className="kn dark">{z.label}</text>{key && <g className="onbrass">{key}</g>}{z.edge && <text x={z.x} y={z.y + z.r * 0.84} className="kn dark tiny">open {name(z.edge)}</text>}</g>
      return <g key={z.n}>{z.rim ? <g className="zone" {...P(z.rim)} role="button" aria-label="Rimshot"><circle cx={z.x} cy={z.y} r={z.r} fill="#c8ccd4" stroke="#5d6370" strokeWidth="3" /></g> : <circle cx={z.x} cy={z.y} r={z.r} fill={z.t === 'kick' ? 'var(--tone)' : '#c8ccd4'} stroke="#4d525d" strokeWidth="3" />}
        {[0, 1, 2, 3, 4, 5, 6, 7].map(i => <circle key={i} cx={z.x + Math.cos((i * Math.PI) / 4 + 0.39) * z.r * 0.94} cy={z.y + Math.sin((i * Math.PI) / 4 + 0.39) * z.r * 0.94} r="3.4" fill="#4d525d" pointerEvents="none" />)}
        <g className="zone" {...P(z.n)} role="button" aria-label={z.label}><circle cx={z.x} cy={z.y} r={z.r * 0.86} fill={z.t === 'kick' ? 'url(#kickh)' : 'url(#head)'} stroke="#0003" /></g>
        <text x={z.x} y={z.y - 2} className={'kn' + (z.t === 'kick' ? '' : ' dark')}>{z.label}</text><g className={z.t === 'kick' ? '' : 'onbrass'}>{key}</g></g> })}
  </svg>
}
