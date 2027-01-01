import { useEffect, useMemo, useRef, useState } from 'react'
import { Ear, Mic, Square, Volume2 } from '../ui/icons'
import { clearStage, credit, go, say, settings, showNotes, stage, useKey } from '../state'
import { LiveEar, canCaptureComputer, capture, onNote, type Capture, type Source } from '../audio/input'
import { rankKeys, keyConfidence, type KeyGuess } from '../analysis/dsp'
import { chordName, diatonic, keyName, keyScale, mod12, noteName, pcName, relativeKey, spelling, voice, voiceLead, type Chord, type Key, type Spelling } from '../music/theory'
import { audio, playSeq } from '../audio/engine'
import { Circle, Seg, hue, sigText } from '../ui/kit'

type Tab = 'voice' | 'listen' | 'notes' | 'circle' | 'guide'
export function KeyFinder({ sub }: { sub?: string }) {
  const tab = (['voice', 'listen', 'notes', 'circle', 'guide'].includes(sub ?? '') ? sub : 'voice') as Tab
  return <div className="page"><div className="head"><div><h1>Find the key</h1><p className="mute">Of a voice, a recording, something playing in the room, or a tune in your head.</p></div></div>
    <Seg label="Method" value={tab} onChange={v => go('key/' + v)} options={[['voice', 'Sing'], ['listen', 'Listen to a song'], ['notes', 'Notes I know'], ['circle', 'Circle of fifths'], ['guide', 'By ear']]} />
    {tab === 'voice' ? <Voice /> : tab === 'listen' ? <Listen /> : tab === 'notes' ? <Notes /> : tab === 'circle' ? <CircleTab /> : <Guide />}</div>
}
function Hist({ h, flats }: { h: ArrayLike<number>; flats: Spelling }) { const m = Math.max(1e-6, ...Array.from(h)); return <div className="hist" aria-label="Notes heard" role="img">{Array.from({ length: 12 }, (_, i) => <div key={i} {...hue(i)}><i style={{ height: `${(h[i] / m) * 80}%` }} />{pcName(i, flats)}</div>)}</div> }
function Result({ r, note }: { r: KeyGuess[]; note?: string }) {
  const k = r[0].key, conf = keyConfidence(r), flats = spelling(k)
  return <div className="panel" {...hue(k.tonic)}><div className="huge">{keyName(k)}</div><p>{conf > 0.55 ? 'Strong match.' : conf > 0.25 ? 'Likely, but check it against the alternatives.' : 'Not enough to be sure yet. Keep going.'} {note}</p>
    <p className="small">This key has {sigText(k)}. It shares every note with {keyName(relativeKey(k))}: whichever note feels like the ending is home.</p>
    <h3>Chords to accompany it</h3><div className="prog">{diatonic(k).map(d => <button key={d.roman} {...hue(d.chord.root)} onClick={() => { const v = voiceLead(d.chord, null); showNotes(v); audio(); playSeq([v], 1, 1.3) }}><b>{chordName(d.chord, flats)}</b>{d.roman}</button>)}</div>
    <div className="row"><button className="btn go" onClick={() => { settings.set({ key: k }); say(`Your key is now ${keyName(k)}.`) }}>Use this key</button><span className="small mute">Or:</span>{r.slice(1, 4).map(g => <button key={keyName(g.key)} className="btn sm" {...hue(g.key.tonic)} onClick={() => { settings.set({ key: g.key }); say(`Your key is now ${keyName(g.key)}.`) }}>{keyName(g.key)}</button>)}</div></div>
}
const TYPES: [string, number, number][] = [['Bass', 40, 64], ['Baritone', 45, 67], ['Tenor', 48, 72], ['Alto', 53, 77], ['Mezzo-soprano', 57, 81], ['Soprano', 60, 84]]

function useEarSource() {
  const cap = useRef<Capture | null>(null), [on, setOn] = useState(false)
  const stop = () => { cap.current?.stop(); cap.current = null; setOn(false) }
  useEffect(() => () => cap.current?.stop(), [])
  const start = async (s: Source, f: (e: LiveEar, c: ReturnType<LiveEar['chords']['push']>) => void, key: Key | null = null) => {
    try { let ear: LiveEar | null = null; const c = await capture(s, x => ear?.feed(x)); ear = new LiveEar(c.sampleRate, key, (ch, e) => f(e, ch)); c.onEnd = stop; cap.current = c; setOn(true); credit('ear') }
    catch (e) { say(e instanceof DOMException ? 'Permission wasn’t given, so there’s nothing to listen to.' : (e as Error).message) }
  }
  return { on, start, stop }
}
function Voice() {
  const src = useEarSource(), d = useRef({ h: new Float32Array(12), all: [] as number[] }), [now, setNow] = useState<{ m: number; c: number } | null>(null), [n, setN] = useState(0), key = useKey(), steady = useRef({ m: 0, n: 0 })
  const begin = () => { d.current = { h: new Float32Array(12), all: [] }; setN(0); clearStage(); void src.start('mic', e => {
    const p = e.pitch()
    if (!p) { steady.current.n = 0; setNow(null); return }
    const r = Math.round(p.midi), s = steady.current
    // Count only notes that are held, so slides and consonants don't skew the result.
    if (r === s.m) s.n++; else { s.m = r; s.n = 1 }
    if (s.n >= 2) { d.current.h[mod12(r)] += p.clarity; d.current.all.push(r); setN(d.current.all.length); showNotes([r], 'hint') }
    setNow({ m: p.midi, c: Math.round((p.midi - r) * 100) })
  }) }
  useEffect(() => clearStage, [])
  const r = useMemo(() => rankKeys(d.current.h), [n]), s = [...d.current.all].sort((a, b) => a - b), lo = s[Math.floor(s.length * 0.03)], hi = s[Math.floor(s.length * 0.97)], flats = spelling(n > 12 ? r[0].key : key)
  const vt = n > 12 && hi - lo >= 12 ? [...TYPES].sort((a, b) => Math.abs(a[1] - lo) + Math.abs(a[2] - hi) - Math.abs(b[1] - lo) - Math.abs(b[2] - hi))[0] : null
  // A typical tune runs from the 5th below home to the 3rd above the octave.
  const fit = hi - lo >= 9 ? Array.from({ length: 12 }, (_, t) => { const need = [-5, 9], c = (lo + hi) / 2, home = Math.round((c - (need[0] + need[1]) / 2 - t) / 12) * 12 + t; return { t, out: Math.max(0, lo - (home - 5)) + Math.max(0, home + 9 - hi), off: Math.abs(home + 2 - c) } }).sort((a, b) => a.out - b.out || a.off - b.off).slice(0, 4) : []
  return <div className="cols"><div className="panel" {...hue(now ? Math.round(now.m) : key.tonic)}><h2>Sing or hum the song</h2><p className="mute">Twenty seconds is usually enough. Finish on the last note of the song if you can. To measure your range, slide from your lowest comfortable note to your highest.</p>
    <div className="huge" aria-live="off">{now ? noteName(Math.round(now.m), flats) : src.on ? '–' : 'Ready'}</div><p className="small num mute">{now ? `${now.c > 0 ? '+' : ''}${now.c} cents ${Math.abs(now.c) < 12 ? '(in tune)' : now.c > 0 ? '(sharp)' : '(flat)'}` : src.on ? 'Listening' : 'Nothing is recorded or sent anywhere.'}</p>
    <div className="row"><button className="btn go" onClick={src.on ? src.stop : begin}>{src.on ? <Square size={17} /> : <Mic size={18} />}{src.on ? 'Stop' : n ? 'Start again' : 'Start singing'}</button></div>{n > 0 && <Hist h={d.current.h} flats={flats} />}</div>
    {n > 12 && <div style={{ display: 'grid', gap: 18 }}><Result r={r} note="Based on the notes you held longest." />
      <div className="panel"><h3>Voice range so far</h3><p>{noteName(lo, flats)} to {noteName(hi, flats)}{vt && `, closest to ${vt[0].toLowerCase()}`}.</p>{fit.length ? <><p className="small mute">Keys likely to suit an average melody in this range:</p><div className="row tight">{fit.map(f => <button key={f.t} className="btn sm" {...hue(f.t)} onClick={() => { settings.set({ key: { tonic: f.t, mode: 'major' } }); say(`Your key is now ${pcName(f.t)} major.`) }}>{pcName(f.t)}</button>)}</div></> : <p className="small mute">Sing higher and lower to get key suggestions for this voice.</p>}</div></div>}
  </div>
}
function Listen() {
  const src = useEarSource(), [ch, setCh] = useState<Chord | null>(null), [log, setLog] = useState<Chord[]>([]), [h, setH] = useState<Float32Array | null>(null), flats = spelling(h ? rankKeys(h)[0].key : { tonic: 0, mode: 'major' }), last = useRef('')
  const begin = (s: Source) => { setLog([]); setH(null); last.current = ''; void src.start(s, (e, c) => {
    setCh(c); setH(e.chords.hist.slice())
    if (c) { const k = c.root + c.type; if (k !== last.current) { last.current = k; setLog(l => [...l.slice(-23), c]) } }
    const r = rankKeys(e.chords.hist); if (keyConfidence(r) > 0.5) e.chords.key = r[0].key
  }) }
  useEffect(() => { if (ch) showNotes(voice(ch)); else clearStage(); return clearStage }, [ch?.root, ch?.type])
  return <div className="cols"><div className="panel" {...hue(ch?.root ?? 0)}><h2>Live chords and key</h2><p className="mute">For music playing in the room, another instrument, or sound from this computer.</p><div className="huge">{ch ? chordName(ch, flats) : src.on ? '–' : 'Ready'}</div>
    <div className="row">{src.on ? <button className="btn go" onClick={src.stop}><Square size={17} />Stop</button> : <><button className="btn go" onClick={() => begin('mic')}><Mic size={18} />Use the microphone</button>{canCaptureComputer() && <button className="btn" onClick={() => begin('computer')}><Ear size={18} />{window.rit ? 'Listen to this app' : 'Listen to a tab'}</button>}</>}</div>
    {!!log.length && <div className="row tight">{log.map((c, i) => <span key={i} className="chip" {...hue(c.root)}>{chordName(c, flats)}</span>)}</div>}{h && <Hist h={h} flats={flats} />}<p className="small mute">For a full chart you can keep, open the song from <a href="#/songs">Songs</a> instead.</p></div>{h && h.some(x => x > 30) && <Result r={rankKeys(h)} />}</div>
}
function Notes() {
  const [on, setOn] = useState<Set<number>>(new Set()), flip = (p: number) => setOn(s => { const n = new Set(s); if (n.has(p)) n.delete(p); else n.add(p); return n })
  useEffect(() => onNote(m => setOn(s => new Set(s).add(mod12(m)))), [])
  useEffect(() => { stage.set({ marks: new Map([...on].map(p => [60 + p, { tone: 'target' as const }])) }); return clearStage }, [on])
  const all = Array.from({ length: 24 }, (_, i): Key => ({ tonic: i % 12, mode: i < 12 ? 'major' : 'minor' })), fits = all.filter(k => { const s = keyScale(k); return [...on].every(p => s.includes(p)) })
  const flats = true
  return <div className="panel"><h2>Narrow it down</h2><p className="mute">Pick out the notes of the song on the keyboard. Each new note rules out keys.</p><div className="prog">{Array.from({ length: 12 }, (_, i) => <button key={i} {...hue(i)} className={on.has(i) ? 'cur' : ''} aria-pressed={on.has(i)} onClick={() => flip(i)}><b>{pcName(i, flats)}</b></button>)}</div>
    <p role="status">{!on.size ? 'No notes yet.' : fits.length ? `${fits.length} possible ${fits.length === 1 ? 'key' : 'keys'}:` : 'No major or minor key has all of these. One may be a passing note, so remove the least important.'}</p>
    <div className="row tight">{!!on.size && fits.map(k => <button key={keyName(k)} className="btn sm" {...hue(k.tonic)} onClick={() => { settings.set({ key: k }); say(`Your key is now ${keyName(k)}.`) }}>{keyName(k)}</button>)}</div><button className="btn sm" style={{ justifySelf: 'start' }} onClick={() => setOn(new Set())}>Clear</button></div>
}
function CircleTab() {
  const key = useKey(), flats = spelling(key), near = (k: Key) => { const a = keyScale(k), b = keyScale(key); return Math.max(0, (a.filter(x => b.includes(x)).length - 2) / 5) }
  return <div className="cols"><div className="panel"><Circle value={key} onPick={k => { settings.set({ key: k }); audio(); playSeq([voice({ root: k.tonic, type: k.mode === 'major' ? 'maj' : 'min' })], 1, 1.3) }} lit={near} /><p className="small mute">Brighter keys share more notes with yours, so moving to them sounds natural.</p></div>
    <div className="panel" {...hue(key.tonic)}><h2>{keyName(key)}</h2><p>It has {sigText(key)}. Notes: {keyScale(key).map(p => pcName(p, flats)).join(' ')}.</p>{[false, true].map(s => <div key={+s} style={{ display: 'grid', gap: 7 }}><h3>{s ? 'Sevenths' : 'Triads'}</h3><div className="prog">{diatonic(key, s).map(d => <button key={d.roman} {...hue(d.chord.root)} onClick={() => { const v = voiceLead(d.chord, null); showNotes(v); audio(); playSeq([v], 1, 1.3) }}><b>{chordName(d.chord, flats)}</b>{d.roman}</button>)}</div></div>)}</div></div>
}
function Guide() {
  const key = useKey(), [t, setT] = useState(key.tonic), flats = true
  const S = [['Find home', 'Hum the note where the song could stop and feel finished. Slide up the keyboard until you match it. That note is usually the key.'], ['Check the last chord', 'Most songs end on their home chord. The first chord is the next best clue.'], ['Decide major or minor', 'Play both chords below over the song. The wrong one clashes straight away.'], ['Settle close calls', 'Keys next to each other differ by one note. Find that note in the melody and the question is answered.'], ['Watch for a key change', 'If everything stops fitting late in the song, try one or two half steps up. Final choruses often lift.']]
  return <div className="cols"><div className="panel"><h2>Five steps by ear</h2><ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 12 }}>{S.map(([a, b]) => <li key={a}><b>{a}.</b> {b}</li>)}</ol></div>
    <div className="panel" {...hue(t)}><h2>Test a home note</h2><p className="mute">Play your song on another device, then try notes until one feels like rest.</p><div className="prog">{Array.from({ length: 12 }, (_, i) => <button key={i} {...hue(i)} className={i === t ? 'cur' : ''} onClick={() => { setT(i); showNotes([48 + i]); audio(); playSeq([[36 + i, 48 + i]], 1, 3.5) }}><b>{pcName(i, flats)}</b></button>)}</div>
      <div className="row"><button className="btn" onClick={() => { const v = voice({ root: t, type: 'maj' }); showNotes(v); audio(); playSeq([v], 1, 2) }}><Volume2 size={18} />{pcName(t)} major</button><button className="btn" onClick={() => { const v = voice({ root: t, type: 'min' }); showNotes(v); audio(); playSeq([v], 1, 2) }}><Volume2 size={18} />{pcName(t)} minor</button></div></div></div>
}
