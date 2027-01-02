import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Award, Bookmark, Check, CheckCircle2, ChevronRight, Circle as Ring, Volume2 } from '../ui/icons'
import { clearStage, finishLesson, go, progress, settings, showNotes, stage, streak, useKey } from '../state'
import { ALL_LESSONS, Ctx, UNITS, text, type Lesson, type Step } from '../music/curriculum'
import { COURSES, GOSPEL, GOSPEL_LESSONS } from '../music/gospel'
import { PIECES } from '../music/pieces'
import { pcName } from '../music/theory'
import { library, toggleMark } from '../library'
import { playSeq } from '../audio/engine'
import { Dots, useTrainer } from '../ui/Trainer'
import { KeyPicker, Seg } from '../ui/kit'
import { Technique } from './Technique'
import { Theory } from './Theory'
import { Videos } from './Videos'

export const EVERY: Lesson[] = [...ALL_LESSONS, ...GOSPEL_LESSONS]
export const findLesson = (id: string) => EVERY.find(l => l.id === id)
type Tab = 'path' | 'gospel' | 'courses' | 'technique' | 'theory' | 'videos' | 'saved'
const TABS: [Tab, string][] = [['path', 'Piano path'], ['gospel', 'Gospel and worship'], ['courses', 'Courses'], ['technique', 'Technique'], ['theory', 'Theory'], ['videos', 'Video lessons'], ['saved', 'Saved and progress']]
const HEAD: Record<Tab, [string, string]> = {
  path: ['From first note to professional', `${ALL_LESSONS.length} hands-on lessons. Each one adapts to the key you pick, so you can repeat it in all twelve.`], gospel: ['Gospel and worship keyboard academy', 'Contemporary, Ghanaian, Nigerian and wider African gospel styles, hymns, worship and the craft of playing for a congregation.'],
  courses: ['Courses', 'Pick one goal and follow it in order.'], technique: ['Hands and technique', 'How to sit, which finger goes where, and exercises that build control.'], theory: ['Scales and music theory', 'Everything here can be heard and played in any key.'], videos: ['Video lessons', 'Find teachers on YouTube and practise along without leaving the app.'], saved: ['Saved and progress', 'Bookmarked lessons and what you’ve achieved so far.'],
}
function Row({ l, course = '' }: { l: Lesson; course?: string }) {
  const done = progress.use(s => s.done[l.id]), marked = library.use(s => s.marks.includes(l.id))
  return <div className="item lesson"><button className="item" onClick={() => { library.set({ course }); go('lesson/' + l.id) }}>{done ? <CheckCircle2 size={20} color="var(--tone)" aria-label="Done" /> : <Ring size={20} opacity={0.4} aria-hidden />}<span className="t"><b>{l.title}</b></span><ChevronRight size={18} opacity={0.5} /></button><button className="heart" aria-label={`Save ${l.title}`} aria-pressed={marked} onClick={() => toggleMark(l.id)}><Bookmark size={17} fill={marked ? 'currentColor' : 'none'} /></button></div>
}
const Units = ({ units }: { units: { id: string; stage: string; title: string; about: string; lessons: Lesson[] }[] }) => { const done = progress.use(s => s.done); return <>{units.map(u => <section key={u.id} className="unit"><div><span className="chip" style={{ justifySelf: 'start' }}>{u.stage}</span><h2>{u.title}</h2><p className="small mute">{u.about}</p><div className="bar" style={{ maxWidth: 180 }}><i style={{ width: `${(u.lessons.filter(l => done[l.id]).length / u.lessons.length) * 100}%` }} /></div></div><div className="list">{u.lessons.map(l => <Row key={l.id} l={l} />)}</div></section>)}</> }

export function Learn({ sub, arg }: { sub?: string; arg?: string }) {
  const tab = (TABS.find(t => t[0] === sub)?.[0] ?? 'path') as Tab, done = progress.use(s => s.done), pool = tab === 'gospel' ? GOSPEL.flatMap(u => u.lessons) : ALL_LESSONS, next = pool.find(l => !done[l.id]), course = COURSES.find(c => c.id === arg)
  const body = tab === 'technique' ? <Technique /> : tab === 'theory' ? <Theory /> : tab === 'videos' ? <Videos /> : tab === 'saved' ? <Saved /> : tab === 'courses' ? (course ? <CourseView id={course.id} /> : <Courses />) : <Units units={tab === 'gospel' ? GOSPEL : UNITS} />
  return <div className="page">
    <Seg label="Section" value={tab} onChange={t => go('learn/' + t)} options={TABS} />
    {!(tab === 'courses' && course) && <div className="head"><div><h1>{HEAD[tab][0]}</h1><p className="mute">{HEAD[tab][1]}</p></div>{(tab === 'path' || tab === 'gospel') && next && <button className="btn go" onClick={() => { library.set({ course: '' }); go('lesson/' + next.id) }}>{pool.some(l => done[l.id]) ? 'Continue' : 'Start'}: {next.title}</button>}</div>}
    {body}
  </div>
}
function Courses() {
  const done = progress.use(s => s.done)
  return <div className="tiles courses">{COURSES.map(c => { const n = c.lessons.filter(l => done[l]).length; return <button key={c.id} className="tile" onClick={() => go('learn/courses/' + c.id)}><span className="small mute">{c.who}</span><h3 style={{ fontSize: 18 }}>{c.title}</h3><span className="small">{c.about}</span><span className="small mute num" style={{ marginTop: 6 }}>{n ? `${n} of ${c.lessons.length} done` : `${c.lessons.length} lessons`}</span><div className="bar"><i style={{ width: `${(n / c.lessons.length) * 100}%` }} /></div></button> })}</div>
}
function CourseView({ id }: { id: string }) {
  const c = COURSES.find(x => x.id === id)!, done = progress.use(s => s.done), next = c.lessons.find(l => !done[l]), n = c.lessons.filter(l => done[l]).length
  return <><div className="head"><div><button className="btn bare sm" style={{ justifySelf: 'start', padding: 0 }} onClick={() => go('learn/courses')}><ArrowLeft size={17} />All courses</button><h1>{c.title}</h1><p className="mute">{c.about}</p></div>{next && <button className="btn go" onClick={() => { library.set({ course: id }); go('lesson/' + next) }}>{n ? 'Continue' : 'Start'}: {findLesson(next)?.title}</button>}</div>
    <div className="bar"><i style={{ width: `${(n / c.lessons.length) * 100}%` }} /></div>{!next && <p>You’ve finished this course. Repeat any lesson in a new key to keep it fresh.</p>}<div className="list">{c.lessons.map(l => { const x = findLesson(l); return x && <Row key={l} l={x} course={id} /> })}</div></>
}
function Saved() {
  const marks = library.use(s => s.marks), runs = library.use(s => s.runs), p = progress.use(s => s), all = Object.values(runs).flat(), n = EVERY.filter(l => p.done[l.id]).length, keys = new Set(Object.keys(p.reps).map(k => k.split('-')[0])).size, days = Object.keys(p.days).length
  const A: [string, string, number, number][] = [['First steps', 'Finish a lesson', n, 1], ['Ten down', 'Finish 10 lessons', n, 10], ['Half a hundred', 'Finish 50 lessons', n, 50], ['Full week', 'Practise 7 days in a row', streak(p.days), 7], ['Thirty days', 'Practise on 30 different days', days, 30], ['Round the circle', 'Practise in all 12 keys', keys, 12], ['On stage', 'Get a score for a piece', all.length, 1], ['Nearly perfect', 'Score 95% or more', Math.max(0, ...all.map(r => r.score)), 95], ['Repertoire', `Play ${10} different pieces`, PIECES.filter(x => p.best['piece:' + x.id] !== undefined).length, 10], ['Ear for it', 'Name 8 intervals in a row', Math.max(0, ...Object.entries(p.best).filter(([k]) => k.startsWith('ear:')).map(([, v]) => v)), 8], ...COURSES.map(c => [c.title, 'Finish the course', c.lessons.filter(l => p.done[l]).length, c.lessons.length] as [string, string, number, number])]
  return <><section style={{ display: 'grid', gap: 10 }}><h2>Saved lessons</h2>{marks.length ? <div className="list">{marks.map(m => { const l = findLesson(m); return l && <Row key={m} l={l} /> })}</div> : <p className="empty">Use the bookmark beside any lesson to keep it here.</p>}<p className="small mute">All {EVERY.length} written lessons and their sounds are part of the app, so they work without internet. Videos and song search need a connection.</p></section>
    <section style={{ display: 'grid', gap: 10 }}><h2>Achievements</h2><div className="tiles">{A.map(([t, d, v, goal]) => <div key={t} className={'tile badge ' + (v >= goal ? 'got' : '')}><Award size={22} /><h3>{t}</h3><span className="small mute">{d}</span>{v >= goal ? <span className="small">Done</span> : <div className="bar" aria-label={`${v} of ${goal}`}><i style={{ width: `${(v / goal) * 100}%` }} /></div>}</div>)}</div></section></>
}

export function LessonView({ id }: { id: string }) {
  const lesson = findLesson(id), key = useKey(), [i, setI] = useState(0), marked = library.use(s => s.marks.includes(id)), cid = library.use(s => s.course), course = COURSES.find(c => c.id === cid && c.lessons.includes(id)), gospel = GOSPEL_LESSONS.some(l => l.id === id), tonic = lesson?.tonic ?? key.tonic
  const ctx = useMemo(() => new Ctx({ tonic, mode: lesson?.mode ?? 'major' }), [tonic, lesson])
  useEffect(() => { stage.set({ key: ctx.k }); return () => stage.set({ key: null }) }, [ctx])
  useEffect(() => { setI(library.get().spots['l:' + id] ?? 0); return clearStage }, [id])
  const home = course ? 'learn/courses/' + course.id : gospel ? 'learn/gospel' : 'learn'
  if (!lesson) return <div className="page"><p>This lesson doesn’t exist.</p><button className="btn" onClick={() => go('learn')}>All lessons</button></div>
  const order = course ? course.lessons : gospel ? GOSPEL_LESSONS.map(l => l.id) : ALL_LESSONS.map(l => l.id), end = i >= lesson.steps.length, after = findLesson(order[order.indexOf(id) + 1] ?? '')
  const at = (n: number) => { setI(n); library.set(s => { const spots = { ...s.spots }; if (n > 0 && n < lesson.steps.length) spots['l:' + id] = n; else delete spots['l:' + id]; return { spots } }) }
  const next = () => { if (i + 1 >= lesson.steps.length) finishLesson(id); at(i + 1) }
  return <div className="page fill lessonpage">
    <div className="row"><button className="btn bare icon" aria-label="All lessons" onClick={() => go(home)}><ArrowLeft size={20} /></button><div style={{ minWidth: 0 }}><h2>{lesson.title}</h2>{course && <span className="small mute">{course.title}, {order.indexOf(id) + 1} of {order.length}</span>}</div><div className="push row tight"><button className="heart" aria-label="Save this lesson" aria-pressed={marked} onClick={() => toggleMark(id)}><Bookmark size={19} fill={marked ? 'currentColor' : 'none'} /></button>{lesson.tonic === undefined && <KeyPicker label="Learn this in" value={ctx.k} onChange={k => settings.set({ key: { tonic: k.tonic, mode: key.mode } })} />}</div></div>
    <div className="bar"><i style={{ width: `${(i / lesson.steps.length) * 100}%` }} /></div>
    {end ? <div className="step"><h1>Lesson complete</h1><p>{lesson.tonic === undefined ? 'Play it again in another key to make it stick, or move on.' : after ? 'One more key under your hands.' : 'That was the last one. All twelve keys are yours.'}</p><div className="row">{after && <button className="btn go" onClick={() => go('lesson/' + after.id)}>Next: {after.title}</button>}{lesson.tonic === undefined ? <button className="btn" onClick={() => { settings.set({ key: { tonic: (key.tonic + 7) % 12, mode: key.mode } }); at(0) }}>Repeat a fifth higher</button> : <button className="btn" onClick={() => at(0)}>Repeat</button>}</div></div>
      : <StepView key={id + i + ctx.k.tonic} s={lesson.steps[i]} c={ctx} next={next} back={i ? () => at(i - 1) : undefined} />}
  </div>
}
let speed = 1
function Speed() { const [v, setV] = useState(speed); return <Seg label="Demonstration speed" value={v} onChange={x => { speed = x; setV(x) }} options={[[0.5, 'Half speed'], [0.75, '75%'], [1, 'Normal'], [1.25, 'Faster']]} /> }
function StepView({ s, c, next, back }: { s: Step; c: Ctx; next: () => void; back?: () => void }) {
  const [pick, setPick] = useState(-1)
  useEffect(() => { if (s.t === 'read') { if (s.show) showNotes(s.show(c), 'hint', s.fingers?.(c)); else clearStage() } else if (s.t !== 'play') clearStage() }, [s, c])
  if (s.t === 'play') return <PlayStep s={s} c={c} next={next} back={back} />
  return <div className="step">
    {s.t === 'quiz' ? <><h1>{text(s.q, c)}</h1>{s.hear && <button className="btn" style={{ justifySelf: 'start' }} onClick={() => playSeq(s.hear!(c), 1, 1.4)}><Volume2 size={18} />Play the sound</button>}
      <div className="answers">{s.a.map((a, k) => <button key={k} className={`btn ${pick >= 0 && k === s.c ? 'right' : k === pick ? 'wrong' : ''}`} disabled={pick >= 0 && k !== s.c && k !== pick} onClick={() => pick < 0 && setPick(k)}>{text(a, c)}</button>)}</div>
      {pick >= 0 && <p role="status">{pick === s.c ? 'Correct. ' : 'Not quite. '}{text(s.why, c)}</p>}</>
      : <><h1>{text(s.h, c)}</h1><p>{text(s.p, c)}</p></>}
    <div className="row">
      {s.t === 'go' ? <><button className="btn go" onClick={() => { next(); go(s.to) }}>{s.label}</button><button className="btn bare" onClick={next}>Finish</button></>
        : (s.t === 'read' || pick >= 0) && <button className="btn go" onClick={next}>Continue</button>}
      {s.t === 'read' && s.hear && <><button className="btn" onClick={() => playSeq(s.hear!(c), (s.hear!(c).some(g => g.length > 1) ? 1 : 0.36) / speed, 1.1)}><Volume2 size={18} />Hear it</button><Speed /></>}
      {back && <button className="btn bare" onClick={back}>Back</button>}
    </div>
  </div>
}
function PlayStep({ s, c, next, back }: { s: Extract<Step, { t: 'play' }>; c: Ctx; next: () => void; back?: () => void }) {
  const all = useMemo(() => s.seq(c), [s, c]), fing = useMemo(() => s.fingers?.(c), [s, c]), [part, setPart] = useState<0 | 1 | 2>(0), mid = Math.ceil(all.length / 2), from = part === 2 ? mid - 1 : 0, to = part === 1 ? mid : all.length, seq = useMemo(() => all.slice(from, to), [all, from, to]), [clean, setClean] = useState(0), [loop, setLoop] = useState(false), t = useTrainer(seq, { fingers: fing?.slice(from, to), onDone: m => setClean(n => (m ? 0 : n + 1)) })
  useEffect(() => { if (!loop || !t.done) return; const id = setTimeout(t.reset, 900); return () => clearTimeout(id) }, [loop, t.done])
  const want = seq[t.i]
  return <div className="step"><h1>{text(s.h, c)}</h1><p>{text(s.p, c)}</p><Dots seq={seq} i={t.i} flats={c.flats} />
    <p role="status" className="feedback">{t.done ? <><Check size={19} color="var(--tone)" />{t.miss === 0 ? 'Clean, no wrong notes.' : `Done, with ${t.miss} wrong ${t.miss === 1 ? 'note' : 'notes'}.`}{loop && clean > 1 && ` ${clean} clean in a row.`}</> : t.wrong !== null && want ? `That was ${pcName(t.wrong, c.flats)}. Play ${want.length > 1 ? want.map(n => pcName(n, c.flats)).join(', ') + ' together' : pcName(want[0], c.flats)}.` : '\u00a0'}</p>
    <div className="row">{t.done && <button className="btn go" onClick={next}>Continue</button>}{t.done && !loop && <button className="btn" onClick={t.reset}>Again</button>}{!t.done && <><button className="btn" onClick={() => t.demo(speed)}><Volume2 size={18} />Hear it</button><Speed /></>}</div>
    <div className="row tight"><button className={'btn sm ' + (loop ? 'on' : '')} aria-pressed={loop} onClick={() => setLoop(!loop)}>Keep repeating</button>{all.length > 5 && <Seg label="Part to practise" value={part} onChange={p => { setPart(p); setClean(0) }} options={[[0, 'All of it'], [1, 'First half'], [2, 'Second half']]} />}{!t.done && <button className="btn sm bare" onClick={next}>Skip</button>}{back && <button className="btn sm bare" onClick={back}>Back</button>}</div>
  </div>
}
