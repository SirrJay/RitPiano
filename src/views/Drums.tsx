// Drums for practice, stage and studio: a playable kit, loops, a beat maker and external hardware.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Circle as Dot, Copy, Download, Drum, Grid3x3, ListMusic, Maximize, Pencil, Play, Plug, Plus, Redo2, Repeat, SlidersHorizontal, Square, Timer, Trash2, Undo2, Upload, X } from '../ui/icons'
import { Seg, Sheet, Slide } from '../ui/kit'
import { FxRack, SoundBrowser } from '../ui/Browser'
import { OutputPicker } from '../ui/Output'
import { KitArt, force, useFlash } from '../drums/KitArt'
import { LIVE, PADS, addSample, editPad, kit, load, openDrums, resetPads, setKit, strike } from '../drums/kit'
import { LOOPS, LOOP_GENRES } from '../drums/loops'
import { NO_MIX, beatProject, beats, deck, edit, editPat, fromLoop, laneName, loadBeats, newBeat, openBeat, pat, queueLoop, redoBeat, removeBeat, renderLoop, renderSong, resize, setVol, startBeat, stopBeat, tempo, toStudio, undoBeat, type Beat } from '../drums/beat'
import { jamming, toggleJam } from '../audio/tape'
import { connectMidi, input, midi } from '../audio/input'
import { midiFile, wav } from '../studio/engine'
import { soundName } from '../studio/sounds'
import { mp3 } from '../services/mp3'
import { safeName, saveFile } from '../services/save'
import { go, say } from '../state'

type Tab = 'kit' | 'pads' | 'loops' | 'beat' | 'setup'
const TABS: [Tab, React.ReactNode][] = [['kit', 'Kit'], ['pads', 'Pads'], ['loops', 'Loops'], ['beat', 'Beat maker'], ['setup', 'Setup']]
const dB = (v: number) => (v <= -40 ? 'Off' : `${v > 0 ? '+' : ''}${v} dB`), pct = (v: number) => Math.round(v * 100) + '%'

export function Drums({ sub }: { sub?: string }) {
  const tab = (TABS.find(t => t[0] === sub)?.[0] ?? 'kit') as Tab, k = kit.use(s => s), d = deck.use(s => s), jam = jamming.use(s => s.on), [pick, setPick] = useState(false), [pad, setPad] = useState(0), [editing, setEditing] = useState(false), box = useRef<HTMLDivElement>(null), [full, setFull] = useState(false)
  useEffect(openDrums, []); useEffect(() => { void loadBeats(); return () => { stopBeat(); if (jamming.get().on) void toggleJam() } }, [])
  useEffect(() => { const f = () => setFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f) }, [])
  useEffect(() => { if (!full) return; let w: WakeLockSentinel | null = null; const ask = () => { if (document.visibilityState === 'visible') void navigator.wakeLock?.request('screen').then(x => (w = x), () => {}) }; ask(); document.addEventListener('visibilitychange', ask); return () => { document.removeEventListener('visibilitychange', ask); void w?.release() } }, [full])
  const stage = async () => { if (full) { if (document.fullscreenElement) await document.exitFullscreen(); setFull(false); return } setFull(true); await box.current!.requestFullscreen?.().catch(() => {}) }
  const rec = async () => { const t = await toggleJam(); if (t) say('Your drumming is saved in Recordings.') }
  return <div className={'page fill drums' + (full ? ' onstage' : '')} ref={box}>
    <div className="row"><div className="row tight"><h1 className="wide" style={{ fontSize: 26 }}>Drums</h1><Seg label="Drums section" value={tab} onChange={t => go('drums/' + t)} options={TABS} /></div>
      <div className="row tight push"><button className={'btn rec' + (jam ? ' live' : '')} aria-pressed={jam} onClick={rec}><Dot size={15} fill="currentColor" />{jam ? 'Stop and save' : 'Record'}</button><button className={'btn icon ' + (full ? 'on' : '')} aria-label={full ? 'Leave stage mode' : 'Stage mode'} title="Stage mode: full screen, and the screen stays on" onClick={stage}>{full ? <X size={18} /> : <Maximize size={18} />}</button></div></div>
    {tab !== 'setup' && <Deck beat={tab === 'beat'} />}
    {(tab === 'kit' || tab === 'pads') && <>
      <div className="row"><button className="btn" onClick={() => setPick(true)}><Drum size={17} />{soundName(k.kit)}</button>{k.busy && <span className="small mute" role="status">Loading kit</span>}
        <Slide label="Level" min={-30} max={12} value={k.vol} onChange={vol => kit.set({ vol })} show={dB} /><Slide label="Room" min={0} max={0.8} step={0.01} value={k.room} onChange={room => kit.set({ room })} show={pct} />
        <button className={'btn sm ' + (editing ? 'on' : '')} aria-pressed={editing} onClick={() => setEditing(!editing)}><Pencil size={15} />{editing ? 'Done' : 'Edit drums'}</button></div>
      {editing && <p className="small">Tap a drum to change its sound, tuning, level or trigger.</p>}
      {tab === 'kit' ? <div className="kitbox"><KitArt onEdit={editing ? setPad : undefined} /></div> : <PadGrid onEdit={editing ? setPad : undefined} />}</>}
    {tab === 'loops' && <Loops />}{tab === 'beat' && <Maker />}{tab === 'setup' && <Setup onPad={setPad} />}
    {pick && <Sheet title="Choose a kit" onClose={() => setPick(false)}><SoundBrowser drum value={k.kit} height={340} onPick={id => { setKit(id); setTimeout(() => strike(38, 0.8), 350) }} />{k.kit !== LIVE && <button className="btn sm" onClick={() => setKit(LIVE)}>Back to the recorded kit</button>}</Sheet>}
    {pad > 0 && <PadSheet n={pad} onClose={() => { setPad(0); kit.set({ learn: 0 }) }} />}
    {d.count > 0 && <div className="countin" aria-live="assertive">{d.count}</div>}
  </div>
}

/** Transport shared by every drum tab, so a loop keeps playing under the kit. */
function Deck({ beat }: { beat: boolean }) {
  const d = deck.use(s => s), cur = beats.use(s => s.cur), bpm = tempo(), l = LOOPS.find(x => x.id === (d.queue || d.loop)), taps = useRef<number[]>([])
  const setBpm = (v: number) => { const x = Math.max(40, Math.min(240, v)); if (beat && !d.loop) { edit({ bpm: x }, 'bpm'); deck.set({ bpm: 0 }) } else deck.set({ bpm: x }) }
  const tap = () => { const n = performance.now(), a = taps.current; if (a.length && n - a[a.length - 1] > 2000) a.length = 0; a.push(n); if (a.length > 6) a.shift(); if (a.length > 2) setBpm(Math.round(60000 / ((a[a.length - 1] - a[0]) / (a.length - 1)))) }
  return <div className="row deckbar"><button className={'btn big ' + (d.on ? 'on' : 'go')} aria-label={d.on ? 'Stop' : 'Play'} onClick={() => (d.on ? stopBeat() : void startBeat())}>{d.on ? <Square size={19} /> : <Play size={21} />}</button>
    <span style={{ minWidth: 120 }}><b>{l ? l.name : d.on || beat ? cur.name : 'Beat: ' + cur.name}</b><br /><span className="small mute">{d.queue ? 'Starts on the next bar' : l ? l.genre : d.on && d.mode === 'song' ? `Section ${d.slot + 1}` : 'Your beat'}</span></span>
    <Slide label="Tempo" min={40} max={220} value={bpm} onChange={setBpm} show={v => v + ' BPM'} /><button className="btn sm" onClick={tap}>Tap</button><Slide label="Beat level" min={-30} max={10} value={d.vol} onChange={setVol} show={dB} />
    <button className={'btn icon sm ' + (d.click ? 'on' : '')} aria-label="Click" aria-pressed={d.click} onClick={() => deck.set({ click: !d.click })}><Timer size={16} /></button></div>
}

function PadGrid({ onEdit }: { onEdit?: (n: number) => void }) {
  const ref = useRef<HTMLDivElement>(null), pads = kit.use(s => s.pads); useFlash(ref)
  return <div className="padgrid" ref={ref}>{pads.map((p, i) => <button key={p.n} className="pad" data-h="" data-n={p.n} style={{ '--h': (i * 47) % 360 } as React.CSSProperties} onPointerDown={e => { e.preventDefault(); if (onEdit) return onEdit(p.n); const r = e.currentTarget.getBoundingClientRect(); strike(p.n, force(e, Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) / (r.height * 0.9))) }} onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); if (onEdit) onEdit(p.n); else strike(p.n, 0.85) } }}><b>{p.name}</b><span>{p.key.toUpperCase()}</span></button>)}</div>
}

function PadSheet({ n, onClose }: { n: number; onClose: () => void }) {
  const k = kit.use(s => s), p = k.pads.find(x => x.n === n)!, f = useRef<HTMLInputElement>(null), [other, setOther] = useState(false), set = (x: Partial<typeof p>) => editPad(n, x)
  return <Sheet title={p.name} onClose={onClose}>
    <button className="btn go" onPointerDown={() => strike(n, 0.85)}>Hit it</button>
    <Slide label="Level" min={-40} max={12} value={p.vol} onChange={v => set({ vol: v <= -40 ? -60 : v })} show={dB} /><Slide label="Pan" min={-1} max={1} step={0.05} value={p.pan} onChange={pan => set({ pan })} show={v => (Math.abs(v) < 0.03 ? 'Centre' : (v < 0 ? 'L ' : 'R ') + Math.round(Math.abs(v) * 100))} /><Slide label="Tuning" min={-12} max={12} value={p.tune} onChange={tune => set({ tune })} show={v => `${v > 0 ? '+' : ''}${v}`} /><Slide label="Ring" min={0.2} max={2} step={0.05} value={p.decay} onChange={decay => set({ decay })} show={pct} />
    <h3>Sound</h3><div className="row tight"><button className={'btn sm ' + (!p.sound && !p.smp ? 'on' : '')} onClick={() => set({ sound: '', smp: '' })}>Same as kit</button><button className={'btn sm ' + (p.sound ? 'on' : '')} onClick={() => setOther(!other)}>{p.sound ? soundName(p.sound) : 'From another kit'}</button><button className={'btn sm ' + (p.smp ? 'on' : '')} onClick={() => f.current!.click()}><Upload size={15} />{p.smp ? 'Your sample' : 'Use my own sample'}</button><input ref={f} type="file" hidden accept="audio/*" onChange={e => { if (e.target.files?.[0]) void addSample(n, e.target.files[0]); e.target.value = '' }} /></div>
    {other && <SoundBrowser drum value={p.sound || k.kit} height={190} onPick={id => { set({ sound: id, smp: '' }); void load().then(() => strike(n, 0.85)) }} />}
    <h3>Triggers</h3><div className="row tight"><button className={'btn sm ' + (k.learn === n ? 'on' : '')} onClick={() => { void connectMidi(true); kit.set({ learn: k.learn === n ? 0 : n }) }}>{k.learn === n ? 'Hit your pad now' : 'Learn from my drum pad'}</button><span className="small mute">MIDI {p.midi.join(', ') || 'none'}</span></div>
    <label className="row tight">Computer key<input className="num2" maxLength={1} value={p.key.toUpperCase()} onChange={e => { const key = e.target.value.toLowerCase(); kit.set(s => ({ pads: s.pads.map(x => (x.n === n ? { ...x, key } : key && x.key === key ? { ...x, key: '' } : x)) })) }} /></label>
    <label className="row tight">Choke group<select className="btn sm" value={p.choke} onChange={e => set({ choke: +e.target.value })}><option value={0}>None</option>{[1, 2, 3, 4].map(g => <option key={g} value={g}>Group {g}</option>)}</select><span className="small mute">A hit stops others in its group</span></label></Sheet>
}

function Loops() {
  const d = deck.use(s => s), [g, setG] = useState(''), [q, setQ] = useState(''), list = LOOPS.filter(l => (!g || l.genre === g) && (!q || `${l.name} ${l.genre}`.toLowerCase().includes(q.toLowerCase())))
  return <div className="scrolly"><div className="row tight"><label className="field slim"><input value={q} onChange={e => setQ(e.target.value)} placeholder={`Search ${LOOPS.length} loops`} aria-label="Search loops" /></label><select className="btn sm" aria-label="Genre" value={g} onChange={e => setG(e.target.value)}><option value="">All genres</option>{LOOP_GENRES.map(x => <option key={x}>{x}</option>)}</select><span className="small mute">Tap a loop to play it. Tap another and it changes on the next bar.</span></div>
    <div className="tiles">{list.map(l => { const on = d.on && d.loop === l.id; return <div key={l.id} className={'tile prow' + (d.queue === l.id ? ' queued' : '')} aria-pressed={on}><button className="plain" onClick={() => (on ? stopBeat() : (deck.set({ bpm: d.on ? tempo() : 0 }), void queueLoop(l)))}><h3>{l.name}</h3><span className="small mute">{l.genre}, {l.bpm} BPM</span></button><button className="btn icon sm bare" aria-label={`Edit ${l.name} in the beat maker`} title="Edit in the beat maker" onClick={() => { stopBeat(); deck.set({ bpm: 0 }); openBeat(fromLoop(l)); go('drums/beat') }}><Grid3x3 size={16} /></button></div> })}</div></div>
}

type Tool = 'hit' | 'accent' | 'ghost' | 'roll' | 'chance'
const TOOLS: [Tool, string, string][] = [['hit', 'Hit', 'Normal strength'], ['accent', 'Accent', 'Loud'], ['ghost', 'Ghost', 'Quiet'], ['roll', 'Roll', 'Tap again for 2, 3 or 4 strokes'], ['chance', 'Maybe', 'Plays half the time']]
function Maker() {
  const { cur: b, list, pat: pi, past, future } = beats.use(s => s), d = deck.use(s => s), p = b.pats[pi] ?? b.pats[0], [tool, setTool] = useState<Tool>('hit'), [sheet, setSheet] = useState<'' | 'open' | 'export' | 'kit' | 'mix' | 'lane'>(''), paint = useRef<{ n: number; on: boolean } | null>(null), [unused, setUnused] = useState<number[]>([])
  const set = (n: number, i: number, v: number) => editPat(q => ({ v: { ...q.v, [n]: Array.from({ length: q.steps }, (_, j) => (j === i ? v : q.v[n]?.[j] ?? 0)) } }), 'paint')
  const cell = (n: number, i: number, first: boolean) => {
    const v = p.v[n]?.[i] ?? 0
    if (tool === 'roll' || tool === 'chance') { if (!first) return; if (!v) set(n, i, 0.75); const key = tool, was = p[key][n]?.[i] ?? 0, nx = tool === 'roll' ? (was >= 4 ? 0 : Math.max(2, was + 1)) : was ? 0 : 0.5; editPat(q => ({ [key]: { ...q[key], [n]: Array.from({ length: q.steps }, (_, j) => (j === i ? nx : q[key][n]?.[j] ?? 0)) } })); return }
    const want = { hit: 0.75, accent: 1, ghost: 0.35 }[tool]
    if (first) { paint.current = { n, on: Math.abs(v - want) > 0.01 }; if (paint.current.on && !d.on) strike(n, want) }
    if (paint.current) set(n, i, paint.current.on ? want : 0)
  }
  const over = (e: React.PointerEvent) => { if (!paint.current) return; const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-c]'); if (!el) return; const [n, i] = el.dataset.c!.split(':').map(Number); if (n === paint.current.n && ((p.v[n]?.[i] ?? 0) > 0) !== paint.current.on) cell(n, i, false) }
  const lanes = useMemo(() => b.lanes, [b.lanes]), names = 'ABCDEFGHIJKLMNOP'
  return <div className="maker">
    <div className="row tight"><input className="pname" aria-label="Beat name" value={b.name} onChange={e => edit({ name: e.target.value }, 'name')} /><button className="btn icon sm bare" aria-label="Undo" disabled={!past.length} onClick={undoBeat}><Undo2 size={17} /></button><button className="btn icon sm bare" aria-label="Redo" disabled={!future.length} onClick={redoBeat}><Redo2 size={17} /></button>
      <button className="btn sm" onClick={() => setSheet('open')}><ListMusic size={15} />My beats</button><button className="btn sm" onClick={() => setSheet('kit')}><Drum size={15} />{soundName(b.kit)}</button><button className="btn sm" onClick={() => setSheet('mix')}><SlidersHorizontal size={15} />Mixer and effects</button>
      <button className={'btn sm rec' + (d.rec ? ' live' : '')} aria-pressed={d.rec} title="Play the kit and your hits land in this pattern" onClick={() => { if (d.rec) { deck.set({ rec: false }); return } stopBeat(); deck.set({ rec: true, mode: 'pattern', bpm: 0 }); void startBeat() }}><Dot size={13} fill="currentColor" />{d.rec ? 'Stop recording' : 'Record my playing'}</button>
      <button className="btn sm go push" onClick={() => setSheet('export')}><Download size={15} />Export</button></div>
    <div className="row tight"><Seg label="Tool" value={tool} onChange={setTool} options={TOOLS.map(([k, n]) => [k, n])} /><span className="small mute wide">{TOOLS.find(t => t[0] === tool)![2]}</span>
      <label className="row tight small push">Steps<select className="btn sm" value={p.steps} onChange={e => editPat(q => resize(q, +e.target.value))}>{(b.spb === 4 ? [8, 12, 16, 24, 32, 48, 64] : [6, 9, 12, 24, 48]).map(s => <option key={s}>{s}</option>)}</select></label>
      <label className="row tight small">Feel<select className="btn sm" value={b.spb} onChange={e => { const spb = +e.target.value as 3 | 4; edit(x => ({ spb, pats: x.pats.map(q => resize(q, spb === 3 ? 12 : 16)) })) }}><option value={4}>Straight</option><option value={3}>Triplet</option></select></label><Slide label="Swing" min={0} max={1} step={0.05} value={b.swing} onChange={swing => edit({ swing }, 'swing')} show={pct} /></div>
    <div className="gridbox" onPointerMove={over} onPointerUp={() => (paint.current = null)} onPointerLeave={() => (paint.current = null)}>
      {lanes.map(n => { const m = b.mix[[22, 26, 42, 44, 46].includes(n) ? 42 : n] ?? NO_MIX, g = [22, 26, 42, 44, 46].includes(n) ? 42 : n, mx = (f: Partial<typeof NO_MIX>) => edit(x => ({ mix: { ...x.mix, [g]: { ...(x.mix[g] ?? NO_MIX), ...f } } }))
        return <div key={n} className={'lane' + (m.mute ? ' mut' : '')}><div className="lname"><button className="plain" onPointerDown={() => strike(n, 0.85)}>{laneName(n)}</button><button className={'ms' + (m.mute ? ' m' : '')} aria-label={`Mute ${laneName(n)}`} aria-pressed={m.mute} onClick={() => mx({ mute: !m.mute })}>M</button><button className={'ms' + (m.solo ? ' s' : '')} aria-label={`Solo ${laneName(n)}`} aria-pressed={m.solo} onClick={() => mx({ solo: !m.solo })}>S</button></div>
          <div className="cells" style={{ gridTemplateColumns: `repeat(${p.steps}, minmax(24px, 1fr))` }}>{Array.from({ length: p.steps }, (_, i) => { const v = p.v[n]?.[i] ?? 0, r = p.roll[n]?.[i] ?? 0, c = p.chance[n]?.[i] ?? 0; return <button key={i} data-c={`${n}:${i}`} aria-label={`${laneName(n)}, step ${i + 1}`} aria-pressed={v > 0} className={`cell${i % b.spb === 0 ? ' b1' : ''}${d.step === i && !d.loop ? ' now' : ''}${c ? ' maybe' : ''}`} style={{ '--v': v } as React.CSSProperties} onPointerDown={e => { e.currentTarget.releasePointerCapture?.(e.pointerId); cell(n, i, true) }} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cell(n, i, true); paint.current = null } }}>{r > 1 ? r : ''}</button> })}</div></div> })}</div>
    <div className="row tight"><button className="btn sm" onClick={() => { setUnused(PADS.map(x => x.n).filter(n => !lanes.includes(n))); setSheet('lane') }}><Plus size={15} />Add a drum</button><button className="btn sm" onClick={() => edit(x => ({ lanes: x.lanes.filter(n => x.pats.some(q => q.v[n]?.some(Boolean))) }))}>Hide unused</button><button className="btn sm" onClick={() => editPat(() => ({ v: {}, roll: {}, chance: {} }))}><Trash2 size={15} />Clear pattern</button>
      <button className="btn sm" title="Nudge strengths so it feels played" onClick={() => editPat(q => ({ v: Object.fromEntries(Object.entries(q.v).map(([n, a]) => [n, a.map(v => (v ? Math.max(0.15, Math.min(1, v + (Math.random() - 0.5) * 0.22)) : 0))])) }))}>Humanise</button></div>
    <div className="panel"><div className="row tight"><h3>Patterns</h3>{b.pats.map((q, i) => <button key={i} className={'btn sm ' + (i === pi ? 'on' : '')} aria-pressed={i === pi} onClick={() => beats.set({ pat: i })}>{names[i]}</button>)}
      {b.pats.length < 16 && <><button className="btn sm" onClick={() => { edit(x => ({ pats: [...x.pats, pat(p.steps, names[x.pats.length])] })); beats.set({ pat: b.pats.length }) }}><Plus size={15} />New</button><button className="btn sm" onClick={() => { edit(x => ({ pats: [...x.pats, { ...p, name: names[x.pats.length] }] })); beats.set({ pat: b.pats.length }) }}><Copy size={15} />Copy {names[pi]}</button></>}
      {b.pats.length > 1 && <button className="btn sm bare" onClick={() => { edit(x => ({ pats: x.pats.filter((_, i) => i !== pi), chain: x.chain.filter(i => i !== pi).map(i => (i > pi ? i - 1 : i)) })); beats.set({ pat: Math.max(0, pi - 1) }) }}><Trash2 size={15} />Delete {names[pi]}</button>}</div>
      <div className="row tight"><h3>Song order</h3><Seg label="Play" value={d.mode} onChange={mode => deck.set({ mode })} options={[['pattern', 'Loop this pattern'], ['song', 'Play the song order']]} />{b.chain.map((c, i) => <button key={i} className={'btn sm ' + (d.on && d.mode === 'song' && d.slot % b.chain.length === i ? 'on' : '')} title="Tap to remove" aria-label={`Section ${i + 1}: pattern ${names[c]}. Remove`} onClick={() => edit(x => ({ chain: x.chain.filter((_, k) => k !== i) }))}>{names[c]}</button>)}<button className="btn sm" onClick={() => edit(x => ({ chain: [...x.chain, pi] }))}><Plus size={15} />Add {names[pi]}</button></div></div>
    {sheet === 'kit' && <Sheet title="Kit for this beat" onClose={() => setSheet('')}><SoundBrowser drum value={b.kit} onPick={id => edit({ kit: id })} /></Sheet>}
    {sheet === 'lane' && <Sheet title="Add a drum" onClose={() => setSheet('')}><div className="chips">{unused.map(n => <button key={n} className="btn sm" onClick={() => { strike(n, 0.8); edit(x => ({ lanes: x.lanes.includes(n) ? x.lanes : [...x.lanes, n] })); setUnused(u => u.filter(x => x !== n)) }}>{laneName(n)}</button>)}</div></Sheet>}
    {sheet === 'open' && <Sheet title="My beats" onClose={() => setSheet('')}><button className="btn go" onClick={() => { stopBeat(); openBeat(newBeat()); setSheet('') }}><Plus size={17} />New beat</button><div className="list">{list.map(x => <div key={x.id} className="item"><button className="t plain" onClick={() => { stopBeat(); openBeat(x); setSheet('') }}><b>{x.name}</b><span className="small mute">{x.bpm} BPM, {x.pats.length} pattern{x.pats.length > 1 ? 's' : ''}</span></button><button className="btn icon sm bare" aria-label={`Delete ${x.name}`} onClick={() => void removeBeat(x.id)}><Trash2 size={16} /></button></div>)}{!list.length && <p className="mute">Beats save themselves as you work.</p>}</div></Sheet>}
    {sheet === 'mix' && <Sheet title="Mixer and effects" onClose={() => setSheet('')}>{[...new Set(b.lanes.filter(n => b.pats.some(q => q.v[n]?.some(Boolean))).map(n => ([22, 26, 42, 44, 46].includes(n) ? 42 : n)))].map(g => { const m = b.mix[g] ?? NO_MIX, mx = (f: Partial<typeof NO_MIX>) => edit(x => ({ mix: { ...x.mix, [g]: { ...(x.mix[g] ?? NO_MIX), ...f } } }), 'mix' + g); return <div key={g}><h3>{g === 42 ? 'Hi-hats' : laneName(g)}</h3><Slide label="Level" min={-40} max={12} value={m.vol} onChange={v => mx({ vol: v <= -40 ? -60 : v })} show={dB} /><Slide label="Pan" min={-1} max={1} step={0.05} value={m.pan} onChange={pan => mx({ pan })} show={v => v.toFixed(2)} /><Slide label="Reverb" min={0} max={1} step={0.01} value={m.rev} onChange={rev => mx({ rev })} show={pct} /></div> })}<h3>Effects on the whole beat</h3><FxRack list={b.fx} set={fx => edit({ fx }, 'fx')} /></Sheet>}
    {sheet === 'export' && <Export b={b} pi={pi} name={names[pi]} onClose={() => setSheet('')} />}
  </div>
}

function Export({ b, pi, name, onClose }: { b: Beat; pi: number; name: string; onClose: () => void }) {
  const [busy, setBusy] = useState(''), file = safeName(b.name), step = (w: string) => (f: number) => setBusy(`${w} ${Math.round(f * 100)}%`), none = !b.pats.some(p => Object.values(p.v).some(a => a.some(Boolean)))
  const run = async (f: () => Promise<void>) => { stopBeat(); setBusy('Preparing'); try { await f() } catch (e) { say(`Export failed. ${(e as Error).message}`) } setBusy('') }
  const norm = (a: AudioBuffer) => { let m = 0; for (let c = 0; c < a.numberOfChannels; c++) for (const v of a.getChannelData(c)) m = Math.max(m, Math.abs(v)); return m ? 0.97 / m : 1 }
  const row = (t: string, s: string, f: () => Promise<void>) => <button className="item" disabled={!!busy || none} onClick={() => void run(f)}><span className="t"><b>{t}</b><span className="small mute">{s}</span></span></button>
  return <Sheet title="Export beat" onClose={onClose}>{none && <p className="empty">Add some hits first.</p>}{busy && <p role="status">{busy}</p>}<div className="list">
    {row('Full beat, WAV', 'The song order, 24-bit', async () => { const a = await renderSong(b, undefined, step('Mixing')); await saveFile(wav(a, 24, norm(a)), `${file}.wav`) })}
    {row('Full beat, MP3', '256 kbps, for phones and sharing', async () => { const a = await renderSong(b, undefined, step('Mixing')); await saveFile(await mp3(a, 256, norm(a), step('Encoding')), `${file}.mp3`) })}
    {row(`Loop of pattern ${name}, WAV`, 'Cut to length so it repeats without a gap', async () => { const a = await renderLoop(b, pi, step('Mixing')); await saveFile(wav(a, 24, norm(a)), `${file} loop ${name} ${b.bpm}bpm.wav`) })}
    {row('MIDI file', 'General MIDI drum notes for any other program', async () => saveFile(midiFile(beatProject(b, undefined, () => 0)), `${file}.mid`))}
    {row('Separate drums', 'One WAV for each drum', async () => { const p = beatProject(b, undefined, () => 0); for (const [i, t] of p.tracks.entries()) { setBusy(`Drum ${i + 1} of ${p.tracks.length}`); await saveFile(wav(await renderSong(b, t.id), 24), `${file} - ${safeName(t.name)}.wav`); await new Promise(r => setTimeout(r, 250)) } })}
    {row('Open in Studio', 'Every drum on its own track, ready for bass, keys and vocals', async () => { go('studio/' + (await toStudio(b))) })}</div></Sheet>
}

function Setup({ onPad }: { onPad: (n: number) => void }) {
  const k = kit.use(s => s), m = midi.use(s => s), d = deck.use(s => s), { midiState } = input.use(s => s), [sure, setSure] = useState(false)
  useEffect(() => { void connectMidi(true) }, [])
  return <div className="scrolly"><div className="cols">
    <div className="panel"><h2>Electronic kit or pads</h2><p>{midiState === 'none' ? 'This device can’t receive MIDI here. Use Chrome, Edge or the desktop app.' : m.ins.length ? `Connected: ${m.ins.map(p => p.name).join(', ')}` : 'Plug in an electronic drum kit, pad controller or trigger module by USB. It connects by itself.'}</p><div className="row"><button className="btn" onClick={() => void connectMidi()}><Plug size={17} />Look again</button><a className="btn" href="#/connect">All MIDI settings</a></div>
      {k.last && <p className="small" role="status">{k.last}</p>}<p className="small mute">Common Roland, Yamaha and Alesis notes are already mapped, with hi-hat pedal position and cymbal choking. If a pad plays the wrong drum, teach it below.</p>
      <label className="row tight">Touch<select className="btn sm" value={k.touch} onChange={e => kit.set({ touch: e.target.value as typeof k.touch })}><option value="soft">Light sticks</option><option value="normal">Normal</option><option value="hard">Heavy hitter</option><option value="full">Always full</option></select></label></div>
    <div className="panel"><h2>Speakers and latency</h2><OutputPicker /><p className="small mute">For an event, connect the computer’s headphone output or an audio interface to the mixer, pick it here, and switch on stage mode.</p></div>
    <div className="panel"><h2>Play other gear</h2><label className="row tight">MIDI output<select className="btn sm" value={m.out} onChange={e => midi.set({ out: e.target.value })}><option value="">None</option>{m.outs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label className="check"><input type="checkbox" checked={k.out} onChange={e => kit.set({ out: e.target.checked })} />Send hits and beats to a drum module or sampler</label><label className="check"><input type="checkbox" checked={d.clock} onChange={e => deck.set({ clock: e.target.checked })} />Send tempo clock, start and stop</label></div>
    <div className="panel"><h2>Kit effects</h2><FxRack list={k.fx} set={fx => kit.set({ fx })} /></div></div>
    <section className="panel"><div className="row"><h2>Drum map</h2>{sure ? <><button className="btn sm push" onClick={() => { resetPads(); setSure(false) }}>Reset every drum</button><button className="btn sm bare" onClick={() => setSure(false)}>Keep mine</button></> : <button className="btn sm push" onClick={() => setSure(true)}><Repeat size={15} />Reset</button>}</div><div className="tiles">{k.pads.map(p => <button key={p.n} className="tile" aria-pressed={k.learn === p.n} onClick={() => onPad(p.n)}><b>{p.name}</b><span className="small mute">MIDI {p.midi.join(', ') || 'none'}{p.key && `, key ${p.key.toUpperCase()}`}</span></button>)}</div></section></div>
}

