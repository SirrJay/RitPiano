// Hands: posture, placement, fingering, strength, coordination, touch and pedalling.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Hand, Volume2 } from '../ui/icons'
import { HandDemo } from '../ui/HandDemo'
import { EXERCISES, scaleRun, twoHands, type HandId } from '../music/exercises'
import { useTrainer, Dots } from '../ui/Trainer'
import { KeyPicker, Seg } from '../ui/kit'
import { onNote, onPedal, onRelease } from '../audio/input'
import { audio, playAt } from '../audio/engine'
import { chordName, diatonic, noteName, pcName, scaleFingering, spelling, voiceLead } from '../music/theory'
import { credit, settings, showNotes, today, useKey } from '../state'
import { library, tick } from '../library'
import { openScore } from '../notation/open'

type Tab = 'posture' | 'exercises' | 'together' | 'touch' | 'pedal'
export function Technique() {
  const [tab, setTab] = useState<Tab>('posture')
  return <><Seg label="Technique section" value={tab} onChange={setTab} options={[['posture', 'Hands and posture'], ['exercises', 'Fingering and exercises'], ['together', 'Hands together'], ['touch', 'Legato and staccato'], ['pedal', 'Pedalling']]} />{tab === 'posture' ? <Posture /> : tab === 'exercises' ? <Drills /> : tab === 'together' ? <Together /> : tab === 'touch' ? <Touch /> : <Pedal />}</>
}

/** A hand from above with the fingers numbered from the thumb. */
const HandPic = ({ side }: { side: HandId }) => <svg viewBox="0 0 220 230" className="handpic" role="img" aria-label={`${side === 'R' ? 'Right' : 'Left'} hand, thumb is 1, little finger is 5`}><g transform={side === 'L' ? 'translate(220 0) scale(-1 1)' : undefined}>{[['M62 150Q34 132 26 108', 30, 1], ['M84 118Q78 74 76 42', 27, 2], ['M108 112Q108 62 108 26', 27, 3], ['M132 116Q138 72 142 40', 26, 4], ['M152 130Q170 98 180 72', 23, 5]].map(([d, w, n]) => <path key={n} d={d as string} strokeWidth={w as number} className="skin" />)}<rect x="58" y="108" width="106" height="98" rx="40" className="skinf" /></g>{[[26, 108], [76, 42], [108, 26], [142, 40], [180, 72]].map(([x, y], i) => <g key={i} transform={`translate(${side === 'L' ? 220 - x : x} ${y})`}><circle r="12" className="fnum" /><text y="1">{i + 1}</text></g>)}</svg>
/** The hand from the side: where the wrist should sit. */
function Wrist({ kind }: { kind: 'good' | 'low' | 'high' }) {
  const wy = { good: 92, low: 126, high: 58 }[kind], ky = { good: 72, low: 84, high: 60 }[kind]
  return <figure className={'posture ' + (kind === 'good' ? 'yes' : 'no')}><svg viewBox="0 0 260 170" aria-hidden="true"><rect x="0" y="130" width="120" height="26" rx="3" className="keyside" /><path d={`M250 ${kind === 'good' ? 96 : kind === 'low' ? 108 : 92}L150 ${wy}`} className="arm" /><path d={`M150 ${wy}Q112 ${ky - 12} 84 ${ky + 4}`} className="arm h" /><path d={`M84 ${ky + 4}Q${kind === 'low' ? 56 : 62} ${kind === 'low' ? 96 : 84} ${kind === 'low' ? 42 : 58} 126`} className="fing" /><path d={`M128 ${(wy + ky) / 2}Q98 ${104 + (kind === 'low' ? 10 : 0)} 82 127`} className="fing t" /><circle cx="150" cy={wy} r="6" className="joint" /></svg><figcaption><b>{{ good: 'Level wrist', low: 'Collapsed wrist', high: 'Raised wrist' }[kind]}</b><span className="small mute">{{ good: 'The forearm, wrist and knuckles make one gentle line. Fingers curve and land on their tips.', low: 'The tendons bend round a corner. This tires the hand and can hurt.', high: 'The arm can’t help, and the fingers have to poke at the keys.' }[kind]}</span></figcaption></figure>
}
const Sit = () => <svg viewBox="0 0 360 312" className="sit" role="img" aria-label="A seated player with a straight back, level forearms and feet flat on the floor"><path d="M20 282H340" className="floor" /><rect x="226" y="150" width="112" height="22" rx="3" className="keyside" /><path d="M246 172V282M330 172V282M226 150V96H338" className="leg" /><rect x="66" y="196" width="92" height="12" rx="4" className="keyside" /><path d="M80 208V282M144 208V282" className="leg" /><circle cx="128" cy="50" r="23" className="skinf" /><path d="M124 76Q116 130 114 190" className="body" /><path d="M114 190L190 196L196 276L216 278" className="body thin" /><path d="M122 98L146 150L232 146" className="body arm2" /><text x="30" y="132">Back tall</text><text x="150" y="128">Elbow level</text><text x="30" y="301">Front half of the bench</text><text x="226" y="301">Feet flat</text></svg>

function Posture() {
  return <div style={{ display: 'grid', gap: 18 }}><div className="cols"><div className="panel"><h2>Sit so your arms can help</h2><Sit /><ul className="tips"><li>Sit on the front half of the bench, with both feet on the floor.</li><li>Set the height so your forearms are level with the keys.</li><li>Sit far enough back that your elbows are just in front of your body.</li><li>Drop your shoulders. Check them again every few minutes.</li></ul></div>
    <div className="panel"><h2>Finger numbers</h2><div className="hands"><HandPic side="L" /><HandPic side="R" /></div><p>Thumbs are 1 in both hands, and little fingers are 5. The numbers printed in sheet music, and shown on the keys here, always mean these.</p></div></div>
    <div className="panel"><h2>Wrist</h2><div className="tiles wide3"><Wrist kind="good" /><Wrist kind="low" /><Wrist kind="high" /></div></div>
    <div className="panel"><h2>Hand shape</h2><ul className="tips"><li>Let your hand hang at your side. That relaxed curve is the shape you want on the keys.</li><li>Play on the pad just behind the fingertip. The thumb plays on its outer corner.</li><li>Keep fingers that aren’t playing close to the keys.</li><li>Use the weight of your arm for volume, not a strike from above.</li><li>Pain is a signal to stop. Rest, and ask a teacher or a doctor if it comes back.</li></ul></div></div>
}

const NONE: string[] = []
function Warmup() {
  const done = library.use(s => s.days[today()]) ?? NONE, d = Math.floor(Date.now() / 864e5), pool = EXERCISES.filter(e => e.group !== 'Placement'), list = [EXERCISES[d % 2], ...[0, 1, 2].map(i => pool[(d * 3 + i * 4) % pool.length])].filter((x, i, a) => a.indexOf(x) === i)
  return { list, done }
}
function Drills() {
  const key = useKey(), { list, done } = Warmup(), [id, setId] = useState(list.find(x => !done.includes(x.id))?.id ?? 'five'), [hand, setHand] = useState<HandId>('R'), ex = EXERCISES.find(e => e.id === id)!, notes = useMemo(() => ex.make(key, hand), [ex, key, hand]), flats = spelling(key), groups = [...new Set(EXERCISES.map(e => e.group))]
  const seq = useMemo(() => (notes ?? []).map(n => n.m), [notes]), [play, setPlay] = useState(false), t = useTrainer(seq, { active: play, fingers: notes?.map(n => (n.f.length === 1 ? n.f[0] : undefined)), onDone: m => { credit('scales', key, m < 3 ? 2 : 1); tick(id) } })
  useEffect(() => setPlay(false), [id])
  useEffect(() => { if (play && notes && t.i < notes.length && notes[t.i].m.length > 1) showNotes(notes[t.i].m, 'target', notes[t.i].f) }, [play, t.i, notes])
  return <div className="cols learnread"><div className="panel"><div className="row"><div style={{ flex: 1 }}><h2>{ex.name}</h2><p className="mute">{ex.why}</p></div><KeyPicker label="Exercise key" value={key} onChange={k => settings.set({ key: k })} /></div><Seg label="Hand" value={hand} onChange={setHand} options={[['L', 'Left hand'], ['R', 'Right hand']]} />
      {notes ? <><HandDemo notes={notes} hand={hand} bpm={ex.bpm} flats={flats} /><div className="row"><button className={'btn ' + (play ? 'on' : 'go')} onClick={() => { t.reset(); setPlay(!play) }}><Hand size={17} />{play ? 'Stop' : 'Your turn'}</button>{play && <span className="small mute" role="status">{t.done ? (t.miss ? `${t.miss} wrong. Slow down and aim for none.` : 'Clean. Try the other hand.') : 'The lit key waits for you. The number is the finger.'}</span>}</div>{play && seq.every(s => s.length === 1) && seq.length < 34 && <Dots seq={seq} i={t.i} flats={flats} />}</> : <p>This scale has no single standard fingering in this key.</p>}</div>
    <div className="panel"><h3>Today’s warm-up</h3><p className="small mute">A new set each day. Play each one through to tick it off.</p>{list.map(e => <button key={e.id} className="item" onClick={() => setId(e.id)}>{done.includes(e.id) ? <Check size={17} color="var(--tone)" aria-label="Done" /> : <span style={{ width: 17 }} />}<span className="t"><b>{e.name}</b></span></button>)}
      {groups.map(g => <div key={g} style={{ display: 'grid', gap: 6 }}><h3>{g}</h3><div className="row tight">{EXERCISES.filter(e => e.group === g).map(e => <button key={e.id} className={'btn sm ' + (e.id === id ? 'on' : '')} aria-pressed={e.id === id} onClick={() => setId(e.id)}>{e.name}</button>)}</div></div>)}
      <h3>Fingering chart</h3><table className="cmp"><thead><tr><th>Scale</th><th>Right</th><th>Left</th></tr></thead><tbody>{['major', 'minor'].map(s => <tr key={s}><th>{pcName(key.tonic, flats)} {s}</th>{(['R', 'L'] as const).map(h => <td key={h} className="num">{scaleFingering(key.tonic, s, h)?.join(' ') ?? 'Varies'}</td>)}</tr>)}</tbody></table></div></div>
}

function Together() {
  const key = useKey(), run = useMemo(() => scaleRun(key, 'R'), [key])
  return <div className="panel"><h2>Two hands, one brain</h2><p>Learn each hand alone until it runs by itself. Then put them together at half the speed. These open in the practice player, where you can loop a bar, slow it down, and get a score for each hand.</p><div className="tiles">{([['parallel', 'Scale, hands together', 'The thumbs pass at different moments. That’s the challenge.'], ['contrary', 'Contrary motion', 'Both hands mirror each other, using the same fingers. Easiest to start with.'], ['two-one', 'Two notes against one', 'The left hand keeps the beat while the right hand moves.'], ['three-two', 'Three against two', 'Say “nice cup of tea” in time: that’s the rhythm of both hands.']] as const).map(([p, n, d]) => <button key={p} className="tile" onClick={() => { openScore(twoHands(key, p), key); tick('two') }}><h3>{n}</h3><span className="small mute">{d}</span></button>)}</div>{!run && <p className="small mute">This key has no standard fingering. Keep thumbs off the black keys.</p>}</div>
}

/** Listens to how notes join: overlap, gap, and how long each was held. */
function Touch() {
  const key = useKey(), [want, setWant] = useState<'legato' | 'staccato'>('legato'), [got, setGot] = useState<{ held: number; gap: number | null }[]>([]), on = useRef<{ m: number; t: number; up?: number }[]>([])
  useEffect(() => { on.current = []; setGot([]) }, [want])
  useEffect(() => {
    const calc = () => setGot(on.current.map((n, i, a) => ({ held: ((n.up ?? performance.now()) - n.t) / 1000, gap: a[i + 1] && n.up ? (a[i + 1].t - n.up) / 1000 : a[i + 1] ? -0.05 : null })))
    const a = onNote(m => { const now = performance.now(), l = on.current; if (l.length && now - l[l.length - 1].t > 3000) l.length = 0; if (l.length >= 8) l.length = 0; l.push({ m, t: now }); calc() }), b = onRelease(m => { const n = [...on.current].reverse().find(x => x.m === m && !x.up); if (n) { n.up = performance.now(); calc() } })
    return () => { a(); b() }
  }, [])
  const js = got.filter(g => g.gap !== null), good = js.filter(g => (want === 'legato' ? g.gap! < 0.03 && g.gap! > -0.15 : g.held < 0.2 && g.gap! > 0.08)).length, avg = js.reduce((s, g) => s + g.gap!, 0) / Math.max(1, js.length), base = 60 + (key.tonic > 6 ? key.tonic - 12 : key.tonic)
  return <div className="panel"><Seg label="Touch" value={want} onChange={setWant} options={[['legato', 'Legato: joined'], ['staccato', 'Staccato: short']]} /><p>{want === 'legato' ? 'Lift each finger at the very moment the next one goes down. There should be no gap, and no blur.' : 'Touch and leave, like tapping something hot. The wrist stays loose and the finger barely travels.'} Play any eight notes, up a scale for example, without the pedal.</p>
    <div className="joins" aria-hidden="true">{got.map((g, i) => <i key={i} className={g.gap === null ? '' : (want === 'legato' ? g.gap < 0.03 && g.gap > -0.15 : g.held < 0.2 && g.gap > 0.08) ? 'ok' : 'off'} style={{ width: `${Math.max(3, Math.min(1, g.held) * 11)}%`, marginRight: g.gap === null ? 0 : `${Math.max(-1, Math.min(5, g.gap * 11))}%` }} />)}{!got.length && <span className="mute small">Your notes will appear here as bars.</span>}</div>
    {js.length > 2 && <p role="status"><b>{good} of {js.length} joins are {want}.</b> {want === 'legato' ? (avg > 0.03 ? `There’s a gap of about ${Math.round(avg * 1000)} ms. Hold each note a little longer.` : avg < -0.12 ? 'Notes overlap a lot. Lift sooner.' : 'Smooth.') : avg < 0.08 ? 'Shorter. Let go as soon as the note sounds.' : 'Crisp.'}</p>}
    <div className="row"><button className="btn" onClick={() => { const c = audio(), t = c.currentTime + 0.05; [0, 2, 4, 5, 7, 9, 11, 12].forEach((s, i) => playAt(base + s, t + i * 0.36, want === 'legato' ? 0.37 : 0.09, 0.62)) }}><Volume2 size={17} />Hear {want}</button></div><p className="small mute">A MIDI keyboard gives the best reading. Touch screens and computer keys work too. The microphone can’t measure this.</p></div>
}

function Pedal() {
  const key = useKey(), flats = spelling(key), chords = useMemo(() => { const d = diatonic(key), pick = [0, 3, 4, 0].map(i => d[i].chord); let p: number[] | null = null; return pick.map(c => ({ c, n: (p = voiceLead(c, p)) })) }, [key]), [i, setI] = useState(0), [log, setLog] = useState<{ up: number | null; down: number | null }[]>([]), st = useRef({ t: 0, up: null as number | null, down: null as number | null, i: 0, dn: false })
  useEffect(() => { showNotes(chords[i % chords.length].n) }, [i, chords])
  useEffect(() => {
    const s = st.current
    const a = onNote(m => { const now = performance.now(), want = chords[s.i % chords.length].n; if (!want.some(n => n % 12 === m % 12)) return; if (now - s.t > 450) { if (s.t) { const r = { up: s.up, down: s.down }; setLog(l => [...l, r].slice(-8)) } s.t = now; s.up = s.dn ? null : 0; s.down = null; s.i++; setI(s.i) } })
    const b = onPedal((cc, on) => { if (cc !== 64) return; s.dn = on; const d = performance.now() - s.t; if (!s.t || d > 2500) return; if (!on && s.up === null) s.up = d; if (on) s.down = d })
    return () => { a(); b() }
  }, [chords])
  const last = log[log.length - 1], say = !last ? '' : last.up === null ? 'The pedal never came up, so two chords blurred together. Lift it as the new chord sounds.' : last.down === null ? 'The pedal stayed up. Press it again just after the chord, while your fingers still hold the keys.' : last.up > 260 ? 'The pedal came up late. Lift it as your fingers land.' : last.down < 40 ? 'The pedal went down too early and caught the old chord.' : 'Clean change.'
  return <div className="cols"><div className="panel"><h2>Legato pedalling</h2><p>Play the chord, lift the pedal at the same moment, then press it again while you still hold the keys. Foot up as the hands go down.</p><p className="huge" style={{ fontSize: 40 }}>{chordName(chords[i % chords.length].c, flats)}</p><p className="small mute">{chords[i % chords.length].n.map(n => noteName(n, flats)).join(' ')}. Use your pedal, the left Shift key, or the Sustain button.</p>{say && <p role="status"><b>{say}</b></p>}
      <div className="pedalrow" aria-hidden="true">{log.map((l, k) => <svg key={k} viewBox="0 0 100 34"><path d={l.up === null ? 'M0 28H100' : `M0 28H${8 + Math.min(40, l.up / 10)}V8H${l.down === null ? 100 : Math.min(96, 12 + l.down / 10)}${l.down === null ? '' : 'V28H100'}`} /><line x1="8" x2="8" y1="0" y2="34" /></svg>)}</div></div>
    <div className="panel"><h2>The three pedals</h2><dl className="defs"><dt>Sustain (right)</dt><dd>Lifts every damper, so notes ring after you let go. Change it with the harmony.</dd><dt>Sostenuto (middle)</dt><dd>Holds only the notes you’re pressing when you push it. Later notes stay dry. Useful for a long bass note.</dd><dt>Soft (left)</dt><dd>Makes the sound quieter and rounder. Good for a change of colour, not for hiding mistakes.</dd></dl><h3>When to lift it</h3><ul className="tips"><li>Every time the chord changes.</li><li>When the bass moves.</li><li>On fast scales, use little or none.</li><li>In praise and highlife, mostly leave it alone so the rhythm stays sharp.</li></ul></div></div>
}
