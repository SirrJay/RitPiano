import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { toast } from '../state'
import { CHORD_BY_ID, SCALE_BY_ID, keyName, mod12, pcHue, pcName, signature, spelling, type Chord, type Key, isBlack, voice } from '../music/theory'

/** Spread onto an element to tint it with a pitch class's colour. */
export const hue = (pc: number, style: CSSProperties = {}) => ({ 'data-h': '', style: { '--h': pcHue(pc), ...style } as CSSProperties })

export function Seg<T extends string | number>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, ReactNode][]; label: string }) {
  const box = useRef<HTMLDivElement>(null)
  // Keep the chosen tab in sight on narrow screens, without moving the page.
  useEffect(() => { const b = box.current!, x = b.querySelector<HTMLElement>('[aria-pressed=true]'); if (x && b.scrollWidth > b.clientWidth) b.scrollLeft = x.offsetLeft - b.offsetLeft - (b.clientWidth - x.offsetWidth) / 2 }, [value])
  return <div className="seg" ref={box} role="group" aria-label={label}>{options.map(([v, t]) => <button key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{t}</button>)}</div>
}
export function Slide({ label, value, min, max, step = 1, onChange, show = String }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; show?: (v: number) => string }) {
  return <label className="slide">{label}<input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(+e.target.value)} /><output>{show(value)}</output></label>
}
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    ref.current?.focus()
    const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', f)
    return () => { removeEventListener('keydown', f); before?.focus?.() }
  }, [])
  return <div className="pop" onPointerDown={e => e.target === e.currentTarget && onClose()}>
    <div className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
      <div className="row"><h2>{title}</h2><button className="btn bare icon sm push" aria-label="Close" onClick={onClose}><X size={18} /></button></div>{children}
    </div>
  </div>
}

/** Circle of fifths. Outer ring major, inner ring relative minor. */
export function Circle({ value, onPick, lit }: { value: Key; onPick: (k: Key) => void; lit?: (k: Key) => number }) {
  const arc = (i: number, r0: number, r1: number) => {
    const a0 = ((i * 30 - 105) * Math.PI) / 180, a1 = a0 + Math.PI / 6, p = (r: number, a: number) => `${200 + r * Math.cos(a)} ${200 + r * Math.sin(a)}`
    return `M${p(r1, a0)}A${r1} ${r1} 0 0 1 ${p(r1, a1)}L${p(r0, a1)}A${r0} ${r0} 0 0 0 ${p(r0, a0)}Z`
  }
  return <svg className="circle" viewBox="0 0 400 400" role="group" aria-label="Circle of fifths">
    {Array.from({ length: 12 }, (_, i) => mod12(i * 7)).flatMap((t, i) => ([{ tonic: t, mode: 'major' }, { tonic: mod12(t + 9), mode: 'minor' }] as Key[]).map(k => {
      const maj = k.mode === 'major', on = k.tonic === value.tonic && k.mode === value.mode, r = maj ? 165 : 106, a = ((i * 30 - 90) * Math.PI) / 180, op = on ? 1 : lit ? 0.12 + lit(k) * 0.75 : 0.3
      return <g key={k.mode + t} {...hue(k.tonic)} role="button" tabIndex={0} aria-label={keyName(k)} aria-pressed={on} onClick={() => onPick(k)} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPick(k))}>
        <path d={arc(i, maj ? 134 : 78, maj ? 196 : 132)} fill="var(--tone)" fillOpacity={op} />
        <text x={200 + r * Math.cos(a)} y={200 + r * Math.sin(a)} fontSize={maj ? 24 : 17} fill={op > 0.7 ? 'var(--on)' : 'var(--ink)'}>{pcName(k.tonic, spelling(k))}{maj ? '' : 'm'}</text>
      </g>
    }))}
    <text x="200" y="190" fontSize="25" fill="var(--ink)">{pcName(value.tonic, spelling(value))}</text><text x="200" y="216" fontSize="15" fill="var(--mute)">{value.mode}</text>
  </svg>
}
export const sigText = (k: Key) => { const s = signature(k), n = Math.abs(s); return n ? `${n} ${s < 0 ? 'flat' : 'sharp'}${n > 1 ? 's' : ''}` : 'no sharps or flats' }
export function KeyPicker({ value, onChange, label = 'Key' }: { value: Key; onChange: (k: Key) => void; label?: string }) {
  const [open, set] = useState(false)
  return <>
    <button className="btn keybtn" {...hue(value.tonic)} onClick={() => set(true)} aria-label={`${label}: ${keyName(value)}. Change`}><i />{keyName(value)}</button>
    {open && <Sheet title={label} onClose={() => set(false)}><Circle value={value} onPick={k => { onChange(k); set(false) }} /><p className="small mute">Outer ring: major keys. Inner ring: the minor key with the same notes.</p></Sheet>}
  </>
}

/** Small keyboard picture of a set of notes. */
export function Diagram({ notes, root }: { notes: number[]; root: number }) {
  const lo0 = Math.min(...notes), lo = lo0 - ({ 0: 0, 2: 2, 4: 4, 5: 0, 7: 2, 9: 4, 11: 6, 1: 1, 3: 3, 6: 1, 8: 3, 10: 5 }[mod12(lo0)] ?? 0), whites: number[] = []
  for (let m = lo; whites.length < 10 || m <= Math.max(...notes) + 1; m++) if (!isBlack(m)) whites.push(m)
  const x = (m: number) => whites.filter(w => w < m).length * 14, on = new Set(notes)
  return <svg viewBox={`0 0 ${whites.length * 14} 60`} width="100%" aria-hidden="true" {...hue(root)}>
    {whites.map(m => <rect key={m} x={x(m) + 0.5} y="0" width="13" height="59" rx="2" fill={on.has(m) ? 'oklch(.74 .15 var(--h))' : 'var(--ivory)'} stroke="#0c0d1066" strokeWidth=".6" />)}
    {whites.flatMap(w => (isBlack(w + 1) && w < whites[whites.length - 1] ? [w + 1] : [])).map(m => <rect key={m} x={x(m) - 4.3} y="0" width="8.6" height="36" rx="1.5" fill={on.has(m) ? 'oklch(.62 .17 var(--h))' : '#17191e'} stroke="#0c0d10" strokeWidth=".8" />)}
  </svg>
}
export const ChordPic = ({ c }: { c: Chord }) => <Diagram notes={voice(c, 'close', 60)} root={c.root} />
export const chordAbout = (c: Chord) => CHORD_BY_ID[c.type].name

export function Toast() {
  const t = toast.use(s => s), [show, set] = useState(false)
  useEffect(() => { if (!t.id) return; set(true); const h = setTimeout(() => set(false), 4200); return () => clearTimeout(h) }, [t])
  return <div role="status">{show && <div className="toast" key={t.id}>{t.msg}</div>}</div>
}

// ── Staff ──
const LETTERS = [0, 2, 4, 5, 7, 9, 11]
/** Diatonic position (C4 = 0) and accidental, spelled the way the key spells it. */
export function spell(midi: number, k: Key): { pos: number; acc: string } {
  const scale = SCALE_BY_ID[k.mode].intervals.map(i => mod12(k.tonic + i)), first = 'CDEFGAB'.indexOf(pcName(k.tonic, spelling(k))[0]), i = scale.indexOf(mod12(midi))
  const at = (l: number) => { let d = mod12(midi) - LETTERS[l]; if (d > 6) d -= 12; if (d < -6) d += 12; return { pos: l + 7 * (Math.round((midi - d - LETTERS[l]) / 12) - 5), d } }
  if (i >= 0) return { pos: at((first + i) % 7).pos, acc: '' }
  const l = 'CDEFGAB'.indexOf(pcName(midi, spelling(k))[0]), r = at(l)
  return { pos: r.pos, acc: r.d > 0 ? '♯' : r.d < 0 ? '♭' : '♮' }
}
export function Staff({ notes, k, cur, clef }: { notes: number[]; k: Key; cur: number; clef: 'treble' | 'bass' }) {
  const mid = clef === 'treble' ? 6 : -6, y = (p: number) => 70 - (p - mid) * 6, s = signature(k), off = clef === 'treble' ? 0 : -14
  const sig = (s > 0 ? [10, 7, 11, 8, 5, 9, 6] : [6, 9, 5, 8, 4, 7, 3]).slice(0, Math.abs(s)), x0 = 70 + sig.length * 11
  return <svg className="staff" viewBox="0 0 480 140" role="img" aria-label="Notes on a staff">
    {[-4, -2, 0, 2, 4].map(l => <line key={l} x1="6" x2="474" y1={70 + l * 6} y2={70 + l * 6} stroke="currentColor" strokeWidth="1" opacity=".55" />)}
    <text x="12" y={clef === 'treble' ? 82 : 58} fontSize="48" fill="currentColor" style={{ dominantBaseline: 'auto' }}>{clef === 'treble' ? '𝄞' : '𝄢'}</text>
    {sig.map((p, i) => <text key={i} x={54 + i * 11} y={y(p + off) + 6} fontSize="20" fill="currentColor" style={{ fontFamily: 'var(--body)' }}>{s > 0 ? '♯' : '♭'}</text>)}
    {notes.map((n, i) => {
      const { pos, acc } = spell(n, k), cx = x0 + 24 + i * ((440 - x0) / notes.length), yy = y(pos), up = pos < mid, lines: number[] = []
      for (let p = mid + 6; p <= pos; p += 2) lines.push(p)
      for (let p = mid - 6; p >= pos; p -= 2) lines.push(p)
      return <g key={i} fill={i < cur ? 'var(--tone)' : 'currentColor'} stroke={i < cur ? 'var(--tone)' : 'currentColor'} opacity={i > cur ? 0.6 : 1}>
        {i === cur && <rect x={cx - 15} y="8" width="30" height="124" rx="8" fill="var(--tone)" opacity=".18" stroke="none" />}
        {lines.map(p => <line key={p} x1={cx - 12} x2={cx + 12} y1={y(p)} y2={y(p)} strokeWidth="1" />)}
        <ellipse cx={cx} cy={yy} rx="7" ry="5" transform={`rotate(-20 ${cx} ${yy})`} stroke="none" /><line x1={up ? cx + 6.5 : cx - 6.5} x2={up ? cx + 6.5 : cx - 6.5} y1={yy} y2={yy + (up ? -34 : 34)} strokeWidth="1.5" />
        {acc && <text x={cx - 20} y={yy + 6} fontSize="18" stroke="none" style={{ fontFamily: 'var(--body)' }}>{acc}</text>}
      </g>
    })}
  </svg>
}
