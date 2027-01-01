// Piano roll and drum grid, with velocity.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { chordPcs, isBlack, keyScale, mod12, noteName, pcHue, spelling } from '../../music/theory'
import { Hand, MousePointer2, Pencil, Trash2 } from '../../ui/icons'
import { Seg } from '../../ui/kit'
import { audition, deck, position } from '../engine'
import { editClip, humanize, quantize, type Clip, type Note, type Project, type Track } from '../model'
import { PADS } from '../sounds'
import { SNAPS, ui, useFrame } from './parts'

const VEL = 54
export function NoteEditor({ p, t, c }: { p: Project; t: Track; c: Clip }) {
  const drum = t.kind === 'drum', rows = drum ? PADS.map(x => x[0]) : Array.from({ length: 88 }, (_, i) => 108 - i), rh = drum ? 21 : 14, kw = drum ? 92 : 46
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), { tool, grid } = ui.use(s => s), [px, setPx] = useState(56), [sel, setSel] = useState<Set<number>>(new Set()), [size, setSize] = useState([600, 260])
  const view = c.len + p.meter, notes = c.notes!, last = useRef(drum ? 0.25 : 1), drag = useRef<null | { kind: string; x: number; y: number; from: Note[]; sel: Set<number>; i: number; bx?: number; by?: number }>(null), tap = useRef({ t: 0, i: -1 }), dirty = useRef(true), theme = useRef('')
  useLayoutEffect(() => { const o = new ResizeObserver(() => { const b = box.current!; setSize([b.clientWidth, b.clientHeight]) }); o.observe(box.current!); return () => o.disconnect() }, [])
  useLayoutEffect(() => { // start centred on the notes
    const b = box.current!; setSel(new Set())
    const mid = notes.length ? notes.reduce((s, n) => s + rows.indexOf(n.m), 0) / notes.length : drum ? rows.length - 4 : 48
    b.scrollTop = mid * rh - (b.clientHeight - VEL) / 2; b.scrollLeft = 0
  }, [c.id])
  useEffect(() => { dirty.current = true })
  const X = (b: number) => kw + b * px - box.current!.scrollLeft, Y = (r: number) => r * rh - box.current!.scrollTop, gridH = size[1] - VEL
  const beat = (x: number) => (x - kw + box.current!.scrollLeft) / px, row = (y: number) => Math.max(0, Math.min(rows.length - 1, Math.floor((y + box.current!.scrollTop) / rh))), sn = (b: number, f = Math.floor) => (grid ? f(b / grid + 1e-6) * grid : b)

  let lastHead = -1
  useFrame(() => {
    const now = position() - c.t, head = now >= 0 && now <= c.len ? now : -1, th = document.documentElement.dataset.theme ?? ''
    if (!dirty.current && head === lastHead && th === theme.current) return
    dirty.current = false; lastHead = head; theme.current = th
    const el = cv.current!, g = el.getContext('2d')!, d = Math.min(2, devicePixelRatio), [w, h] = size, st = getComputedStyle(el), v = (n: string) => st.getPropertyValue(n).trim(), ink = v('--ink'), mute = v('--mute'), line = v('--line'), surf = v('--surface'), bg = v('--bg'), light = th === 'light'
    if (el.width !== Math.round(w * d) || el.height !== Math.round(h * d)) { el.width = Math.round(w * d); el.height = Math.round(h * d) }
    g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = bg; g.fillRect(0, 0, w, h)
    g.save(); g.beginPath(); g.rect(kw, 0, w - kw, gridH); g.clip()
    const scale = keyScale(p.key), r0 = row(0), r1 = row(gridH)
    for (let r = r0; r <= r1; r++) { const y = Y(r); g.fillStyle = drum ? (r % 2 ? surf : bg) : scale.includes(mod12(rows[r])) ? surf : bg; g.fillRect(kw, y, w, rh - 0.5) }
    // Notes of the current chord glow in the chord's colour, so a good note is always in sight.
    if (!drum) for (const m of p.chords) { const a = m.t - c.t, b = a + m.len; if (b < 0 || a > view) continue; const pcs = chordPcs(m.c); g.fillStyle = `oklch(${light ? 0.8 : 0.55} .12 ${pcHue(m.c.root)} / .25)`; for (let r = r0; r <= r1; r++) if (pcs.includes(mod12(rows[r]))) g.fillRect(X(Math.max(0, a)), Y(r), (Math.min(view, b) - Math.max(0, a)) * px, rh - 0.5) }
    const sub = grid && grid * px > 7 ? grid : 1
    for (let b = Math.max(0, Math.floor(beat(kw) / sub) * sub); X(b) < w && b <= view + 1e-6; b += sub) { const bar = Math.abs((b + c.t) / p.meter - Math.round((b + c.t) / p.meter)) < 1e-4, whole = Math.abs(b - Math.round(b)) < 1e-4; g.globalAlpha = bar ? 1 : whole ? 0.75 : 0.35; g.fillStyle = bar ? mute : line; g.fillRect(Math.round(X(b)), 0, 1, gridH) }
    g.globalAlpha = 1
    g.fillStyle = light ? '#0001' : '#0005'; g.fillRect(X(c.len), 0, w, gridH)
    notes.forEach((n, i) => {
      const r = rows.indexOf(n.m), x = X(n.t), nw = drum ? Math.min(grid || 0.25, 0.5) * px - 2 : Math.max(5, n.d * px - 1)
      if (r < 0 || x + nw < kw || x > w) return
      const hue = drum ? t.hue : pcHue(n.m); g.fillStyle = `oklch(${(light ? 0.72 : 0.5) + (light ? -0.2 : 0.32) * n.v} .14 ${hue})`
      g.beginPath(); g.roundRect(x + 0.5, Y(r) + 1, Math.max(4, nw), rh - 2.5, 3); g.fill()
      if (sel.has(i)) { g.strokeStyle = ink; g.lineWidth = 2; g.stroke() }
      if (!drum && nw > 26) { g.fillStyle = light ? '#fff' : '#14161a'; g.font = '600 10.5px Hanken Grotesk Variable, sans-serif'; g.textBaseline = 'middle'; g.fillText(noteName(n.m, spelling(p.key)), x + 5, Y(r) + rh / 2, nw - 8) }
    })
    const k = drag.current; if (k?.kind === 'box') { g.strokeStyle = ink; g.lineWidth = 1; g.strokeRect(k.x, k.y, k.bx! - k.x, k.by! - k.y) }
    g.restore()
    // Velocity lane
    g.fillStyle = surf; g.fillRect(0, gridH, w, VEL); g.fillStyle = line; g.fillRect(0, gridH, w, 1)
    g.save(); g.beginPath(); g.rect(kw, gridH, w - kw, VEL); g.clip()
    notes.forEach((n, i) => { const x = X(n.t), hh = n.v * (VEL - 8); if (x < kw - 4 || x > w) return; g.fillStyle = sel.has(i) ? ink : `oklch(${light ? 0.55 : 0.75} .13 ${drum ? t.hue : pcHue(n.m)})`; g.fillRect(x, h - hh, 4, hh) })
    g.restore()
    // Keys
    for (let r = r0; r <= r1; r++) { const y = Y(r), m = rows[r]; if (y > gridH) break; g.save(); g.beginPath(); g.rect(0, 0, kw, gridH); g.clip(); g.font = '560 11.5px Hanken Grotesk Variable, sans-serif'; g.textBaseline = 'middle'
      if (drum) { g.fillStyle = surf; g.fillRect(0, y, kw, rh - 1); g.fillStyle = ink; g.fillText(PADS[r][1], 8, y + rh / 2) } else { g.fillStyle = isBlack(m) ? '#1b1d22' : '#f2f2ef'; g.fillRect(0, y, kw - 1, rh - 0.6); if (m % 12 === p.key.tonic || m % 12 === 0) { g.fillStyle = isBlack(m) ? '#eee' : '#333'; g.fillText(noteName(m, spelling(p.key)), 8, y + rh / 2) } } g.restore() }
    g.fillStyle = surf; g.fillRect(0, gridH + 1, kw, VEL); g.fillStyle = mute; g.font = '500 11px Hanken Grotesk Variable, sans-serif'; g.textBaseline = 'middle'; g.fillText(drum ? 'Hit strength' : 'Touch', 8, gridH + VEL / 2)
    if (head >= 0) { g.fillStyle = ink; const x = X(head); if (x >= kw) g.fillRect(x, 0, 1.5, h); if (deck.get().playing && (x > w - 30 || x < kw)) box.current!.scrollLeft = head * px - 20 }
  })

  const set = (n: Note[], tag = '') => { const over = Math.max(0, ...n.map(x => x.t + 0.01)); editClip(c.id, { notes: n, ...(over > c.len ? { len: Math.ceil(over / p.meter) * p.meter } : {}) }, tag) }
  const hit = (x: number, y: number) => { const b = beat(x), m = rows[row(y)]; for (let i = notes.length - 1; i >= 0; i--) { const n = notes[i], d = drum ? Math.min(grid || 0.25, 0.5) : Math.max(n.d, 6 / px); if (n.m === m && b >= n.t && b < n.t + d) return i } return -1 }
  const kill = (is: Set<number>) => { set(notes.filter((_, i) => !is.has(i))); setSel(new Set()) }
  const xy = (e: React.PointerEvent) => { const r = cv.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const }
  const velo = (x: number, y: number) => { const v = Math.max(0.08, Math.min(1, (size[1] - y) / (VEL - 8))), b = beat(x); let best = 9 / px; notes.forEach(n => (best = Math.min(best, Math.abs(n.t - b + 2 / px) + 1e-6))); set(notes.map((n, i) => (Math.abs(n.t - b + 2 / px) <= best + 1e-6 && (!sel.size || sel.has(i)) ? { ...n, v } : n)), 'vel') }
  const down = (e: React.PointerEvent) => {
    const [x, y] = xy(e)
    cv.current!.setPointerCapture(e.pointerId)
    if (y > gridH) { drag.current = { kind: 'vel', x, y, from: notes, sel, i: -1 }; if (x > kw) velo(x, y); return }
    if (x < kw) { void audition(t.sound, t.id, [rows[row(y)]]); return }
    const i = hit(x, y), now = performance.now(), dbl = now - tap.current.t < 320 && tap.current.i === i
    tap.current = { t: now, i }
    if (i >= 0) {
      if (e.button === 2 || (dbl && !drum) || (drum && tool === 'draw')) { kill(new Set([i])); tap.current.i = -2; return }
      let s = sel; if (e.shiftKey) { s = new Set(sel); if (s.has(i)) s.delete(i); else s.add(i) } else if (!sel.has(i)) s = new Set([i])
      setSel(s); last.current = notes[i].d
      drag.current = { kind: !drum && x > X(notes[i].t + notes[i].d) - Math.min(9, notes[i].d * px * 0.35) ? 'size' : 'move', x, y, from: notes, sel: s, i }
      void audition(t.sound, t.id, [notes[i].m]); return
    }
    if (e.button === 2) return
    if (tool === 'draw') {
      const b = sn(beat(x)), n: Note = { m: rows[row(y)], t: Math.max(0, b), d: drum ? grid || 0.25 : Math.max(grid || 0.1, last.current), v: 0.78 }
      if (b > view) return
      const all = [...notes, n]; set(all); setSel(new Set([all.length - 1])); void audition(t.sound, t.id, [n.m])
      drag.current = drum ? { kind: 'paint', x, y, from: all, sel: new Set(), i: -1 } : { kind: 'size', x: X(n.t + n.d), y, from: all, sel: new Set([all.length - 1]), i: all.length - 1 }
    } else { if (!e.shiftKey) setSel(new Set()); drag.current = { kind: 'box', x, y, from: notes, sel: e.shiftKey ? sel : new Set(), i: -1, bx: x, by: y } }
  }
  const move = (e: React.PointerEvent) => {
    const k = drag.current, [x, y] = xy(e)
    if (!k) { cv.current!.style.cursor = y > gridH ? 'ns-resize' : x < kw ? 'pointer' : (() => { const i = hit(x, y); return i < 0 ? (tool === 'draw' ? 'crosshair' : 'default') : !drum && x > X(notes[i].t + notes[i].d) - 9 ? 'ew-resize' : 'grab' })(); return }
    const db = (x - k.x) / px
    if (k.kind === 'vel') { if (x > kw) velo(x, y) }
    else if (k.kind === 'paint') { // fill every step the pointer crossed, however fast it moved
      const g = grid || 0.25, m = rows[row(k.y)], lo = Math.floor(beat(Math.min(x, k.bx ?? k.x)) / g + 1e-6), hi = Math.floor(beat(Math.max(x, k.bx ?? k.x)) / g + 1e-6), add: Note[] = []
      for (let i = Math.max(0, lo); i <= hi && i * g < view; i++) if (!notes.some(n => n.m === m && Math.abs(n.t - i * g) < 0.02)) add.push({ m, t: i * g, d: g, v: 0.78 })
      k.bx = x; if (add.length) set([...notes, ...add], 'paint')
    }
    else if (k.kind === 'box') { k.bx = x; k.by = y; const a = beat(Math.min(x, k.x)), b = beat(Math.max(x, k.x)), r0 = row(Math.min(y, k.y)), r1 = row(Math.max(y, k.y)), s = new Set(k.sel); notes.forEach((n, i) => { const r = rows.indexOf(n.m); if (n.t < b && n.t + n.d > a && r >= r0 && r <= r1) s.add(i) }); setSel(s); dirty.current = true }
    else if (k.kind === 'size') { const o = k.from[k.i], d = Math.max(grid || 0.05, sn(o.t + o.d + db, Math.round) - o.t) - o.d; last.current = o.d + d; set(k.from.map((n, i) => (k.sel.has(i) ? { ...n, d: Math.max(0.05, n.d + d) } : n)), 'size') }
    else if (Math.abs(x - k.x) > 3 || Math.abs(y - k.y) > 5) { const o = k.from[k.i], dt = Math.max(-Math.min(...[...k.sel].map(i => k.from[i].t)), sn(o.t + db, Math.round) - o.t), dr = row(y) - row(k.y); if (rows[rows.indexOf(o.m) + dr] !== notes[k.i]?.m && rows[rows.indexOf(o.m) + dr]) void audition(t.sound, t.id, [rows[rows.indexOf(o.m) + dr]]); set(k.from.map((n, i) => (k.sel.has(i) ? { ...n, t: n.t + dt, m: rows[Math.max(0, Math.min(rows.length - 1, rows.indexOf(n.m) + dr))] } : n)), 'move') }
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel.size) { e.preventDefault(); e.stopImmediatePropagation(); kill(sel) }
      else if ((e.ctrlKey || e.metaKey) && e.key === 'a') { e.preventDefault(); setSel(new Set(notes.keys())) }
      else if (sel.size && /^Arrow/.test(e.key)) { e.preventDefault(); const dm = e.key === 'ArrowUp' ? (e.shiftKey ? 12 : 1) : e.key === 'ArrowDown' ? (e.shiftKey ? -12 : -1) : 0, dt = e.key === 'ArrowRight' ? grid || 0.05 : e.key === 'ArrowLeft' ? -(grid || 0.05) : 0; set(notes.map((n, i) => (sel.has(i) ? { ...n, t: Math.max(0, n.t + dt), m: drum ? rows[Math.max(0, Math.min(rows.length - 1, rows.indexOf(n.m) - dm))] : Math.max(21, Math.min(108, n.m + dm)) } : n)), 'nudge') }
    }
    addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true)
  })
  const some = (f: (n: Note[]) => Note[]) => { if (!sel.size) { set(f(notes)); return } const is = [...sel].sort((a, b) => a - b), r = f(is.map(i => notes[i])), q = [...notes]; is.forEach((i, j) => (q[i] = r[j])); set(q) }
  return <div className="notes">
    <div className="tools">
      <Seg label="Tool" value={tool} onChange={v => ui.set({ tool: v })} options={[['draw', <span key="d" title="Draw notes" className="row tight"><Pencil size={15} />Draw</span>], ['select', <span key="s" title="Select and move notes" className="row tight"><MousePointer2 size={15} />Select</span>], ['hand', <span key="h" title="Scroll around by touch" className="row tight"><Hand size={15} />Scroll</span>]]} />
      <label className="row tight small mute">Grid<select className="btn sm" value={grid} onChange={e => ui.set({ grid: +e.target.value })}>{SNAPS.filter(s => s[0] < 4).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
      <button className="btn sm" title="Pull notes onto the grid (Q)" onClick={() => some(n => quantize(n, grid || 0.25))}>Tighten timing</button>
      <button className="btn sm" title="Halfway to the grid, keeps the feel" onClick={() => some(n => quantize(n, grid || 0.25, 0.5))}>Half</button>
      <button className="btn sm" title="Small timing and touch differences" onClick={() => some(n => humanize(n))}>Humanise</button>
      {!drum && <><button className="btn sm" onClick={() => some(n => n.map(x => ({ ...x, m: Math.min(108, x.m + 12) })))}>Octave up</button><button className="btn sm" onClick={() => some(n => n.map(x => ({ ...x, m: Math.max(21, x.m - 12) })))}>Octave down</button></>}
      <button className="btn sm icon" aria-label="Delete selected notes" title="Delete selected notes" disabled={!sel.size} onClick={() => kill(sel)}><Trash2 size={16} /></button>
      <span className="push small mute wide num">{sel.size ? `${sel.size} selected` : `${notes.length} ${drum ? 'hits' : 'notes'}`}</span>
      <input type="range" aria-label="Zoom notes" min={18} max={200} value={px} onChange={e => setPx(+e.target.value)} />
    </div>
    <div className="notebox" ref={box} onScroll={() => (dirty.current = true)} style={{ touchAction: tool === 'hand' ? 'auto' : 'none' }}>
      <canvas ref={cv} style={{ width: size[0], height: size[1], pointerEvents: tool === 'hand' ? 'none' : 'auto', marginBottom: -size[1] }} role="img" aria-label={`${drum ? 'Drum grid' : 'Piano roll'} with ${notes.length} notes`}
        onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null; dirty.current = true }} onPointerCancel={() => (drag.current = null)} onContextMenu={e => e.preventDefault()} />
      <div style={{ width: kw + view * px, height: rows.length * rh + VEL }} />
    </div>
  </div>
}
