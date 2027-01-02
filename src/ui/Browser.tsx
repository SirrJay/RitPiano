// The sound browser and effect rack shared by the piano, the drum kit and the beat maker.
import { useMemo, useState } from 'react'
import { Heart, Plus, Power, Search, Trash2 } from './icons'
import { CHAINS, PLUGIN, PLUGINS, defaults, makeFx } from '../studio/fx'
import type { Fx } from '../studio/model'
import { GENRES, GROUPS, SOUNDS, TONES, isKit, soundOf } from '../studio/sounds'
import { Knob, fav } from '../studio/ui/Panels'

export function SoundBrowser({ value, onPick, drum = false, height = 340 }: { value: string; onPick: (id: string) => void; drum?: boolean; height?: number }) {
  const favs = fav.use(s => s.ids), [q, setQ] = useState(''), [group, setGroup] = useState(''), [genre, setGenre] = useState(''), [max, setMax] = useState(50), cur = soundOf(value)
  const found = useMemo(() => { const w = q.toLowerCase().split(/\s+/).filter(Boolean); return SOUNDS.filter(s => isKit(s) === drum && (group === '♥' ? favs.includes(s.id) : !group || s.group === group) && (!genre || s.genres.includes(genre)) && w.every(x => `${s.name} ${s.group} ${s.genres.join(' ')} ${s.engine} ${s.variations.map(v => v.name).join(' ')}`.toLowerCase().includes(x))) }, [q, group, genre, favs, drum, SOUNDS.length])
  return <div className="sbrowse">
    <div className="row tight"><label className="field slim"><Search size={16} /><input value={q} onChange={e => { setQ(e.target.value); setMax(50) }} placeholder={drum ? 'Search drum kits' : `Search ${TONES.toLocaleString()} tones`} aria-label="Search sounds" /></label>
      {!drum && <select className="btn sm" aria-label="Instrument family" value={group} onChange={e => setGroup(e.target.value)}><option value="">All families</option><option value="♥">Favourites</option>{GROUPS.filter(g => g !== 'Drum kits').map(g => <option key={g}>{g}</option>)}</select>}
      <select className="btn sm" aria-label="Genre" value={genre} onChange={e => setGenre(e.target.value)}><option value="">All genres</option>{GENRES.map(g => <option key={g}>{g}</option>)}</select></div>
    <div className="slist" style={{ height }} onScroll={e => { const b = e.currentTarget; if (b.scrollTop + b.clientHeight > b.scrollHeight - 200 && max < found.length) setMax(max + 50) }}>
      {found.slice(0, max).map(s => <div key={s.id} className={'sitem' + (s.id === cur?.id ? ' on' : '')}><button onClick={() => onPick(s.variations[0].id)}><b>{s.name}</b><span>{s.group}, {s.engine.toLowerCase()}{s.genres.length ? `. ${s.genres.slice(0, 3).join(', ')}` : ''}</span></button>
        <button className="heart" aria-label={`Favourite ${s.name}`} aria-pressed={favs.includes(s.id)} onClick={() => fav.set({ ids: favs.includes(s.id) ? favs.filter(x => x !== s.id) : [...favs, s.id] })}><Heart size={16} fill={favs.includes(s.id) ? 'currentColor' : 'none'} /></button></div>)}
      {!found.length && <p className="empty">{group === '♥' ? 'Tap a heart to keep a sound here.' : group === 'Your SoundFonts' ? 'Add an .sf2 file to see its instruments here.' : 'Nothing matches. Try fewer words.'}</p>}</div>
    {cur && cur.variations.length > 1 && <div className="chips" role="group" aria-label={`Characters of ${cur.name}`}>{cur.variations.map(v => <button key={v.id} className={'btn sm ' + (v.id === value ? 'on' : '')} aria-pressed={v.id === value} onClick={() => onPick(v.id)}>{v.name}</button>)}</div>}
  </div>
}

export function FxRack({ list, set }: { list: Fx[]; set: (f: Fx[]) => void }) {
  const [add, setAdd] = useState(false), upd = (id: string, p: Record<string, number>) => set(list.map(f => (f.id === id ? { ...f, p: { ...f.p, ...p } } : f)))
  return <div className="fxrack"><div className="row tight"><button className={'btn sm ' + (add ? 'on' : '')} aria-expanded={add} onClick={() => setAdd(!add)}><Plus size={16} />Add effect</button>
    <select className="btn sm" aria-label="Ready-made effect chains" value="" onChange={e => set(CHAINS[+e.target.value][1].map(([a, b]) => makeFx(a, b)))}><option value="" disabled>Ready-made chains</option>{CHAINS.map(([n], i) => <option key={n} value={i}>{n}</option>)}</select></div>
    {add && <div className="plug">{[...new Set(PLUGINS.map(x => x.group))].map(g => <div key={g}><h3>{g}</h3>{PLUGINS.filter(x => x.group === g && x.type !== 'tune').map(x => <button key={x.type} onClick={() => { set([...list, makeFx(x.type)]); setAdd(false) }}><b>{x.name}</b><span>{x.about}</span></button>)}</div>)}</div>}
    {list.length > 0 && <div className="rack">{list.map(f => { const P = PLUGIN[f.type]; return P && <section key={f.id} className={'unit-fx' + (f.on ? '' : ' off')} aria-label={P.name}>
      <header><button className={'btn icon sm ' + (f.on ? 'on' : 'bare')} aria-label={`${P.name} on`} aria-pressed={f.on} onClick={() => set(list.map(x => (x.id === f.id ? { ...x, on: !x.on } : x)))}><Power size={15} /></button><h3>{P.name}</h3><button className="btn icon sm bare push" aria-label={`Remove ${P.name}`} onClick={() => set(list.filter(x => x.id !== f.id))}><Trash2 size={15} /></button></header>
      <select className="btn sm" aria-label={`${P.name} preset`} value={P.presets.findIndex(([, o]) => Object.entries({ ...defaults(f.type), ...o }).every(([k, v]) => Math.abs(v - f.p[k]) < 1e-6))} onChange={e => upd(f.id, { ...defaults(f.type), ...(P.presets[+e.target.value]?.[1] ?? {}) })}><option value={-1}>Your own setting</option>{P.presets.map(([n], i) => <option key={n} value={i}>{n}</option>)}</select>
      <div className="knobs">{P.params.map(a => <Knob key={a.k} a={a} v={f.p[a.k] ?? a.def} on={v => upd(f.id, { [a.k]: v })} />)}</div></section> })}</div>}
  </div>
}
