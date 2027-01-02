// Favourites, playlists, bookmarks and practice history, kept on this device.
import { createStore, today } from './state'
import { keepIn, remember } from './services/store'

export interface Playlist { id: string; name: string; items: string[] }
export interface Result { at: number; score: number; pitch: number; timing?: number; speed: number; hand: 'B' | 'L' | 'R' }
export interface Library { favs: string[]; lists: Playlist[]; marks: string[]; spots: Record<string, number>; runs: Record<string, Result[]>; course: string; beats: { id: string; name: string; meter: number; hits: number[] }[]; progs: { id: string; name: string; text: string }[]; days: Record<string, string[]> }
export const library = createStore<Library>(remember('rit.library', { favs: [], lists: [], marks: [], spots: {}, runs: {}, course: '', beats: [], progs: [], days: {} }))
library.sub(() => keepIn('rit.library', library.get()))
const flip = (a: string[], x: string) => (a.includes(x) ? a.filter(y => y !== x) : [...a, x])
export const toggleFav = (id: string) => library.set(s => ({ favs: flip(s.favs, id) }))
export const toggleMark = (id: string) => library.set(s => ({ marks: flip(s.marks, id) }))
export const addList = (name: string, first?: string) => library.set(s => ({ lists: [...s.lists, { id: crypto.randomUUID().slice(0, 8), name, items: first ? [first] : [] }] }))
export const inList = (list: string, id: string) => library.set(s => ({ lists: s.lists.map(l => (l.id === list ? { ...l, items: flip(l.items, id) } : l)) }))
export const keepRun = (id: string, r: Result) => library.set(s => ({ runs: { ...s.runs, [id]: [...(s.runs[id] ?? []), r].slice(-40) } }))
/** Tick off one of today's exercises. */
export const tick = (x: string) => library.set(s => { const d = today(), l = s.days[d] ?? []; return { days: { [d]: l.includes(x) ? l : [...l, x] } } })
