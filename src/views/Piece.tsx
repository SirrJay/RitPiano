import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Pause, Play, SkipBack } from '../ui/icons'
import { clearStage, credit, go, progress, setBest, settings, stage, useKey } from '../state'
import { LEFT_HANDS, PIECES, arrange, readMidi, type LeftHand, type RollNote, type Score } from '../music/pieces'
import { getSong, pending } from '../services/songs'
import { audio, click, hush, playAt } from '../audio/engine'
import { input, onNote } from '../audio/input'
import { chordName, mod12, pcName, spelling } from '../music/theory'
import { Roll } from '../ui/Roll'
import { KeyPicker, Seg, Slide, hue } from '../ui/kit'

type Mode = 'wait' | 'tempo' | 'listen'
export function PiecePlayer({ id }: { id: string }) {
  const piece = PIECES.find(p => p.id === id), key = useKey(), best = progress.use(s => s.best['piece:' + id])
  const [lh, setLh] = useState<LeftHand>(piece?.lh ?? 'block'), [midi, setMidi] = useState<Score | null>(null), [err, setErr] = useState(''), [semi, setSemi] = useState(0)
  const [mode, setMode] = useState<Mode>('wait'), [hand, setHand] = useState<'B' | 'R' | 'L'>('B'), [speed, setSpeed] = useState(0.75), [on, setOn] = useState(false), [res, setRes] = useState<{ hit: number; all: number; wrong: number } | null>(null), [chord, setChord] = useState('')
  useEffect(() => { if (!piece) (async () => { const s = pending.get(id) ?? (await getSong(id)); if (!s?.blob) throw new Error('This file isn’t in your library any more.'); setMidi(readMidi(await s.blob.arrayBuffer(), s.title)) })().catch(e => setErr(e.message)) }, [id, piece])
  const score = useMemo<Score | null>(() => (piece ? arrange(piece, key.tonic, lh) : midi && { ...midi, notes: midi.notes.map(n => ({ ...n, m: n.m + semi })).filter(n => n.m >= 21 && n.m <= 108) }), [piece, key.tonic, lh, midi, semi])
  const pos = useRef(-2), state = useRef(new Map<RollNote, 'hit' | 'miss'>()), run = useRef({ on: false, last: 0, i: 0, wrong: 0, beat: -99, scrub: false }), slider = useRef<HTMLInputElement>(null)
  const time = useCallback(() => pos.current, [])
  const mine = useCallback((n: RollNote) => mode !== 'listen' && (hand === 'B' || n.hand === hand), [mode, hand])
  const reset = useCallback((to = -2) => { pos.current = to; state.current = new Map(); const r = run.current; r.i = score ? score.notes.findIndex(n => n.t >= to) : 0; if (r.i < 0) r.i = 0; r.wrong = 0; r.beat = Math.floor(to); setRes(null); hush() }, [score])
  const flats = spelling(piece ? { tonic: key.tonic, mode: piece.key.mode } : key)
  useEffect(() => { reset(); setOn(false); if (score) stage.set({ range: [Math.min(...score.notes.map(n => n.m)), Math.max(...score.notes.map(n => n.m))], marks: new Map() }); return () => { clearStage(); hush() } }, [score, reset])
  useEffect(() => { reset(); setOn(false) }, [mode, hand, reset])

  useEffect(() => {
    if (!score) return
    const r = run.current
    r.on = on; r.last = performance.now()
    if (!on) { hush(); return }
    audio()
    let raf = 0, shown = ''
    const bps = (score.bpm * speed) / 60
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const now = performance.now(), dt = Math.min(0.1, (now - r.last) / 1000)
      r.last = now
      let t = pos.current + dt * bps
      if (mode === 'wait') { const w = score.notes.find(n => mine(n) && !state.current.has(n)); if (w && t >= w.t) t = Math.max(pos.current, w.t) } // hold until the right keys go down
      pos.current = t
      const b = Math.floor(t)
      if (b !== r.beat) { r.beat = b; if (b < 0 || (mode === 'tempo' && b < score.length)) click(audio().currentTime, mod12(b) % score.meter === 0) }
      while (r.i < score.notes.length && score.notes[r.i].t <= t + 0.02) { const n = score.notes[r.i++]; if (!mine(n)) playAt(n.m, audio().currentTime, Math.max(0.15, n.d / bps), n.v ?? 0.6) }
      if (mode === 'tempo') for (const n of score.notes) if (mine(n) && !state.current.has(n) && n.t < t - 0.3 * Math.max(1, bps / 1.5)) state.current.set(n, 'miss')
      // Light the keys that are due.
      const due = mode === 'listen' ? score.notes.filter(n => n.t <= t && n.t + n.d > t) : (() => { const w = score.notes.find(n => mine(n) && !state.current.has(n)); return w ? score.notes.filter(n => mine(n) && Math.abs(n.t - w.t) < 0.03 && !state.current.has(n)) : [] })()
      const k = due.map(n => n.m).join()
      if (k !== shown) { shown = k; stage.set({ marks: new Map(due.map(n => [n.m, { tone: 'target' as const, hand: n.hand, label: pcName(n.m, flats) }])) }) }
      const c = [...score.chords].reverse().find(x => x.t <= t + 0.01); setChord(c ? chordName(c.c, flats) : '')
      if (slider.current && !r.scrub) slider.current.value = String(t)
      if (t > score.length + 0.5) {
        const mineN = score.notes.filter(mine), hit = mineN.filter(n => state.current.get(n) === 'hit').length
        setOn(false)
        if (mineN.length) { setRes({ hit, all: mineN.length, wrong: r.wrong }); const pct = Math.max(0, Math.round((100 * hit) / (mineN.length + r.wrong))); setBest('piece:' + id, pct); credit('songs', { tonic: key.tonic, mode: piece?.key.mode ?? 'major' }, 3) }
      }
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [on, score, mode, speed, mine, flats, id])
  useEffect(() => onNote(m => {
    const r = run.current
    if (!r.on || !score || mode === 'listen') return
    const t = pos.current, mic = input.get().mic, same = (n: RollNote) => (mic ? mod12(n.m) === mod12(m) : n.m === m)
    const open = score.notes.filter(n => mine(n) && !state.current.has(n)), first = open[0]
    const h = mode === 'wait' ? open.find(n => first && n.t - first.t < 0.03 && same(n) && t >= n.t - 0.5) : open.find(n => same(n) && Math.abs(n.t - t) < 0.35 * Math.max(1, (score.bpm * speed) / 90))
    if (h) state.current.set(h, 'hit'); else if (t > -0.5) r.wrong++
  }), [score, mode, mine, speed])
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.code === 'Space' && !(e.target instanceof HTMLElement && /INPUT|SELECT|BUTTON/.test(e.target.tagName))) { e.preventDefault(); setOn(o => !o) } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [])

  if (err) return <div className="page"><p role="alert">{err}</p><button className="btn" onClick={() => go('songs')}>Back to songs</button></div>
  return <div className="page fill">
    <div className="row"><button className="btn bare icon" aria-label="Back" onClick={() => go(piece ? 'practice/pieces' : 'songs')}><ArrowLeft size={20} /></button><div style={{ flex: 1, minWidth: 0 }}><h2>{score?.title ?? 'Opening'}</h2><span className="small mute">{piece ? `${piece.by} · ${piece.teaches}` : 'MIDI file'}{best !== undefined && ` · Best ${best}%`}</span></div>
      {chord && <b className="huge wide" style={{ fontSize: 34 }}>{chord}</b>}
      {piece ? <KeyPicker label="Play this piece in" value={{ tonic: key.tonic, mode: piece.key.mode }} onChange={k => settings.set({ key: { tonic: k.tonic, mode: key.mode } })} /> : <Slide label="Transpose" min={-6} max={6} value={semi} onChange={setSemi} show={v => (v > 0 ? '+' : '') + v} />}</div>
    <div className="row">
      <button className="btn icon" aria-label="Restart" onClick={() => reset()}><SkipBack size={18} /></button>
      <button className="btn go big" aria-label={on ? 'Pause' : 'Play'} onClick={() => { if (!on && score && pos.current > score.length) reset(); setOn(!on) }}>{on ? <Pause size={22} /> : <Play size={22} />}</button>
      <Slide label="Speed" min={0.3} max={1.3} step={0.05} value={speed} onChange={setSpeed} show={v => Math.round(v * 100) + '%'} />
      <Seg label="Practice mode" value={mode} onChange={setMode} options={[['wait', 'Wait for me'], ['tempo', 'Keep tempo'], ['listen', 'Listen']]} />
      <Seg label="Hands" value={hand} onChange={setHand} options={[['R', 'Right'], ['L', 'Left'], ['B', 'Both']]} />
      {piece?.melody && <select className="btn sm" aria-label="Left-hand style" value={lh} onChange={e => setLh(e.target.value as LeftHand)}>{LEFT_HANDS.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select>}
    </div>
    {score && <input ref={slider} type="range" aria-label="Position in piece" style={{ width: '100%', margin: 0 }} min={-2} max={score.length} step={0.25} defaultValue={-2} onPointerDown={() => (run.current.scrub = true)} onPointerUp={() => (run.current.scrub = false)} onChange={e => reset(+e.target.value)} />}
    {res && <div className="panel" role="status" {...hue(key.tonic)}><div className="row"><div><h2>{Math.round((100 * res.hit) / (res.all + res.wrong))}% accurate</h2><p className="small mute">{res.hit} of {res.all} notes, {res.wrong} extra. {res.hit / (res.all + res.wrong) > 0.9 ? 'Ready for a faster speed or a harder left hand.' : 'Slow it down a little, or take one hand at a time.'}</p></div><button className="btn go push" onClick={() => { reset(); setOn(true) }}>Play again</button></div></div>}
    <div className="rollbox">{score && <Roll notes={score.notes} time={time} meter={score.meter} state={state} />}</div>
  </div>
}
