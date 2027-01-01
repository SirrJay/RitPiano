import { expect, it } from 'vitest'
import { analyse } from '../src/analysis/dsp'
import { STYLES, progressionChords } from '../src/music/styles'
import { keyName, signature, simplify, type Chord, type Key } from '../src/music/theory'
import { render, type Opts } from './synth'

/** Share of time where the detected chord matches: same root + major/minor family, and exact type. */
function accuracy(a: ReturnType<typeof analyse>, truth: { t0: number; t1: number; c: Chord }[]) {
  let tot = 0, triad = 0, exact = 0
  for (let t = 0.05; t < truth[truth.length - 1].t1; t += 0.05) {
    const want = truth.find(s => t >= s.t0 && t < s.t1)?.c, got = a.chords.find(s => t >= s.t0 && t < s.t1)
    if (!want) continue
    tot++
    if (!got || got.root < 0 || got.root !== want.root) continue
    if (simplify(got).type === simplify(want).type || want.type.startsWith('sus')) triad++
    if (got.type === want.type) exact++
  }
  return { triad: triad / tot, exact: exact / tot }
}
const run = (style: string, i: number, key: Key, o: Partial<Opts>) => {
  const s = STYLES.find(x => x.id === style)!, pr = s.progressions[i]
  const { x, truth } = render(progressionChords(pr, key), { bpm: s.bpm, beatsPer: pr.beats ?? 4, drums: true, melody: true, scale: [0, 2, 4, 5, 7, 9, 11].map(v => v + key.tonic + (key.mode === 'minor' ? 3 : 0)), ...o })
  const t = performance.now(), a = analyse(x), r = accuracy(a, truth)
  console.log(`${style}/${i} ${keyName(key)} → ${keyName(a.key)} (${a.keyConf.toFixed(2)}) bpm ${s.bpm}→${a.bpm} bar ${a.beatsPerBar} triad ${(r.triad * 100).toFixed(0)}% exact ${(r.exact * 100).toFixed(0)}% ${(performance.now() - t).toFixed(0)}ms`)
  return { a, r }
}
export type Case = [string, number, Key, Partial<Opts>?]
/** The same four chords can loop in a major key or its relative minor; either answer is right. */
const AMBIGUOUS = ['pop1', 'rock1', 'house0']
export const suite = (cases: Case[]) => it.each(cases)('%s #%i %o', { timeout: 30000 }, (style, i, key, o = {}) => {
  const { a, r } = run(style, i, key, o)
  expect(r.triad).toBeGreaterThan(0.85)
  expect(signature(a.key)).toBe(signature(key))
  if (!AMBIGUOUS.includes(style + i)) expect(keyName(a.key)).toBe(keyName(key))
})
