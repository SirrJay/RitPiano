import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, AudioLines, Download, Ear, ExternalLink, Pause, Pencil, Play, Repeat, SkipBack } from '../ui/icons'
import { clearStage, credit, go, say, settings, setBest, showNotes, stage } from '../state'
import { SOURCE_NAME, analyseAudio, getSong, loadAudio, mono, pending, putSong, ytSong, type Song } from '../services/songs'
import { FileTransport, VideoBlocked, YouTubeTransport, type Transport } from '../audio/transport'
import { searchYouTube, type Video } from '../services/youtube'
import { openSong } from './Songs'
import { LiveEar, canCaptureComputer, capture, holding, input, type Capture } from '../audio/input'
import { CHORD_TYPES, chordName, chordPcs, keyName, mod12, pcHue, pcName, roman, simplify, transposeChord, spelling, voiceLead, type Chord, type Spelling } from '../music/theory'
import type { ChordSeg } from '../analysis/dsp'
import { Diagram, KeyPicker, Seg, Sheet, Slide, hue } from '../ui/kit'
import { writeMidi } from '../music/pieces'
import { safeName, saveFile } from '../services/save'
import { addTake, newProject, newTrack, saveProject, uid } from '../studio/model'
import { chordsFrom } from '../studio/ui/Panels'

interface Bar { n: number; t0: number; t1: number; segs: { i: number; t0: number; t1: number; fresh: boolean }[] }
function makeBars(s: Song): Bar[] {
  const a = s.analysis!, cuts: number[] = []
  for (let i = a.downbeat; i < a.beats.length; i += a.beatsPerBar) cuts.push(a.beats[i])
  if (!cuts.length || cuts[0] > 0.3) cuts.unshift(0)
  cuts.push(a.duration)
  const bars: Bar[] = []
  for (let b = 0; b < cuts.length - 1; b++) {
    const t0 = cuts[b], t1 = cuts[b + 1]
    if (t1 - t0 < 0.15) continue
    const segs = a.chords.flatMap((c, i) => (c.t1 > t0 + 0.06 && c.t0 < t1 - 0.06 ? [{ i, t0: Math.max(t0, c.t0), t1: Math.min(t1, c.t1), fresh: c.t0 >= t0 - 0.06 }] : []))
    bars.push({ n: bars.length + 1, t0, t1, segs })
  }
  return bars
}
const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`

export function Player({ id }: { id: string }) {
  const [song, setSong] = useState<Song | null>(null), [other, setOther] = useState<Video[] | null>(null), [tr, setTr] = useState<Transport | null>(null), [step, setStep] = useState<{ m: string; p: number } | null>({ m: 'Opening', p: 0 }), [err, setErr] = useState('')
  const [playing, setPlaying] = useState(false), [cur, setCur] = useState(-1), [barI, setBarI] = useState(0), [rate, setRate] = useState(1), [loop, setLoop] = useState<[number, number] | null>(null), [loopPick, setLoopPick] = useState<number | null>(null), [arm, setArm] = useState(false)
  const [mode, setMode] = useState<'song' | 'keys'>('song'), [edit, setEdit] = useState<number | null>(null), [editing, setEditing] = useState(false), [score, setScore] = useState<{ hit: number; all: number }>({ hit: 0, all: 0 })
  const { simple, numerals, song: vol } = settings.use(s => s), video = useRef<HTMLVideoElement>(null), sound = useRef<AudioBuffer | null>(null), yt = useRef<HTMLDivElement>(null), head = useRef<HTMLDivElement>(null), nextBar = useRef<HTMLElement>(null), clock = useRef<HTMLSpanElement>(null), chart = useRef<HTMLDivElement>(null)
  const [live, setLive] = useState<{ c: Chord | null; on: boolean } | null>(null), cap = useRef<{ stop(save: boolean): void } | null>(null)
  const save = useCallback((s: Song) => { setSong(s); pending.set(s.id, s); void putSong(s).catch(() => say('Couldn’t save to your library. Storage may be full.')) }, [])

  // Load, analyse once, and keep the result.
  useEffect(() => {
    let dead = false, t: Transport | null = null, url = ''
    ;(async () => {
      const s = pending.get(id) ?? (await getSong(id).catch(() => undefined))
      if (!s) throw new Error('This song isn’t in your library any more.')
      if (dead) return
      setSong(s)
      if (s.source === 'youtube') {
        setStep({ m: 'Loading the video', p: 0.2 })
        const el = document.createElement('div'); yt.current!.replaceChildren(el)
        const y = await YouTubeTransport.create(el, s.id.slice(3)); t = y
        if (dead) return y.dispose()
        if (y.title && s.title !== y.title) { s.title = y.title; s.artist = y.author; setSong({ ...s }) }
        setTr(y)
      } else {
        const buf = await loadAudio(s, m => !dead && setStep({ m, p: 0.05 }))
        if (dead) return
        sound.current = buf
        if (s.isVideo && s.blob && video.current) { url = URL.createObjectURL(s.blob); video.current.src = url }
        t = await FileTransport.create(buf, s.isVideo ? video.current : null)
        if (dead) return t.dispose()
        setTr(t)
        if (!s.analysis) { const a = await analyseAudio(mono(buf), buf.sampleRate, (m, p) => !dead && setStep({ m, p })); if (!dead) save({ ...s, analysis: a }) }
      }
      if (!dead) setStep(null)
    })().catch(e => { if (!dead) { setErr((e as Error).message); setStep(null); const s = pending.get(id); if (e instanceof VideoBlocked && s && s.title !== 'YouTube video') void searchYouTube(`${s.title} ${/lyric|cover/i.test(s.title) ? '' : 'lyrics'}`.trim()).then(v => !dead && setOther(v.filter(x => 'yt-' + x.id !== id).slice(0, 6))).catch(() => {}) } })
    return () => { dead = true; cap.current?.stop(false); t?.dispose(); if (url) URL.revokeObjectURL(url); clearStage(); input.set({ shift: 0 }) }
  }, [id, save])

  const a = song?.analysis, orig = a?.key, playKey = song?.playKey ?? orig
  let shift = orig && playKey ? mod12(playKey.tonic - orig.tonic) : 0
  if (shift > 6) shift -= 12
  const follow = mode === 'song' && !!tr?.canPitch
  useEffect(() => { tr?.setPitch(follow ? shift : 0); input.set({ shift: follow ? 0 : -shift }) }, [tr, shift, follow])
  useEffect(() => { tr?.setRate(rate) }, [tr, rate])
  useEffect(() => { tr?.setLoop(loop) }, [tr, loop])
  useEffect(() => { if (tr) { const f = () => { setPlaying(tr.playing); if (!tr.playing) credit('songs', playKey, 1) }; tr.onState = f; f() } }, [tr, playKey])

  useEffect(() => { stage.set({ key: playKey ?? null }); return () => stage.set({ key: null }) }, [playKey?.tonic, playKey?.mode])
  const flats = playKey ? spelling(playKey) : true
  const shown = useMemo(() => (a?.chords ?? []).map(c => { if (c.root < 0) return null; const t = transposeChord(c, shift); return simple ? simplify(t) : ({ root: t.root, type: t.type, bass: t.bass } as Chord) }), [a, shift, simple])
  const hands = useMemo(() => { let p: number[] | null = null; return shown.map(c => (c ? [36 + mod12(c.bass ?? c.root) + (mod12(c.bass ?? c.root) < 4 ? 12 : 0), ...(p = voiceLead(c, p, 60))] : [])) }, [shown])
  const name = (c: Chord | null) => (!c ? 'N.C.' : numerals && playKey ? roman(c, playKey) : chordName(c, flats))
  const bars = useMemo(() => (a && song ? makeBars(song) : []), [a, song])

  // Follow the music every frame; touch React only when something visible changes.
  const nextI = useMemo(() => shown.findIndex((c, i) => i > cur && c !== null), [shown, cur])
  useEffect(() => {
    if (!tr || !a) return
    let raf = 0, last = -2, lb = -1, hit = false
    const st = { hit: 0, all: 0 }
    const f = () => {
      raf = requestAnimationFrame(f)
      const t = tr.time()
      if (head.current) head.current.style.transform = `translateX(${(t / a.duration) * head.current.parentElement!.clientWidth}px)`
      if (clock.current) clock.current.textContent = `${fmt(t)} / ${fmt(a.duration)}`
      let i = last >= 0 && a.chords[last]?.t0 <= t && a.chords[last].t1 > t ? last : a.chords.findIndex(c => t >= c.t0 && t < c.t1)
      if (i < 0) i = -1
      const n = a.chords.findIndex((c, k) => k > i && c.root >= 0)
      if (nextBar.current) nextBar.current.style.transform = `scaleX(${n < 0 ? 0 : Math.max(0, Math.min(1, (a.chords[n].t0 - t) / 4))})`
      if (tr.playing && i >= 0 && shown[i] && !hit && holding(chordPcs(simplify(shown[i]!)), false)) hit = true
      if (i !== last) {
        if (last >= 0 && i === last + 1 && shown[last] && tr.playing && (hit || st.all || input.get().held.size)) { st.all++; if (hit) st.hit++; setScore({ ...st }) }
        hit = false; last = i; setCur(i)
        if (i >= 0 && shown[i]) showNotes(hands[i]); else clearStage()
      }
      const b = bars.findIndex(x => t < x.t1)
      if (b !== lb) { lb = b; setBarI(b); const el = chart.current?.children[b] as HTMLElement | undefined, box = chart.current; if (el && box && box.scrollHeight > box.clientHeight + 4) box.scrollTo({ top: el.offsetTop - box.clientHeight / 2 + 30, behavior: 'smooth' }) }
    }
    f()
    return () => { cancelAnimationFrame(raf); if (st.all > 7) { setBest('song:' + id, Math.round((st.hit / st.all) * 100)); credit('songs', playKey, 2) } }
  }, [tr, a, shown, hands, bars, id])
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!tr || !a || (e.target instanceof HTMLElement && /INPUT|SELECT|BUTTON/.test(e.target.tagName))) return
      if (e.code === 'Space') { e.preventDefault(); if (tr.playing) tr.pause(); else tr.play() }
      if (e.code === 'ArrowLeft') tr.seek(tr.time() - 5)
      if (e.code === 'ArrowRight') tr.seek(tr.time() + 5)
    }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [tr, a])

  /** Chart a video by listening to it. Audio is placed on the video's own timeline, so pausing and seeking are fine. */
  const listen = async (src: 'computer' | 'mic') => {
    const y = tr as YouTubeTransport
    try {
      const dur = Math.min(y.duration || 600, 900)
      let c: Capture | null = null, buf: Float32Array | null = null, ptr = -1, heard = 0, far = 0
      const ear: { e: LiveEar | null } = { e: null }
      c = await capture(src, ch => {
        if (!c) return
        ear.e ??= new LiveEar(c.sampleRate, null, r => setLive({ c: r && { root: r.root, type: r.type }, on: true }))
        ear.e.feed(ch)
        if (!y.playing) return
        buf ??= new Float32Array(Math.ceil(dur * c.sampleRate))
        const want = Math.round(y.time() * c.sampleRate) - ch.length
        if (ptr < 0 || Math.abs(ptr - want) > c.sampleRate * 0.3) ptr = Math.max(0, want)
        if (ptr + ch.length < buf.length) buf.set(ch, ptr)
        ptr += ch.length; heard += ch.length; far = Math.max(far, ptr)
      })
      const stop = async (keep: boolean) => {
        if (!cap.current) return
        cap.current = null; c!.stop(); setLive(null); y.onEnded = undefined
        if (!keep) return
        y.pause()
        if (!buf || heard < c!.sampleRate * 8) return say('That was too short to chart. Let at least ten seconds play.')
        let pk = 0
        for (let i = 0; i < buf.length; i += 7) pk = Math.max(pk, Math.abs(buf[i]))
        if (pk < 0.003) return say('No sound came through. Share this tab with its audio switched on, or use the microphone.')
        setStep({ m: 'Working out the chords', p: 0.1 })
        try { const res = await analyseAudio(buf.slice(0, Math.min(far, buf.length)), c!.sampleRate, (m, p) => setStep({ m, p })); save({ ...song!, analysis: res }); y.seek(0) } catch (e) { say((e as Error).message) }
        setStep(null)
      }
      cap.current = { stop }
      c.onEnd = () => void stop(true); y.onEnded = () => void stop(true)
      setRate(1); setLoop(null); setLive({ c: null, on: true }); y.setRate(1); y.seek(0); y.play()
    } catch (e) { say(e instanceof DOMException ? 'Permission wasn’t given, so RitPiano can’t hear the video.' : (e as Error).message) }
  }

  const change = (i: number, c: ChordSeg | null) => { if (!a || !song) return; save({ ...song, analysis: { ...a, chords: a.chords.map((x, k) => (k === i && c ? c : x)) } }); setEdit(null) }
  const exportText = () => {
    const L = [`${song!.title}${song!.artist ? ' – ' + song!.artist : ''}`, `Key: ${keyName(playKey!)}   Tempo: ${Math.round(a!.bpm)} BPM   ${a!.beatsPerBar}/4`, '']
    for (let i = 0; i < bars.length; i += 4) L.push('| ' + bars.slice(i, i + 4).map(b => b.segs.map(s => (s.fresh || b === bars[i] ? name(shown[s.i]) : '%')).join(' ').padEnd(12)).join(' | ') + ' |')
    dl(new Blob([L.join('\n')], { type: 'text/plain' }), 'txt')
  }
  /** Open the song in the studio: the recording, its chords on the chord track, and tempo lined up to the bars. */
  const toStudio = async () => {
    if (!a || !song || !orig) return
    tr?.pause()
    const n = a.beats.length, fine = n > 8 ? (60 * (n - 1)) / (a.beats[n - 1] - a.beats[0]) : a.bpm, bpm = Math.abs(fine - Math.round(fine)) < 0.1 ? Math.round(fine) : Math.round(fine * 100) / 100, m = a.beatsPerBar, first = ((a.beats[a.downbeat] ?? 0) * bpm) / 60, off = Math.ceil(first / m - 0.02) * m - first, at = (t: number) => off + (t * bpm) / 60, buf = sound.current, len = (a.duration * bpm) / 60
    const chords = chordsFrom(a, at, off + len).map(c => (buf ? c : { ...c, c: transposeChord(c.c, shift) })), keys = { ...newTrack('inst', 1, undefined, 'My piano'), clips: buf ? [] : [{ id: uid(), name: 'Chords', t: 0, len: Math.ceil((off + len) / m) * m, notes: chords.flatMap(c => voiceLead(c.c, null, 60).map(k => ({ m: k, t: c.t, d: c.len * 0.96, v: 0.6 }))) }] }
    const t = { ...newTrack('audio', 0, '', song.title), rev: 0 }
    if (buf) t.clips = [{ id: uid(), name: song.title, t: Math.max(0, off), len: len + Math.min(0, off), audio: { ref: await addTake(buf), off: Math.max(0, -off) * (60 / bpm), gain: 0, fi: 0.005, fo: 0.01 } }]
    const p = { ...newProject(song.title), bpm, meter: m, key: buf ? orig : playKey!, chords, tracks: buf ? [keys, t] : [keys] }
    await saveProject(p); go('studio/' + p.id)
  }
  const dl = (b: Blob, ext: string) => void saveFile(b, `${safeName(song!.title)} chords.${ext}`)
  const pickLoop = (b: Bar) => { if (loopPick === null) { setLoopPick(b.t0); setLoop(null); return } const l: [number, number] = [Math.min(loopPick, b.t0), Math.max(b.t1, bars.find(x => x.t0 === loopPick)!.t1)]; setLoop(l); setLoopPick(null); tr!.seek(l[0]) }
  const c = cur >= 0 ? shown[cur] : null, n = nextI >= 0 ? shown[nextI] : null

  return <div className="page fill song">
    <div className="row"><button className="btn bare icon" aria-label="Back to songs" onClick={() => go('songs')}><ArrowLeft size={20} /></button>
      <div style={{ minWidth: 0, flex: 1 }}><h2 style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{song?.title ?? 'Opening song'}</h2>
        <span className="small mute">{[song?.artist, song && SOURCE_NAME[song.source]].filter(Boolean).join(' · ')}{song?.link && <> · <a href={song.link} target="_blank" rel="noreferrer">Original <ExternalLink size={12} /></a></>}</span></div>
      {orig && playKey && <div className="row"><span className="small mute wide">Song is in {keyName(orig)}. Play in</span><KeyPicker label="Play this song in" value={playKey} onChange={k => save({ ...song!, playKey: { tonic: k.mode === orig.mode ? k.tonic : mod12(k.tonic + (orig.mode === 'minor' ? 9 : 3)), mode: orig.mode } })} /></div>}
    </div>
    {err && <div className="empty"><p role="alert">{err}</p>{other && other.length > 0 && <><h3>Other uploads to try</h3><div className="list" style={{ width: '100%' }}>{other.map(v => <button key={v.id} className="item" onClick={() => openSong(ytSong(v.id, v.title, v.by))}><img className="art" src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" /><span className="t"><b>{v.title}</b><span className="small mute">{v.by}</span></span></button>)}</div></>}<button className="btn" onClick={() => go('songs')}>Choose another song</button></div>}
    {step && !err && <div className="panel" role="status"><p>{step.m}…</p><div className="bar"><i style={{ width: `${step.p * 100}%` }} /></div></div>}
    <div className="player">
      <div className="stagebox">
        {a && tr && <>
          <div className="nowrow">
            <div className="now-chord" {...hue(c?.root ?? playKey!.tonic)}><b>{cur < 0 && !playing ? 'Ready' : name(c)}</b>{c && <span className="wide"><span className="mute">{numerals ? chordName(c, flats) : roman(c, playKey!)}</span><br /><span className="small mute">{chordPcs(c).map(p => pcName(p, flats)).join(' ')}</span></span>}{c && <div className="dia"><Diagram notes={hands[cur].slice(1)} root={c.root} /></div>}</div>
            <div className="next" {...hue(n?.root ?? playKey!.tonic)}><span className="small mute">Next</span><b>{n ? name(n) : 'End'}</b><i ref={nextBar} /></div>
          </div>
          <Ribbon a={a} shift={shift} onSeek={t => tr.seek(t)} loop={loop} head={head} />
          <div className="row controls">
            <button className="btn icon" aria-label="Back to start" onClick={() => tr.seek(loop?.[0] ?? 0)}><SkipBack size={18} /></button>
            <button className="btn go big" aria-label={playing ? 'Pause' : 'Play'} onClick={() => (playing ? tr.pause() : tr.play())}>{playing ? <Pause size={22} /> : <Play size={22} />}</button>
            <span className="num small mute" ref={clock} style={{ minWidth: 88 }} />
            <Slide label="Speed" min={0.5} max={tr.canPitch ? 1.25 : 1.5} step={tr.canPitch ? 0.05 : 0.25} value={rate} onChange={setRate} show={v => Math.round(v * 100) + '%'} />
            <button className={'btn sm ' + (loop || arm ? 'on' : '')} onClick={() => { if (loop || arm) { setLoop(null); setLoopPick(null); setArm(false) } else { say('Tap the first bar to repeat, then the last.'); setArm(true) } }}><Repeat size={16} />{loop ? 'Clear loop' : arm ? (loopPick === null ? 'Tap first bar' : 'Tap last bar') : 'Loop'}</button>
            {score.all > 0 && <span className="chip num" data-h="">You played {score.hit} of {score.all} chords</span>}
          </div>
          <div className="chart" ref={chart}>{bars.map((b, bi) => <div key={b.n} className={`barbox ${bi === barI ? 'cur' : ''} ${loop && b.t0 >= loop[0] - 0.01 && b.t1 <= loop[1] + 0.01 ? 'looped' : ''}`}>
            {b.segs.map((s, k) => { const ch = shown[s.i], h = hue(ch?.root ?? 0, { flex: s.t1 - s.t0 }); return <button key={k} {...h} className={`seg-c ${!s.fresh ? 'more' : ''} ${!ch ? 'nc' : ''} ${s.i === cur ? 'cur' : ''} ${ch && a.chords[s.i].conf < 0.55 ? 'low' : ''}`} aria-label={`Bar ${b.n}, ${name(ch)}`} title={ch && a.chords[s.i].conf < 0.55 ? 'Less certain. Edit it if it sounds wrong.' : undefined}
              onClick={() => (arm ? (pickLoop(b), loopPick !== null && setArm(false)) : editing ? setEdit(s.i) : tr.seek(s.t0 + 0.01))}>{s.fresh || bi % 4 === 0 ? name(ch) : ''}</button> })}
          </div>)}</div>
        </>}
        {!a && tr && song?.source === 'youtube' && !step && <div className="panel" {...hue(live?.c?.root ?? 0)}>
          {live ? <><div className="row"><span className="huge">{live.c ? chordName(live.c) : 'Listening'}</span></div><p className="mute">These are live chords. Let the song play through, then RitPiano builds the full chart with bars, beat and key. You can stop early.</p><div className="row"><button className="btn go" onClick={() => cap.current?.stop(true)}>Finish and build chart</button><button className="btn bare" onClick={() => cap.current?.stop(false)}>Cancel</button></div></>
            : <><h2>Chart this video</h2><p className="mute">RitPiano listens while the video plays and shows chords live. Afterwards the chart is saved, so next time it’s ready from the first bar. The sound itself isn’t kept.</p><div className="row">{canCaptureComputer() && <button className="btn go" onClick={() => listen('computer')}><Ear size={18} />Listen to this tab</button>}<button className={'btn ' + (canCaptureComputer() ? '' : 'go')} onClick={() => listen('mic')}>Listen through the microphone</button></div>{canCaptureComputer() && !window.rit && <p className="small mute">Your browser will ask what to share. Choose this tab and keep “Share tab audio” on.</p>}</>}
        </div>}
      </div>
      <div className="side">
        <div className="video" style={{ display: song?.source === 'youtube' || song?.isVideo ? undefined : 'none' }}><video ref={video} playsInline muted hidden={!song?.isVideo} /><div ref={yt} style={{ height: '100%', display: song?.source === 'youtube' ? undefined : 'none' }} /></div>
        {a && orig && <>
          <div className="panel"><h3>Chart</h3>
            <Seg label="Chord detail" value={simple ? 's' : 'f'} onChange={v => settings.set({ simple: v === 's' })} options={[['f', 'Full chords'], ['s', 'Simple chords']]} />
            <Seg label="Chord names" value={numerals ? 'n' : 'l'} onChange={v => settings.set({ numerals: v === 'n' })} options={[['l', 'Letters'], ['n', 'Numerals']]} />
            {shift !== 0 && <><h3>Playing in {keyName(playKey!)}</h3>{tr?.canPitch && <Seg label="How to change key" value={mode} onChange={setMode} options={[['song', 'Shift the song'], ['keys', 'Shift my piano']]} />}<p className="small mute">{follow ? 'The recording is moved into your key.' : `The recording stays in ${keyName(orig)}. Play the ${keyName(playKey!)} shapes you see, and this piano sounds in the song’s key. This needs the on-screen or a MIDI keyboard.`}</p></>}
            <Slide label="Song volume" min={0} max={1} step={0.05} value={vol} onChange={v => settings.set({ song: v })} show={v => Math.round(v * 100) + '%'} />
          </div>
          <div className="panel"><h3>About this song</h3>
            <p className="small">{keyName(orig)}, {a.keyConf > 0.6 ? 'clear' : a.keyConf > 0.3 ? 'fairly clear' : 'uncertain'}. {Math.round(a.bpm)} BPM in {a.beatsPerBar}/4{Math.abs(a.tuning) > 0.12 ? `. Tuned ${Math.round(Math.abs(a.tuning) * 100)} cents ${a.tuning > 0 ? 'sharp' : 'flat'} of standard` : ''}.</p>
            {a.keySegs.length > 1 && <p className="small">Key changes: {a.keySegs.map(s => `${keyName(s.key)} at ${fmt(s.t0)}`).join(', ')}.</p>}
            <div className="row tight"><span className="small mute">Sounds wrong? Try</span>{a.keyAlts.slice(1, 4).map(g => <button key={keyName(g.key)} className="btn sm" {...hue(g.key.tonic)} onClick={() => save({ ...song!, playKey: undefined, analysis: { ...a, key: g.key, keyAlts: [g, ...a.keyAlts.filter(x => x !== g)] } })}>{keyName(g.key)}</button>)}</div>
            <Used chords={shown} segs={a.chords} name={name} />
          </div>
          <div className="panel"><button className="btn" onClick={() => toStudio().catch(() => say('This song couldn’t be opened in the studio. Storage may be full.'))}><AudioLines size={17} />Open in Studio</button><div className="row tight">{song?.source === 'youtube' && <button className="btn sm" onClick={() => { tr?.pause(); save({ ...song, analysis: undefined, playKey: undefined }) }}><Ear size={15} />Listen again</button>}<button className={'btn sm ' + (editing ? 'on' : '')} onClick={() => { setEditing(!editing); if (!editing) say('Tap any chord in the chart to correct it.') }}><Pencil size={15} />{editing ? 'Done editing' : 'Correct chords'}</button><button className="btn sm" onClick={exportText}><Download size={15} />Text</button><button className="btn sm" onClick={() => dl(writeMidi(a.chords.flatMap((x, i) => (shown[i] ? [{ t0: x.t0, t1: x.t1, notes: hands[i] }] : [])), Math.round(a.bpm)), 'mid')}><Download size={15} />MIDI</button><button className="btn sm wide" onClick={() => print()}>Print</button></div><p className="small mute">Faded chords are less certain. Trust your ear and correct them.</p></div>
        </>}
      </div>
    </div>
    {edit !== null && a && <EditChord seg={a.chords[edit]} shift={shift} flats={flats} onClose={() => setEdit(null)} onSave={x => change(edit, x)} />}
  </div>
}

function Used({ chords, segs, name }: { chords: (Chord | null)[]; segs: ChordSeg[]; name: (c: Chord | null) => string }) {
  const m = new Map<string, { c: Chord; d: number }>()
  chords.forEach((c, i) => { if (!c) return; const k = name(c), d = segs[i].t1 - segs[i].t0; m.set(k, { c, d: (m.get(k)?.d ?? 0) + d }) })
  return <div className="row tight" aria-label="Chords used">{[...m].sort((a, b) => b[1].d - a[1].d).slice(0, 10).map(([k, { c }]) => <button key={k} className="btn sm" {...hue(c.root, { color: 'var(--tone)' })} onClick={() => showNotes(voiceLead(c, null, 60))}>{k}</button>)}</div>
}
function EditChord({ seg, shift, flats, onClose, onSave }: { seg: ChordSeg; shift: number; flats: Spelling; onClose: () => void; onSave: (s: ChordSeg) => void }) {
  const [root, setRoot] = useState(mod12(Math.max(0, seg.root) + shift)), [type, setType] = useState(seg.type), [none, setNone] = useState(seg.root < 0)
  return <Sheet title="Correct this chord" onClose={onClose}>
    <div className="prog">{Array.from({ length: 12 }, (_, i) => <button key={i} {...hue(i)} className={!none && i === root ? 'cur' : ''} onClick={() => { setRoot(i); setNone(false); showNotes(voiceLead({ root: i, type }, null)) }}><b>{pcName(i, flats)}</b></button>)}</div>
    <label className="row">Type<select className="btn" value={type} onChange={e => { setType(e.target.value); showNotes(voiceLead({ root, type: e.target.value }, null)) }}>{CHORD_TYPES.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
    <div className="row"><button className="btn go" onClick={() => onSave({ ...seg, root: none ? -1 : mod12(root - shift), type, bass: undefined, conf: 1 })}>Save {none ? 'no chord' : chordName({ root, type }, flats)}</button><button className={'btn ' + (none ? 'on' : '')} onClick={() => setNone(!none)}>No chord</button></div>
  </Sheet>
}

/** The whole song at a glance: waveform height, chord colour. */
function Ribbon({ a, shift, onSeek, loop, head }: { a: NonNullable<Song['analysis']>; shift: number; onSeek: (t: number) => void; loop: [number, number] | null; head: React.RefObject<HTMLDivElement | null> }) {
  const ref = useRef<HTMLCanvasElement>(null), drag = useRef(false)
  useEffect(() => {
    const c = ref.current!
    const draw = () => {
      const r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio), g = c.getContext('2d')!, light = document.documentElement.dataset.theme === 'light'
      c.width = r.width * d; c.height = r.height * d; g.scale(d, d)
      for (const s of a.chords) { const x = (s.t0 / a.duration) * r.width, w = ((s.t1 - s.t0) / a.duration) * r.width; g.fillStyle = s.root < 0 ? '#8883' : `oklch(${light ? 0.72 : 0.5} .11 ${pcHue(s.root + shift)} / .55)`; g.fillRect(x, 0, w + 0.5, r.height) }
      for (let x = 0; x < r.width; x += 3) { const t = (x / r.width) * a.duration, p = a.peaks[Math.floor((x / r.width) * a.peaks.length)] ?? 0, s = a.chords.find(k => t >= k.t0 && t < k.t1), h = Math.max(2, p * (r.height - 10)); g.fillStyle = s && s.root >= 0 ? `oklch(${light ? 0.5 : 0.82} .14 ${pcHue(s.root + shift)})` : '#999'; g.fillRect(x, (r.height - h) / 2, 2, h) }
    }
    const o = new ResizeObserver(draw); o.observe(c)
    return () => o.disconnect()
  }, [a, shift])
  const at = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); onSeek(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * a.duration) }
  return <div className="ribbon" onPointerDown={e => { drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); at(e) }} onPointerMove={e => drag.current && at(e)} onPointerUp={() => (drag.current = false)}>
    <canvas ref={ref} aria-label="Song timeline coloured by chord" role="img" />{loop && <div className="loop" style={{ left: `${(loop[0] / a.duration) * 100}%`, width: `${((loop[1] - loop[0]) / a.duration) * 100}%` }} />}<div className="head-line" ref={head} />
  </div>
}
