import { Suspense, lazy, useEffect, useState } from 'react'
import { Compass, AudioLines, Cable, Disc, Drum, Ellipsis, GraduationCap, Home as HomeIcon, KeyboardMusic, Mic, Music, Settings as Cog, SlidersHorizontal, Target, Timer } from './ui/icons'
import { route, settings } from './state'
import { input, connectMidi } from './audio/input'
import { metro, toggleMetro } from './audio/engine'
import { KeyPicker, Slide, Toast } from './ui/kit'
import { Piano } from './ui/Piano'
import { Home } from './views/Home'
import { Songs, importFiles } from './views/Songs'
import { Player } from './views/Player'
import { KeyFinder } from './views/KeyFinder'
import { SettingsView } from './views/Settings'
import { pcHue } from './music/theory'

const view = <P,>(f: () => Promise<Record<string, unknown>>, n: string) => lazy(() => f().then(m => ({ default: m[n] as React.ComponentType<P> })))
const Learn = view<{ sub?: string; arg?: string }>(() => import('./views/Learn'), 'Learn'), LessonView = view<{ id: string }>(() => import('./views/Learn'), 'LessonView'), Practice = view<{ sub?: string; arg?: string }>(() => import('./views/Practice'), 'Practice'), PiecePlayer = view<{ id: string }>(() => import('./views/Piece'), 'PiecePlayer'), Studio = view<{ id?: string; piano: boolean; onPiano: () => void }>(() => import('./views/Studio'), 'Studio')
const Drums = view<{ sub?: string }>(() => import('./views/Drums'), 'Drums'), Sounds = view<object>(() => import('./views/Sounds'), 'Sounds'), Record = view<object>(() => import('./views/Record'), 'Record'), Connect = view<object>(() => import('./views/Connect'), 'Connect'), Pdf = view<{ id: string }>(() => import('./views/Pdf'), 'Pdf')

const NAV = [['home', 'Today', HomeIcon], ['songs', 'Songs', Music], ['learn', 'Learn', GraduationCap], ['practice', 'Practice', Target], ['drums', 'Drums', Drum], ['sounds', 'Sounds', SlidersHorizontal], ['record', 'Record', Disc], ['studio', 'Studio', AudioLines], ['key', 'Key finder', Compass]] as const
const MORE = ['drums', 'sounds', 'record', 'studio', 'key']
const OWNER: { [k: string]: string } = { song: 'songs', lesson: 'learn', piece: 'practice', sheet: 'practice' }

export function App() {
  const path = route.use(s => s.path), [page, a, b] = path.split('/').map(decodeURIComponent), { key, theme } = settings.use(s => s), m = metro.use(s => s), { midi, mic } = input.use(s => s)
  const quiet = ['studio', 'songs', 'settings', 'drums', 'sheet', 'record'].includes(page) || (page === 'learn' && a !== 'technique' && a !== 'theory') || (page === 'practice' && (!a || a === 'pieces' || a === 'rhythm')), [force, setForce] = useState<boolean | null>(null), [drag, setDrag] = useState(false), [more, setMore] = useState(false), piano = force ?? !quiet
  useEffect(() => setForce(null), [quiet]); useEffect(() => setMore(false), [path])
  useEffect(() => {
    const q = matchMedia('(prefers-color-scheme: light)'), f = () => { const l = theme === 'light' || (theme === 'auto' && q.matches); document.documentElement.dataset.theme = l ? 'light' : 'dark'; document.querySelector('meta[name=theme-color]')!.setAttribute('content', l ? '#f1f2f4' : '#15171c') }
    f(); q.addEventListener('change', f); return () => q.removeEventListener('change', f)
  }, [theme])
  useEffect(() => document.documentElement.style.setProperty('--h', String(pcHue(key.tonic))), [key.tonic])
  useEffect(() => { navigator.permissions?.query({ name: 'midi' as PermissionName }).then(p => { if (p.state === 'granted') void connectMidi(true) }).catch(() => {}) }, [])
  const V = page === 'songs' ? <Songs /> : page === 'song' ? <Player key={a} id={a} /> : page === 'learn' ? <Learn sub={a} arg={b} /> : page === 'lesson' ? <LessonView key={a} id={a} /> : page === 'practice' ? <Practice sub={a} arg={b} /> : page === 'piece' ? <PiecePlayer key={a} id={a} /> : page === 'studio' ? <Studio id={a} piano={piano} onPiano={() => setForce(!piano)} /> : page === 'key' ? <KeyFinder sub={a} /> : page === 'settings' ? <SettingsView /> : page === 'drums' ? <Drums sub={a} /> : page === 'sounds' ? <Sounds /> : page === 'record' ? <Record /> : page === 'connect' ? <Connect /> : page === 'sheet' ? <Pdf key={a} id={a} /> : <Home />
  return <div className={'app ' + (drag ? 'drop' : '')} onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDrag(true) } }} onDragLeave={e => e.currentTarget === e.target && setDrag(false)} onDrop={e => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files.length) void importFiles(e.dataTransfer.files) }}>
    <nav className="nav" aria-label="Main"><img className="mark" src="./icon.svg" alt="RitPiano" />{NAV.map(([id, n, I]) => <a key={id} href={'#/' + id} className={MORE.includes(id) ? 'wide' : ''} aria-current={(OWNER[page] ?? page) === id ? 'page' : undefined}><I size={21} />{n}</a>)}<button className="morebtn" aria-expanded={more} aria-current={MORE.includes(page) ? 'page' : undefined} onClick={() => setMore(!more)}><Ellipsis size={21} />More</button><span className="gap" /><a href="#/connect" className="wide" aria-current={page === 'connect' ? 'page' : undefined}><Cable size={21} />Connect</a><a href="#/settings" className="wide" aria-current={page === 'settings' ? 'page' : undefined}><Cog size={21} />Settings</a></nav>
    <div className="main">
      <header className="top" hidden={page === 'studio' && !!a}>{!OWNER[page] && <KeyPicker label="My key" value={key} onChange={k => settings.set({ key: k })} />}<span className="gap" />
        {m.on && <Slide label="" min={40} max={200} value={m.bpm} onChange={bpm => metro.set({ bpm })} show={v => v + ' BPM'} />}
        <button className={'btn icon ' + (m.on ? 'on' : 'bare')} aria-label="Metronome" title="Metronome" aria-pressed={m.on} onClick={toggleMetro}><Timer size={20} /></button>
        {(midi.length > 0 || mic) && <a href="#/connect" className="chip wide" data-h="" style={{ textDecoration: 'none' }}>{mic ? <><Mic size={14} />Listening</> : midi[0]}</a>}
        <button className={'btn icon ' + (piano ? 'on' : 'bare')} aria-label="Show piano" title="Show piano" aria-pressed={piano} onClick={() => setForce(!piano)}><KeyboardMusic size={20} /></button>
        <a className="btn bare icon" href="#/settings" aria-label="Settings"><Cog size={20} /></a></header>
      <main className="view" key={page + a}><Suspense fallback={<p className="page mute" role="status">Loading</p>}>{V}</Suspense></main>
    </div>
    {piano && <Piano bar={page !== 'piece'} />}<Toast />
    {more && <div className="pop" onClick={() => setMore(false)}><div className="sheet" role="dialog" aria-label="More" onClick={e => e.stopPropagation()}><div className="tiles moretiles">{[...NAV.filter(n => MORE.includes(n[0])), ['connect', 'Connect', Cable] as const, ['settings', 'Settings', Cog] as const].map(([id, n, I]) => <a key={id} className="tile" href={'#/' + id} onClick={() => setMore(false)}><I size={22} /><b>{n}</b></a>)}</div></div></div>}
  </div>
}
