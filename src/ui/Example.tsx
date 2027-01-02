// A few bars of written music that play back, lighting up on the page and on the keyboard.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play } from './icons'
import { audio, hush, playAt } from '../audio/engine'
import { parseNote, type RollNote, type Score } from '../music/pieces'
import { toXml } from '../notation/xml'
import { SheetMusic } from '../notation/Sheet'
import { clearStage, showNotes } from '../state'
import type { Key } from '../music/theory'

/** "C4 D4:2 r E4+G4" → a score. Notes after | belong to the left hand. */
export function tune(s: string, meter = 4, bpm = 84, title = ''): Score {
  const notes: RollNote[] = []; let end = 0
  s.split('|').forEach((part, h) => { let t = 0; for (const w of part.trim().split(/\s+/)) { const [n, d = '1'] = w.split(':'); if (n !== 'r') for (const x of n.split('+')) notes.push({ m: parseNote(x), t, d: +d, hand: h ? 'L' : 'R' }); t += +d } end = Math.max(end, t) })
  return { title, bpm, meter, notes: notes.sort((a, b) => a.t - b.t), length: end, chords: [] }
}
export function Example({ score, k, staves = 'treble', alter }: { score: Score; k: Key; staves?: 'treble' | 'bass' | 'both'; alter?: (xml: string) => string }) {
  const [on, setOn] = useState(false), t0 = useRef(0), pos = useRef(-1), id = useRef(0), xml = useMemo(() => { const x = toXml(score, { key: k, staves }); return alter ? alter(x) : x }, [score, k.tonic, k.mode, staves])
  const time = useCallback(() => pos.current, []), stop = () => { cancelAnimationFrame(id.current); hush(); setOn(false); pos.current = -1; clearStage() }
  useEffect(() => stop, [xml])
  const play = () => {
    const c = audio(), b = 60 / score.bpm; t0.current = c.currentTime + 0.12; setOn(true)
    score.notes.forEach(n => playAt(n.m, t0.current + n.t * b, n.d * b * 0.98, 0.65))
    let was = ''
    const f = () => { id.current = requestAnimationFrame(f); const t = (c.currentTime - t0.current - (c.outputLatency || 0)) / b; pos.current = Math.max(0, t); const now = score.notes.filter(n => n.t <= t && n.t + n.d > t).map(n => n.m), k2 = now.join(); if (k2 !== was) { was = k2; showNotes(now) } if (t > score.length) stop() }
    f()
  }
  return <div className="example"><SheetMusic xml={xml} time={time} tools={false} title={false} follow={false} /><button className="btn sm" onClick={on ? stop : play}>{on ? <Pause size={15} /> : <Play size={15} />}{on ? 'Stop' : 'Play and follow'}</button></div>
}
