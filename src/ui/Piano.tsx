import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react'
import { createStore, settings, stage } from '../state'
import { input, press, release, pedal } from '../audio/input'
import { PRESETS, PRESET_CATS, pedals, rack, usePreset } from '../audio/rack'
import { chordName, identifyChord, isBlack, pcHue, pcName, spelling } from '../music/theory'
import { Seg, Sheet, Slide } from './kit'
import { soundName } from '../studio/sounds'

/** Shared geometry so falling notes line up with the keys. */
export const geom = createStore({ lo: 36, hi: 96, width: 1000 })
export function keyBox(m: number, lo: number, hi: number, width: number): [number, number] {
  let w = 0, before = 0
  for (let i = lo; i <= hi; i++) if (!isBlack(i)) { w++; if (i < m) before++ }
  const u = width / w
  return isBlack(m) ? [before * u - u * 0.3, u * 0.6] : [before * u, u]
}
const white = (m: number, d: -1 | 1) => { while (isBlack(m)) m += d; return Math.max(21, Math.min(108, m)) }
/** Real keyboards: how many keys, and where the lowest one sits. */
export const SIZES: Record<number, [lo: number, hi: number]> = { 25: [48, 72], 49: [36, 84], 61: [36, 96], 76: [28, 103], 88: [21, 108] }

export function Piano({ bar = true }: { bar?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), [w, setW] = useState(1000), [shift, setShift] = useState(0), [opts, setOpts] = useState(false)
  const { marks, range, key: local } = stage.use(s => s), held = input.use(s => s.held), { labels, key, size, tall, colour } = settings.use(s => s), flats = spelling(local ?? key), r = rack.use(s => s), ped = pedals.use(s => s), octave = input.use(s => s.octave)
  useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setW(e.contentRect.width)); o.observe(ref.current!); return () => o.disconnect() }, [])
  const [lo, hi] = useMemo(() => {
    const auto = w > 1180 ? 87 : w > 760 ? 60 : w > 560 ? 48 : 24, span = size ? size - 1 : auto, need = range ?? (marks.size ? [Math.min(...marks.keys()), Math.max(...marks.keys())] : null)
    if (span >= 87) return [21, 108]
    let a = (size ? SIZES[size][0] : span === 24 ? 60 : span === 48 ? 48 : 36) + shift * 12, b = a + span
    // Slide first, and only squeeze in more keys if the notes still don't fit.
    if (need) { if (range || need[1] - need[0] > span) { a = Math.min(need[0], need[1] - Math.min(span, 17)); b = Math.max(need[1], a + Math.min(span, 17)) } else { while (need[0] < a) { a -= 12; b -= 12 } while (need[1] > b) { a += 12; b += 12 } if (need[0] < a) a = need[0] } }
    return [white(Math.max(21, a), -1), white(Math.min(108, b), 1)]
  }, [w, shift, range, marks, size])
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
  const keys = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i), unit = w / keys.filter(k => !isBlack(k)).length, tight = unit < 9 && !!size
  const names = identifyChord([...held]), P = ([['soft', 'Soft', 67], ['sostenuto', 'Sost.', 66], ['sustain', 'Sustain', 64]] as const)
  return <div className={'dock' + (colour ? ' rainbow' : '')}>
    {bar && <div className="dockbar">
      <span className="now" aria-live="polite">{names[0] ? chordName(names[0], flats) : held.size === 1 ? pcName([...held][0], flats) + (Math.floor([...held][0] / 12) - 1) : <span className="mute small" style={{ fontFamily: 'var(--body)', fontWeight: 400 }}>{w > 900 ? 'Play here, with a MIDI keyboard, or with computer keys A to ;' : w > 560 ? 'Play any chord to see its name' : 'Play a chord'}</span>}</span>
      {names[1] && <span className="small mute wide">also {chordName(names[1], flats)}</span>}
      <span className="row tight push nowrap">
        <select className="btn sm sndpick" aria-label="Piano sound" value={r.id || '-'} onChange={e => { if (e.target.value === '+') { location.hash = '/sounds'; return } const p = [...PRESETS, ...r.own].find(x => x.id === e.target.value); if (p) usePreset(p); e.target.blur() }}>{!r.id && <option value="-">{r.layers[0] ? soundName(r.layers[0].sound) : 'No sound'}</option>}{PRESET_CATS.map(c => <optgroup key={c} label={c}>{PRESETS.filter(p => p.cat === c).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>)}{r.own.length > 0 && <optgroup label="Yours">{r.own.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>}<option value="+">More sounds</option></select>
        {P.map(([k, n, cc]) => <button key={k} className={'btn sm pedal ' + (ped[k] ? 'on' : '') + (k === 'sustain' ? '' : ' wide')} aria-pressed={ped[k]} onClick={() => pedal(cc, ped[k] ? 0 : 127)}>{n}</button>)}
        {hi - lo < 87 && !range && <><button className="btn bare icon sm" aria-label="Lower octave" onClick={() => setShift(s => Math.max(-3, s - 1))}><ChevronLeft size={18} /></button><button className="btn bare icon sm" aria-label="Higher octave" onClick={() => setShift(s => Math.min(3, s + 1))}><ChevronRight size={18} /></button></>}
        <button className="btn bare icon sm" aria-label="Keyboard options" onClick={() => setOpts(true)}><SlidersHorizontal size={17} /></button></span>
    </div>}
    <div className="felt" />
    <div className="keyscroll"><div className="keys" ref={ref} style={{ ...(tall !== 1 ? { '--kh': tall } : {}), ...(tight ? { minWidth: 9 * 52 } : {}) } as React.CSSProperties} role="application" aria-label={`Piano, ${pcName(lo)} to ${pcName(hi)}`}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); const h = hit(e); if (h) { fingers.current.set(e.pointerId, h.m); press(h.m, h.v) } }}
      onPointerMove={e => { if (!fingers.current.has(e.pointerId)) return; const h = hit(e), old = fingers.current.get(e.pointerId); if (h && h.m !== old) { lift(e); fingers.current.set(e.pointerId, h.m); press(h.m, h.v) } }}
      onPointerUp={lift} onPointerCancel={lift} onContextMenu={e => e.preventDefault()}>
      {keys.map(m => {
        const [x, kw] = keyBox(m, lo, hi, w), mk = marks.get(m), b = isBlack(m), on = held.has(m), oc = Math.floor(m / 12) - 1
        const label = mk?.label ?? (mk ? pcName(m, flats) : labels === 'octave' && !b ? pcName(m) + oc : labels === 'all' && !b ? pcName(m) : labels !== 'none' && m % 12 === 0 && unit > 15 ? 'C' + oc : '')
        return <div key={m} className={`k ${b ? 'b' : 'w'} ${mk?.tone ?? ''} ${on ? (mk?.tone === 'bad' ? 'bad' : 'held') : ''}`} style={{ left: x, width: kw, '--h': pcHue(m) } as React.CSSProperties}>{unit > 15 && label}{mk?.finger && unit > 13 ? <em>{mk.finger}</em> : null}</div>
      })}
    </div></div>
    {opts && <Sheet title="Keyboard" onClose={() => setOpts(false)}>
      <div className="optrow"><span>Keys</span><Seg label="Keyboard size" value={size} onChange={size => { setShift(0); settings.set({ size }) }} options={[[0, 'Fit'], [25, '25'], [49, '49'], [61, '61'], [76, '76'], [88, '88']]} /></div>
      <div className="optrow"><span>Labels</span><Seg label="Key labels" value={labels} onChange={labels => settings.set({ labels })} options={[['none', 'None'], ['c', 'C only'], ['all', 'Letters'], ['octave', 'With octave']]} /></div>
      <label className="check"><input type="checkbox" checked={colour} onChange={e => settings.set({ colour: e.target.checked })} />Colour every key by its note</label>
      <Slide label="Key height" min={0.7} max={2} step={0.05} value={tall} onChange={tall => settings.set({ tall })} show={v => Math.round(v * 100) + '%'} />
      <Slide label="Volume" min={0} max={1.3} step={0.01} value={settings.get().piano} onChange={piano => settings.set({ piano })} show={v => Math.round(v * 100) + '%'} />
      <div className="optrow"><span>Computer keys start at C{4 + octave}</span><span className="row tight"><button className="btn sm" onClick={() => input.set({ octave: Math.max(-2, octave - 1) })}>Octave down</button><button className="btn sm" onClick={() => input.set({ octave: Math.min(2, octave + 1) })}>Octave up</button></span></div>
      <p className="small mute">Computer keyboard: A to ; play notes, Z and X change octave, left Shift is the sustain pedal. Keyboards with soft and sostenuto pedals work too.</p>
      <div className="row"><a className="btn" href="#/sounds" onClick={() => setOpts(false)}>Sound library</a><a className="btn" href="#/connect" onClick={() => setOpts(false)}>Connect a keyboard</a></div></Sheet>}
  </div>
}
