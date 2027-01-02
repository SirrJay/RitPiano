import { useEffect, useRef, useState } from 'react'
import { playSeq } from '../audio/engine'
import { holding, input, onNote } from '../audio/input'
import { clearStage, showNotes, stage } from '../state'
import { mod12, pcName, type Spelling } from '../music/theory'

/** Walks the player through groups of notes: single notes advance on the right key, chords when all are held. Any octave counts. */
export function useTrainer(seq: number[][], opts: { fingers?: (number | undefined)[]; onDone?: (mistakes: number) => void; hide?: boolean; active?: boolean }) {
  const [i, setI] = useState(0), [miss, setMiss] = useState(0), [wrong, setWrong] = useState<number | null>(null), st = useRef({ i: 0, miss: 0 }), o = useRef(opts)
  o.current = opts
  const key = JSON.stringify(seq), active = opts.active ?? true
  const reset = () => { st.current = { i: 0, miss: 0 }; setI(0); setMiss(0); setWrong(null) }
  useEffect(reset, [key])
  useEffect(() => {
    if (!active) return
    if (i >= seq.length) { clearStage(); return }
    if (o.current.hide) clearStage(); else showNotes(seq[i], 'target', seq[i].length === 1 && o.current.fingers?.[i] ? [o.current.fingers[i]!] : undefined)
  }, [i, key, active])
  useEffect(() => {
    if (!active) return
    let lock = false
    const next = () => { const s = st.current; s.i++; setI(s.i); setWrong(null); if (s.i >= seq.length) o.current.onDone?.(s.miss) }
    const check = () => {
      const g = seq[st.current.i]
      if (!g || lock || g.length < 2) return
      if (holding(g, true)) { lock = true; setTimeout(() => { lock = false; next() }, 160) }
    }
    const a = onNote(m => {
      const g = seq[st.current.i]
      if (!g) return
      const ok = g.some(n => mod12(n) === mod12(m))
      if (!ok) { st.current.miss++; setMiss(st.current.miss); setWrong(m); stage.set(s => ({ marks: new Map(s.marks).set(m, { tone: 'bad' }) })); setTimeout(() => stage.set(s => { const k = new Map(s.marks); if (k.get(m)?.tone === 'bad') k.delete(m); return { marks: k } }), 350) }
      else if (g.length === 1) next()
    })
    const b = input.sub(check)
    return () => { a(); b() }
  }, [key, active])
  useEffect(() => clearStage, [])
  /** `speed` 1 is normal, 0.5 is half. */
  return { i, miss, wrong, done: i >= seq.length, reset, demo: (speed?: unknown) => playSeq(seq, (seq.some(g => g.length > 1) ? 0.95 : 0.36) / (typeof speed === 'number' ? speed : 1)) }
}
export const Dots = ({ seq, i, flats }: { seq: number[][]; i: number; flats: Spelling }) =>
  <div className="dots" aria-label={`Step ${Math.min(i + 1, seq.length)} of ${seq.length}`}>{seq.map((g, k) => <i key={k} className={k < i ? 'done' : k === i ? 'cur' : ''}>{g.length > 1 ? k + 1 : pcName(g[0], flats)}</i>)}</div>
