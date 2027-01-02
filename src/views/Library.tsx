// The practice library: built-in pieces and your own files, searchable, with favourites and playlists.
import { useEffect, useMemo, useState } from 'react'
import { Heart, Plus, Search, Trash2 } from '../ui/icons'
import { PIECES, genreOf } from '../music/pieces'
import { keyName } from '../music/theory'
import { allSongs, type Song } from '../services/songs'
import { addList, library, toggleFav } from '../library'
import { go, progress, settings } from '../state'
import { hue } from '../ui/kit'
import { importFiles, routeOf } from './Songs'

const LEVEL = ['', 'Beginner', 'Easy', 'Intermediate', 'Hard', 'Advanced']
export function Library() {
  const best = progress.use(s => s.best), lib = library.use(s => s), [q, setQ] = useState(''), [lv, setLv] = useState(0), [g, setG] = useState(''), [k, setK] = useState(''), [from, setFrom] = useState('all'), [files, setFiles] = useState<Song[]>([]), [name, setName] = useState('')
  useEffect(() => { void allSongs().then(l => setFiles(l.filter(s => /\.(midi?|musicxml|xml|mxl|pdf)$/i.test((s.blob as File)?.name ?? '')))).catch(() => {}) }, [])
  const genres = useMemo(() => [...new Set(PIECES.map(genreOf))].sort(), []), keys = useMemo(() => [...new Set(PIECES.map(p => keyName(p.key)))].sort(), []), list = lib.lists.find(l => l.id === from), all = [...PIECES.map(p => ({ id: p.id, title: p.title, sub: `${p.by} · ${p.teaches}`, level: p.level as number, genre: genreOf(p) as string, key: p.key as typeof p.key | null, to: 'piece/' + p.id })), ...files.map(f => ({ id: f.id, title: f.title, sub: /\.pdf$/i.test((f.blob as File).name) ? 'Your file, PDF pages' : 'Your file', level: 0, genre: 'Your files', key: null, to: routeOf((f.blob as File).name) + f.id }))]
  const shown = all.filter(p => (!q || `${p.title} ${p.sub} ${p.genre}`.toLowerCase().includes(q.toLowerCase())) && (!lv || (lv === 1 ? p.level === 1 : lv === 2 ? p.level === 2 : lv === 3 ? p.level === 3 : p.level >= 4)) && (!g || p.genre === g) && (!k || (p.key && keyName(p.key) === k)) && (from === 'all' || (from === 'fav' ? lib.favs.includes(p.id) : from === 'mine' ? p.genre === 'Your files' : list?.items.includes(p.id))))
  return <div style={{ display: 'grid', gap: 14 }}>
    <div className="row tight"><label className="field slim" style={{ flex: '2 1 220px' }}><Search size={16} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Title, composer or skill" aria-label="Search pieces" /></label>
      <select className="btn sm" aria-label="Difficulty" value={lv} onChange={e => setLv(+e.target.value)}><option value={0}>Any difficulty</option><option value={1}>Beginner</option><option value={2}>Easy</option><option value={3}>Intermediate</option><option value={4}>Advanced</option></select>
      <select className="btn sm" aria-label="Genre" value={g} onChange={e => setG(e.target.value)}><option value="">All genres</option>{genres.map(x => <option key={x}>{x}</option>)}</select>
      <select className="btn sm" aria-label="Original key" value={k} onChange={e => setK(e.target.value)}><option value="">Any original key</option>{keys.map(x => <option key={x}>{x}</option>)}</select>
      <label className="btn sm"><Plus size={15} />Import MIDI, MusicXML or PDF<input type="file" hidden multiple accept=".mid,.midi,.musicxml,.xml,.mxl,.pdf" onChange={e => { void importFiles(e.target.files!); e.target.value = '' }} /></label></div>
    <div className="row tight" role="group" aria-label="Collection">{([['all', 'Everything'], ['fav', `Favourites (${lib.favs.length})`], ['mine', `Your files (${files.length})`], ...lib.lists.map(l => [l.id, `${l.name} (${l.items.length})`])] as [string, string][]).map(([id, n]) => <button key={id} className={'btn sm ' + (from === id ? 'on' : '')} aria-pressed={from === id} onClick={() => setFrom(id)}>{n}</button>)}
      <form className="row tight" onSubmit={e => { e.preventDefault(); if (name.trim()) { addList(name.trim()); setName('') } }}><input className="txt" value={name} onChange={e => setName(e.target.value)} placeholder="New playlist" aria-label="New playlist" style={{ width: 130 }} /><button className="btn icon sm" aria-label="Create playlist"><Plus size={15} /></button></form>
      {list && <><button className="btn sm go" disabled={!list.items.length} onClick={() => { const f = all.find(p => list.items.includes(p.id)); if (f) go(f.to) }}>Play the first</button><button className="btn sm bare" onClick={() => { library.set(s => ({ lists: s.lists.filter(l => l.id !== list.id) })); setFrom('all') }}><Trash2 size={15} />Delete playlist</button></>}</div>
    <div className="list">{shown.map(p => <div key={p.id} className="item"><button className="heart" aria-label={`Favourite ${p.title}`} aria-pressed={lib.favs.includes(p.id)} onClick={() => toggleFav(p.id)}><Heart size={17} fill={lib.favs.includes(p.id) ? 'currentColor' : 'none'} /></button><button className="item" style={{ border: 0, padding: 0 }} onClick={() => go(p.to)}><span className="t"><b>{p.title}</b><span className="small mute">{p.sub}</span></span>{p.level > 0 && <span className="chip wide">{LEVEL[p.level]}</span>}{p.key && <span className="chip wide" {...hue(p.key.tonic)}>{keyName(p.key)}</span>}{best['piece:' + p.id] !== undefined && <span className="chip num" data-h="">{best['piece:' + p.id]}%</span>}</button></div>)}
      {!shown.length && <p className="empty">{from === 'fav' ? 'Tap a heart to keep a piece here.' : list ? 'This playlist is empty. Open a piece and use the playlist button to add it.' : 'Nothing matches those filters.'}</p>}</div>
    <p className="small mute">Every piece can be played in all twelve keys. Most open in {keyName(settings.get().key)}, your current key. Looking for a song with chords? Search in <a href="#/songs">Songs</a>.</p></div>
}
