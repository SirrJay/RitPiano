import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, AudioLines, BookOpen, Drum, Ear, ListMusic, Music4, Pause, Piano as PianoIcon, Play, Volume2, WandSparkles } from '../ui/icons'
import { clearStage, credit, go, progress, setBest, settings, showNotes, useKey } from '../state'
import { CHORD_TYPES, SCALES, SCALE_BY_ID, VOICINGS, chordName, chordPcs, diatonic, mod12, pcName, roman, scaleFingering, spelling, voice, voiceLead, type Chord, type Key, type Voicing } from '../music/theory'
import { STYLES, progressionChords } from '../music/styles'
import { PIECES } from '../music/pieces'
import { Band, Clock, atTime, audio, click, playSeq } from '../audio/engine'
import { onNote } from '../audio/input'
import { Dots, useTrainer } from '../ui/Trainer'
import { ChordPic, Seg, Slide, Staff, hue, sigText } from '../ui/kit'

const TOOLS = [
  ['pieces', 'Pieces', 'Falling notes that wait for you, in any key.', ListMusic], ['scales', 'Scales', `${SCALES.length} scales with fingering and drills.`, AudioLines],
  ['chords', 'Chords', `${CHORD_TYPES.length} types, every inversion and voicing.`, PianoIcon], ['styles', 'Styles and grooves', 'Which chords make which music, with a live band.', Drum],
  ['ear', 'Ear training', 'Intervals, chords, degrees, progressions.', Ear], ['reading', 'Sight reading', 'Treble and bass, in every key signature.', BookOpen], ['rhythm', 'Rhythm', 'See how early or late each tap lands.', Music4], ['free', 'Free play', 'Play anything and see what it’s called.', WandSparkles],
] as const
export function Practice({ sub, arg }: { sub?: string; arg?: string }) {
  const t = TOOLS.find(x => x[0] === sub)
  if (!t) return <div className="page"><div className="head"><div><h1>Practice</h1><p className="mute">Short, focused sessions. Everything follows your key.</p></div></div><div className="tiles">{TOOLS.map(([id, n, d, I]) => <button key={id} className="tile" onClick={() => go('practice/' + id)}><I size={22} /><h3>{n}</h3><span className="small mute">{d}</span></button>)}</div></div>
  const V = { pieces: Pieces, scales: Scales, chords: Chords, styles: Styles, ear: EarT, reading: Reading, rhythm: Rhythm, free: Free }[t[0]]
  return <div className="page"><div className="row"><button className="btn bare icon" aria-label="All practice" onClick={() => go('practice')}><ArrowLeft size={20} /></button><h1 style={{ fontSize: 28 }}>{t[1]}</h1></div><V arg={arg} /></div>
}

function Pieces() {
  const best = progress.use(s => s.best)
  return <div className="list">{PIECES.map(p => <button key={p.id} className="item" onClick={() => go('piece/' + p.id)}><span className="chip">Level {p.level}</span><span className="t"><b>{p.title}</b><span className="small mute">{p.by} · {p.teaches}</span></span>{best['piece:' + p.id] !== undefined && <span className="chip num" data-h="">{best['piece:' + p.id]}%</span>}</button>)}
    <p className="small mute" style={{ paddingTop: 12 }}>To practise anything else note by note, open a MIDI file from <a href="#/songs">Songs</a>.</p></div>
}

function Scales() {
  const key = useKey(), [id, setId] = useState<string>(key.mode), [hand, setHand] = useState<'R' | 'L'>('R'), [oct, setOct] = useState(1), [form, setForm] = useState<'run' | 'thirds' | 'arp'>('run')
  const s = SCALE_BY_ID[id], flats = spelling({ tonic: key.tonic, mode: s.intervals.includes(3) && !s.intervals.includes(4) ? 'minor' : 'major' }), base = (hand === 'R' ? 60 : 48) + (key.tonic > 7 ? key.tonic - 12 : key.tonic)
  const { seq, fingers } = useMemo(() => {
    const n = s.intervals.length, at = (i: number) => base + s.intervals[i % n] + 12 * Math.floor(i / n), top = n * oct, up = Array.from({ length: top + 1 }, (_, i) => at(i)), f = scaleFingering(key.tonic, id, hand)
    if (form === 'thirds') { const u = Array.from({ length: top }, (_, i) => [at(i), at(i + 2)]).flat(); return { seq: [...u, at(top)].map(x => [x]), fingers: undefined } }
    if (form === 'arp') { const a = Array.from({ length: oct * 3 + 1 }, (_, i) => at([0, 2, 4][i % 3] + n * Math.floor(i / 3))); return { seq: [...a, ...a.slice(0, -1).reverse()].map(x => [x]), fingers: undefined } }
    const fu = f && Array.from({ length: top + 1 }, (_, i) => (i === top ? f[7] : hand === 'L' && i && i % 7 === 0 ? f[7] : hand === 'R' && i && i % 7 === 0 ? (f[0] === f[7] ? f[0] : f[0] === 1 ? 1 : f[0]) : f[i % 7]))
    return { seq: [...up, ...up.slice(0, -1).reverse()].map(x => [x]), fingers: fu ? [...fu, ...fu.slice(0, -1).reverse()] : undefined }
  }, [s, base, oct, form, hand, key.tonic, id])
  const t = useTrainer(seq, { fingers, onDone: m => credit('scales', key, m < 3 ? 2 : 1) })
  const groups = [...new Set(SCALES.map(x => x.group))]
  return <div className="cols">
    <div className="panel" {...hue(key.tonic)}><h2>{pcName(key.tonic, flats)} {s.name}</h2><p className="mute">{s.use}</p><p className="small">Notes: {s.intervals.map(i => pcName(key.tonic + i, flats)).join(' ')}</p>
      <div className="row"><Seg label="Hand" value={hand} onChange={setHand} options={[['R', 'Right hand'], ['L', 'Left hand']]} /><Seg label="Octaves" value={oct} onChange={setOct} options={[[1, '1 octave'], [2, '2 octaves']]} /></div>
      <Seg label="Pattern" value={form} onChange={setForm} options={[['run', 'Straight'], ...(s.intervals.length === 7 ? [['thirds', 'In thirds'], ['arp', 'Arpeggio']] as ['thirds' | 'arp', string][] : [])]} />
      <Dots seq={seq} i={t.i} flats={flats} />
      {t.done && <p role="status">{t.miss ? `${t.miss} wrong ${t.miss === 1 ? 'note' : 'notes'}. Go slower and aim for none.` : 'Clean. Try the next key round the circle.'}</p>}
      <div className="row"><button className="btn" onClick={t.demo}><Volume2 size={18} />Hear it</button><button className="btn" onClick={t.reset}>Restart</button>{t.done && <button className="btn go" onClick={() => settings.set({ key: { ...key, tonic: mod12(key.tonic + 7) } })}>Next key</button>}</div>
      {form === 'run' && !fingers && <p className="small mute">There’s no single standard fingering for this scale. Keep thumbs off black keys where you can.</p>}
    </div>
    <div style={{ display: 'grid', gap: 16 }}>{groups.map(g => <div key={g} style={{ display: 'grid', gap: 7 }}><h3>{g}</h3><div className="row tight">{SCALES.filter(x => x.group === g).map(x => <button key={x.id} className={'btn sm ' + (x.id === id ? 'on' : '')} aria-pressed={x.id === id} onClick={() => { setId(x.id); setForm('run') }}>{x.name}</button>)}</div></div>)}</div>
  </div>
}

function Chords() {
  const key = useKey(), [root, setRoot] = useState(key.tonic), [type, setType] = useState(key.mode === 'minor' ? 'min' : 'maj'), [v, setV] = useState<Voicing>('close'), flats = spelling(key)
  useEffect(() => setRoot(key.tonic), [key.tonic])
  const c: Chord = { root, type }, t = CHORD_TYPES.find(x => x.id === type)!, notes = voice(c, v), seq = useMemo(() => [notes], [root, type, v]), tr = useTrainer(seq, { onDone: () => credit('chords', key) })
  const tones = new Set(t.intervals.map(i => i % 12)).size, uses = STYLES.filter(s => s.palette.includes(type))
  return <div className="cols">
    <div className="panel" {...hue(root)}><div className="huge">{chordName(c, flats)}</div><p>{t.name}. <span className="mute">{t.feel}</span></p><p className="small">Notes: {notes.map(n => pcName(n, flats)).join(' ')}</p>
      <div className="row tight">{VOICINGS.filter(x => tones >= x.minTones).map(x => <button key={x.id} className={'btn sm ' + (x.id === v ? 'on' : '')} aria-pressed={x.id === v} onClick={() => setV(x.id)}>{x.name}</button>)}</div><p className="small mute">{VOICINGS.find(x => x.id === v)!.about}</p>
      <div className="row"><button className="btn" onClick={() => playSeq([notes, ...notes.map(n => [n])], 0.4, 1.3)}><Volume2 size={18} />Hear it</button>{tr.done ? <button className="btn go" onClick={() => { setRoot(mod12(root + 5)); tr.reset() }}>Got it. Next: {chordName({ root: mod12(root + 5), type }, flats)}</button> : <span className="mute small">Now play it on the keyboard.</span>}</div>
      {!!uses.length && <p className="small">Heard in {uses.map((s, i) => <span key={s.id}>{i ? ', ' : ''}<a href={'#/practice/styles/' + s.id}>{s.name}</a></span>)}.</p>}
    </div>
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="prog">{Array.from({ length: 12 }, (_, i) => <button key={i} {...hue(i)} className={i === root ? 'cur' : ''} aria-pressed={i === root} onClick={() => setRoot(i)}><b>{pcName(i, flats)}</b></button>)}</div>
      {[...new Set(CHORD_TYPES.map(x => x.family))].map(f => <div key={f} style={{ display: 'grid', gap: 7 }}><h3>{f}</h3><div className="row tight">{CHORD_TYPES.filter(x => x.family === f).map(x => <button key={x.id} className={'btn sm ' + (x.id === type ? 'on' : '')} aria-pressed={x.id === type} onClick={() => { setType(x.id); setV('close') }}>{x.name}</button>)}</div></div>)}
    </div>
  </div>
}

function Styles({ arg }: { arg?: string }) {
  const key = useKey(), st = STYLES.find(s => s.id === arg) ?? STYLES[0], [pi, setPi] = useState(0), [bpm, setBpm] = useState(st.bpm), [parts, setParts] = useState({ drums: true, bass: true, comp: true }), [on, setOn] = useState(false), [cur, setCur] = useState(-1), [beat, setBeat] = useState(-1), band = useRef<Band | null>(null)
  const pr = st.progressions[pi] ?? st.progressions[0], k: Key = { tonic: key.tonic, mode: pr.mode }, flats = spelling(k), chords = useMemo(() => progressionChords(pr, k), [pr, key.tonic]), vl = useMemo(() => { let p: number[] | null = null; return chords.map(c => (p = voiceLead(c, p))) }, [chords])
  const stop = () => { band.current?.stop(); band.current = null; setOn(false); setCur(-1); setBeat(-1); clearStage() }
  useEffect(() => { setPi(0); setBpm(st.bpm); stop() }, [st])
  useEffect(() => stop, [])
  useEffect(() => { if (band.current) { stop() } }, [chords])
  useEffect(() => { if (band.current) Object.assign(band.current.o, { bpm, ...parts }) }, [bpm, parts])
  const start = () => { const b = new Band({ chords, groove: st.groove, bpm, swing: st.swing ?? 0, beats: pr.beats ?? 4, meter: st.meter ?? 4, ...parts, onChord: i => { if (band.current !== b) return; setCur(i); showNotes(vl[i]); credit('chords', k, i ? 0 : 1) }, onBeat: x => band.current === b && setBeat(x) }); band.current = b; b.start(); setOn(true) }
  const preview = (c: Chord, i: number) => { showNotes(vl[i]); audio(); playSeq([[36 + mod12(c.bass ?? c.root), ...vl[i]]], 1, 1.4) }
  return <>
    <div className="row tight" role="group" aria-label="Style">{STYLES.map(s => <button key={s.id} className={'btn sm ' + (s === st ? 'on' : '')} aria-pressed={s === st} onClick={() => go('practice/styles/' + s.id)}>{s.name}</button>)}</div>
    <div className="panel"><div className="row"><h2>{st.name}</h2><span className="chip num">{st.bpm} BPM</span></div><p>{st.sound}</p>
      <div className="row tight" role="group" aria-label="Progression">{st.progressions.map((p, i) => <button key={p.name} className={'btn sm ' + (i === pi ? 'on' : '')} aria-pressed={i === pi} onClick={() => setPi(i)}>{p.name}</button>)}</div>
      <p className="small mute">{pr.note} In {pcName(key.tonic, flats)} {pr.mode}:</p>
      <div className="prog">{chords.map((c, i) => <button key={i} {...hue(c.root)} className={i === cur ? 'cur' : ''} onClick={() => preview(c, i)}><b>{chordName(c, flats)}</b>{roman(c, k)}</button>)}</div>
      <div className="row"><button className="btn go" onClick={on ? stop : start}>{on ? <Pause size={18} /> : <Play size={18} />}{on ? 'Stop' : 'Play with the band'}</button>
        <div className="beats" aria-hidden="true">{Array.from({ length: st.meter ?? 4 }, (_, i) => <i key={i} className={on && (beat < 0 ? beat + (st.meter ?? 4) : beat) === i ? 'on' : ''} />)}</div>{on && beat < 0 && <span className="small mute">Count-in</span>}
        <Slide label="Tempo" min={40} max={200} value={bpm} onChange={setBpm} /><div className="row tight">{(['drums', 'bass', 'comp'] as const).map(p => <button key={p} className={'btn sm ' + (parts[p] ? 'on' : '')} aria-pressed={parts[p]} onClick={() => setParts({ ...parts, [p]: !parts[p] })}>{p === 'comp' ? 'Piano' : p === 'bass' ? 'Bass' : 'Drums'}</button>)}</div></div>
    </div>
    <div className="cols"><div className="panel"><h3>Chords that make this style</h3><div className="tiles" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(130px,1fr))' }}>{st.palette.map(t => { const c = { root: key.tonic, type: t }; return <button key={t} className="tile" {...hue(key.tonic)} onClick={() => { const v = voice(c); showNotes(v); audio(); playSeq([v], 1, 1.4) }}><b>{chordName(c, flats)}</b><ChordPic c={c} /></button> })}</div></div>
      <div className="panel"><h3>How to play it</h3><p><b>Right hand.</b> {st.rightHand}</p><p><b>Left hand.</b> {st.leftHand}</p><h3>Scales for solos and fills</h3><div className="row tight">{st.scales.map(s => <button key={s} className="btn sm" onClick={() => { const n = SCALE_BY_ID[s].intervals.map(i => 60 + key.tonic + i); showNotes(n, 'hint'); audio(); playSeq(n.map(x => [x]), 0.2) }}>{SCALE_BY_ID[s].name}</button>)}</div></div></div>
  </>
}

// ───────────────────────── Ear training ─────────────────────────
const INTERVALS = ['Unison', 'Minor 2nd', 'Major 2nd', 'Minor 3rd', 'Major 3rd', 'Perfect 4th', 'Tritone', 'Perfect 5th', 'Minor 6th', 'Major 6th', 'Minor 7th', 'Major 7th', 'Octave']
type EarKind = 'interval' | 'chord' | 'degree' | 'prog'
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]
function question(kind: EarKind, lv: number, key: Key): { play: number[][]; gap: number; opts: string[]; ans: string; show: number[] } {
  const r = 55 + Math.floor(Math.random() * 12)
  if (kind === 'interval') { const pool = [[4, 7, 12], [2, 4, 5, 7, 12], [1, 2, 3, 4, 5, 7, 12], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]][lv], i = pick(pool); return { play: [[r], [r + i], [r, r + i]], gap: 0.7, opts: pool.map(x => INTERVALS[x]), ans: INTERVALS[i], show: [r, r + i] } }
  if (kind === 'chord') { const pool = [['maj', 'min'], ['maj', 'min', 'dim', 'sus4'], ['maj7', '7', 'm7', 'dim7', 'maj', 'min'], ['maj9', 'm9', '9', '7b9', '7s9', 'm7b5', 'maj7s11', '13']][lv], t = pick(pool), n = (x: string) => CHORD_TYPES.find(c => c.id === x)!.name, v = voice({ root: r % 12, type: t }); return { play: [v, ...v.map(x => [x])], gap: 0.55, opts: pool.map(n), ans: n(t), show: v } }
  const k = new Map(diatonic(key).map(d => [d.roman, d.chord])), tonic = 60 + (key.tonic > 6 ? key.tonic - 12 : key.tonic), home = voice({ root: key.tonic, type: key.mode === 'major' ? 'maj' : 'min' })
  if (kind === 'degree') { const pool = [[1, 3, 5], [1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7]][lv], d = pick(pool), n = tonic + SCALE_BY_ID[key.mode].intervals[d - 1] + (lv === 3 && Math.random() < 0.5 ? 12 : 0); return { play: [home, [n]], gap: 1, opts: pool.map(String), ans: String(d), show: [n] } }
  const R = key.mode === 'major' ? { I: 'I', ii: 'ii', iii: 'iii', IV: 'IV', V: 'V', vi: 'vi' } : { I: 'i', ii: 'ii°', iii: '♭III', IV: 'iv', V: 'v', vi: '♭VI' }, rm = diatonic(key).map(d => d.roman), ix = { I: 0, ii: 1, iii: 2, IV: 3, V: 4, vi: 5 }, pool = [['I IV V I', 'I V IV I'], ['I V vi IV', 'I IV V I', 'vi IV I V', 'I vi IV V'], ['I V vi IV', 'vi IV I V', 'I vi IV V', 'ii V I I', 'I iii IV V'], ['I V vi IV', 'vi IV I V', 'I vi IV V', 'ii V I vi', 'I iii vi IV', 'I IV ii V']][lv]
  const conv = (p: string) => p.split(' ').map(x => rm[ix[x as keyof typeof R]]), p = pick(pool); let pv: number[] | null = null
  const ch = conv(p).map(x => { const c = k.get(x)!; pv = voiceLead(c, pv); return [36 + c.root, ...pv] })
  return { play: ch, gap: 0.9, opts: pool.map(x => conv(x).join(' – ')), ans: conv(p).join(' – '), show: ch[0] }
}
function EarT() {
  const key = useKey(), [kind, setKind] = useState<EarKind>('interval'), [lv, setLv] = useState(0), [q, setQ] = useState(() => question('interval', 0, key)), [ans, setAns] = useState(''), [sc, setSc] = useState({ ok: 0, n: 0, run: 0 })
  const next = (k = kind, l = lv, play = true) => { const n = question(k, l, key); setQ(n); setAns(''); clearStage(); if (play) playSeq(n.play, n.gap) }
  useEffect(() => { setSc({ ok: 0, n: 0, run: 0 }); next(kind, lv, false) }, [kind, lv, key])
  useEffect(() => clearStage, [])
  const answer = (a: string) => { if (ans) return; const ok = a === q.ans, run = ok ? sc.run + 1 : 0; setAns(a); setSc({ ok: sc.ok + +ok, n: sc.n + 1, run }); showNotes(q.show, ok ? 'good' : 'target'); credit('ear', key); setBest(`ear:${kind}:${lv}`, run) }
  return <div className="panel"><div className="row"><Seg label="Type" value={kind} onChange={setKind} options={[['interval', 'Intervals'], ['chord', 'Chords'], ['degree', 'Scale degrees'], ['prog', 'Progressions']]} /><Seg label="Level" value={lv} onChange={setLv} options={[[0, 'Easy'], [1, 'Medium'], [2, 'Hard'], [3, 'Pro']]} /></div>
    <p className="mute">{{ interval: 'Two notes, then both together. How far apart are they?', chord: 'A chord, then its notes one by one. What type is it?', degree: 'The home chord sets the key, then one note. Which step of the scale is it?', prog: 'Four chords in your key. Which order did you hear?' }[kind]}</p>
    <div className="row"><button className="btn go" onClick={() => playSeq(q.play, q.gap)}><Volume2 size={18} />Play sound</button>{ans && <button className="btn" onClick={() => next()}>Next question</button>}<span className="num mute small" role="status">{ans && (ans === q.ans ? 'Correct. ' : `It was ${q.ans}. `)}{sc.n > 0 && `${sc.ok} of ${sc.n}, ${sc.run} in a row.`}</span></div>
    <div className="tiles" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))' }}>{q.opts.map(o => <button key={o} className={`btn ${ans && o === q.ans ? 'right' : ans === o ? 'wrong' : ''}`} onClick={() => answer(o)}>{o}</button>)}</div>
    {sc.run >= 8 && lv < 3 && <p>Eight in a row. <button className="btn sm" onClick={() => setLv(lv + 1)}>Move up a level</button></p>}
  </div>
}

function Reading() {
  const key = useKey(), [clef, setClef] = useState<'treble' | 'bass'>('treble'), [lv, setLv] = useState(0), [hint, setHint] = useState(false), [seed, setSeed] = useState(0), t0 = useRef(0), [rep, setRep] = useState('')
  const seq = useMemo(() => {
    const scale = SCALE_BY_ID[key.mode].intervals, all: number[] = [], [lo, hi] = clef === 'treble' ? [[60, 72], [60, 79], [57, 84], [57, 84]][lv] : [[48, 60], [43, 60], [38, 62], [38, 62]][lv]
    for (let m = lo; m <= hi; m++) if (scale.includes(mod12(m - key.tonic))) all.push(m)
    let i = Math.floor(all.length / 2); const jump = [1, 2, 4, 6][lv]
    return Array.from({ length: 10 }, () => { let d = 0; while (!d || i + d < 0 || i + d >= all.length) d = Math.floor(Math.random() * (2 * jump + 1)) - jump; i += d; return [lv === 3 && Math.random() < 0.15 ? all[i] + 1 : all[i]] })
  }, [key, clef, lv, seed])
  const t = useTrainer(seq, { hide: !hint, onDone: m => { const s = (performance.now() - t0.current) / 1000; setRep(`${Math.round((9 / s) * 60)} notes a minute, ${m} wrong.`); credit('reading', key, 2); if (m < 2) setBest('reading', Math.round((9 / s) * 60)) } })
  useEffect(() => { if (t.i === 1) t0.current = performance.now() }, [t.i])
  return <div className="panel"><div className="row"><Seg label="Clef" value={clef} onChange={setClef} options={[['treble', 'Treble'], ['bass', 'Bass']]} /><Seg label="Level" value={lv} onChange={setLv} options={[[0, 'Steps'], [1, 'Skips'], [2, 'Leaps'], [3, 'Pro']]} /><button className={'btn sm ' + (hint ? 'on' : '')} aria-pressed={hint} onClick={() => setHint(!hint)}>Show keys</button></div>
    <Staff notes={seq.map(s => s[0])} k={key} cur={t.i} clef={clef} />
    <p className="mute">{t.done ? '' : `Play each note from left to right. Any octave counts. This key has ${sigText(key)}.`}</p>
    {t.done && <div className="row" role="status"><b>{rep}</b><button className="btn go" onClick={() => setSeed(seed + 1)}>New line</button></div>}</div>
}

const PATTERNS: [string, number, number[]][] = [['Quarter notes', 0, [0, 1, 2, 3]], ['Half and quarters', 0, [0, 2, 3]], ['Eighth notes', 0, [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]], ['Dotted quarter', 1, [0, 1.5, 2, 3.5]], ['Off-beats', 1, [0.5, 1.5, 2.5, 3.5]], ['3-3-2', 1, [0, 0.75, 1.5, 2, 2.75, 3.5]], ['Triplets', 2, [0, 1 / 3, 2 / 3, 1, 2, 7 / 3, 8 / 3, 3]], ['Son clave', 2, [0, 0.75, 1.5, 2.5, 3]], ['Gospel push', 2, [0, 0.75, 1.5, 2.75, 3.5]], ['Sixteenths', 2, [0, 0.25, 0.5, 0.75, 1, 1.5, 2, 2.25, 2.75, 3, 3.5]]]
function Rhythm() {
  const [pi, setPi] = useState(0), [bpm, setBpm] = useState(76), [on, setOn] = useState(false), [msg, setMsg] = useState(''), [taps, setTaps] = useState<number[]>([]), pat = PATTERNS[pi][2], start = useRef(0), clock = useRef<Clock | null>(null), list = useRef<number[]>([])
  const stop = () => { clock.current?.stop(); clock.current = null; setOn(false) }
  useEffect(() => stop, [])
  const finish = () => {
    stop()
    const want = [0, 1].flatMap(b => pat.map(p => b * 4 + p)), got = [...list.current], off: number[] = []
    for (const w of want) { let bi = -1; got.forEach((g, i) => { if (Math.abs(g - w) < 0.3 && (bi < 0 || Math.abs(g - w) < Math.abs(got[bi] - w))) bi = i }); if (bi >= 0) off.push(got.splice(bi, 1)[0] - w) }
    const ms = off.length ? (off.reduce((s, x) => s + x, 0) / off.length) * (60000 / bpm) : 0, good = off.filter(o => Math.abs(o) * (60000 / bpm) < 70).length
    setMsg(`${good} of ${want.length} in the pocket. ${!off.length ? 'No taps landed near the pattern.' : Math.abs(ms) < 15 ? 'Your timing is centred.' : `You tend to ${ms < 0 ? 'rush' : 'drag'} by about ${Math.round(Math.abs(ms))} ms.`}${got.length ? ` ${got.length} extra.` : ''}`); credit('rhythm', undefined, 2)
  }
  const begin = () => { const c = audio(); list.current = []; setTaps([]); setMsg(''); setOn(true); start.current = c.currentTime + 0.1 + 240 / bpm; clock.current = new Clock(() => 60 / bpm, (i, t) => { if (i < 12) click(t, i % 4 === 0); if (i === 12) atTime(t + 0.25, finish) }); clock.current.start(0.1) }
  const tap = () => { if (!clock.current) return; const c = audio(), b = ((c.currentTime - (c.outputLatency || 0) - start.current) * bpm) / 60; if (b > -0.4) { list.current.push(b); setTaps([...list.current]) } }
  useEffect(() => { const a = onNote(tap), k = (e: KeyboardEvent) => { if (e.code === 'Space' && !e.repeat && clock.current) { e.preventDefault(); tap() } }; addEventListener('keydown', k); return () => { a(); removeEventListener('keydown', k) } })
  const demo = () => playSeqAt(pat, bpm)
  return <div className="panel"><div className="row tight">{PATTERNS.map((p, i) => <button key={p[0]} className={'btn sm ' + (i === pi ? 'on' : '')} aria-pressed={i === pi} disabled={on} onClick={() => { setPi(i); setTaps([]); setMsg('') }}>{p[0]}</button>)}</div>
    <p className="mute">One bar of count-in, then tap the pattern twice. Use any piano key, the space bar, or the pad.</p>
    <div className="taps" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <i key={i} className="beat" style={{ left: `${i * 12.5 + 1}%` }} />)}{[0, 1].flatMap(b => pat.map(p => <i key={b + '-' + p} style={{ left: `${(b * 4 + p) * 12.5 + 1}%` }} />))}{taps.map((t, i) => <i key={'t' + i} className="tap" style={{ left: `${Math.max(0, t) * 12.5 + 1}%` }} />)}</div>
    <div className="row"><button className="btn go" onClick={on ? stop : begin}>{on ? 'Stop' : 'Start'}</button><button className="btn" disabled={on} onClick={demo}><Volume2 size={18} />Hear it</button><Slide label="Tempo" min={40} max={160} value={bpm} onChange={v => !on && setBpm(v)} /></div>
    <button className="btn" style={{ minHeight: 84, fontSize: 18 }} onPointerDown={e => { e.preventDefault(); tap() }} disabled={!on}>Tap here</button>{msg && <p role="status"><b>{msg}</b></p>}</div>
}
function playSeqAt(p: number[], bpm: number) { const t = audio().currentTime + 0.1; p.forEach((x, i) => click(t + (x * 60) / bpm, i === 0)) }

function Free() {
  const key = useKey(), flats = spelling(key), [sev, setSev] = useState(false)
  return <div className="panel"><p>Play anything. The name of your chord appears above the keys. These are the chords that belong to your key:</p><Seg label="Chord size" value={sev ? 7 : 3} onChange={v => setSev(v === 7)} options={[[3, 'Triads'], [7, 'Sevenths']]} />
    <div className="prog">{diatonic(key, sev).map(d => <button key={d.roman} {...hue(d.chord.root)} onClick={() => { const v = voiceLead(d.chord, null); showNotes(v, 'hint'); audio(); playSeq([v], 1, 1.4) }}><b>{chordName(d.chord, flats)}</b>{d.roman}<span>{d.role}</span></button>)}</div>
    <p className="small mute">Notes in this key: {[...new Set(diatonic(key).flatMap(d => chordPcs(d.chord)))].sort((a, b) => mod12(a - key.tonic) - mod12(b - key.tonic)).map(p => pcName(p, flats)).join(' ')}.</p></div>
}
