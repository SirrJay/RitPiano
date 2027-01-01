import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { createStore, settings, stage } from '../state'
import { input, press, release } from '../audio/input'
import { chordName, identifyChord, isBlack, pcHue, pcName, spelling } from '../music/theory'

/** Shared geometry so falling notes line up with the keys. */
export const geom = createStore({ lo: 36, hi: 96, width: 1000 })
export function keyBox(m: number, lo: number, hi: number, width: number): [number, number] {
  let w = 0, before = 0
  for (let i = lo; i <= hi; i++) if (!isBlack(i)) { w++; if (i < m) before++ }
  const u = width / w
  return isBlack(m) ? [before * u - u * 0.3, u * 0.6] : [before * u, u]
}
const white = (m: number, d: -1 | 1) => { while (isBlack(m)) m += d; return Math.max(21, Math.min(108, m)) }

export function Piano({ bar = true }: { bar?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), [w, setW] = useState(1000), [shift, setShift] = useState(0)
  const { marks, range, key: local } = stage.use(s => s), held = input.use(s => s.held), labels = settings.use(s => s.labels), key = settings.use(s => s.key), flats = spelling(local ?? key)
  useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setW(e.contentRect.width)); o.observe(ref.current!); return () => o.disconnect() }, [])
  const [lo, hi] = useMemo(() => {
    const span = w > 1180 ? 87 : w > 760 ? 60 : w > 560 ? 48 : 24
    if (span === 87) return [21, 108]
    let a = (span === 24 ? 60 : span === 48 ? 48 : 36) + shift * 12, b = a + span
    const need = range ?? (marks.size ? [Math.min(...marks.keys()), Math.max(...marks.keys())] : null)
    // Slide first, and only squeeze in more keys if the notes still don't fit.
    if (need) { if (range || need[1] - need[0] > span) { a = Math.min(need[0], need[1] - Math.min(span, 17)); b = Math.max(need[1], a + Math.min(span, 17)) } else { while (need[0] < a) { a -= 12; b -= 12 } while (need[1] > b) { a += 12; b += 12 } if (need[0] < a) a = need[0] } }
    return [white(Math.max(21, a), -1), white(Math.min(108, b), 1)]
  }, [w, shift, range, marks])
  useEffect(() => geom.set({ lo, hi, width: w }), [lo, hi, w])

  // One set of pointer handlers for every key: supports chords by touch and sliding across keys.
  const fingers = useRef(new Map<number, number>())
  const hit = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top
    if (y < 0 || y > r.height) return null
    const inside = (m: number) => { const [a, b] = keyBox(m, lo, hi, r.width); return x >= a && x < a + b }
    for (let m = lo; m <= hi; m++) if (isBlack(m) && y < r.height * 0.62 && inside(m)) return { m, v: 0.4 + (y / (r.height * 0.62)) * 0.5 }
    for (let m = lo; m <= hi; m++) if (!isBlack(m) && inside(m)) return { m, v: 0.4 + (y / r.height) * 0.5 }
    return null
  }
  const lift = (e: React.PointerEvent) => { const m = fingers.current.get(e.pointerId); fingers.current.delete(e.pointerId); if (m !== undefined && ![...fingers.current.values()].includes(m)) release(m) }
  const keys = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i), unit = w / keys.filter(k => !isBlack(k)).length
  const names = identifyChord([...held])
  return <div className="dock">
    {bar && <div className="dockbar">
      <span className="now" aria-live="polite">{names[0] ? chordName(names[0], flats) : held.size === 1 ? pcName([...held][0], flats) : <span className="mute small" style={{ fontFamily: 'var(--body)', fontWeight: 400 }}>{w > 560 ? 'Play here, with a MIDI keyboard, or with computer keys A to ;' : 'Play any chord to see its name'}</span>}</span>
      {names[1] && <span className="small mute wide">also {chordName(names[1], flats)}</span>}
      {hi - lo < 87 && !range && <span className="row tight push"><button className="btn bare icon sm" aria-label="Lower octave" onClick={() => setShift(s => Math.max(-3, s - 1))}><ChevronLeft size={18} /></button><button className="btn bare icon sm" aria-label="Higher octave" onClick={() => setShift(s => Math.min(3, s + 1))}><ChevronRight size={18} /></button></span>}
    </div>}
    <div className="felt" />
    <div className="keys" ref={ref} role="application" aria-label={`Piano, ${pcName(lo)} to ${pcName(hi)}`}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); const h = hit(e); if (h) { fingers.current.set(e.pointerId, h.m); press(h.m, h.v) } }}
      onPointerMove={e => { if (!fingers.current.has(e.pointerId)) return; const h = hit(e), old = fingers.current.get(e.pointerId); if (h && h.m !== old) { lift(e); fingers.current.set(e.pointerId, h.m); press(h.m, h.v) } }}
      onPointerUp={lift} onPointerCancel={lift} onContextMenu={e => e.preventDefault()}>
      {keys.map(m => {
        const [x, kw] = keyBox(m, lo, hi, w), mk = marks.get(m), b = isBlack(m), on = held.has(m)
        const label = mk?.label ?? (mk ? pcName(m, flats) : labels === 'all' && !b ? pcName(m) : labels !== 'none' && m % 12 === 0 && unit > 15 ? 'C' + (m / 12 - 1) : '')
        return <div key={m} className={`k ${b ? 'b' : 'w'} ${mk?.tone ?? ''} ${on ? (mk?.tone === 'bad' ? 'bad' : 'held') : ''}`} style={{ left: x, width: kw, '--h': pcHue(m) } as React.CSSProperties}>{unit > 15 && label}{mk?.finger && unit > 18 ? <em>{mk.finger}</em> : null}</div>
      })}
    </div>
  </div>
}
