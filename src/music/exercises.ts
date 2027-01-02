// Technique exercises: notes with fingers, for either hand, in any key.
import { SCALE_BY_ID, scaleFingering, type Key } from './theory'
import type { RollNote, Score } from './pieces'

export interface Note { m: number[]; f: number[]; d: number }
export type HandId = 'L' | 'R'
export interface Exercise { id: string; group: string; name: string; why: string; bpm: number; make(k: Key, h: HandId): Note[] | null }
const base = (k: Key, h: HandId) => (h === 'R' ? 60 : 48) + (k.tonic > 6 ? k.tonic - 12 : k.tonic)
const deg = (k: Key, h: HandId, i: number, scale: string = k.mode) => { const s = SCALE_BY_ID[scale].intervals, n = s.length; return base(k, h) + s[((i % n) + n) % n] + 12 * Math.floor(i / n) }
const line = (k: Key, h: HandId, steps: number[], f: number[], d = 0.5): Note[] => steps.map((s, i) => ({ m: [deg(k, h, s)], f: [h === 'R' ? f[i] : 6 - f[i]], d: Array.isArray(d) ? d[i] : d }))
const updown = <T,>(a: T[]) => [...a, ...a.slice(0, -1).reverse()]
/** A five-finger shape moved up the scale and back. */
const walk = (k: Key, h: HandId, shape: number[], f: number[], n = 7, d = 0.25) => Array.from({ length: n }, (_, i) => line(k, h, shape.map(s => s + i), f, d)).flat()
export function scaleRun(k: Key, h: HandId, id: string = k.mode, oct = 1): Note[] | null {
  const f = scaleFingering(k.tonic, id, h), s = SCALE_BY_ID[id].intervals, n = s.length
  if (!f) return null
  const join = h === 'R' ? (f[0] === f[7] ? f[0] : 1) : f[7]
  return updown(Array.from({ length: n * oct + 1 }, (_, i) => ({ m: [deg(k, h, i, id)], f: [i === n * oct ? f[7] : i && i % n === 0 ? join : f[i % n]], d: 0.5 })))
}
const triad = (k: Key, h: HandId, inv: number): Note => { const t = [0, 2, 4].map(x => x + 0), s = inv === 0 ? t : inv === 1 ? [2, 4, 7] : [4, 7, 9], f = h === 'R' ? (inv === 1 ? [1, 2, 5] : [1, 3, 5]) : inv === 2 ? [5, 2, 1] : [5, 3, 1]; return { m: s.map(x => deg(k, h, x)), f, d: 2 } }
export const EXERCISES: Exercise[] = [
  { id: 'five', group: 'Placement', name: 'Five-finger position', why: 'One finger for each key. Nothing moves except the finger that plays.', bpm: 72, make: (k, h) => line(k, h, [0, 1, 2, 3, 4, 3, 2, 1, 0], [1, 2, 3, 4, 5, 4, 3, 2, 1], 1) },
  { id: 'skips', group: 'Placement', name: 'Skipping fingers', why: 'Find keys without looking, by the distance between fingers.', bpm: 72, make: (k, h) => line(k, h, [0, 2, 4, 2, 1, 3, 1, 2, 0], [1, 3, 5, 3, 2, 4, 2, 3, 1], 1) },
  { id: 'scale1', group: 'Scales', name: 'Scale, one octave', why: 'The thumb passes under while the hand glides. Keep the wrist level.', bpm: 76, make: (k, h) => scaleRun(k, h) },
  { id: 'scale2', group: 'Scales', name: 'Scale, two octaves', why: 'The same fingering, joined without a bump.', bpm: 84, make: (k, h) => scaleRun(k, h, k.mode, 2) },
  { id: 'chromatic', group: 'Scales', name: 'Chromatic scale', why: 'Third finger on every black key, thumb on the whites.', bpm: 80, make: (_k, h) => { const b = h === 'R' ? 60 : 48, R = [1, 3, 1, 3, 1, 2, 3, 1, 3, 1, 3, 1, 2], L = [1, 3, 1, 3, 2, 1, 3, 1, 3, 1, 3, 2, 1]; return updown((h === 'R' ? R : L).map((f, i) => ({ m: [b + i], f: [f], d: 0.5 }))) } },
  { id: 'arp', group: 'Arpeggios', name: 'Arpeggio, one octave', why: 'Open the hand and let the wrist lead sideways.', bpm: 76, make: (k, h) => updown([0, 2, 4, 7].map((s, i) => ({ m: [deg(k, h, s)], f: [(h === 'R' ? [1, 2, 3, 5] : [5, 4, 2, 1])[i]], d: 0.5 }))) },
  { id: 'arp2', group: 'Arpeggios', name: 'Arpeggio, two octaves', why: 'Pass the thumb without twisting. Practise the crossing by itself.', bpm: 76, make: (k, h) => updown([0, 2, 4, 7, 9, 11, 14].map((s, i) => ({ m: [deg(k, h, s)], f: [(h === 'R' ? [1, 2, 3, 1, 2, 3, 5] : [5, 4, 2, 1, 4, 2, 1])[i]], d: 0.5 }))) },
  { id: 'inv', group: 'Chord fingering', name: 'Triads and inversions', why: 'The middle finger changes. The outer two keep the shape.', bpm: 66, make: (k, h) => updown([0, 1, 2].map(i => triad(k, h, i))) },
  { id: 'hanon', group: 'Independence and strength', name: 'Hanon, first exercise', why: 'Lift each finger and play evenly. Strength comes from relaxed repetition, so stop if anything aches.', bpm: 60, make: (k, h) => walk(k, h, [0, 2, 3, 4, 5, 4, 3, 2], [1, 2, 3, 4, 5, 4, 3, 2].map((f, i) => (i === 0 ? 1 : f))) },
  { id: 'pairs', group: 'Independence and strength', name: 'Weak fingers, 4 and 5', why: 'Short trills between each pair, ending on the two that need it most.', bpm: 60, make: (k, h) => [[0, 1], [1, 2], [2, 3], [3, 4]].flatMap(([a, b]) => line(k, h, [a, b, a, b, a, b, a, b], [a + 1, b + 1, a + 1, b + 1, a + 1, b + 1, a + 1, b + 1], 0.25)) },
  { id: 'patterns', group: 'Independence and strength', name: 'Crossed order', why: 'Fingers play in an order they aren’t used to.', bpm: 66, make: (k, h) => line(k, h, [0, 2, 1, 3, 2, 4, 3, 1, 4, 2, 3, 1, 2, 0, 1, 0], [1, 3, 2, 4, 3, 5, 4, 2, 5, 3, 4, 2, 3, 1, 2, 1], 0.5) },
  { id: 'thirds', group: 'Independence and strength', name: 'Double thirds', why: 'Two fingers land as one. Listen for a single sound.', bpm: 60, make: (k, h) => updown([0, 1, 2].map(i => ({ m: [deg(k, h, i), deg(k, h, i + 2)], f: h === 'R' ? [i + 1, i + 3] : [5 - i, 3 - i], d: 1 }))) },
]
/** Both hands as a piece. `plan` decides how they fit together. */
export function twoHands(k: Key, plan: 'parallel' | 'contrary' | 'two-one' | 'three-two'): Score {
  const notes: RollNote[] = [], add = (hand: HandId, t: number, d: number, m: number) => notes.push({ m, t, d, hand }), R = (i: number) => deg(k, 'R', i), L = (i: number) => deg(k, 'L', i)
  if (plan === 'parallel') updown([0, 1, 2, 3, 4, 5, 6, 7]).forEach((s, i) => { add('R', i, 1, R(s)); add('L', i, 1, L(s)) })
  if (plan === 'contrary') updown([0, 1, 2, 3, 4]).forEach((s, i) => { add('R', i, 1, R(s)); add('L', i, 1, L(7 - s)) })
  if (plan === 'two-one') for (let b = 0; b < 4; b++) { [0, 2, 4, 2].forEach((s, i) => add('L', b * 4 + i, 1, L(s + [0, 3, 4, 0][b] - (b === 1 || b === 2 ? 7 : 0)))); [0, 1, 2, 3, 4, 3, 2, 1].forEach((s, i) => add('R', b * 4 + i / 2, 0.5, R(s + [0, 3, 4, 0][b]))) }
  if (plan === 'three-two') for (let b = 0; b < 8; b++) { [0, 1, 2].forEach(i => add('R', b * 2 + (i * 2) / 3, 2 / 3, R([0, 2, 4][i] + (b % 2)))); [0, 1].forEach(i => add('L', b * 2 + i, 1, L([0, 4][i]))) }
  const length = Math.ceil(Math.max(...notes.map(n => n.t + n.d)) / 4) * 4
  return { title: { parallel: 'Scale, hands together', contrary: 'Contrary motion', 'two-one': 'Two notes against one', 'three-two': 'Three against two' }[plan], bpm: 66, meter: 4, notes: notes.sort((a, b) => a.t - b.t), length, chords: [] }
}
