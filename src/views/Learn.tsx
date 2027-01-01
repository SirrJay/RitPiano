import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Check, CheckCircle2, ChevronRight, Circle as Ring, Volume2 } from '../ui/icons'
import { clearStage, finishLesson, go, progress, settings, showNotes, useKey } from '../state'
import { ALL_LESSONS, Ctx, UNITS, text, type Step } from '../music/curriculum'
import { playSeq } from '../audio/engine'
import { Dots, useTrainer } from '../ui/Trainer'
import { KeyPicker } from '../ui/kit'

export function Learn() {
  const done = progress.use(s => s.done), next = ALL_LESSONS.find(l => !done[l.id])
  return <div className="page">
    <div className="head"><div><h1>From first note to professional</h1><p className="mute">{ALL_LESSONS.length} hands-on lessons. Each one adapts to the key you pick, so you can repeat it in all twelve.</p></div>{next && <button className="btn go" onClick={() => go('lesson/' + next.id)}>{Object.keys(done).length ? 'Continue' : 'Start'}: {next.title}</button>}</div>
    {UNITS.map(u => { const n = u.lessons.filter(l => done[l.id]).length
      return <section key={u.id} className="unit"><div><span className="chip" style={{ justifySelf: 'start' }}>{u.stage}</span><h2>{u.title}</h2><p className="small mute">{u.about}</p><div className="bar" style={{ maxWidth: 180 }}><i style={{ width: `${(n / u.lessons.length) * 100}%` }} /></div></div>
        <div className="list">{u.lessons.map(l => <button key={l.id} className="item" onClick={() => go('lesson/' + l.id)}>{done[l.id] ? <CheckCircle2 size={20} color="var(--tone)" aria-label="Done" /> : <Ring size={20} opacity={0.4} aria-hidden />}<span className="t"><b>{l.title}</b></span><ChevronRight size={18} opacity={0.5} /></button>)}</div></section> })}
  </div>
}

export function LessonView({ id }: { id: string }) {
  const lesson = ALL_LESSONS.find(l => l.id === id), key = useKey(), [i, setI] = useState(0)
  const ctx = useMemo(() => new Ctx({ tonic: key.tonic, mode: lesson?.mode ?? 'major' }), [key, lesson])
  useEffect(() => { setI(0); return clearStage }, [id])
  if (!lesson) return <div className="page"><p>This lesson doesn’t exist.</p><button className="btn" onClick={() => go('learn')}>All lessons</button></div>
  const end = i >= lesson.steps.length, after = ALL_LESSONS[ALL_LESSONS.findIndex(l => l.id === id) + 1]
  const next = () => { if (i + 1 >= lesson.steps.length) finishLesson(id); setI(i + 1) }
  return <div className="page fill">
    <div className="row"><button className="btn bare icon" aria-label="All lessons" onClick={() => go('learn')}><ArrowLeft size={20} /></button><div><h2>{lesson.title}</h2></div><div className="push"><KeyPicker label="Learn this in" value={ctx.k} onChange={k => settings.set({ key: { tonic: k.tonic, mode: key.mode } })} /></div></div>
    <div className="bar"><i style={{ width: `${(i / lesson.steps.length) * 100}%` }} /></div>
    {end ? <div className="step"><h1>Lesson complete</h1><p>Play it again in another key to make it stick, or move on.</p><div className="row">{after && <button className="btn go" onClick={() => go('lesson/' + after.id)}>Next: {after.title}</button>}<button className="btn" onClick={() => { settings.set({ key: { tonic: (key.tonic + 7) % 12, mode: key.mode } }); setI(0) }}>Repeat a fifth higher</button></div></div>
      : <StepView key={id + i + ctx.k.tonic} s={lesson.steps[i]} c={ctx} next={next} back={i ? () => setI(i - 1) : undefined} />}
  </div>
}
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
      {s.t === 'read' && s.hear && <button className="btn" onClick={() => playSeq(s.hear!(c), s.hear!(c).some(g => g.length > 1) ? 1 : 0.36, 1.1)}><Volume2 size={18} />Hear it</button>}
      {back && <button className="btn bare" onClick={back}>Back</button>}
    </div>
  </div>
}
function PlayStep({ s, c, next, back }: { s: Extract<Step, { t: 'play' }>; c: Ctx; next: () => void; back?: () => void }) {
  const seq = useMemo(() => s.seq(c), [s, c]), t = useTrainer(seq, { fingers: s.fingers?.(c) })
  return <div className="step"><h1>{text(s.h, c)}</h1><p>{text(s.p, c)}</p><Dots seq={seq} i={t.i} flats={c.flats} />
    {t.done && <p role="status" className="row tight"><Check size={19} color="var(--tone)" />{t.miss === 0 ? 'Clean, no wrong notes.' : `Done, with ${t.miss} wrong ${t.miss === 1 ? 'note' : 'notes'}.`}</p>}
    <div className="row">{t.done ? <><button className="btn go" onClick={next}>Continue</button><button className="btn" onClick={t.reset}>Again</button></> : <button className="btn" onClick={t.demo}><Volume2 size={18} />Hear it</button>}{!t.done && <button className="btn bare" onClick={next}>Skip</button>}{back && <button className="btn bare" onClick={back}>Back</button>}</div>
  </div>
}
