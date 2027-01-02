// The practice player: falling notes or sheet music, hands apart, looping, and a full assessment.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Download, Heart, ListPlus, Pause, Play, Printer, Repeat, SkipBack } from '../ui/icons'
import { clearStage, credit, go, progress, setBest, settings, stage, useKey } from '../state'
import { LEFT_HANDS, PIECES, arrange, readMidi, type LeftHand, type RollNote, type Score } from '../music/pieces'
import { assess, type Hit, type Report } from '../music/assess'
import { openXml, toXml } from '../notation/xml'
import { SheetMusic } from '../notation/Sheet'
import { getSong, pending } from '../services/songs'
import { safeName, saveFile } from '../services/save'
import { audio, click, hush, playAt } from '../audio/engine'
import { input, onNote, onRelease } from '../audio/input'
import { chordName, mod12, pcName, spelling, type Key } from '../music/theory'
import { addList, inList, keepRun, library, toggleFav } from '../library'
import { Roll } from '../ui/Roll'
import { KeyPicker, Seg, Sheet, Slide, hue } from '../ui/kit'

type Mode = 'wait' | 'tempo' | 'listen'
export function PiecePlayer({ id }: { id: string }) {
  const piece = PIECES.find(p => p.id === id), key = useKey(), best = progress.use(s => s.best['piece:' + id]), lib = library.use(s => s)
  const [lh, setLh] = useState<LeftHand>(piece?.lh ?? 'block'), [file, setFile] = useState<{ score: Score; key: Key | null } | null>(null), [err, setErr] = useState(''), [semi, setSemi] = useState(0), [view, setView] = useState<'roll' | 'sheet'>('roll')
  const [mode, setMode] = useState<Mode>('wait'), [hand, setHand] = useState<'B' | 'R' | 'L'>('B'), [speed, setSpeed] = useState(0.75), [on, setOn] = useState(false), [res, setRes] = useState<Report | null>(null), [chord, setChord] = useState(''), [loop, setLoop] = useState<[number, number] | null>(null), [climb, setClimb] = useState(false), [lists, setLists] = useState(false), [note, setNote] = useState('')
  useEffect(() => { if (!piece) (async () => { const s = pending.get(id) ?? (await getSong(id)); if (!s?.blob) throw new Error('This file isn’t in your library any more.'); const b = await s.blob.arrayBuffer(), n = (s.blob as File).name ?? ''; if (/\.(musicxml|xml|mxl)$/i.test(n)) { const x = await openXml(b, n); setFile({ score: { ...x.score, title: x.score.title || s.title }, key: x.key }); setView('sheet') } else setFile({ score: readMidi(b, s.title), key: null }) })().catch(e => setErr(e.message)) }, [id, piece])
  const score = useMemo<Score | null>(() => (piece ? arrange(piece, key.tonic, lh) : file && { ...file.score, notes: file.score.notes.map(n => ({ ...n, m: n.m + semi })).filter(n => n.m >= 21 && n.m <= 108), chords: file.score.chords.map(c => ({ ...c, c: { ...c.c, root: mod12(c.c.root + semi), bass: c.c.bass === undefined ? undefined : mod12(c.c.bass + semi) } })) }), [piece, key.tonic, lh, file, semi])
  const mkey: Key = piece ? { tonic: key.tonic, mode: piece.key.mode } : file?.key ? { tonic: mod12(file.key.tonic + semi), mode: file.key.mode } : key, flats = spelling(mkey)
  const xml = useMemo(() => (score ? toXml(score, { key: mkey, composer: piece?.by }) : ''), [score, mkey.tonic, mkey.mode])
  const pos = useRef(-2), state = useRef(new Map<RollNote, 'hit' | 'miss'>()), run = useRef({ on: false, last: 0, i: 0, beat: -99, scrub: false, from: -2, wrong: [] as number[], hits: new Map<RollNote, Hit>(), held: new Map<number, RollNote>() }), slider = useRef<HTMLInputElement>(null)
  const time = useCallback(() => pos.current, [])
  const pick = score?.pickup ?? 0, bars = score ? Math.max(1, Math.ceil((score.length - pick) / score.meter - 0.01)) : 1
  const span = useMemo<[number, number] | null>(() => (score && loop ? [loop[0] <= 1 ? 0 : pick + (loop[0] - 1) * score.meter, pick + loop[1] * score.meter] : null), [loop, score, pick])
  const mine = useCallback((n: RollNote) => mode !== 'listen' && (hand === 'B' || n.hand === hand), [mode, hand])
  /** Notes from where playing began that are still to be played. */
  const due0 = useCallback((n: RollNote) => mine(n) && n.t >= run.current.from - 0.02 && !state.current.has(n) && (!span || n.t < span[1] - 0.02), [mine, span])
  const reset = useCallback((to = -2) => { const r = run.current; pos.current = to; state.current = new Map(); r.from = to; r.hits = new Map(); r.wrong = []; r.held.clear(); r.i = score ? score.notes.findIndex(n => n.t >= to) : 0; if (r.i < 0) r.i = 0; r.beat = Math.floor(to); setRes(null); hush() }, [score])
  const start = useCallback(() => reset(span ? span[0] - (span[0] > 0 ? 1 : 2) : -2), [reset, span])
  useEffect(() => { start(); setOn(false); if (score) stage.set({ range: [Math.min(...score.notes.map(n => n.m)), Math.max(...score.notes.map(n => n.m))], marks: new Map() }); return () => { clearStage(); hush() } }, [score, start])
  useEffect(() => { start(); setOn(false) }, [mode, hand, start])
  // A loop starts a beat early, but only its own notes count.
  const counts = useCallback((n: RollNote) => mine(n) && n.t >= Math.max(run.current.from, span?.[0] ?? -2) - 0.02 && (!span || n.t < span[1] - 0.02), [mine, span])

  useEffect(() => {
    if (!score) return
    const r = run.current
    r.on = on; r.last = performance.now()
    if (!on) { hush(); return }
    audio()
    let raf = 0, shown = ''
    const bps = (score.bpm * speed) / 60, end = span ? span[1] : score.length + 0.5
    const mark = () => assess(score.notes.filter(counts), r.hits, r.wrong, { timed: mode === 'tempo', bps, meter: score.meter, pickup: pick })
    const loopF = () => {
      raf = requestAnimationFrame(loopF)
      const now = performance.now(), dt = Math.min(0.1, (now - r.last) / 1000)
      r.last = now
      let t = pos.current + dt * bps
      if (mode === 'wait') { const w = score.notes.find(due0); if (w && t >= w.t) t = Math.max(pos.current, w.t) } // hold until the right keys go down
      pos.current = t
      const b = Math.floor(t)
      if (b !== r.beat) { r.beat = b; if (b < 0 || (mode === 'tempo' && b < score.length)) click(audio().currentTime, mod12(b - pick + 12 * score.meter) % score.meter === 0) }
      while (r.i < score.notes.length && score.notes[r.i].t <= t + 0.02) { const n = score.notes[r.i++]; if (!mine(n)) playAt(n.m, audio().currentTime, Math.max(0.15, n.d / bps), n.v ?? 0.6) }
      if (mode === 'tempo') for (const n of score.notes) if (due0(n) && n.t < t - 0.3 * Math.max(1, bps / 1.5)) state.current.set(n, 'miss')
      // Light the keys that are due.
      const due = mode === 'listen' ? score.notes.filter(n => n.t <= t && n.t + n.d > t) : (() => { const w = score.notes.find(due0); return w ? score.notes.filter(n => due0(n) && Math.abs(n.t - w.t) < 0.03) : [] })()
      const k = due.map(n => n.m).join()
      if (k !== shown) { shown = k; stage.set({ marks: new Map(due.map(n => [n.m, { tone: 'target' as const, hand: n.hand, label: pcName(n.m, flats) }])) }) }
      const c = [...score.chords].reverse().find(x => x.t <= t + 0.01); setChord(c ? chordName(c.c, flats) : '')
      if (slider.current && !r.scrub) slider.current.value = String(t)
      if (t > end) {
        const any = score.notes.some(counts) && mode !== 'listen', rep = any ? mark() : null
        if (rep) { setRes(rep); keepRun(id, { at: Date.now(), score: rep.score, pitch: rep.pitch, timing: rep.timing?.pct, speed, hand }); credit('songs', { tonic: key.tonic, mode: mkey.mode }, span ? 1 : 3); if (!span) setBest('piece:' + id, rep.score) }
        if (span) {
          const clean = rep && rep.score >= 90
          reset(span[0] - (span[0] > 0 ? 1 : 2)); if (rep) setRes(rep)
          if (climb && clean) { const v = Math.min(1.3, Math.round((speed + 0.05) * 100) / 100); setSpeed(v); setNote(`Clean. Now ${Math.round(v * 100)}%.`) } else setNote(rep ? `${rep.score}% that time.` : '')
        } else setOn(false)
      }
    }
    raf = requestAnimationFrame(loopF)
    return () => cancelAnimationFrame(raf)
  }, [on, score, mode, speed, mine, due0, counts, flats, id, span, climb, hand])
  useEffect(() => {
    const a = onNote(m => {
      const r = run.current
      if (!r.on || !score || mode === 'listen') return
      const t = pos.current, mic = input.get().mic, same = (n: RollNote) => (mic ? mod12(n.m) === mod12(m) : n.m === m), bps = (score.bpm * speed) / 60
      const open = score.notes.filter(due0), first = open[0]
      const h = mode === 'wait' ? open.find(n => first && n.t - first.t < 0.03 && same(n) && t >= n.t - 0.5) : open.filter(n => same(n) && Math.abs(n.t - t) < 0.35 * Math.max(1, (score.bpm * speed) / 90)).sort((x, y) => Math.abs(x.t - t) - Math.abs(y.t - t))[0]
      if (h) { state.current.set(h, 'hit'); r.hits.set(h, { dt: (t - h.t) / bps }); r.held.set(m, h) } else if (t > -0.5) r.wrong.push(t)
    })
    const b = onRelease(m => { const r = run.current, n = r.held.get(m), h = n && r.hits.get(n); r.held.delete(m); if (n && h && mode === 'tempo') h.held = Math.max(0.02, pos.current - n.t) })
    return () => { a(); b() }
  }, [score, mode, due0, speed])
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.code === 'Space' && !(e.target instanceof HTMLElement && /INPUT|SELECT|BUTTON/.test(e.target.tagName))) { e.preventDefault(); setOn(o => !o) } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [])

  if (err) return <div className="page"><p role="alert">{err}</p><button className="btn" onClick={() => go('songs')}>Back to songs</button></div>
  const runs = lib.runs[id] ?? [], faved = lib.favs.includes(id)
  return <div className="page fill piece">
    <div className="row"><button className="btn bare icon" aria-label="Back" onClick={() => go('practice/pieces')}><ArrowLeft size={20} /></button><div style={{ flex: 1, minWidth: 0 }}><h2>{score?.title ?? 'Opening'}</h2><span className="small mute">{piece ? `${piece.by} · ${piece.teaches}` : 'Your file'}{best !== undefined && ` · Best ${best}%`}</span></div>
      {chord && <b className="huge wide" style={{ fontSize: 34 }}>{chord}</b>}
      <button className="heart" aria-label="Favourite" aria-pressed={faved} onClick={() => toggleFav(id)}><Heart size={19} fill={faved ? 'currentColor' : 'none'} /></button><button className="btn icon bare" aria-label="Add to a playlist" onClick={() => setLists(true)}><ListPlus size={19} /></button>
      {piece ? <KeyPicker label="Play this piece in" value={mkey} onChange={k => settings.set({ key: { tonic: k.tonic, mode: key.mode } })} /> : <Slide label="Transpose" min={-6} max={6} value={semi} onChange={setSemi} show={v => (v > 0 ? '+' : '') + v} />}</div>
    <div className="row">
      <button className="btn icon" aria-label="Restart" onClick={start}><SkipBack size={18} /></button>
      <button className="btn go big" aria-label={on ? 'Pause' : 'Play'} onClick={() => { if (!on && score && pos.current > (span?.[1] ?? score.length)) start(); setOn(!on) }}>{on ? <Pause size={22} /> : <Play size={22} />}</button>
      <Slide label="Speed" min={0.3} max={1.3} step={0.05} value={speed} onChange={setSpeed} show={v => Math.round(v * 100) + '%'} />
      <Seg label="Practice mode" value={mode} onChange={setMode} options={[['wait', 'Wait for me'], ['tempo', 'Keep tempo'], ['listen', 'Listen']]} />
      <Seg label="Hands" value={hand} onChange={setHand} options={[['R', 'Right'], ['L', 'Left'], ['B', 'Both']]} />
      {piece?.melody && <select className="btn sm" aria-label="Left-hand style" value={lh} onChange={e => setLh(e.target.value as LeftHand)}>{LEFT_HANDS.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select>}
      <Seg label="View" value={view} onChange={setView} options={[['roll', 'Falling notes'], ['sheet', 'Sheet music']]} />
      <button className={'btn sm ' + (loop ? 'on' : '')} aria-pressed={!!loop} onClick={() => { const b = score ? Math.max(1, Math.floor((pos.current - pick) / score.meter) + 1) : 1; setLoop(loop ? null : [Math.min(b, bars), Math.min(b + 1, bars)]); setNote('') }}><Repeat size={15} />Loop</button>
      {loop && <span className="row tight small">bars<input className="num2" type="number" aria-label="First bar" min={1} max={bars} value={loop[0]} onChange={e => { const v = Math.max(1, Math.min(bars, +e.target.value || 1)); setLoop([v, Math.max(v, loop[1])]) }} />to<input className="num2" type="number" aria-label="Last bar" min={1} max={bars} value={loop[1]} onChange={e => { const v = Math.max(1, Math.min(bars, +e.target.value || 1)); setLoop([Math.min(v, loop[0]), v]) }} /><label className="check small"><input type="checkbox" checked={climb} onChange={e => setClimb(e.target.checked)} />Speed up when clean</label></span>}
    </div>
    {score && <input ref={slider} type="range" aria-label="Position in piece" style={{ width: '100%', margin: 0, flex: 'none' }} min={-2} max={score.length} step={0.25} defaultValue={-2} onPointerDown={() => (run.current.scrub = true)} onPointerUp={() => (run.current.scrub = false)} onChange={e => reset(+e.target.value)} />}
    {loop && note && <p className="small" role="status">{note}</p>}
    {res && !(loop && on) && <ReportCard r={res} runs={runs} tonic={key.tonic} onLoop={b => { setLoop([b, Math.min(bars, b + 1)]); setOn(false) }} onAgain={() => { start(); setOn(true) }} />}
    {view === 'roll' ? <div className="rollbox">{score && <Roll notes={score.notes} time={time} meter={score.meter} state={state} />}</div>
      : xml && <div className="sheetbox"><SheetMusic xml={xml} time={time} onSeek={t => reset(t)} /><div className="row tight"><button className="btn sm" onClick={() => void saveFile(new Blob([xml], { type: 'application/vnd.recordare.musicxml+xml' }), safeName(score!.title) + '.musicxml')}><Download size={15} />MusicXML</button><span className="small mute"><Printer size={13} /> Print is above the score. Tap a note to start from there.</span></div></div>}
    {lists && <Sheet title="Playlists" onClose={() => setLists(false)}>{lib.lists.map(l => <label key={l.id} className="check"><input type="checkbox" checked={l.items.includes(id)} onChange={() => inList(l.id, id)} />{l.name}</label>)}<form className="row tight" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget), n = String(f.get('n')).trim(); if (n) { addList(n, id); e.currentTarget.reset() } }}><input className="txt" name="n" placeholder="New playlist" aria-label="New playlist" /><button className="btn sm">Create</button></form></Sheet>}
  </div>
}

function ReportCard({ r, runs, tonic, onLoop, onAgain }: { r: Report; runs: { score: number }[]; tonic: number; onLoop: (bar: number) => void; onAgain: () => void }) {
  return <div className="panel report" role="status" {...hue(tonic)}><div className="row"><span className="huge" style={{ fontSize: 44 }}>{r.score}%</span>
    <dl><div><dt>Right notes</dt><dd>{r.hit} of {r.all}{r.wrong ? `, ${r.wrong} extra` : ''}</dd></div>{r.timing && <div><dt>Timing</dt><dd>{r.timing.pct}%{Math.abs(r.timing.mean) > 12 ? `, ${Math.abs(r.timing.mean)} ms ${r.timing.mean < 0 ? 'early' : 'late'}` : ', centred'}</dd></div>}{r.length && <div><dt>Note lengths</dt><dd>{r.length.pct}%</dd></div>}{r.L.n > 0 && <div><dt>Left hand</dt><dd>{r.L.pct}%</dd></div>}{r.R.n > 0 && <div><dt>Right hand</dt><dd>{r.R.pct}%</dd></div>}</dl>
    {runs.length > 1 && <svg className="spark" viewBox="0 0 120 40" role="img" aria-label={`Last ${runs.length} scores`}><polyline points={runs.slice(-20).map((x, i, a) => `${(i / Math.max(1, a.length - 1)) * 116 + 2},${38 - x.score * 0.36}`).join(' ')} /></svg>}
    <button className="btn go push" onClick={onAgain}>Play again</button></div>
    <p className="small">{r.advice.join(' ')}</p>{r.bars.length > 0 && r.score < 98 && <div className="row tight"><span className="small mute">Loop a hard spot:</span>{r.bars.map(b => <button key={b.bar} className="btn sm" onClick={() => onLoop(b.bar)}>Bar {b.bar}</button>)}</div>}</div>
}
