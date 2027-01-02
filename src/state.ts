import { useSyncExternalStore } from 'react'
import type { Key } from './music/theory'

/** A tiny observable store. */
export function createStore<T extends object>(init: T) {
  let s = init
  const subs = new Set<() => void>()
  return {
    get: () => s,
    set(p: Partial<T> | ((s: T) => Partial<T>)) { s = { ...s, ...(typeof p === 'function' ? p(s) : p) }; subs.forEach(f => f()) },
    sub(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
    use<U>(sel: (s: T) => U): U { return useSyncExternalStore(this.sub, () => sel(s)) },
  }
}
const load = <T,>(k: string, d: T): T => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) ?? '{}') } } catch { return d } }
const persist = <T extends object>(k: string, st: { get(): T; sub(f: () => void): unknown }) =>
  st.sub(() => { try { localStorage.setItem(k, JSON.stringify(st.get())) } catch { /* storage full or blocked */ } })

export interface Settings {
  key: Key; theme: 'auto' | 'light' | 'dark'; labels: 'all' | 'c' | 'none' | 'octave'; ytKey: string; size: number; tall: number; colour: boolean
  piano: number; song: number; band: number; names: boolean; simple: boolean; numerals: boolean; welcomed: boolean
}
export const settings = createStore<Settings>(load('rit.settings', {
  key: { tonic: 0, mode: 'major' }, theme: 'auto', labels: 'c', ytKey: '', size: 0, tall: 1, colour: false, piano: 0.9, song: 0.8, band: 0.7, names: true, simple: false, numerals: false, welcomed: false,
}))
persist('rit.settings', settings)
export const useKey = () => settings.use(s => s.key)

export type Skill = 'scales' | 'chords' | 'songs' | 'ear' | 'reading' | 'rhythm' | 'lessons'
export interface Progress {
  done: Record<string, number>
  /** Practice count per key and skill, e.g. "5-major:scales". */
  reps: Record<string, number>
  days: Record<string, number>
  best: Record<string, number>
}
export const progress = createStore<Progress>(load('rit.progress', { done: {}, reps: {}, days: {}, best: {} }))
persist('rit.progress', progress)
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export function credit(skill: Skill, key?: Key, points = 1) {
  progress.set(p => {
    const d = today(), k = key && `${key.tonic}-${key.mode}:${skill}`
    return { days: { ...p.days, [d]: (p.days[d] ?? 0) + points }, reps: k ? { ...p.reps, [k]: (p.reps[k] ?? 0) + points } : p.reps }
  })
}
export const finishLesson = (id: string) => { progress.set(p => ({ done: { ...p.done, [id]: Date.now() } })); credit('lessons', undefined, 5) }
export const setBest = (id: string, v: number) => progress.set(p => (v > (p.best[id] ?? 0) ? { best: { ...p.best, [id]: v } } : {}))
export function streak(days: Record<string, number>) {
  let n = 0
  const d = new Date()
  if (!days[today(d)]) d.setDate(d.getDate() - 1)
  while (days[today(d)]) { n++; d.setDate(d.getDate() - 1) }
  return n
}

// ── Navigation (hash routes, so back buttons work everywhere) ──
const readRoute = () => location.hash.replace(/^#\/?/, '') || 'home'
export const route = createStore({ path: readRoute() })
addEventListener('hashchange', () => route.set({ path: readRoute() }))
export const go = (p: string) => { location.hash = '/' + p }

// ── Keyboard stage: what the piano at the bottom of the screen is showing ──
export interface Mark { hand?: 'L' | 'R'; finger?: number; tone: 'target' | 'hint' | 'good' | 'bad'; label?: string }
export const stage = createStore<{ marks: Map<number, Mark>; range: [number, number] | null; /** Spell black keys for this key instead of the global one. */ key: Key | null }>({ marks: new Map(), range: null, key: null })
export const showNotes = (notes: number[], tone: Mark['tone'] = 'target', fingers?: number[]) =>
  stage.set({ marks: new Map(notes.map((n, i) => [n, { tone, finger: fingers?.[i], hand: n < 60 ? 'L' : 'R' }])) })
export const clearStage = () => stage.set({ marks: new Map(), range: null })

// ── Short messages ──
export const toast = createStore<{ msg: string; id: number }>({ msg: '', id: 0 })
export const say = (msg: string) => toast.set(t => ({ msg, id: t.id + 1 }))
