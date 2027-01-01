// Song library (IndexedDB), online search, decoding and analysis.
import type { Analysis } from '../analysis/dsp'
import { audio } from '../audio/engine'
import { settings } from '../state'
import type { Key } from '../music/theory'

export type SourceId = 'audius' | 'archive' | 'preview' | 'youtube' | 'file'
export const SOURCE_NAME: Record<SourceId, string> = { audius: 'Audius', archive: 'Internet Archive', preview: 'Apple Music preview', youtube: 'YouTube', file: 'Your file' }
export interface Song {
  id: string; source: SourceId; title: string; artist: string; art?: string; url?: string; link?: string; duration?: number
  blob?: Blob; isVideo?: boolean; analysis?: Analysis; playKey?: Key; added: number
}

// ── Storage ──
let dbp: Promise<IDBDatabase> | null = null
const db = () => (dbp ??= new Promise((ok, no) => {
  const r = indexedDB.open('ritpiano', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('songs', { keyPath: 'id' })
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error)
}))
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db()
  return new Promise((ok, no) => { const r = f(d.transaction('songs', mode).objectStore('songs')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
}
export const allSongs = async () => (await tx<Song[]>('readonly', s => s.getAll())).sort((a, b) => b.added - a.added)
export const getSong = (id: string) => tx<Song | undefined>('readonly', s => s.get(id))
export const putSong = (s: Song) => tx('readwrite', st => st.put(s))
export const deleteSong = (id: string) => tx('readwrite', st => st.delete(id))
/** Songs opened from search live here until they have chords worth saving. */
export const pending = new Map<string, Song>()

// ── Search ──
const j = async (u: string) => { const r = await fetch(u); if (!r.ok) throw new Error(String(r.status)); return r.json() }
const q = encodeURIComponent
/* eslint-disable @typescript-eslint/no-explicit-any */
const SEARCH: Record<'audius' | 'archive' | 'preview' | 'youtube', (t: string) => Promise<Song[]>> = {
  audius: async t => (await j(`https://api.audius.co/v1/tracks/search?query=${q(t)}&app_name=RitPiano`)).data
    .filter((d: any) => d.is_streamable !== false && !d.is_stream_gated).slice(0, 12)
    .map((d: any): Song => ({ id: 'audius-' + d.id, source: 'audius', title: d.title, artist: d.user?.name ?? '', art: d.artwork?.['150x150'], duration: d.duration, url: `https://api.audius.co/v1/tracks/${d.id}/stream?app_name=RitPiano`, link: d.permalink ? 'https://audius.co' + d.permalink : undefined, added: Date.now() })),
  preview: async t => (await j(`https://itunes.apple.com/search?term=${q(t)}&entity=song&limit=12`)).results.filter((d: any) => d.previewUrl)
    .map((d: any): Song => ({ id: 'preview-' + d.trackId, source: 'preview', title: d.trackName, artist: d.artistName, art: d.artworkUrl100, duration: 30, url: d.previewUrl, link: d.trackViewUrl, added: Date.now() })),
  archive: async t => (await j(`https://archive.org/advancedsearch.php?q=${q(`title:(${t.replace(/[^\p{L}\p{N} ]/gu, ' ')}) AND mediatype:audio AND format:MP3`)}&fl[]=identifier&fl[]=title&fl[]=creator&sort[]=downloads+desc&rows=10&output=json`)).response.docs
    .map((d: any): Song => ({ id: 'archive-' + d.identifier, source: 'archive', title: String(d.title), artist: [d.creator].flat()[0] ?? 'Internet Archive', art: `https://archive.org/services/img/${d.identifier}`, link: `https://archive.org/details/${d.identifier}`, added: Date.now() })),
  youtube: async t => {
    const k = settings.get().ytKey
    if (!k) return []
    const d = new DOMParser()
    return (await j(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=12&q=${q(t)}&key=${q(k)}`)).items
      .map((v: any): Song => ytSong(v.id.videoId, d.parseFromString(v.snippet.title, 'text/html').body.textContent ?? '', v.snippet.channelTitle))
  },
}
export const searchSource = (s: keyof typeof SEARCH, t: string) => SEARCH[s](t)
export const ytSong = (id: string, title = 'YouTube video', artist = ''): Song =>
  ({ id: 'yt-' + id, source: 'youtube', title, artist, art: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, link: `https://www.youtube.com/watch?v=${id}`, added: Date.now() })
export const ytId = (u: string) => /(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([\w-]{11})/.exec(u)?.[1] ?? null

// ── Loading and analysis ──
async function resolveArchive(s: Song) {
  const id = s.id.slice(8), m = await j(`https://archive.org/metadata/${id}`)
  const f = m.files.find((x: any) => /\.mp3$/i.test(x.name) && !/sample/i.test(x.name))
  if (!f) throw new Error('This recording has no playable file.')
  return `https://archive.org/download/${id}/${f.name.split('/').map(q).join('/')}`
}
export async function loadAudio(s: Song, step: (m: string) => void): Promise<AudioBuffer> {
  let data: ArrayBuffer
  if (s.blob) data = await s.blob.arrayBuffer()
  else {
    step('Downloading')
    if (s.source === 'archive') s.url ??= await resolveArchive(s)
    let r: Response
    try { r = await fetch(s.url!) } catch { throw new Error('The song could not be downloaded. Check your connection.') }
    if (!r.ok) throw new Error(`${SOURCE_NAME[s.source]} did not return the song (error ${r.status}).`)
    data = await r.arrayBuffer()
    if (!data.byteLength) throw new Error('A download manager on this computer (such as IDM) grabbed the song before it could open. Turn off its browser capture for this site, or use the RitPiano desktop app.')
  }
  step('Opening the audio')
  try { return await audio().decodeAudioData(data) } catch { throw new Error('This file’s audio format isn’t supported. MP3, M4A, WAV, OGG, MP4 and WEBM all work.') }
}
export const MAX_MIN = 20
export function analyseAudio(x: Float32Array, sr: number, step: (m: string, p: number) => void): Promise<Analysis> {
  return new Promise((ok, no) => {
    const w = new Worker(new URL('../analysis/worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = ({ data }) => {
      if (data.stage) step(data.stage, data.p)
      if (data.result) { ok(data.result); w.terminate() }
      if (data.error) { no(new Error(data.error)); w.terminate() }
    }
    w.onerror = () => { no(new Error('The analysis stopped unexpectedly.')); w.terminate() }
    w.postMessage({ x, sr }, [x.buffer as ArrayBuffer])
  })
}
export function mono(b: AudioBuffer) {
  const n = Math.min(b.length, MAX_MIN * 60 * b.sampleRate), x = new Float32Array(n), c = b.numberOfChannels
  for (let k = 0; k < c; k++) { const d = b.getChannelData(k); for (let i = 0; i < n; i++) x[i] += d[i] / c }
  return x
}
export const fromFile = (f: File): Song => ({
  id: 'file-' + crypto.randomUUID(), source: 'file', title: f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' '), artist: '', blob: f,
  isVideo: f.type.startsWith('video') || /\.(mp4|webm|mov|m4v|mkv)$/i.test(f.name), added: Date.now(),
})
