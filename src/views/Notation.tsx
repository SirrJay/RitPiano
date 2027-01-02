// Reading music: short lessons with playable examples, drills, and endless sight-reading.
import { useEffect, useMemo, useState } from 'react'
import { BookOpen, RefreshCw } from '../ui/icons'
import { Example, tune } from '../ui/Example'
import { Seg, Staff, sigText } from '../ui/kit'
import { onNote } from '../audio/input'
import { audio, playSeq } from '../audio/engine'
import { SCALE_BY_ID, isBlack, keyName, mod12, pcName, signature, spelling, type Key } from '../music/theory'
import { credit, progress, setBest, useKey } from '../state'
import { openScore } from '../notation/open'
import type { RollNote, Score } from '../music/pieces'

const CK: Key = { tonic: 0, mode: 'major' }
/** Add a slur over the whole example. */
const slur = (x: string) => { const mark = (n: string, t: string) => n.includes('<notations>') ? n.replace('<notations>', `<notations><slur type="${t}" number="1"/>`) : n.replace('</note>', `<notations><slur type="${t}" number="1"/></notations></note>`), all = [...x.matchAll(/<note>(?:(?!<\/note>).)*<pitch>.*?<\/note>/gs)]; if (all.length < 2) return x; const a = all[0], b = all[3] ?? all[all.length - 1]; return x.slice(0, a.index) + mark(a[0], 'start') + x.slice(a.index + a[0].length, b.index) + mark(b[0], 'stop') + x.slice(b.index + b[0].length) }
interface Topic { id: string; title: string; text: string[]; ex: string; meter?: number; staves?: 'treble' | 'bass' | 'both'; k?: Key; alter?: (x: string) => string }
const TOPICS: Topic[] = [
  { id: 'treble', title: 'Treble clef', text: ['The treble clef curls around the second line from the bottom. That line is the G above middle C.', 'Lines from the bottom: E G B D F. Spaces: F A C E. Each step up, line to space or space to line, is the next letter.'], ex: 'E4 F4 G4 A4 B4 C5 D5 E5 F5:2 C5:2 G4:4' },
  { id: 'bass', title: 'Bass clef', text: ['The two dots of the bass clef sit either side of the F below middle C, the second line from the top.', 'Lines from the bottom: G B D F A. Spaces: A C E G. The left hand usually reads here.'], ex: 'G2 A2 B2 C3 D3 E3 F3 G3 A3:2 F3:2 C3:4', staves: 'bass' },
  { id: 'grand', title: 'Grand staff', text: ['Piano music joins both clefs with a brace. The right hand usually reads the top staff and the left hand the bottom.', 'Middle C sits on its own short line between them. It’s the same key whichever staff it’s written near.'], ex: 'C4 E4 G4 C5 B4 G4 E4:2 C4:4 | C3:4 G3:2 C3:2 C3:4', staves: 'both' },
  { id: 'values', title: 'Note lengths', text: ['A whole note lasts four beats, a half note two, a quarter note one, and an eighth note half a beat.', 'Count aloud: every bar here adds up to four.'], ex: 'C4:4 E4:2 G4:2 C5 B4 A4 G4 F4:.5 E4:.5 F4:.5 G4:.5 E4:2' },
  { id: 'rests', title: 'Rests', text: ['A rest is measured silence. Each note length has its own: whole, half, quarter and eighth.', 'The whole rest hangs under a line. The half rest sits on top of one. Lift your hand, and keep counting.'], ex: 'C4 r E4 r G4:2 r:2 C5:.5 r:.5 B4:.5 r:.5 A4 r r:4' },
  { id: 'dots', title: 'Dotted notes', text: ['A dot adds half of the note’s own length. A dotted half lasts 2 + 1 = 3 beats. A dotted quarter lasts 1½.', 'A dotted quarter is often followed by an eighth: long, short.'], ex: 'G4:3 E4 C5:1.5 B4:.5 A4 G4 E4:1.5 D4:.5 C4:2' },
  { id: 'ties', title: 'Ties', text: ['A tie joins two notes of the same pitch. Play once and hold for both.', 'Ties let a note cross a bar line, or begin early and stay.'], ex: 'E4 G4 C5:4 B4:2 A4 G4:3 E4:2 C4:2' },
  { id: 'slurs', title: 'Slurs', text: ['A slur is a curved line over different notes. Play them smoothly, in one breath, with no gaps.', 'If the curve joins the same pitch, it’s a tie. If the pitches change, it’s a slur.'], ex: 'C4 D4 E4 G4 F4 E4 D4:2', alter: slur },
  { id: 'time', title: 'Time signatures', text: ['The top number says how many beats are in a bar. The bottom says which note gets one beat: 4 means a quarter note.', '3/4 has three beats with a strong first, as in a waltz and in Amazing Grace.'], ex: 'G4 B4 D5 C5 A4:2 B4 G4 A4 G4:3', meter: 3 },
  { id: 'accidentals', title: 'Sharps, flats and naturals', text: ['A sharp raises a note by a half step. A flat lowers it by one. A natural cancels either.', 'An accidental lasts until the end of its bar, then it’s forgotten.'], ex: 'F4 F#4 G4 F4 B4 Bb4 A4:2 C4 C#4 D4 G4 C4:4' },
  { id: 'keysig', title: 'Key signatures', text: ['Sharps or flats beside the clef apply to every note with that letter, all the way through.', 'For sharps, the key is a half step above the last one. For flats, it’s the second-to-last flat.'], ex: 'D4 E4 F#4 G4 A4 B4 C#5 D5 C#5 A4 F#4 E4 D4:4', k: { tonic: 2, mode: 'major' } },
]
export function Notation({ arg }: { arg?: string }) {
  const [tab, setTab] = useState<'learn' | 'name' | 'sight' | 'keysig'>(arg === 'sight' ? 'sight' : 'learn'), [i, setI] = useState(0), t = TOPICS[i], done = progress.use(s => s.done), score = useMemo(() => tune(t.ex, t.meter), [t])
  return <><Seg label="Notation section" value={tab} onChange={setTab} options={[['learn', 'Learn to read'], ['name', 'Name the note'], ['keysig', 'Key signatures'], ['sight', 'Sight-reading']]} />
    {tab === 'learn' && <div className="cols learnread"><div className="panel"><h2>{t.title}</h2>{t.text.map(x => <p key={x}>{x}</p>)}<Example key={t.id} score={score} k={t.k ?? CK} staves={t.staves} alter={t.alter} /><div className="row"><button className="btn go" onClick={() => { progress.set(s => ({ done: { ...s.done, ['read:' + t.id]: Date.now() } })); credit('reading'); setI((i + 1) % TOPICS.length) }}>Got it. Next: {TOPICS[(i + 1) % TOPICS.length].title}</button></div></div>
      <div className="list panel" style={{ gap: 0 }}>{TOPICS.map((x, k) => <button key={x.id} className="item" aria-current={k === i || undefined} onClick={() => setI(k)}><span className="t"><b>{x.title}</b></span>{done['read:' + x.id] && <span className="chip" data-h="">Read</span>}</button>)}</div></div>}
    {tab === 'name' && <NameIt />}{tab === 'keysig' && <KeySig />}{tab === 'sight' && <Sight />}</>
}

const PCS = [0, 2, 4, 5, 7, 9, 11]
function NameIt() {
  const [clef, setClef] = useState<'treble' | 'bass' | 'both'>('treble'), [acc, setAcc] = useState(false), make = () => { const c = clef === 'both' ? (Math.random() < 0.5 ? 'treble' : 'bass') : clef, [lo, hi] = c === 'treble' ? [60, 81] : [40, 60]; let n = lo; do n = lo + Math.floor(Math.random() * (hi - lo + 1)); while (!acc && isBlack(n)); return { n, c: c as 'treble' | 'bass' } }
  const [q, setQ] = useState(make), [said, setSaid] = useState(-1), [s, setS] = useState({ ok: 0, n: 0, t: performance.now() })
  useEffect(() => { setQ(make()); setSaid(-1); setS({ ok: 0, n: 0, t: performance.now() }) }, [clef, acc])
  const answer = (pc: number) => { if (said >= 0) return; const ok = pc === mod12(q.n); setSaid(pc); setS(x => ({ ...x, ok: x.ok + +ok, n: x.n + 1 })); audio(); playSeq([[q.n]], 0.6); credit('reading'); if (ok) setTimeout(() => { setQ(make()); setSaid(-1) }, 420) }
  useEffect(() => onNote(m => answer(mod12(m))))
  return <div className="panel"><div className="row"><Seg label="Clef" value={clef} onChange={setClef} options={[['treble', 'Treble'], ['bass', 'Bass'], ['both', 'Both']]} /><label className="check"><input type="checkbox" checked={acc} onChange={e => setAcc(e.target.checked)} />Include black keys</label></div>
    <Staff notes={[q.n]} k={CK} cur={-1} clef={q.c} /><p className="mute">Which note is this? Tap its name, or play it in any octave.</p>
    <div className="row tight">{(acc ? Array.from({ length: 12 }, (_, i) => i) : PCS).map(p => <button key={p} className={`btn ${said >= 0 && p === mod12(q.n) ? 'right' : said === p ? 'wrong' : ''}`} style={{ minWidth: 48 }} onClick={() => answer(p)}>{acc && isBlack(p) ? `${pcName(p, false)} ${pcName(p, true)}` : pcName(p)}</button>)}</div>
    <div className="row">{said >= 0 && said !== mod12(q.n) && <><p role="status">That was {pcName(q.n, false)}{Math.floor(q.n / 12) - 1}.</p><button className="btn go" onClick={() => { setQ(make()); setSaid(-1) }}>Next</button></>}{s.n > 0 && <span className="small mute num">{s.ok} of {s.n}, {Math.round(s.n / Math.max(0.05, (performance.now() - s.t) / 60000))} a minute</span>}</div></div>
}
function KeySig() {
  const pick = () => ({ tonic: Math.floor(Math.random() * 12), mode: 'major' }) as Key, [q, setQ] = useState<Key>(pick), [a, setA] = useState<number | null>(null), [s, setS] = useState({ ok: 0, n: 0 }), opts = useMemo(() => { const o = new Set([q.tonic]); while (o.size < 4) o.add(Math.floor(Math.random() * 12)); return [...o].sort(() => Math.random() - 0.5) }, [q]), n = signature(q)
  return <div className="panel"><p>Which major key has this signature?</p><div style={{ maxWidth: 300 }}><Staff notes={[]} k={q} cur={-1} clef="treble" /></div><div className="row tight">{opts.map(t => <button key={t} className={`btn ${a !== null && t === q.tonic ? 'right' : a === t ? 'wrong' : ''}`} onClick={() => { if (a !== null) return; setA(t); setS({ ok: s.ok + +(t === q.tonic), n: s.n + 1 }); credit('reading', q) }}>{keyName({ tonic: t, mode: 'major' })}</button>)}</div>
    {a !== null && <div className="row"><p role="status">{keyName(q)} has {sigText(q)}. Its relative minor is {pcName(q.tonic + 9, spelling(q))} minor.{n > 0 ? ' The last sharp is a half step below the key.' : n < -1 ? ' The second-to-last flat names the key.' : ''}</p><button className="btn go" onClick={() => { setQ(pick()); setA(null) }}>Next</button></div>}{s.n > 0 && <span className="small mute num">{s.ok} of {s.n}</span>}</div>
}
/** Write a fresh line of music at a chosen difficulty. */
export function sightScore(k: Key, lv: number, hands: 'R' | 'L' | 'B', meter: number, bars: number, r: () => number = Math.random): Score {
  const sc = SCALE_BY_ID[k.mode].intervals, notes: RollNote[] = [], rh: number[][] = lv === 0 ? [[1, 1, 2], [2, 2], [1, 1, 1, 1]] : lv === 1 ? [[1, 1, 1, 1], [0.5, 0.5, 1, 2], [1, 0.5, 0.5, 1, 1], [3, 1]] : [[1.5, 0.5, 1, 1], [0.5, 0.5, 0.5, 0.5, 1, 1], [1, 1.5, 0.5, 1], [0.5, 1, 0.5, 2]], rh3: number[][] = lv === 0 ? [[1, 1, 1], [2, 1]] : lv === 1 ? [[1, 1, 1], [1, 0.5, 0.5, 1], [2, 1]] : [[1.5, 0.5, 1], [0.5, 0.5, 1, 1], [1, 0.5, 0.5, 0.5, 0.5]]
  const line = (base: number, hand: 'L' | 'R', simple: boolean) => { let p = 0; for (let b = 0; b < bars; b++) { let t = b * meter; const set = meter === 3 ? rh3 : rh, rhy = b === bars - 1 ? [meter] : simple ? [meter === 3 ? 3 : 2, ...(meter === 3 ? [] : [2])] : set[Math.floor(r() * set.length)]; for (const d of rhy) { if (b === bars - 1) p = 0; notes.push({ m: base + sc[((p % 7) + 7) % 7] + 12 * Math.floor(p / 7), t, d, hand }); t += d; const j = [1, 2, 4][lv]; p = Math.max(simple ? 0 : -2, Math.min(simple ? 4 : 8, p + Math.round((r() * 2 - 1) * j) || (p > 3 ? p - 1 : p + 1))) } } }
  const up = k.tonic > 6 ? k.tonic - 12 : k.tonic
  if (hands !== 'L') line(60 + up, 'R', false); if (hands !== 'R') line(48 + up, 'L', hands === 'B')
  return { title: 'Sight-reading', bpm: [72, 80, 88][lv], meter, notes: notes.sort((a, b) => a.t - b.t), length: bars * meter, chords: [] }
}
function Sight() {
  const key = useKey(), [lv, setLv] = useState(0), [hands, setHands] = useState<'R' | 'L' | 'B'>('R'), [meter, setMeter] = useState(4), [seed, setSeed] = useState(0), s = useMemo(() => sightScore(key, lv, hands, meter, 8), [key, lv, hands, meter, seed])
  const start = () => { setBest('sight', lv + 1); openScore({ ...s, title: 'Sight-reading in ' + keyName(key) }, key) }
  return <div className="panel"><div className="row"><Seg label="Level" value={lv} onChange={setLv} options={[[0, 'Steps'], [1, 'Skips'], [2, 'Leaps']]} /><Seg label="Hands" value={hands} onChange={setHands} options={[['R', 'Right'], ['L', 'Left'], ['B', 'Both']]} /><Seg label="Time" value={meter} onChange={setMeter} options={[[4, '4/4'], [3, '3/4']]} /><button className="btn sm" onClick={() => setSeed(seed + 1)}><RefreshCw size={15} />New music</button></div>
    <p className="mute">Fresh music each time, in {keyName(key)}. Look it over for twenty seconds, then play without stopping.</p><Example score={s} k={key} staves={hands === 'B' ? 'both' : hands === 'L' ? 'bass' : 'treble'} /><button className="btn go" style={{ justifySelf: 'start' }} onClick={start}><BookOpen size={17} />Play it and get a score</button></div>
}
