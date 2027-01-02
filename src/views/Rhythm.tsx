// Rhythm and timing: metronome, graded exercises, clapping, recognition and your own patterns.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Hand, Minus, Play, Plus, Save, Square, Trash2, Volume2 } from '../ui/icons'
import { Clock, atTime, audio, click, metro, playAt, tapTempo, toggleMetro } from '../audio/engine'
import { capture, onNote, type Capture } from '../audio/input'
import { PATTERNS, counts, markTaps, type Mark, type Pattern } from '../music/rhythm'
import { toXml } from '../notation/xml'
import { SheetMusic } from '../notation/Sheet'
import { credit, progress, say, setBest } from '../state'
import { library } from '../library'
import { Seg, Slide } from '../ui/kit'

type Tab = 'metro' | 'play' | 'listen' | 'make'
export function Rhythm() {
  const [tab, setTab] = useState<Tab>('play')
  return <><Seg label="Rhythm section" value={tab} onChange={setTab} options={[['play', 'Exercises'], ['listen', 'Name the rhythm'], ['make', 'Make your own'], ['metro', 'Metronome']]} />{tab === 'metro' ? <Metro /> : tab === 'play' ? <Drill list={PATTERNS} /> : tab === 'listen' ? <Which /> : <Make />}</>
}

function Metro() {
  const m = metro.use(s => s), set = (bpm: number) => metro.set({ bpm: Math.max(30, Math.min(260, bpm)) }), word = [[40, 'Largo'], [60, 'Larghetto'], [66, 'Adagio'], [76, 'Andante'], [108, 'Moderato'], [120, 'Allegro'], [168, 'Presto'], [999, 'Prestissimo']].filter(x => m.bpm >= (x[0] as number)).pop()?.[1] ?? 'Grave'
  return <div className="panel metro"><div className="beats big" aria-hidden="true">{Array.from({ length: m.beats }, (_, i) => <i key={i} className={m.on && m.beat === i ? 'on' : ''} />)}</div>
    <div className="row" style={{ justifyContent: 'center' }}><button className="btn icon" aria-label="Slower" onClick={() => set(m.bpm - 1)}><Minus size={18} /></button><span style={{ textAlign: 'center' }}><span className="huge num">{m.bpm}</span><br /><span className="mute">{word}</span></span><button className="btn icon" aria-label="Faster" onClick={() => set(m.bpm + 1)}><Plus size={18} /></button></div>
    <input type="range" aria-label="Tempo" min={30} max={260} value={m.bpm} onChange={e => set(+e.target.value)} style={{ width: '100%' }} />
    <div className="row" style={{ justifyContent: 'center' }}><button className={'btn ' + (m.on ? 'on' : 'go')} onClick={toggleMetro}>{m.on ? <Square size={17} /> : <Play size={17} />}{m.on ? 'Stop' : 'Start'}</button><button className="btn" onPointerDown={() => { const b = tapTempo(); if (b) set(b) }}>Tap tempo</button></div>
    <div className="row"><label className="row tight">Time signature<select className="btn sm" value={m.beats} onChange={e => metro.set({ beats: +e.target.value })}>{[1, 2, 3, 4, 5, 6, 7, 9, 12].map(b => <option key={b} value={b}>{b === 1 ? 'No accent' : `${b}/4`}</option>)}</select></label><label className="row tight">Between beats<select className="btn sm" value={m.sub} onChange={e => metro.set({ sub: +e.target.value })}><option value={1}>Nothing</option><option value={2}>Eighths</option><option value={3}>Triplets</option><option value={4}>Sixteenths</option></select></label><Slide label="Volume" min={0} max={1.5} step={0.05} value={m.vol} onChange={vol => metro.set({ vol })} show={v => Math.round(v * 100) + '%'} /></div>
    <label className="row tight">Test your inner pulse<select className="btn sm" value={m.mute} onChange={e => metro.set({ mute: +e.target.value })}><option value={0}>Always click</option>{[1, 2, 4].map(b => <option key={b} value={b}>Click {b} bar{b > 1 ? 's' : ''}, then {b} silent</option>)}</select></label><p className="small mute">The metronome keeps going on every page. Its button is at the top of the screen.</p></div>
}

const Grid = ({ p, mark, taps = [], bars = 1 }: { p: Pick<Pattern, 'meter' | 'hits' | 'sub'>; mark?: Mark | null; taps?: number[]; bars?: number }) => { const n = p.meter * bars, x = (b: number) => `${(b / n) * 97 + 1}%`
  return <div className="taps" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} className="beat" style={{ left: x(i) }} />)}{Array.from({ length: bars }, (_, b) => p.hits.map(h => { const e = mark?.each.find(q => Math.abs(q.want - b * p.meter - h) < 1e-6); return <i key={b + '-' + h} className={e ? (e.off === null ? 'missd' : Math.abs(e.off) < 60 ? 'good' : 'near') : ''} style={{ left: x(b * p.meter + h) }} /> }))}{taps.map((t, i) => <i key={'t' + i} className="tap" style={{ left: x(Math.max(0, t)) }} />)}</div> }
const playIt = (p: Pick<Pattern, 'meter' | 'hits'>, bpm: number, lead = true) => { const c = audio(), t = c.currentTime + 0.1, b = 60 / bpm; for (let i = 0; i < p.meter * (lead ? 2 : 1); i++) click(t + i * b, i % p.meter === 0); p.hits.forEach(h => playAt(72, t + ((lead ? p.meter : 0) + h) * b, 0.16, 0.85)) }

function Drill({ list }: { list: Pattern[] }) {
  const [lv, setLv] = useState(0), shown = list.filter(p => !lv || p.level === lv), [id, setId] = useState(shown[0].id), p = list.find(x => x.id === id) ?? list[0], [bpm, setBpm] = useState(76), best = progress.use(s => s.best)
  return <div className="cols rhythm"><div className="panel"><div className="row"><div><h2>{p.name}</h2><p className="mute">{p.tip}</p></div><span className="chip push">{p.meter}/4, level {p.level}</span></div><Trial p={p} bpm={bpm} onBpm={setBpm} /></div>
    <div className="panel"><Seg label="Level" value={lv} onChange={setLv} options={[[0, 'All'], [1, '1'], [2, '2'], [3, '3'], [4, '4']]} />{[...new Set(shown.map(x => x.group))].map(g => <div key={g} style={{ display: 'grid', gap: 6 }}><h3>{g}</h3><div className="row tight">{shown.filter(x => x.group === g).map(x => <button key={x.id} className={'btn sm ' + (x.id === id ? 'on' : '')} aria-pressed={x.id === id} onClick={() => setId(x.id)}>{x.name}{best['rhythm:' + x.id] !== undefined && <span className="num mute">{best['rhythm:' + x.id]}%</span>}</button>)}</div></div>)}</div></div>
}

/** Count in, play two bars, and mark them. */
export function Trial({ p, bpm, onBpm }: { p: Pattern; bpm: number; onBpm: (v: number) => void }) {
  const [on, setOn] = useState(false), [beat, setBeat] = useState(-99), [taps, setTaps] = useState<number[]>([]), [mark, setMark] = useState<Mark | null>(null), [staff, setStaff] = useState(false), [clap, setClap] = useState(false), start = useRef(0), clock = useRef<Clock | null>(null), got = useRef<number[]>([]), mic = useRef<Capture | null>(null), BARS = 2
  const stop = () => { clock.current?.stop(); clock.current = null; setOn(false); setBeat(-99) }
  useEffect(() => { stop(); setTaps([]); setMark(null) }, [p.id, p.hits.join()])
  useEffect(() => () => { stop(); mic.current?.stop() }, [])
  const hit = (late = 0) => { if (!clock.current) return; const c = audio(), b = ((c.currentTime - (c.outputLatency || 0) - late - start.current) * bpm) / 60; if (b > -0.4 && b < p.meter * BARS + 0.3) { got.current.push(b); setTaps([...got.current]) } }
  const hitRef = useRef(hit); hitRef.current = hit
  useEffect(() => { const a = onNote(() => hitRef.current()), k = (e: KeyboardEvent) => { if (e.code === 'Space' && !e.repeat && clock.current) { e.preventDefault(); hitRef.current() } }; addEventListener('keydown', k); return () => { a(); removeEventListener('keydown', k) } }, [])
  const finish = () => { stop(); const want = Array.from({ length: BARS }, (_, b) => p.hits.map(h => b * p.meter + h)).flat(), m = markTaps(want, got.current, bpm); setMark(m); credit('rhythm', undefined, 2); if (m.score > 0) setBest('rhythm:' + p.id, m.score) }
  const begin = () => { const c = audio(), total = p.meter * (BARS + 1); if (metro.get().on) toggleMetro(); got.current = []; setTaps([]); setMark(null); setOn(true); start.current = c.currentTime + 0.1 + (p.meter * 60) / bpm; clock.current = new Clock(() => 60 / bpm, (i, t) => { if (i < total) { click(t, i % p.meter === 0); atTime(t, () => setBeat(i - p.meter)) } if (i === total) atTime(t + 0.25, finish) }); clock.current.start(0.1) }
  // A clap is a sudden jump in loudness.
  const listen = async () => {
    if (mic.current) { mic.current.stop(); mic.current = null; setClap(false); return }
    try { let avg = 0.01, last = 0; mic.current = await capture('mic', x => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; const r = Math.sqrt(s / x.length), now = audio().currentTime; if (r > 0.03 && r > avg * 4 && now - last > 0.11) { last = now; hitRef.current(x.length / audio().sampleRate + 0.015) } avg += (r - avg) * 0.15 }); mic.current.onEnd = () => { mic.current = null; setClap(false) }; setClap(true); say('Clap along. Wear headphones, or the microphone will hear the click.') } catch (e) { say(e instanceof DOMException ? 'Microphone access was blocked.' : (e as Error).message) }
  }
  const xml = useMemo(() => { const ends = [...p.hits.slice(1), p.meter]; return toXml({ title: p.name, bpm, meter: p.meter, length: p.meter, chords: [], notes: p.hits.map((h, i) => ({ m: 71, t: h, d: Math.min(ends[i] - h, 2), hand: 'R' as const })) }, { key: { tonic: 0, mode: 'major' }, staves: 'treble' }) }, [p])
  const grid = counts(p.meter, p.sub)
  return <><div className="beats" aria-label={on && beat < 0 ? 'Count-in' : undefined}>{Array.from({ length: p.meter }, (_, i) => <i key={i} className={on && ((beat % p.meter) + p.meter) % p.meter === i ? 'on' : ''} />)}{on && beat < 0 && <span className="small mute">Count-in</span>}</div>
    <Grid p={p} mark={mark} taps={taps} bars={BARS} /><div className="countrow" aria-hidden="true">{[0, 1].flatMap(b => grid.map((g, i) => <span key={b + '-' + i} className={i % p.sub === 0 ? 'main' : ''} style={{ left: `${((b * p.meter + i / p.sub) / (p.meter * BARS)) * 97 + 1}%` }}>{g}</span>))}</div>
    {staff && <SheetMusic xml={xml} tools={false} title={false} />}
    <div className="row"><button className={'btn ' + (on ? '' : 'go')} onClick={on ? stop : begin}>{on ? 'Stop' : 'Start'}</button><button className="btn" disabled={on} onClick={() => playIt(p, bpm)}><Volume2 size={17} />Hear it</button><button className={'btn sm ' + (clap ? 'on' : '')} aria-pressed={clap} onClick={() => void listen()}><Hand size={15} />Clap with the microphone</button><button className={'btn sm ' + (staff ? 'on' : '')} aria-pressed={staff} onClick={() => setStaff(!staff)}>Written music</button></div>
    <Slide label="Tempo" min={40} max={180} value={bpm} onChange={v => !on && onBpm(v)} show={v => v + ' BPM'} />
    <button className="btn tappad" disabled={!on} onPointerDown={e => { e.preventDefault(); hit() }}>{on ? 'Tap here' : 'Tap pad, space bar or any piano key'}</button>
    {mark && <div role="status"><p><b>{mark.score}%.</b> {mark.good} of {mark.all} in the pocket{mark.extra ? `, ${mark.extra} extra` : ''}. {mark.each.every(e => e.off === null) ? 'No taps landed near the pattern.' : Math.abs(mark.mean) < 15 ? 'Your timing is centred.' : `You ${mark.mean < 0 ? 'rush' : 'drag'} by about ${Math.abs(mark.mean)} ms.`}</p>{mark.score >= 90 && bpm < 170 && <button className="btn sm" onClick={() => onBpm(Math.min(180, bpm + 8))}>Try it at {Math.min(180, bpm + 8)} BPM</button>}</div>}</>
}

function Which() {
  const [lv, setLv] = useState(1), make = (l: number) => { const pool = PATTERNS.filter(p => p.meter === 4 && p.level <= l + 1), a = [...pool].sort(() => Math.random() - 0.5).slice(0, 4); return { a, c: Math.floor(Math.random() * a.length) } }, [q, setQ] = useState(() => make(1)), [pick, setPick] = useState(-1), [s, setS] = useState({ ok: 0, n: 0 }), bpm = [84, 92, 100][lv - 1]
  const next = (l = lv) => { const n = make(l); setQ(n); setPick(-1); playIt(n.a[n.c], [84, 92, 100][l - 1]) }
  return <div className="panel"><div className="row"><Seg label="Level" value={lv} onChange={l => { setLv(l); setQ(make(l)); setPick(-1); setS({ ok: 0, n: 0 }) }} options={[[1, 'Easy'], [2, 'Medium'], [3, 'Hard']]} /></div><p className="mute">One bar of clicks, then a rhythm. Which one was it?</p>
    <div className="row"><button className="btn go" onClick={() => playIt(q.a[q.c], bpm)}><Volume2 size={17} />Play the rhythm</button>{pick >= 0 && <button className="btn" onClick={() => next()}>Next</button>}<span className="small mute" role="status">{pick >= 0 && (pick === q.c ? 'Correct. ' : `It was ${q.a[q.c].name}. `)}{s.n > 0 && `${s.ok} of ${s.n}`}</span></div>
    <div className="cols">{q.a.map((p, i) => <button key={p.id} className={`tile ${pick >= 0 && i === q.c ? 'btn-right' : pick === i ? 'btn-wrong' : ''}`} onClick={() => { if (pick >= 0) return; setPick(i); setS({ ok: s.ok + +(i === q.c), n: s.n + 1 }); credit('rhythm') }}><Grid p={p} />{pick >= 0 && <b>{p.name}</b>}</button>)}</div></div>
}

function Make() {
  const mine = library.use(s => s.beats), [meter, setMeter] = useState(4), [sub, setSub] = useState<2 | 3 | 4>(4), [set, setSet] = useState<Set<number>>(new Set([0, 3, 6, 8, 12])), [name, setName] = useState(''), [bpm, setBpm] = useState(80), n = meter * sub, hits = [...set].filter(i => i < n).sort((a, b) => a - b).map(i => i / sub), g = counts(meter, sub)
  const p: Pattern = { id: 'own', name: name || 'Your rhythm', group: '', level: 1, meter, sub, hits, tip: '' }
  return <div className="panel"><p>Tap the squares to build a rhythm, then practise it.</p><div className="row"><label className="row tight">Beats<select className="btn sm" value={meter} onChange={e => setMeter(+e.target.value)}>{[2, 3, 4, 5, 6, 7].map(x => <option key={x}>{x}</option>)}</select></label><Seg label="Division" value={sub} onChange={v => { setSub(v as 2); setSet(new Set([0])) }} options={[[2, 'Eighths'], [3, 'Triplets'], [4, 'Sixteenths']]} /></div>
    <div className="cells own" style={{ gridTemplateColumns: `repeat(${n}, minmax(26px, 1fr))` }}>{g.map((c, i) => <button key={i} className={'cell' + (i % sub === 0 ? ' b1' : '')} style={{ '--v': set.has(i) ? 1 : 0 } as React.CSSProperties} aria-pressed={set.has(i)} aria-label={`Beat ${Math.floor(i / sub) + 1} ${i % sub ? c : ''}`} onClick={() => setSet(s => { const x = new Set(s); if (x.has(i)) x.delete(i); else x.add(i); return x })}>{c}</button>)}</div>
    {hits.length ? <Trial p={p} bpm={bpm} onBpm={setBpm} /> : <p className="mute">Add at least one note.</p>}
    <form className="row tight" onSubmit={e => { e.preventDefault(); if (!hits.length) return; library.set(s => ({ beats: [...s.beats, { id: crypto.randomUUID().slice(0, 8), name: name.trim() || `Rhythm ${s.beats.length + 1}`, meter, hits }] })); setName(''); say('Rhythm saved.') }}><input className="txt" value={name} onChange={e => setName(e.target.value)} placeholder="Name this rhythm" aria-label="Name this rhythm" /><button className="btn sm"><Save size={15} />Save</button></form>
    {mine.map(b => <div key={b.id} className="item"><button className="t plain" onClick={() => { const d = ([2, 3, 4] as const).find(x => b.hits.every(h => Math.abs(h * x - Math.round(h * x)) < 0.01)) ?? 4; setMeter(b.meter); setSub(d); setSet(new Set(b.hits.map(h => Math.round(h * d)))) }}><b>{b.name}</b><span className="small mute">{b.meter} beats, {b.hits.length} notes</span></button><button className="btn icon sm bare" aria-label={`Delete ${b.name}`} onClick={() => library.set(s => ({ beats: s.beats.filter(x => x.id !== b.id) }))}><Trash2 size={16} /></button></div>)}</div>
}
