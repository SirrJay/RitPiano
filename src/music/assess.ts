// Marks a performance: right notes, timing, note lengths, each hand, and the bars that need work.
import type { RollNote } from './pieces'

export interface Hit { /** Seconds late (negative is early). */ dt: number; /** Beats the key was held. */ held?: number }
export interface Side { n: number; hit: number; pct: number }
export interface Report { score: number; pitch: number; hit: number; all: number; wrong: number; timing: { pct: number; mean: number; spread: number } | null; length: { pct: number; short: number; long: number } | null; L: Side; R: Side; bars: { bar: number; bad: number }[]; advice: string[] }
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length)
/** Full marks inside 30 ms, falling to none at 200 ms. */
const closeness = (ms: number) => Math.max(0, Math.min(1, 1 - (Math.abs(ms) - 30) / 170))

export function assess(notes: RollNote[], hits: Map<RollNote, Hit>, wrong: number[], o: { timed: boolean; bps: number; meter: number; pickup?: number }): Report {
  const side = (h: 'L' | 'R'): Side => { const n = notes.filter(x => x.hand === h), k = n.filter(x => hits.has(x)).length; return { n: n.length, hit: k, pct: n.length ? Math.round((100 * k) / n.length) : 0 } }
  const got = notes.filter(n => hits.has(n)), all = notes.length, pitch = all + wrong.length ? (100 * got.length) / (all + wrong.length) : 0
  const ms = got.map(n => hits.get(n)!.dt * 1000), timing = o.timed && ms.length ? { pct: Math.round(100 * mean(ms.map(closeness))), mean: Math.round(mean(ms)), spread: Math.round(Math.sqrt(mean(ms.map(x => (x - mean(ms)) ** 2)))) } : null
  const held = got.filter(n => hits.get(n)!.held !== undefined).map(n => hits.get(n)!.held! / n.d), length = o.timed && held.length ? { pct: Math.round(100 * mean(held.map(r => Math.max(0, 1 - Math.max(0, Math.abs(Math.log2(Math.max(0.05, r))) - 0.4) / 1.6)))), short: held.filter(r => r < 0.55).length, long: held.filter(r => r > 1.6).length } : null
  const score = Math.round(timing ? pitch * 0.6 + timing.pct * 0.28 * (pitch / 100) + (length?.pct ?? timing.pct) * 0.12 * (pitch / 100) : pitch)
  const bad = new Map<number, number>(), bar = (t: number) => Math.max(0, Math.floor((t - (o.pickup ?? 0)) / o.meter + 1e-6)) + 1, add = (t: number, k: number) => bad.set(bar(t), (bad.get(bar(t)) ?? 0) + k)
  notes.forEach(n => { const h = hits.get(n); if (!h) add(n.t, 1); else if (o.timed && Math.abs(h.dt) > 0.13) add(n.t, 0.5) }); wrong.forEach(t => add(t, 1))
  const bars = [...bad].map(([b, k]) => ({ bar: b, bad: k })).sort((a, b) => b.bad - a.bad || a.bar - b.bar).slice(0, 4), L = side('L'), R = side('R'), advice: string[] = []
  if (pitch < 85) advice.push('Slow down until you can reach the right keys without hurrying.')
  if (L.n > 3 && R.n > 3 && Math.abs(L.pct - R.pct) > 12) advice.push(`Your ${L.pct < R.pct ? 'left' : 'right'} hand is behind. Practise it alone for a few rounds.`)
  if (timing && Math.abs(timing.mean) > 35) advice.push(timing.mean < 0 ? `You play about ${-timing.mean} ms early. Listen for the click and wait for it.` : `You play about ${timing.mean} ms late. Prepare each hand position a beat ahead.`)
  else if (timing && timing.spread > 70) advice.push('Your timing moves around. Count aloud with the click.')
  if (length && length.short > held.length * 0.3) advice.push('Many notes are let go early. Hold each key for its full length, without relying on the pedal.')
  if (length && length.long > held.length * 0.3) advice.push('Some notes run into the next. Lift each finger as the next one plays.')
  if (!advice.length) advice.push(score > 93 ? 'Ready for a faster tempo, a harder left hand or a new key.' : 'Steady work. Repeat the marked bars, then play it through again.')
  return { score, pitch: Math.round(pitch), hit: got.length, all, wrong: wrong.length, timing, length, L, R, bars, advice }
}
