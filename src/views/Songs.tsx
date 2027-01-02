import { useEffect, useRef, useState } from 'react'
import { FileMusic, Music, Search, Trash2, Upload, Youtube } from '../ui/icons'
import { go, say } from '../state'
import { SOURCE_NAME, allSongs, deleteSong, fromFile, pending, putSong, searchSource, ytId, ytSong, type Song } from '../services/songs'
import { Seg, hue } from '../ui/kit'
import { keyName } from '../music/theory'
import { canCaptureComputer } from '../audio/input'
import { browseYouTube, canBrowse } from '../services/youtube'

type Src = 'audius' | 'preview' | 'archive' | 'youtube'
const ABOUT: Record<Src, string> = {
  audius: 'Full songs from independent artists. Chords appear seconds after you open one.',
  preview: '30-second clips of well-known songs. Good for a quick key and chord check.',
  archive: 'Live recordings, hymns, and historic music. Plays the first track of each item.',
  youtube: 'Any song or lesson. The video plays here, RitPiano listens once, then keeps the chords.',
}
const IDEAS = ['Way Maker piano', 'Ghana gospel highlife', 'Amazing Grace hymn', 'Nigerian praise medley', 'Afrobeats instrumental']
const mmss = (s?: number) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '')
let memo: { q: string; src: Src; res: Song[] } = { q: '', src: 'youtube', res: [] }

export function openSong(s: Song) { pending.set(s.id, s); go('song/' + s.id) }
export async function importFiles(files: FileList | File[]) {
  const list = [...files]
  if (!list.length) return
  let last: Song | null = null
  for (const f of list) {
    const s = fromFile(f)
    try { await putSong(s) } catch { say('There isn’t enough storage to keep this file, so it’s open for this session only.') }
    last = s; pending.set(s.id, s)
  }
  if (last) go(routeOf(list[list.length - 1].name) + last.id)
}
/** Notes open in the practice player, pages in the sheet viewer, and sound in the song player. */
export const routeOf = (name: string) => (/\.(midi?|musicxml|xml|mxl)$/i.test(name) ? 'piece/' : /\.pdf$/i.test(name) ? 'sheet/' : 'song/')

export function Songs() {
  const [q, setQ] = useState(memo.q), [src, setSrc] = useState<Src>(memo.src), [res, setRes] = useState(memo.res), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [lib, setLib] = useState<Song[] | null>(null)
  const file = useRef<HTMLInputElement>(null), run = useRef(0)
  useEffect(() => { allSongs().then(setLib).catch(() => setLib([])) }, [])
  const search = async (text = q, from = src) => {
    const t = text.trim(), id = ytId(t)
    if (id) return openSong(ytSong(id))
    if (!t) return
    const n = ++run.current
    setBusy(true); setErr(''); setRes([])
    try { const r = await searchSource(from, t); if (n === run.current) { setRes(r); memo = { q: t, src: from, res: r }; if (!r.length) setErr(`Nothing on ${SOURCE_NAME[from]} for “${t}”. Try fewer words or another source.`) } }
    catch (e) { if (n === run.current) setErr(from === 'youtube' ? (e as Error).message : `${SOURCE_NAME[from]} can’t be reached right now. Check your connection or try another source.`) }
    if (n === run.current) setBusy(false)
  }
  const browse = async () => {
    const id = await browseYouTube(ytId(q) ? '' : q.trim()).catch(() => null)
    if (id) openSong(ytSong(id)); else if (!canBrowse()) say('Copy the video’s link on YouTube and paste it in the search box.')
  }
  const row = (s: Song, saved = false) => <div key={s.id} className="item">
    <button className="item" style={{ border: 0, padding: 0 }} onClick={() => { const r = routeOf((s.blob as File)?.name ?? ''); if (r === 'song/') openSong(s); else go(r + s.id) }}>
      {s.art ? <img className="art" src={s.art} alt="" loading="lazy" onError={e => (e.currentTarget.style.visibility = 'hidden')} /> : <span className="art">{s.isVideo ? <FileMusic size={20} /> : <Music size={20} />}</span>}
      <span className="t"><b>{s.title}</b><span className="small mute">{[s.artist, saved && SOURCE_NAME[s.source]].filter(Boolean).join(' · ')}</span></span>
      {s.analysis ? <span className="chip" {...hue(s.analysis.key.tonic)}>{keyName(s.analysis.key)}</span> : null}
      {s.analysis && <span className="chip num wide">{Math.round(s.analysis.bpm)} BPM</span>}
      <span className="small mute num">{mmss(s.analysis?.duration ?? s.duration)}</span>
    </button>
    {saved && <button className="btn bare icon sm" aria-label={`Remove ${s.title}`} onClick={async () => { await deleteSong(s.id); setLib(l => l!.filter(x => x.id !== s.id)) }}><Trash2 size={17} /></button>}
  </div>
  return <div className="page">
    <div className="head"><div><h1>Play along with any song</h1><p className="mute">Search online or open your own audio, video, MIDI, MusicXML or PDF file. You’ll see the chords in time with the music, in the key you choose.</p></div></div>
    <div className="panel">
      <form className="row" onSubmit={e => { e.preventDefault(); void search() }}>
        <label className="field" style={{ flex: '1 1 260px' }}><Search size={19} /><span className="sr">Search songs</span><input value={q} onChange={e => setQ(e.target.value)} placeholder="Song, artist, or a YouTube link" enterKeyHint="search" /></label>
        <button className="btn go" style={{ minHeight: 46 }}>Search</button>
        <button type="button" className="btn" style={{ minHeight: 46 }} onClick={() => file.current!.click()}><Upload size={18} />Open a file</button>
        <input ref={file} type="file" multiple hidden accept="audio/*,video/*,.mid,.midi,.musicxml,.xml,.mxl,.pdf,.mp3,.m4a,.wav,.ogg,.flac,.mp4,.webm,.mov" onChange={e => { void importFiles(e.target.files!); e.target.value = '' }} />
      </form>
      <div className="row"><Seg label="Where to search" value={src} onChange={v => { setSrc(v); setRes([]); setErr(''); if (q.trim() && !ytId(q)) void search(q, v) }} options={[['youtube', 'YouTube'], ['audius', 'Full songs'], ['preview', 'Famous songs'], ['archive', 'Archive']]} /><span className="small mute">{ABOUT[src]}</span></div>
      {src === 'youtube' && <div className="row tight"><button className="btn sm" onClick={browse}><Youtube size={16} />Browse YouTube</button>{!res.length && !busy && IDEAS.map(t => <button key={t} className="btn sm bare" onClick={() => { setQ(t); void search(t) }}>{t}</button>)}</div>}
      {busy && <p className="mute" role="status">Searching {SOURCE_NAME[src]}…</p>}
      {err && <p role="alert">{err}</p>}
      {!!res.length && <div className="list">{res.map(s => row(s))}</div>}
      {src === 'youtube' && <p className="small mute">Searches go to a public YouTube search service (Piped or Invidious), not to an account of yours. Add your own YouTube key in <a href="#/settings">Settings</a> to search YouTube directly.{!canCaptureComputer() && ' On phones, RitPiano hears the video through the microphone, so play it out loud without headphones.'}</p>}
    </div>
    <section style={{ display: 'grid', gap: 8 }}><h2>Your songs</h2>
      {lib?.length ? <div className="list">{lib.map(s => row(s, true))}</div> : lib && <div className="empty"><p>Songs you open are kept here with their chords, and work offline if they came from your own files. You can also drop a file anywhere in this window.</p><p className="small">Pasting a YouTube link in the search box works too.</p></div>}
    </section>
  </div>
}
