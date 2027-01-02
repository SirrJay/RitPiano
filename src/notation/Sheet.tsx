// Engraved sheet music that follows along. The engraver is large, so it loads the first time it's needed.
import { useEffect, useRef, useState } from 'react'
import type { OpenSheetMusicDisplay as Osmd } from 'opensheetmusicdisplay'
import { Minus, Plus, Printer } from '../ui/icons'

interface Props { xml: string; /** Beats from the start. */ time?: () => number; onSeek?: (beat: number) => void; zoom?: number; tools?: boolean; title?: boolean; follow?: boolean }
export function SheetMusic({ xml, time, onSeek, zoom = 1, tools = true, title = true, follow = true }: Props) {
  const box = useRef<HTMLDivElement>(null), view = useRef<HTMLDivElement>(null), os = useRef<Osmd | null>(null), [err, setErr] = useState(''), [z, setZ] = useState(zoom), [ok, setOk] = useState(0), marks = useRef<{ t: number; x: number; y: number; h: number }[]>([])
  useEffect(() => {
    let dead = false
    setErr('')
    void (async () => {
      try {
        const { OpenSheetMusicDisplay } = await import('opensheetmusicdisplay')
        if (dead || !box.current) return
        os.current ??= new OpenSheetMusicDisplay(box.current, { backend: 'svg', autoResize: false, drawTitle: title, drawSubtitle: false, drawComposer: title, drawPartNames: false, drawMetronomeMarks: title, autoBeam: true, followCursor: false, drawingParameters: 'default', cursorsOptions: [{ type: 0, color: '#e8a33d', alpha: 0.45, follow: false }] })
        const o = os.current; o.Zoom = z * (box.current.clientWidth < 560 ? 0.72 : 1)
        await o.load(xml); if (dead) return
        o.render(); steps()
        setOk(k => k + 1)
      } catch (e) { if (!dead) setErr('This score couldn’t be drawn. ' + ((e as Error).message ?? '')) }
    })()
    return () => { dead = true }
  }, [xml, z])
  /** Where each moment of the music sits on the page. */
  const steps = () => {
    const o = os.current!, c = o.cursor, out: typeof marks.current = []; c.show(); c.reset()
    for (let i = 0; i < 6000 && !c.iterator.EndReached; i++) { const el = c.cursorElement; out.push({ t: c.iterator.currentTimeStamp.RealValue * 4, x: el.offsetLeft, y: el.offsetTop, h: el.offsetHeight || parseFloat(el.style.height) || 100 }); c.next() }
    marks.current = out; c.reset(); if (!time) c.hide()
  }
  useEffect(() => { const w = { v: box.current!.clientWidth }, ob = new ResizeObserver(() => { const n = box.current?.clientWidth ?? 0; if (Math.abs(n - w.v) > 24 && os.current?.Sheet) { w.v = n; os.current.Zoom = z * (n < 560 ? 0.72 : 1); os.current.render(); steps(); setOk(k => k + 1) } }); ob.observe(box.current!); return () => ob.disconnect() }, [z])
  useEffect(() => {
    if (!time || !ok) return
    let id = 0, at = -1, lit: SVGElement[] = []
    const c = os.current!.cursor, m = marks.current
    const f = () => {
      id = requestAnimationFrame(f)
      const t = time(); let i = 0, hi = m.length - 1
      while (i < hi) { const k = (i + hi + 1) >> 1; if (m[k].t <= t + 0.02) i = k; else hi = k - 1 }
      if (i === at || !m.length) return
      if (at < 0 || i < at || i > at + 40) { c.reset(); at = 0 }
      while (at < i) { c.next(); at++ }
      lit.forEach(e => e.classList.remove('lit')); lit = []
      try { for (const g of c.GNotesUnderCursor()) { const e = (g as unknown as { getSVGGElement?(): SVGElement }).getSVGGElement?.(); if (e) { e.classList.add('lit'); lit.push(e) } } } catch { /* rests have no drawing */ }
      const v = view.current!, p = m[i]; if (follow && v.scrollHeight > v.clientHeight + 10 && (p.y < v.scrollTop + 10 || p.y + p.h > v.scrollTop + v.clientHeight - 10)) v.scrollTo({ top: Math.max(0, p.y - 30), behavior: 'smooth' })
    }
    f(); return () => { cancelAnimationFrame(id); lit.forEach(e => e.classList.remove('lit')) }
  }, [ok, time, follow])
  const click = (e: React.MouseEvent) => { if (!onSeek || !marks.current.length) return; const r = box.current!.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, row = marks.current.reduce((a, b) => (Math.abs(b.y + b.h / 2 - y) < Math.abs(a.y + a.h / 2 - y) ? b : a)).y, hit = marks.current.filter(m => Math.abs(m.y - row) < 4).reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)); onSeek(hit.t) }
  return <div className="score">{tools && <div className="row tight scoretools"><button className="btn icon sm" aria-label="Smaller" onClick={() => setZ(v => Math.max(0.5, v - 0.15))}><Minus size={16} /></button><button className="btn icon sm" aria-label="Larger" onClick={() => setZ(v => Math.min(2, v + 0.15))}><Plus size={16} /></button><button className="btn sm" onClick={() => printScore(box.current!)}><Printer size={16} />Print</button></div>}
    {err ? <p role="alert">{err}</p> : !ok && <p className="mute" role="status">Engraving the music</p>}
    <div className="paper" ref={view} onClick={click} style={onSeek ? { cursor: 'pointer' } : undefined}><div ref={box} /></div></div>
}
/** Print only the music, on white paper. */
export function printScore(el: HTMLElement) {
  const d = document.createElement('div'); d.className = 'printout'; d.append(...[...el.querySelectorAll('svg')].map(s => { const c = s.cloneNode(true) as SVGElement; const w = s.getAttribute('width'), h = s.getAttribute('height'); if (!c.getAttribute('viewBox') && w && h) c.setAttribute('viewBox', `0 0 ${parseFloat(w)} ${parseFloat(h)}`); c.removeAttribute('height'); c.setAttribute('width', '100%'); return c }))
  document.body.append(d); document.body.classList.add('printing')
  const off = () => { d.remove(); document.body.classList.remove('printing'); removeEventListener('afterprint', off) }
  addEventListener('afterprint', off); window.print(); setTimeout(off, 60000)
}
