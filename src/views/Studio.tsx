// The recording studio: projects, transport, arranger and the panels below it.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { go, say, settings } from '../state'
import { CHORD_TYPES, chordName, keyName, mod12, pcName, spelling, transposeChord, type Chord, type Key } from '../music/theory'
import { STYLES, progressionChords } from '../music/styles'
import { readMidi } from '../music/pieces'
import { saveFile, safeName } from '../services/save'
import { ArrowLeft, AudioLines, Bookmark, Circle as Dot, Copy, Download, Drum, FolderOpen, Headphones, KeyboardMusic, Mic, Minus, Pause, Play, Plus, Redo2, Repeat, Scissors, SkipBack, SlidersHorizontal, Square, Timer, Trash2, Undo2, Users, WandSparkles } from '../ui/icons'
import { KeyPicker, Seg, Sheet, Slide, hue } from '../ui/kit'
import { closeRig, deck, inputLevel, level, live, midiFile, monitor, openRig, pause, playFrom, position, readyMic, record, releaseMic, render, seek, stop, stopRec, wav } from '../studio/engine'
import { finish, type Loud } from '../studio/master'
import { mp3 } from '../services/mp3'
import { LOOPS, LOOP_GENRES, type Loop } from '../drums/loops'
import { beatProject, fromLoop } from '../drums/beat'
import { addTake, autoBand, chordAt, edit, editClip, editTrack, endOf, findClip, listProjects, newProject, newTrack, openProject, packProject, quantize, redo, removeProject, saveProject, snapTo, splitClip, studio, takeOf, uid, undo, unpackProject, type ChordMark, type Clip, type Line, type MarkAt, type Project, type Track } from '../studio/model'
import { ClipPic, SNAPS, barBeat, clockOf, snapOf, ui, useFrame, type Tab } from '../studio/ui/parts'
import { NoteEditor } from '../studio/ui/Notes'
import { AudioEditor, FxPanel, Mixer, SoundPanel, makeFx } from '../studio/ui/Panels'
import { SOUNDS, TONES } from '../studio/sounds'
import { PLUGINS, CHAINS } from '../studio/fx'
import { audio } from '../audio/engine'

const open = async (p: Project) => { await saveProject(p).catch(() => {}); go('studio/' + p.id) }
function withBand(style: string, key: Key, bars = 8, name?: string): Project {
  const st = STYLES.find(s => s.id === style)!, p: Project = { ...newProject(name ?? `${st.name} in ${keyName(key)}`), key, bpm: st.bpm, meter: st.meter ?? 4, swing: Math.min(1, (st.swing ?? 0) * 1.5), tracks: [] }
  const q = { ...p, ...autoBand(p, style, 0, bars) }
  return { ...q, loop: [0, bars * p.meter], loopOn: true, master: { vol: 0, fx: [makeFx('comp', 'Glue'), makeFx('limit', 'Streaming')] } }
}

export interface Shell { piano: boolean; onPiano: () => void }
export function Studio({ id, ...s }: { id?: string } & Shell) { return id ? <Room key={id} id={id} {...s} /> : <Lobby /> }

function Lobby() {
  const key = settings.use(s => s.key), [list, setList] = useState<Project[] | null>(null), [gone, setGone] = useState(''), file = useRef<HTMLInputElement>(null)
  const load = () => void listProjects().then(setList, () => setList([]))
  useEffect(load, [])
  const sing = () => { const p = withBand('ballad', key, 8, 'Vocal session'), v = { ...newTrack('audio', 4, '', 'Lead vocal'), fx: CHAINS[0][1].map(([a, b]) => makeFx(a, b)) }; void open({ ...p, tracks: [...p.tracks, v], loopOn: false }) }
  const from = async (f: File) => { try { const b = await f.arrayBuffer(), p = /\.midi?$/i.test(f.name) ? midiProject(b, f.name) : await unpackProject(b); await open(p) } catch (e) { say((e as Error).message) } }
  return <div className="page lobby"><div className="head"><div><h1>Studio</h1><p className="mute">Record your piano, your voice and a full band, then mix it and export a finished song. {TONES.toLocaleString()} tones from {SOUNDS.length} instruments, and {PLUGINS.length} plugins, are built in.</p></div></div>
    <div className="tiles">
      <button className="tile" onClick={() => open(newProject())}><Plus size={22} /><h3>Empty project</h3><span className="small mute">One piano track, ready to record.</span></button>
      <button className="tile" onClick={() => { const p = newProject('New beat'), d = newTrack('drum', 1, 'afrobeats-kit.original'), k = newTrack('inst', 2, 'log-drum.original'); d.clips = [{ id: uid(), name: 'Beat', t: 0, len: 4, notes: [] }]; void open({ ...p, tracks: [d, k, ...p.tracks], loop: [0, 4], loopOn: true }) }}><Drum size={22} /><h3>Make a beat</h3><span className="small mute">Drum grid, bass and keys on a loop.</span></button>
      <button className="tile" onClick={sing}><Mic size={22} /><h3>Record a vocal</h3><span className="small mute">A ballad band in {keyName(key)} and a voice track with a full vocal chain.</span></button>
      <button className="tile" onClick={() => file.current!.click()}><FolderOpen size={22} /><h3>Open a file</h3><span className="small mute">A RitPiano project or a MIDI file.</span></button>
      <input ref={file} type="file" hidden accept=".ritproj,.mid,.midi" onChange={e => { if (e.target.files?.[0]) void from(e.target.files[0]); e.target.value = '' }} /></div>
    <section style={{ display: 'grid', gap: 12 }}><h2>Start with a band in {keyName(key)}</h2><div className="row tight">{STYLES.map(s => <button key={s.id} className="btn sm" onClick={() => open(withBand(s.id, key))}>{s.name}</button>)}</div></section>
    <section style={{ display: 'grid', gap: 8 }}><h2>Your projects</h2>{list && !list.length && <p className="empty">Projects you start are saved here by themselves.</p>}
      <div className="list">{list?.map(p => <div className="item" key={p.id}><i className="dotkey" {...hue(p.key.tonic)} /><button className="t plain" onClick={() => go('studio/' + p.id)}><b>{p.name}</b><span className="small mute">{keyName(p.key)}, {p.bpm} BPM, {p.tracks.length} track{p.tracks.length === 1 ? '' : 's'}, {clockOf(endOf(p), p.bpm).split('.')[0]}. Changed {new Date(p.updated).toLocaleDateString()}</span></button>
        {gone === p.id ? <><button className="btn sm" onClick={() => removeProject(p).then(load)}>Delete for good</button><button className="btn sm bare" onClick={() => setGone('')}>Keep</button></> : <button className="btn bare icon sm" aria-label={`Delete ${p.name}`} onClick={() => setGone(p.id)}><Trash2 size={17} /></button>}</div>)}</div></section>
  </div>
}
function midiProject(b: ArrayBuffer, name: string): Project {
  const s = readMidi(b, name.replace(/\.midi?$/i, '')), L = s.notes.filter(n => n.hand === 'L'), R = s.notes.filter(n => n.hand === 'R'), len = Math.ceil(s.length / s.meter) * s.meter
  const tr = [['Right hand', R], ['Left hand', L]].filter(x => x[1].length).map(([n, x], i): Track => ({ ...newTrack('inst', i, undefined, n as string), clips: [{ id: uid(), name: n as string, t: 0, len, notes: (x as typeof R).map(k => ({ m: k.m, t: k.t, d: k.d, v: k.v ?? 0.7 })) }] }))
  return { ...newProject(s.title), bpm: s.bpm, meter: s.meter, tracks: tr }
}

function Room({ id, ...s }: { id: string } & Shell) {
  const p = studio.use(s => (s.p?.id === id ? s.p : null)), [err, setErr] = useState('')
  useEffect(() => {
    let dead = false
    void (async () => {
      try { const had = studio.get().p, q = had?.id === id ? had : (await listProjects()).find(x => x.id === id); if (!q) throw new Error('This project isn’t on this device any more.'); if (dead) return; await openProject(q); if (dead) return; await openRig() } catch (e) { if (!dead) setErr((e as Error).message) }
    })()
    return () => { dead = true; closeRig() }
  }, [id])
  if (err) return <div className="page"><p className="empty">{err}<a className="btn" href="#/studio">Back to projects</a></p></div>
  return p ? <Desk p={p} {...s} /> : <div className="page"><p className="mute">Opening project</p></div>
}

async function importAudio(files: FileList | File[], at = 0) {
  for (const f of files) {
    if (/\.midi?$/i.test(f.name)) { try { const q = midiProject(await f.arrayBuffer(), f.name); edit(p => ({ tracks: [...p.tracks, ...q.tracks.map(t => ({ ...t, clips: t.clips.map(c => ({ ...c, t: c.t + at })) }))] })) } catch (e) { say((e as Error).message) } continue }
    try {
      say(`Importing ${f.name}`)
      const b = await audio().decodeAudioData(await f.arrayBuffer()), ref = await addTake(b), name = f.name.replace(/\.[^.]+$/, '')
      edit(p => { const t = p.tracks.find(x => x.id === studio.get().track && x.kind === 'audio'), c: Clip = { id: uid(), name, t: at, len: (b.duration * p.bpm) / 60, audio: { ref, off: 0, gain: 0, fi: 0.005, fo: 0.01 } }, n = { ...newTrack('audio', p.tracks.length, '', name), rev: 0, clips: [c] }; return { tracks: t ? p.tracks.map(x => (x === t ? { ...x, clips: [...x.clips, c] } : x)) : [...p.tracks, n] } })
    } catch { say(`${f.name} couldn’t be opened. Try MP3, WAV, M4A, OGG or FLAC.`) }
  }
}

function Desk({ p, piano, onPiano }: { p: Project } & Shell) {
  const { track, clip, past, future, saved } = studio.use(s => s), d = deck.use(s => s), u = ui.use(s => s), [sheet, setSheet] = useState<'' | 'export' | 'band' | 'input' | 'add' | 'loops'>(''), [rekey, setRekey] = useState<Key | null>(null), [tall, setTall] = useState(() => (innerHeight < 620 ? 220 : innerWidth < 700 ? 300 : innerHeight > 780 ? 396 : 330)), pos = useRef<HTMLSpanElement>(null), sec = useRef<HTMLSpanElement>(null)
  const t = p.tracks.find(x => x.id === track), cur = findClip(p, clip), file = useRef<HTMLInputElement>(null)
  useFrame(() => { const b = position(); if (pos.current) pos.current.textContent = d.rec === 'count' ? 'Ready' : barBeat(b, p.meter); if (sec.current) sec.current.textContent = clockOf(b, p.bpm) })
  useEffect(() => { if (t?.kind === 'audio') monitor(); else if (!p.tracks.some(x => x.monitor)) releaseMic() }, [track, t?.monitor])
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !(e.target instanceof HTMLInputElement && e.target.type === 'range' && e.code === 'Space')) return
      const c = e.ctrlKey || e.metaKey, key = e.key.toLowerCase()
      if (document.querySelector('.pop')) return
      if (e.code === 'Space') { e.preventDefault(); (document.activeElement as HTMLElement)?.blur(); if (d.rec !== 'off') void stopRec(); else if (deck.get().playing) pause(); else void playFrom() }
      else if (c && key === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo() } else if (c && key === 'y') { e.preventDefault(); redo() }
      else if (c && key === 'd') { e.preventDefault(); duplicate() } else if (c && key === 's') { e.preventDefault(); say('Your project saves itself as you work.') }
      else if (c) return
      else if (key === 'r') void record(); else if (key === 'b') split(); else if (key === 'q' && cur?.c.notes) editClip(clip, x => ({ notes: quantize(x.notes!, ui.get().grid || 0.25) })); else if (key === 'l' && e.shiftKey) edit(q => ({ loopOn: !q.loopOn }))
      else if (e.key === 'Delete' || e.key === 'Backspace') drop(); else if (e.key === 'Home') seek(0)
    }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  })
  const split = () => { if (!cur) return; const r = splitClip(cur.c, position(), 60 / p.bpm); if (!r) { say('Move the playhead inside the clip first.'); return } editTrack(cur.t.id, x => ({ clips: x.clips.flatMap(c => (c.id === clip ? r : [c])) })); studio.set({ clip: r[1].id }) }
  const duplicate = () => { if (!cur) return; const n = { ...cur.c, id: uid(), t: cur.c.t + cur.c.len }; editTrack(cur.t.id, x => ({ clips: [...x.clips, n] })); studio.set({ clip: n.id }) }
  const drop = () => { if (cur) { editTrack(cur.t.id, x => ({ clips: x.clips.filter(c => c.id !== clip) })); studio.set({ clip: '' }) } }
  const fill = () => { if (!cur) return; const end = Math.max(endOf(p), p.chords.at(-1) ? p.chords.at(-1)!.t + p.chords.at(-1)!.len : 0), c = cur.c, more: Clip[] = []; for (let a = c.t + c.len; a < end - 0.1 && more.length < 200; a += c.len) more.push({ ...c, id: uid(), t: a }); if (!more.length) { say('The clip already reaches the end of the song.'); return } editTrack(cur.t.id, x => ({ clips: [...x.clips.filter(k => k.id === c.id || k.t < c.t + c.len - 0.01), ...more] })) }
  const addClip = () => { if (!t || t.kind === 'audio') return; const at = Math.floor(position() / p.meter) * p.meter, c: Clip = { id: uid(), name: t.name, t: at, len: p.meter, notes: [] }; editTrack(t.id, x => ({ clips: [...x.clips, c] })); studio.set({ clip: c.id }); ui.set({ tab: 'edit' }) }
  const addMark = () => { const at = snapTo(position(), p.meter), names = ['Intro', 'Verse', 'Chorus', 'Verse 2', 'Chorus 2', 'Bridge', 'Last chorus', 'Outro'], all = p.marks ?? []; if (all.some(m => Math.abs(m.t - at) < 0.01)) { say('There’s already a marker here. Tap it to rename it.'); return } edit(() => ({ marks: [...all, { id: uid(), t: at, name: names.find(n => !all.some(m => m.name === n)) ?? `Part ${all.length + 1}` }].sort((a, b) => a.t - b.t) })) }
  const addTrack = (k: Track['kind']) => { const n = newTrack(k, p.tracks.length); if (k !== 'audio') n.clips = []; edit(q => ({ tracks: [...q.tracks, n] })); studio.set({ track: n.id, clip: '' }); ui.set({ tab: k === 'audio' ? 'fx' : 'sound', bus: false }); setSheet(''); if (k === 'audio') void readyMic() }
  const setKey = (k: Key) => { if (p.chords.length || p.tracks.some(x => x.kind === 'inst' && x.clips.length)) setRekey(k); else edit(() => ({ key: k })) }
  const moveKey = (k: Key) => { let s = mod12(k.tonic - p.key.tonic); if (s > 6) s -= 12; edit(q => ({ key: k, chords: q.chords.map(c => ({ ...c, c: transposeChord(c.c, s) })), tracks: q.tracks.map(x => (x.kind === 'inst' ? { ...x, clips: x.clips.map(c => ({ ...c, notes: c.notes?.map(n => ({ ...n, m: n.m + s })) })) } : x)) })); if (p.tracks.some(x => x.kind === 'audio' && x.clips.length)) say('Notes and chords moved. Recordings keep their original pitch; use Key Tune’s Shift to move a voice.') }
  const tabs: [Tab, string][] = [['edit', cur?.c.audio ? 'Recording' : t?.kind === 'drum' ? 'Drum grid' : t?.kind === 'audio' ? 'Recording' : 'Piano roll'], ['sound', 'Sound'], ['fx', 'Effects'], ['mix', 'Mixer']]
  const grip = useRef<{ y: number; h: number } | null>(null)
  return <div className="desk" onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.stopPropagation() } }} onDrop={e => { if (e.dataTransfer.files.length) { e.preventDefault(); e.stopPropagation(); void importAudio(e.dataTransfer.files, snapTo(position(), p.meter)) } }}>
    <div className="trans" role="toolbar" aria-label="Transport">
      <a className="btn bare icon sm" href="#/studio" aria-label="All projects"><ArrowLeft size={18} /></a>
      <input className="pname" aria-label="Project name" value={p.name} onChange={e => edit(() => ({ name: e.target.value }), 'name')} />
      <span className="row tight"><button className="btn bare icon sm" aria-label="Undo" disabled={!past.length} onClick={undo}><Undo2 size={18} /></button><button className="btn bare icon sm" aria-label="Redo" disabled={!future.length} onClick={redo}><Redo2 size={18} /></button></span>
      <span className="row tight deck"><button className="btn icon" aria-label="Back to start" onClick={() => { if (d.rec === 'off') seek(0) }}><SkipBack size={18} /></button>
        <button className="btn icon" aria-label="Stop" onClick={() => { if (d.rec !== 'off') void stopRec(); else stop() }}><Square size={17} /></button>
        <button className={'btn icon ' + (d.playing && d.rec === 'off' ? 'on' : 'go')} aria-label={d.playing ? 'Pause' : 'Play'} onClick={() => { if (d.rec !== 'off') void stopRec(); else if (d.playing) pause(); else void playFrom() }}>{d.playing ? <Pause size={19} /> : <Play size={19} />}</button>
        <button className={'btn icon rec' + (d.rec !== 'off' ? ' live' : '')} aria-label={d.rec !== 'off' ? 'Stop recording' : `Record on ${t?.name ?? 'track'}`} title="Record (R)" aria-pressed={d.rec !== 'off'} onClick={() => void record()}><Dot size={17} fill="currentColor" /></button></span>
      <span className="lcd num"><span ref={pos} /><small ref={sec} /></span>
      <label className="row tight small mute">BPM<input className="num2" type="number" min={30} max={260} step={1} key={p.bpm} defaultValue={Math.round(p.bpm * 100) / 100} onBlur={e => { const v = Math.max(30, Math.min(260, +e.target.value || p.bpm)); if (v !== p.bpm) setBpm(p, v) }} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} /></label>
      <select className="btn sm" aria-label="Time signature" value={p.meter} onChange={e => edit(() => ({ meter: +e.target.value }))}>{[2, 3, 4, 5, 6, 7].map(n => <option key={n} value={n}>{n}/4</option>)}</select>
      <KeyPicker label="Project key" value={p.key} onChange={setKey} />
      <span className="row tight"><button className={'btn icon sm ' + (p.loopOn ? 'on' : 'bare')} aria-label="Loop" title="Loop the marked bars" aria-pressed={p.loopOn} onClick={() => edit(q => ({ loopOn: !q.loopOn }))}><Repeat size={18} /></button>
        <button className={'btn icon sm ' + (d.click ? 'on' : 'bare')} aria-label="Click track" title="Click track" aria-pressed={d.click} onClick={() => deck.set({ click: !d.click })}><Timer size={18} /></button>
        <button className="btn icon sm bare" aria-label="Recording setup" title="Recording setup" onClick={() => setSheet('input')}><SlidersHorizontal size={18} /></button></span>
      <button className={'btn icon sm push ' + (piano ? 'on' : 'bare')} aria-label="Show piano" title="Show piano" aria-pressed={piano} onClick={() => { if (!piano && innerHeight < 900) ui.set({ tab: null }); onPiano() }}><KeyboardMusic size={18} /></button>
      <button className="btn sm" onClick={() => setSheet('band')}><Users size={16} />Add band</button>
      <button className="btn sm go" onClick={() => setSheet('export')}><Download size={16} />Export</button>
    </div>
    <div className="tools bar2"><label className="row tight small mute">Snap<select className="btn sm" value={u.snap} onChange={e => ui.set({ snap: +e.target.value })}>{SNAPS.map(([v, n]) => <option key={n} value={v}>{n}</option>)}</select></label>
      <span className="row tight"><button className="btn icon sm bare" aria-label="Zoom out" onClick={() => ui.set({ ppb: Math.max(4, u.ppb / 1.4) })}><Minus size={16} /></button><button className="btn icon sm bare" aria-label="Zoom in" onClick={() => ui.set({ ppb: Math.min(160, u.ppb * 1.4) })}><Plus size={16} /></button></span>
      <button className={'btn sm ' + (u.line ? 'on' : 'bare')} aria-pressed={u.line} title="Draw changes over time" onClick={() => { ui.set({ line: !u.line }); if (!u.line) say('Tap the selected track to add points. Drag to move, double-tap to remove.') }}>Automation</button>
      {u.line && <select className="btn sm" aria-label="What the line changes" value={u.lane} onChange={e => ui.set({ lane: e.target.value as 'vol' | Line })}><option value="vol">Volume</option><option value="pan">Pan</option><option value="cut">Filter</option><option value="rev">Reverb</option></select>}
      <button className="btn sm bare" title="Name this place in the song" onClick={addMark}><Bookmark size={15} />Marker</button>
      {cur ? <span className="row tight"><button className="btn sm" title="Split at the playhead (B)" onClick={split}><Scissors size={15} />Split</button><button className="btn sm" title="Ctrl+D" onClick={duplicate}><Copy size={15} />Duplicate</button><button className="btn sm" onClick={fill}><Repeat size={15} />Repeat to end</button><button className="btn sm" title="Delete" onClick={drop}><Trash2 size={15} />Delete</button></span> : t && t.kind !== 'audio' && <button className="btn sm" onClick={addClip}><Plus size={15} />New clip here</button>}
      <span className="push small mute wide" role="status">{d.busy || (d.rec !== 'off' ? `Recording on ${t?.name}` : saved ? 'Saved' : 'Saving')}</span></div>
    <Arranger p={p} onAdd={() => setSheet('add')} onBand={() => setSheet('band')} />
    <div className="lower" style={{ height: u.tab ? tall : undefined }}>
      <div className="tabs" role="tablist" onPointerDown={e => { if ((e.target as HTMLElement).closest('button')) return; grip.current = { y: e.clientY, h: tall }; e.currentTarget.setPointerCapture(e.pointerId) }} onPointerMove={e => grip.current && setTall(Math.max(170, Math.min(innerHeight * 0.68, grip.current.h + grip.current.y - e.clientY)))} onPointerUp={() => (grip.current = null)}>
        {tabs.map(([k, n]) => <button key={k} role="tab" aria-selected={u.tab === k} onClick={() => ui.set({ tab: u.tab === k ? null : k })}>{n}</button>)}<span className="small mute wide" style={{ marginLeft: 'auto' }}>{t?.name}</span></div>
      {u.tab && <div className="pane">{u.tab === 'edit' ? (cur?.c.notes ? <NoteEditor p={p} t={cur.t} c={cur.c} /> : cur?.c.audio ? <AudioEditor p={p} t={cur.t} c={cur.c} /> : <div className="empty"><p>{t?.kind === 'audio' ? 'Press record to capture your voice or instrument, or import a sound file.' : 'Select a clip to edit its notes, double-tap the track to draw a new one, or press record and play.'}</p>{t?.kind === 'audio' ? <button className="btn" onClick={() => file.current!.click()}><FolderOpen size={17} />Import audio</button> : t && <span className="row tight"><button className="btn" onClick={addClip}><Plus size={17} />New clip</button>{t.kind === 'drum' && <button className="btn" onClick={() => setSheet('loops')}><Repeat size={17} />Use a loop</button>}</span>}</div>)
        : u.tab === 'sound' ? (t ? <SoundPanel p={p} t={t} /> : null) : u.tab === 'fx' ? <FxPanel p={p} t={t} /> : <Mixer p={p} />}</div>}
    </div>
    <input ref={file} type="file" hidden multiple accept="audio/*,video/*,.mid,.midi" onChange={e => { if (e.target.files?.length) void importAudio([...e.target.files], snapTo(position(), p.meter)); e.target.value = '' }} />
    {sheet === 'add' && <Sheet title="Add a track" onClose={() => setSheet('')}><div className="list">
      <button className="item" onClick={() => addTrack('inst')}><KeyboardMusic size={20} /><span className="t"><b>Instrument</b><span className="small mute">Piano, guitar, strings, synths and more, played from any keyboard</span></span></button>
      <button className="item" onClick={() => addTrack('drum')}><Drum size={20} /><span className="t"><b>Drums</b><span className="small mute">A kit with a step grid</span></span></button>
      <button className="item" onClick={() => setSheet('loops')}><Repeat size={20} /><span className="t"><b>Drum loop</b><span className="small mute">{LOOPS.length} patterns you can change note by note</span></span></button>
      <button className="item" onClick={() => addTrack('audio')}><Mic size={20} /><span className="t"><b>Voice or live instrument</b><span className="small mute">Record from a microphone or audio interface</span></span></button>
      <button className="item" onClick={() => { setSheet(''); file.current!.click() }}><AudioLines size={20} /><span className="t"><b>Import audio or MIDI</b><span className="small mute">Beats, samples, stems and MIDI files</span></span></button></div></Sheet>}
    {sheet === 'loops' && <LoopSheet p={p} onClose={() => setSheet('')} />}{sheet === 'band' && <BandSheet p={p} onClose={() => setSheet('')} />}{sheet === 'export' && <ExportSheet p={p} onClose={() => setSheet('')} />}{sheet === 'input' && <InputSheet p={p} t={t} onClose={() => setSheet('')} />}
    {rekey && <Sheet title={`Change to ${keyName(rekey)}`} onClose={() => setRekey(null)}><p>Move every chord and note from {keyName(p.key)} to {keyName(rekey)}, or only tell the studio what key it’s already in?</p><div className="row"><button className="btn go" onClick={() => { moveKey(rekey); setRekey(null) }}>Move the music</button><button className="btn" onClick={() => { edit(() => ({ key: rekey })); setRekey(null) }}>Only change the label</button></div></Sheet>}
  </div>
}
/** Recordings don't stretch, so keep each one the same length in seconds. */
const setBpm = (p: Project, v: number) => { edit(() => ({ bpm: v, tracks: p.tracks.map(t => (t.kind === 'audio' ? { ...t, clips: t.clips.map(c => ({ ...c, len: (c.len * v) / p.bpm })) } : t)) })); if (p.tracks.some(t => t.kind === 'audio' && t.clips.length)) say('Tempo changed. Recordings keep their own speed.') }

// ── Arranger ──
const LANE = 34
function Arranger({ p, onAdd, onBand }: { p: Project; onAdd: () => void; onBand: () => void }) {
  const { ppb, snap: sv, line } = ui.use(s => s), { track, clip } = studio.use(s => s), rec = deck.use(s => s.rec), box = useRef<HTMLDivElement>(null), head = useRef<HTMLDivElement>(null), ghost = useRef<HTMLDivElement>(null), [wide, setWide] = useState(900), [chord, setChord] = useState<number | null>(null), [mark, setMark] = useState<MarkAt | null>(null), lane = ui.use(s => s.lane)
  const RULER = p.marks?.length ? 50 : 26
  const hw = wide < 620 ? 112 : 196, RH = wide < 620 ? 58 : 66, snap = snapOf(sv, p), end = Math.max(endOf(p), p.chords.at(-1) ? p.chords.at(-1)!.t + p.chords.at(-1)!.len : 0), beats = Math.max(end + p.meter * 8, (wide - hw) / ppb), spb = 60 / p.bpm, flats = spelling(p.key)
  useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setWide(e.contentRect.width)); o.observe(box.current!); return () => o.disconnect() }, [])
  useEffect(() => { const el = box.current!, i = p.tracks.findIndex(t => t.id === track), y = RULER + LANE + i * RH; if (i < 0) return; if (y < el.scrollTop + RULER + LANE) el.scrollTop = i * RH; else if (y + RH > el.scrollTop + el.clientHeight) el.scrollTop = y + RH - el.clientHeight }, [track])
  useFrame(() => {
    const b = position(), x = b * ppb, el = box.current!
    head.current!.style.transform = `translateX(${hw + x}px)`
    if (deck.get().playing && (x > el.scrollLeft + el.clientWidth - hw - 20 || x < el.scrollLeft)) el.scrollLeft = Math.max(0, x - 30)
    const g = ghost.current; if (g) { const a = live.from(), i = p.tracks.findIndex(t => t.id === live.track()); g.style.display = deck.get().rec === 'on' && i >= 0 ? '' : 'none'; g.style.transform = `translate(${hw + a * ppb}px, ${RULER + LANE + i * RH + 3}px)`; g.style.width = Math.max(0, (b - a) * ppb) + 'px' }
  })
  // ── Clips: one gesture handler for move, trim and stretch ──
  const drag = useRef<null | { id: string; kind: 'move' | 'l' | 'r'; x: number; y: number; c: Clip; on: boolean; row: number }>(null)
  const down = (e: React.PointerEvent, t: Track, c: Clip) => {
    e.stopPropagation()
    const was = clip === c.id, r = e.currentTarget.getBoundingClientRect(), x = e.clientX - r.left, edge = Math.min(10, r.width / 4)
    studio.set({ clip: c.id, track: t.id }); if (!ui.get().tab) ui.set({ tab: 'edit' }); else if (ui.get().tab === 'sound') ui.set({ tab: 'edit' })
    if (e.pointerType === 'touch' && !was) return // first touch selects, so the page can still be scrolled
    e.currentTarget.setPointerCapture(e.pointerId); drag.current = { id: c.id, kind: x < edge ? 'l' : x > r.width - edge ? 'r' : 'move', x: e.clientX, y: e.clientY, c, on: false, row: p.tracks.indexOf(t) }
  }
  const move = (e: React.PointerEvent) => {
    const k = drag.current
    if (!k) return
    const dx = (e.clientX - k.x) / ppb
    if (!k.on && Math.abs(e.clientX - k.x) < 4 && Math.abs(e.clientY - k.y) < 8) return
    k.on = true
    const g = e.altKey ? 0 : snap, c = k.c
    if (k.kind === 'r') { let len = Math.max(0.25, snapTo(c.t + c.len + dx, g) - c.t); if (c.audio) len = Math.min(len, maxLen(c, spb)); editClip(k.id, { len }, 'len') }
    else if (k.kind === 'l') { const t0 = Math.max(0, c.audio ? c.t - c.audio.off / spb : 0, Math.min(c.t + c.len - 0.25, snapTo(c.t + dx, g))), s = t0 - c.t; editClip(k.id, { t: t0, len: c.len - s, ...(c.audio ? { audio: { ...c.audio, off: Math.max(0, c.audio.off + s * spb) } } : { notes: c.notes!.map(n => ({ ...n, t: n.t - s })).filter(n => n.t >= 0) }) }, 'trim') }
    else {
      const t0 = Math.max(0, snapTo(c.t + dx, g)), to = p.tracks[Math.max(0, Math.min(p.tracks.length - 1, k.row + Math.round((e.clientY - k.y) / RH)))], now = findClip(studio.get().p, k.id)
      if (now && to.id !== now.t.id && to.kind === now.t.kind) { edit(q => ({ tracks: q.tracks.map(x => (x.id === now.t.id ? { ...x, clips: x.clips.filter(y => y.id !== k.id) } : x.id === to.id ? { ...x, clips: [...x.clips, { ...now.c, t: t0 }] } : x)) }), 'mv' + k.id); studio.set({ track: to.id }) } else editClip(k.id, { t: t0 }, 'mv')
    }
  }
  const beatOf = (e: React.MouseEvent) => (e.clientX - box.current!.getBoundingClientRect().left + box.current!.scrollLeft - hw) / ppb
  const make = (t: Track, b: number) => { if (t.kind === 'audio') return; const c: Clip = { id: uid(), name: t.name, t: Math.floor(b / p.meter) * p.meter, len: p.meter, notes: [] }; editTrack(t.id, x => ({ clips: [...x.clips, c] })); studio.set({ clip: c.id, track: t.id }); ui.set({ tab: 'edit' }) }
  const lp = useRef<{ x: number; b: number } | null>(null)
  const addChord = (b: number) => { const t = Math.floor(b / p.meter) * p.meter, next = p.chords.find(c => c.t > t); if (chordAt(p, t)) return; const m: ChordMark = { t, len: Math.min(p.meter, (next?.t ?? Infinity) - t), c: { root: p.key.tonic, type: p.key.mode === 'major' ? 'maj' : 'min' } }, all = [...p.chords, m].sort((a, c) => a.t - c.t); edit(() => ({ chords: all })); setChord(all.indexOf(m)) }
  const bars = Math.ceil(beats / p.meter), every = Math.max(1, 2 ** Math.ceil(Math.log2(34 / (ppb * p.meter))))
  return <div className="arr" ref={box} tabIndex={-1}>
    <div className="canvas" style={{ width: hw + beats * ppb, '--bar': ppb * p.meter + 'px', '--beat': ppb + 'px', '--hw': hw + 'px', '--rh': RH + 'px' } as React.CSSProperties}>
      <div className="ruler" style={{ height: 26 }}><div className="corner small mute">{wide < 620 ? '' : 'Bars'}</div>
        <div className="rl" title="Tap to move the playhead. Drag to mark a loop." onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); lp.current = { x: e.clientX, b: beatOf(e) } }} onPointerMove={e => { const k = lp.current; if (!k || Math.abs(e.clientX - k.x) < 8) return; const a = Math.max(0, snapTo(Math.min(k.b, beatOf(e)), snap || 1)), b = snapTo(Math.max(k.b, beatOf(e)), snap || 1); if (b > a) edit(() => ({ loop: [a, b], loopOn: true }), 'loop') }} onPointerUp={e => { if (lp.current && Math.abs(e.clientX - lp.current.x) < 8) seek(Math.max(0, snapTo(lp.current.b, snap && Math.min(snap, 1)))); lp.current = null }}>
          <i className={'loopz' + (p.loopOn ? ' on' : '')} style={{ left: p.loop[0] * ppb, width: (p.loop[1] - p.loop[0]) * ppb }} />{Array.from({ length: Math.ceil(bars / every) }, (_, i) => <span key={i} style={{ left: i * every * p.meter * ppb + 4 }}>{i * every + 1}</span>)}</div></div>
      {!!p.marks?.length && <div className="chl marks" style={{ height: 24 }}><div className="corner small mute">Parts</div><div className="rl">{p.marks.map((m, i) => <button key={m.id} style={{ left: m.t * ppb, width: Math.max(26, ((p.marks![i + 1]?.t ?? Math.max(end, m.t + p.meter)) - m.t) * ppb - 2) }} title="Tap to go here. Double-tap to change." onClick={() => seek(m.t)} onDoubleClick={() => setMark(m)} onContextMenu={e => { e.preventDefault(); setMark(m) }}>{m.name}</button>)}</div></div>}
      <div className="chl" style={{ height: LANE, top: RULER }}><div className="corner"><span className="small">Chords</span><button className="btn icon sm bare push" aria-label="Write chords or a band" title="Write chords or a band" onClick={onBand}><WandSparkles size={15} /></button></div>
        <div className="rl" onDoubleClick={e => addChord(beatOf(e))} onClick={e => { if (e.target === e.currentTarget) addChord(beatOf(e)) }}>{p.chords.map((c, i) => <button key={i} {...hue(c.c.root, { left: c.t * ppb, width: c.len * ppb - 2 })} onClick={() => setChord(i)}>{chordName(c.c, flats)}</button>)}{!p.chords.length && <span className="hintc small mute">Tap to place chords. They guide the piano roll, the band and “Follow chords”.</span>}</div></div>
      {p.tracks.map((t, ti) => <div key={t.id} className={'trk' + (t.id === track ? ' on' : '') + (t.mute ? ' mut' : '')} data-h="" style={{ height: RH, '--h': t.hue } as React.CSSProperties}>
        <TrackHead t={t} i={ti} n={p.tracks.length} slim={wide < 620} on={t.id === track} />
        <div className="rl" onPointerDown={() => studio.set({ track: t.id, clip: '' })} onDoubleClick={e => { if (!line) make(t, beatOf(e)) }}>
          {t.clips.map(c => <div key={c.id} role="button" tabIndex={0} aria-label={`${c.name}, bar ${Math.floor(c.t / p.meter) + 1}`} className={'clip' + (c.id === clip ? ' on' : '')} style={{ left: c.t * ppb, width: Math.max(6, c.len * ppb - 1), touchAction: c.id === clip ? 'none' : undefined }} onPointerDown={e => down(e, t, c)} onPointerMove={move} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)} onDoubleClick={e => e.stopPropagation()} onKeyDown={e => e.key === 'Enter' && studio.set({ clip: c.id, track: t.id })}><span>{c.name}</span><ClipPic c={c} spb={spb} /></div>)}
          {line && (t.id === track || (lane === 'vol' ? t.auto : t.lines?.[lane] ?? []).length > 0) && <AutoLine key={lane} lane={lane} t={t} ppb={ppb} beats={beats} h={RH} live={t.id === track} snap={snap} />}
        </div></div>)}
      <div className="addrow"><div className="corner"><button className="btn sm" onClick={onAdd}><Plus size={16} />{wide < 620 ? 'Track' : 'Add track'}</button></div></div>
      <div className="playhead" ref={head} /><div className="ghost" ref={ghost} style={{ height: RH - 7, display: 'none' }} key={rec} />
    </div>
    {mark && <MarkSheet p={p} m={mark} onClose={() => setMark(null)} />}{chord !== null && p.chords[chord] && <ChordSheet p={p} i={chord} onClose={() => setChord(null)} />}
  </div>
}
const maxLen = (c: Clip, spb: number) => { const b = takeOf(c.audio!.ref); return b ? (b.duration - c.audio!.off) / spb : c.len }
function TrackHead({ t, i, n, slim, on }: { t: Track; i: number; n: number; slim: boolean; on: boolean }) {
  const [name, setName] = useState<string | null>(null), [menu, setMenu] = useState(false), m = useRef<HTMLElement>(null), hold = useRef(0)
  useFrame(() => { hold.current = Math.max(level(t.id), hold.current * 0.92, on && t.kind === 'audio' && !deck.get().playing ? inputLevel() : 0); if (m.current) m.current.style.transform = `scaleY(${Math.min(1, Math.sqrt(hold.current))})` })
  const swap = (d: number) => edit(p => { const x = [...p.tracks]; [x[i], x[i + d]] = [x[i + d], x[i]]; return { tracks: x } }), done = () => { if (name?.trim()) editTrack(t.id, { name: name.trim() }); setName(null) }
  return <div className="corner th" onClick={() => studio.set({ track: t.id })}><i className="lv"><b ref={m} /></i>
    <div className="tn">{name !== null ? <input autoFocus value={name} aria-label="Track name" onChange={e => setName(e.target.value)} onBlur={done} onKeyDown={e => { if (e.key === 'Enter') done(); if (e.key === 'Escape') setName(null) }} /> : <button className="plain" title={t.name} onDoubleClick={() => setName(t.name)} onClick={() => { if (on) setMenu(true) }}>{t.name}</button>}
      <span className="row tight"><button className={'ms' + (t.mute ? ' m' : '')} aria-pressed={t.mute} aria-label={`Mute ${t.name}`} onClick={() => editTrack(t.id, { mute: !t.mute })}>M</button><button className={'ms' + (t.solo ? ' s' : '')} aria-pressed={t.solo} aria-label={`Solo ${t.name}`} onClick={() => editTrack(t.id, { solo: !t.solo })}>S</button>{t.kind === 'audio' && <button className={'ms' + (t.monitor ? ' s' : '')} aria-pressed={t.monitor} aria-label="Hear myself (use headphones)" title="Hear myself. Use headphones." onClick={() => { editTrack(t.id, { monitor: !t.monitor }); studio.set({ track: t.id }); if (!t.monitor) void readyMic() }}><Headphones size={13} /></button>}{!slim && <input type="range" aria-label={`${t.name} volume`} min={-60} max={12} step={0.5} value={t.vol} onChange={e => editTrack(t.id, { vol: +e.target.value }, 'vol')} />}</span></div>
    {menu && <Sheet title={t.name} onClose={() => setMenu(false)}><div className="list"><button className="item" onClick={() => { setMenu(false); setName(t.name) }}>Rename</button><button className="item" disabled={!i} onClick={() => swap(-1)}>Move up</button><button className="item" disabled={i === n - 1} onClick={() => swap(1)}>Move down</button><button className="item" onClick={() => { const c = { ...t, id: uid(), name: t.name + ' copy', clips: t.clips.map(x => ({ ...x, id: uid() })), fx: t.fx.map(x => ({ ...x, id: uid() })) }; edit(p => ({ tracks: p.tracks.flatMap(x => (x.id === t.id ? [x, c] : [x])) })); setMenu(false) }}>Duplicate track</button><button className="item" onClick={() => { setMenu(false); edit(p => ({ tracks: p.tracks.filter(x => x.id !== t.id) })); studio.set({ clip: '', track: studio.get().p!.tracks[0]?.id ?? '' }); say('Track removed. Undo brings it back.') }}>Remove track</button></div></Sheet>}
  </div>
}
function AutoLine({ t, lane, ppb, beats, h, live: on, snap }: { t: Track; lane: 'vol' | Line; ppb: number; beats: number; h: number; live: boolean; snap: number }) {
  const a = lane === 'vol' ? t.auto : t.lines?.[lane] ?? [], put = (n: Track['auto'], tag = '') => editTrack(t.id, lane === 'vol' ? { auto: n } : { lines: { ...t.lines, [lane]: n } }, tag), rest = lane === 'vol' || lane === 'cut' ? 1 : lane === 'pan' ? (t.pan + 1) / 2 : t.rev
  const y = (v: number) => 5 + (1 - v) * (h - 12), drag = useRef<number | null>(null), last = useRef({ t: 0, i: -1 })
  const d = a.length ? `M0 ${y(a[0].v)}` + a.map(q => `L${q.t * ppb} ${y(q.v)}`).join('') + `H${beats * ppb}` : `M0 ${y(rest)}H${beats * ppb}`
  const at = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return { t: Math.max(0, snapTo((e.clientX - r.left) / ppb, e.altKey ? 0 : Math.min(snap, 1))), v: Math.max(0, Math.min(1, 1 - (e.clientY - r.top - 5) / (h - 12))) } }
  return <svg className={'auto' + (on ? ' on' : '')} width={beats * ppb} height={h} aria-label="Automation line" onPointerDown={e => { if (!on) return; e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); const r = e.currentTarget.getBoundingClientRect(), x = e.clientX - r.left, yy = e.clientY - r.top, i = a.findIndex(q => Math.hypot(q.t * ppb - x, y(q.v) - yy) < 13), now = performance.now()
    if (i >= 0) { if (now - last.current.t < 320 && last.current.i === i) { put(a.filter((_, k) => k !== i)); return } last.current = { t: now, i }; drag.current = i; return }
    const q = at(e), n = [...a.filter(k => Math.abs(k.t - q.t) > 1e-6), q].sort((m, k) => m.t - k.t); put(n); drag.current = n.indexOf(q) }}
    onPointerMove={e => { const i = drag.current; if (i === null || !a[i]) return; const q = at(e); q.t = Math.max(i ? a[i - 1].t + 0.01 : 0, Math.min(i < a.length - 1 ? a[i + 1].t - 0.01 : Infinity, q.t)); put(a.map((k, j) => (j === i ? q : k)), 'auto') }} onPointerUp={() => (drag.current = null)}><path d={d} />{a.map((q, i) => <circle key={i} cx={q.t * ppb} cy={y(q.v)} r="5" />)}</svg>
}

// ── Sheets ──
function MarkSheet({ p, m, onClose }: { p: Project; m: MarkAt; onClose: () => void }) {
  const [name, setName] = useState(m.name), i = p.marks!.findIndex(x => x.id === m.id), end = p.marks![i + 1]?.t ?? endOf(p), len = end - m.t, save = () => { edit(q => ({ marks: q.marks!.map(x => (x.id === m.id ? { ...x, name: name.trim() || m.name } : x)) })); onClose() }
  /** Play a part twice: everything after it moves along. */
  const again = () => { edit(q => ({ tracks: q.tracks.map(t => ({ ...t, clips: t.clips.flatMap(c => { const e = c.t + c.len; if (e <= m.t + 0.01 || c.t < m.t - 0.01) return [c]; if (c.t >= end - 0.01) return [{ ...c, t: c.t + len }]; return [c, { ...c, id: uid(), t: c.t + len }] }) })), chords: q.chords.flatMap(c => (c.t < m.t - 0.01 ? [c] : c.t >= end - 0.01 ? [{ ...c, t: c.t + len }] : [c, { ...c, t: c.t + len }])).sort((a, b) => a.t - b.t), marks: q.marks!.flatMap(x => (x.t < end - 0.01 ? (x.id === m.id ? [x, { ...x, id: uid(), t: x.t + len }] : [x]) : [{ ...x, t: x.t + len }])).sort((a, b) => a.t - b.t) })); say(`${m.name} now plays twice.`); onClose() }
  return <Sheet title="Song part" onClose={onClose}><form className="row" onSubmit={e => { e.preventDefault(); save() }}><input className="txt" style={{ flex: 1, minHeight: 42 }} autoFocus value={name} aria-label="Name" onChange={e => setName(e.target.value)} /><button className="btn go">Save</button></form><div className="row tight">{['Intro', 'Verse', 'Pre-chorus', 'Chorus', 'Bridge', 'Praise break', 'Solo', 'Outro'].map(n => <button key={n} className="btn sm" onClick={() => setName(n)}>{n}</button>)}</div>
    <div className="row"><button className="btn" disabled={len <= 0} onClick={() => { edit(() => ({ loop: [m.t, end], loopOn: true })); seek(m.t); onClose() }}><Repeat size={16} />Loop this part</button><button className="btn" disabled={len <= 0} onClick={again}><Copy size={16} />Play it twice</button><button className="btn" onClick={() => { edit(q => ({ marks: q.marks!.filter(x => x.id !== m.id) })); onClose() }}><Trash2 size={16} />Remove marker</button></div></Sheet>
}
function LoopSheet({ p, onClose }: { p: Project; onClose: () => void }) {
  const [g, setG] = useState(''), [bars, setBars] = useState(4), at = Math.floor(position() / p.meter + 1e-6) * p.meter
  const add = (l: Loop) => {
    const b = beatProject(fromLoop(l), undefined, () => 0), one = l.steps / l.spb, notes = b.tracks.flatMap(t => t.clips.flatMap(c => c.notes!)).sort((x, y) => x.t - y.t), len = bars * p.meter, all = Array.from({ length: Math.ceil(len / one) }, (_, i) => notes.map(n => ({ ...n, t: n.t + i * one }))).flat().filter(n => n.t < len - 0.01), c: Clip = { id: uid(), name: l.name, t: at, len, notes: all }, cur = p.tracks.find(t => t.id === studio.get().track && t.kind === 'drum'), n = cur ?? { ...newTrack('drum', p.tracks.length, l.kit), clips: [] }
    edit(q => ({ tracks: cur ? q.tracks.map(t => (t.id === cur.id ? { ...t, clips: [...t.clips.filter(x => x.t + x.len <= at || x.t >= at + len), c] } : t)) : [...q.tracks, { ...n, clips: [c] }], ...(endOf(p) ? {} : { bpm: l.bpm }) })); studio.set({ track: n.id, clip: c.id }); ui.set({ tab: 'edit' }); onClose()
  }
  return <Sheet title="Drum loop" onClose={onClose}><div className="row"><select className="btn sm" aria-label="Genre" value={g} onChange={e => setG(e.target.value)}><option value="">All genres</option>{LOOP_GENRES.map(x => <option key={x}>{x}</option>)}</select><label className="row tight small">Length<select className="btn sm" value={bars} onChange={e => setBars(+e.target.value)}>{[1, 2, 4, 8, 16, 32].map(b => <option key={b} value={b}>{b} bar{b > 1 ? 's' : ''}</option>)}</select></label></div><p className="small mute">Placed at bar {at / p.meter + 1}, at your project’s tempo.</p><div className="list" style={{ maxHeight: 340, overflow: 'auto' }}>{LOOPS.filter(l => !g || l.genre === g).map(l => <button key={l.id} className="item" onClick={() => add(l)}><span className="t"><b>{l.name}</b><span className="small mute">{l.genre}, usually {l.bpm} BPM</span></span></button>)}</div></Sheet>
}
function ChordSheet({ p, i, onClose }: { p: Project; i: number; onClose: () => void }) {
  const m = p.chords[i], flats = spelling(p.key), room = (p.chords[i + 1]?.t ?? Infinity) - m.t, set = (c: Partial<ChordMark>) => edit(q => ({ chords: q.chords.map((x, k) => (k === i ? { ...x, ...c } : x)) }), 'ch' + i), pick = (c: Chord) => set({ c })
  return <Sheet title={`Chord at bar ${Math.floor(m.t / p.meter) + 1}`} onClose={onClose}>
    <div className="prog">{Array.from({ length: 12 }, (_, r) => mod12(p.key.tonic + r)).map(r => <button key={r} {...hue(r)} className={r === m.c.root ? 'cur' : ''} onClick={() => pick({ ...m.c, root: r, bass: undefined })}><b>{pcName(r, flats)}</b></button>)}</div>
    <div className="row"><label className="row tight">Type<select className="btn" value={m.c.type} onChange={e => pick({ ...m.c, type: e.target.value })}>{CHORD_TYPES.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
      <label className="row tight">Bass<select className="btn" value={m.c.bass ?? -1} onChange={e => pick({ ...m.c, bass: +e.target.value < 0 ? undefined : +e.target.value })}><option value={-1}>Root</option>{Array.from({ length: 12 }, (_, r) => <option key={r} value={r}>{pcName(r, flats)}</option>)}</select></label></div>
    <label className="row">Length<select className="btn" value={m.len} onChange={e => set({ len: Math.min(room, +e.target.value) })}>{[...new Set([1, 2, 3, p.meter, p.meter * 2, p.meter * 4, m.len])].filter(x => x <= room).sort((a, b) => a - b).map(x => <option key={x} value={x}>{x % p.meter ? `${x} beat${x === 1 ? '' : 's'}` : `${x / p.meter} bar${x === p.meter ? '' : 's'}`}</option>)}</select></label>
    <div className="row"><button className="btn go" onClick={onClose}>Done</button><button className="btn" onClick={() => { edit(q => ({ chords: q.chords.filter((_, k) => k !== i) })); onClose() }}><Trash2 size={16} />Remove</button></div></Sheet>
}
function BandSheet({ p, onClose }: { p: Project; onClose: () => void }) {
  const [style, setStyle] = useState('pop'), [bars, setBars] = useState(8), [from, setFrom] = useState(Math.floor(position() / p.meter)), [pr, setPr] = useState(-1), st = STYLES.find(s => s.id === style)!, list = st.progressions.filter(x => x.mode === p.key.mode), use = list.length ? list : st.progressions, flats = spelling(p.key), a = from * p.meter, has = p.chords.some(c => c.t < a + bars * p.meter && c.t + c.len > a)
  const laid = (): Project => { // write the chosen progression first, if any
    if (pr < 0) return p
    const g = use[pr], seq = progressionChords(g, p.key), per = Math.min(p.meter, g.beats ?? p.meter), end = a + bars * p.meter, m: ChordMark[] = []; for (let t = a, i = 0; t < end; t += per, i++) m.push({ t, len: Math.min(per, end - t), c: seq[i % seq.length] })
    return { ...p, chords: [...p.chords.filter(c => c.t + c.len <= a || c.t >= end), ...m].sort((x, y) => x.t - y.t) }
  }
  return <Sheet title="Add a band" onClose={onClose}>
    <p className="small mute">RitPiano writes drums, bass, chords and pads in your key as normal tracks, so you can change every note and sound.</p>
    <label className="row">Style<select className="btn" value={style} onChange={e => { setStyle(e.target.value); setPr(-1) }}>{STYLES.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select><span className="small mute">usually {st.bpm} BPM</span></label>
    <label className="row">Chords<select className="btn" value={pr} onChange={e => setPr(+e.target.value)}><option value={-1}>{has ? 'Use my chord track' : 'Choose for me'}</option>{use.map((x, i) => <option key={x.name} value={i}>{x.name}: {progressionChords(x, p.key).slice(0, 5).map(c => chordName(c, flats)).join(' ')}</option>)}</select></label>
    <div className="row"><label className="row tight">From bar<input className="num2" type="number" min={1} value={from + 1} onChange={e => setFrom(Math.max(0, (+e.target.value || 1) - 1))} /></label><label className="row tight">Length<select className="btn" value={bars} onChange={e => setBars(+e.target.value)}>{[4, 8, 12, 16, 24, 32, 64].map(b => <option key={b} value={b}>{b} bars</option>)}</select></label></div>
    <div className="row"><button className="btn go" onClick={() => { const q = laid(); edit(() => ({ ...autoBand(q, style, a, bars), ...(endOf(p) ? {} : { bpm: st.bpm, loop: [a, a + bars * p.meter] as [number, number] }) })); studio.set({ track: studio.get().p!.tracks.at(-1)!.id, clip: '' }); onClose() }}>Add the band</button><button className="btn" onClick={() => { const q = laid(); edit(() => ({ chords: pr < 0 && !has ? autoBand(p, style, a, bars).chords! : q.chords })); onClose() }}>Chords only</button></div>
  </Sheet>
}
function InputSheet({ p, t, onClose }: { p: Project; t?: Track; onClose: () => void }) {
  const d = deck.use(s => s), m = useRef<HTMLElement>(null)
  useEffect(() => { void readyMic(); return () => { if (!studio.get().p?.tracks.some(x => x.monitor)) releaseMic() } }, [])
  useFrame(() => { if (m.current) m.current.style.width = Math.min(100, Math.sqrt(inputLevel()) * 100) + '%' })
  return <Sheet title="Recording setup" onClose={onClose}>
    <label className="row">Microphone or interface<select className="btn" value={d.dev} onChange={e => { deck.set({ dev: e.target.value }); void readyMic() }}><option value="">System default</option>{d.devs.filter(x => x.id !== 'default').map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
    <div className="bar" aria-label="Input level"><i ref={m} style={{ width: 0, transition: 'none' }} /></div><p className="small mute">Sing at your loudest. The bar should come close to the end without staying there.</p>
    <label className="check"><input type="checkbox" checked={d.count} onChange={e => deck.set({ count: e.target.checked })} />Count in one bar before recording</label>
    {t?.kind === 'audio' && <label className="check"><input type="checkbox" checked={t.monitor} onChange={e => { editTrack(t.id, { monitor: e.target.checked }); void readyMic() }} />Hear myself through the effects (headphones only)</label>}
    <Slide label="Timing correction" min={-150} max={250} step={5} value={d.offset} onChange={offset => deck.set({ offset })} show={v => v + ' ms'} /><p className="small mute">If recordings land late, raise this. Bluetooth headphones often need 100 to 200 ms.</p>
    <Slide label="Swing" min={0} max={1} step={0.05} value={p.swing} onChange={swing => edit(() => ({ swing }), 'swing')} show={v => Math.round(v * 100) + '%'} />
  </Sheet>
}
function ExportSheet({ p, onClose }: { p: Project; onClose: () => void }) {
  const [busy, setBusy] = useState(''), [fmt, setFmt] = useState<'24' | '16' | 'mp3'>('24'), [loud, setLoud] = useState<Loud>('stream'), [done, setDone] = useState(''), name = safeName(p.name), empty = !endOf(p)
  const run = async (f: () => Promise<void>) => { stop(); setDone(''); try { await f() } catch (e) { say(`Export failed. ${(e as Error).message}`) } setBusy('') }
  const file = async (b: AudioBuffer, n: string) => saveFile(fmt === 'mp3' ? await mp3(b, 320, 1, f => setBusy(`Encoding ${Math.round(f * 100)}%`)) : wav(b, fmt === '24' ? 24 : 16), `${n}.${fmt === 'mp3' ? 'mp3' : 'wav'}`)
  const mix = () => run(async () => { setBusy('Mixing 0%'); const b = await render(p, undefined, f => setBusy(`Mixing ${Math.round(f * 100)}%`)); setBusy('Setting the level'); await new Promise(r => setTimeout(r, 30)); const m = finish(b, loud); await file(m.b, name); setDone(`Exported at ${m.lufs.toFixed(1)} LUFS.`) })
  const stems = () => run(async () => { const ts = p.tracks.filter(t => t.clips.length && !t.mute); for (const [i, t] of ts.entries()) { setBusy(`Track ${i + 1} of ${ts.length}`); await file(await render(p, t.id), `${name} - ${String(i + 1).padStart(2, '0')} ${safeName(t.name)}`); await new Promise(r => setTimeout(r, 250)) } })
  return <Sheet title="Export" onClose={onClose}>{empty && <p className="empty">There’s nothing to export yet. Record something first.</p>}
    <div className="row"><Seg label="Format" value={fmt} onChange={setFmt} options={[['24', 'WAV 24-bit'], ['16', 'WAV 16-bit'], ['mp3', 'MP3 320']]} /></div><label className="row">Loudness<select className="btn sm" value={loud} onChange={e => setLoud(e.target.value as Loud)}><option value="stream">Streaming services, -14 LUFS</option><option value="loud">Loud, -9 LUFS</option><option value="peak">Highest level without limiting</option><option value="none">Exactly as mixed</option></select></label>{done && <p role="status">{done}</p>}
    <div className="list">
      <button className="item" disabled={!!busy || empty} onClick={mix}><AudioLines size={20} /><span className="t"><b>{busy || 'Finished song'}</b><span className="small mute">Stereo {fmt === 'mp3' ? 'MP3' : 'WAV'}, {clockOf(endOf(p), p.bpm).split('.')[0]}</span></span></button>
      <button className="item" disabled={!!busy || empty} onClick={stems}><SlidersHorizontal size={20} /><span className="t"><b>Separate tracks</b><span className="small mute">One file per track, at mix level, for any other studio program</span></span></button>
      <button className="item" disabled={!!busy || empty} onClick={() => void saveFile(midiFile(p), `${name}.mid`)}><Music2 /><span className="t"><b>MIDI file</b><span className="small mute">All the notes, for Cubase, Logic, FL Studio and others</span></span></button>
      <button className="item" disabled={!!busy} onClick={() => run(async () => saveFile(await packProject(p), `${name}.ritproj`))}><FolderOpen size={20} /><span className="t"><b>Project file</b><span className="small mute">Backup, or carry on working on another device</span></span></button></div></Sheet>
}
const Music2 = () => <KeyboardMusic size={20} />
