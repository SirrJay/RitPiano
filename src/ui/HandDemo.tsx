// An animated hand that plays real fingerings on a keyboard seen from above, with playback controls.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play, Repeat, SkipBack } from './icons'
import { audio, hush, playAt } from '../audio/engine'
import { isBlack, pcName, type Spelling } from '../music/theory'
import type { HandId, Note } from '../music/exercises'
import { Slide } from './kit'

const KW = 40, H = 150
const TIP = [18, -14, -26, -16, 6], SPREAD = [0, 1, 2, 3, 4]
export function HandDemo({ notes, hand, bpm, flats }: { notes: Note[]; hand: HandId; bpm: number; flats: Spelling }) {
  const [on, setOn] = useState(false), [speed, setSpeed] = useState(1), [loop, setLoop] = useState(false), t = useRef(0), g = useRef<SVGGElement>(null), bar = useRef<HTMLInputElement>(null), cap = useRef<HTMLParagraphElement>(null)
  const { lo, whites, starts, total } = useMemo(() => { const all = notes.flatMap(n => n.m); let lo = Math.min(...all) - 2, hi = Math.max(...all) + 3; while (isBlack(lo)) lo--; while (isBlack(hi)) hi++; const whites: number[] = []; for (let m = lo; m <= hi; m++) if (!isBlack(m)) whites.push(m); let s = 0; const starts = notes.map(n => { const a = s; s += n.d; return a }); return { lo, whites, starts, total: s } }, [notes])
  const x = (m: number) => { const i = whites.filter(w => w < m).length; return isBlack(m) ? i * KW : i * KW + KW / 2 }
  const W = whites.length * KW, near = (m: number, steps: number) => { let k = m, n = Math.abs(steps); while (n > 0) { k += Math.sign(steps); if (!isBlack(k)) n-- } return k }
  /** Where each fingertip rests while note i plays. */
  const shape = (i: number) => { const n = notes[Math.max(0, Math.min(notes.length - 1, i))], tips = [0, 1, 2, 3, 4].map(f => { const k = n.f.indexOf(f + 1); if (k >= 0) return { x: x(n.m[k]), y: isBlack(n.m[k]) ? H * 0.5 : H * 0.84, down: true }; const a = n.f.reduce((b, q, j) => (Math.abs(q - f - 1) < Math.abs(n.f[b] - f - 1) ? j : b), 0), d = (f + 1 - n.f[a]) * (hand === 'R' ? 1 : -1); const m = near(n.m[a], d); return { x: isBlack(n.m[a]) ? x(n.m[a]) + d * KW : x(m), y: H * 0.82 + TIP[f] * 0.35, down: false } }); return tips }
  const draw = () => {
    const now = t.current; let i = starts.findIndex((s, k) => now >= s && now < s + notes[k].d); if (i < 0) i = now <= 0 ? 0 : notes.length - 1
    const a = shape(i), b = shape(i + 1), into = (now - starts[i]) / notes[i].d, mix = Math.max(0, (into - 0.55) / 0.45), e = mix * mix * (3 - 2 * mix), root = g.current; if (!root) return
    const tips = a.map((p, f) => ({ x: p.x + (b[f].x - p.x) * e, y: p.y + (b[f].y - p.y) * e, down: p.down && into < 0.9 })), px = tips.reduce((s, p) => s + p.x, 0) / 5, py = H + 92
    ;[0, 1, 2, 3, 4].forEach(f => { const s = hand === 'R' ? 1 : -1, kx = px + (SPREAD[f] - 2) * 21 * s, ky = py - 32 - (f === 0 ? -26 : 8 - Math.abs(f - 2) * 5), p = tips[f], path = root.children[f] as SVGPathElement, dot = root.children[6 + f] as SVGGElement; path.setAttribute('d', `M${kx} ${ky}Q${(kx * 1.2 + p.x * 0.8) / 2} ${(ky + p.y) / 2 - 12} ${p.x} ${p.y + 9}`); dot.setAttribute('transform', `translate(${p.x} ${p.y})`); dot.setAttribute('class', p.down ? 'down' : '') })
    root.children[5].setAttribute('transform', `translate(${px} ${py + 8})`)
    root.parentElement!.querySelectorAll<SVGElement>('[data-m]').forEach(k => k.classList.toggle('lit', notes[i].m.includes(+k.dataset.m!) && into < 0.9 && (on || now > 0)))
    if (bar.current) bar.current.value = String(now)
    if (cap.current) cap.current.textContent = `${notes[i].m.map(m => pcName(m, flats)).join(' ')}, finger${notes[i].f.length > 1 ? 's' : ''} ${notes[i].f.join(' ')}`
  }
  useEffect(() => { t.current = 0; setOn(false); hush(); draw() }, [notes, hand])
  useEffect(() => {
    if (!on) { hush(); return }
    const c = audio(), bps = (bpm * speed) / 60; let id = 0, last = performance.now(), fired = t.current - 0.001
    const f = (n: number) => { id = requestAnimationFrame(f); t.current += ((n - last) / 1000) * bps; last = n; starts.forEach((s, i) => { if (s > fired && s <= t.current) notes[i].m.forEach(m => playAt(m, c.currentTime, (notes[i].d / bps) * 0.96, 0.6)) }); fired = t.current; if (t.current >= total) { if (loop) { t.current = 0; fired = -0.001 } else { t.current = total - 0.01; draw(); setOn(false); return } } draw() }
    id = requestAnimationFrame(f); return () => { cancelAnimationFrame(id); hush() }
  }, [on, speed, loop, notes, bpm])
  const pad = Math.max(0, (360 - W) / 2)
  return <div className="handdemo"><svg viewBox={`${-pad} -4 ${W + pad * 2} ${H + 150}`} role="img" aria-label={`${hand === 'R' ? 'Right' : 'Left'} hand demonstration`}>
    {whites.map(m => <rect key={m} data-m={m} className="hw" x={x(m) - KW / 2 + 0.5} y="0" width={KW - 1} height={H} rx="4" />)}{whites.flatMap(w => (isBlack(w + 1) && w + 1 > lo && w !== whites[whites.length - 1] ? [w + 1] : [])).map(m => <rect key={m} data-m={m} className="hb" x={x(m) - KW * 0.29} y="0" width={KW * 0.58} height={H * 0.6} rx="3" />)}
    <g ref={g} className="hand">{[0, 1, 2, 3, 4].map(f => <path key={f} className={f === 0 ? 'thumb' : ''} />)}<ellipse rx="58" ry="46" />{[1, 2, 3, 4, 5].map(f => <g key={f}><circle r="11.5" /><text y="1">{f}</text></g>)}</g></svg>
    <p ref={cap} className="small" style={{ textAlign: 'center' }} />
    <div className="row"><button className="btn icon" aria-label="Back to the start" onClick={() => { t.current = 0; draw() }}><SkipBack size={17} /></button><button className="btn go icon" aria-label={on ? 'Pause' : 'Play'} onClick={() => { if (!on && t.current >= total - 0.05) t.current = 0; setOn(!on) }}>{on ? <Pause size={18} /> : <Play size={18} />}</button><input ref={bar} type="range" aria-label="Position" style={{ flex: '1 1 120px' }} min={0} max={total} step={0.05} defaultValue={0} onChange={e => { setOn(false); t.current = +e.target.value; draw() }} /><Slide label="Speed" min={0.25} max={2} step={0.05} value={speed} onChange={setSpeed} show={v => Math.round(v * 100) + '%'} /><button className={'btn icon ' + (loop ? 'on' : '')} aria-label="Repeat" aria-pressed={loop} onClick={() => setLoop(!loop)}><Repeat size={17} /></button></div></div>
}
