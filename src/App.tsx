import { useEffect, useState } from 'react'
import { Compass, AudioLines, GraduationCap, Home as HomeIcon, KeyboardMusic, Mic, Music, Settings as Cog, Target, Timer } from './ui/icons'
import { route, settings } from './state'
import { input, connectMidi } from './audio/input'
import { metro, toggleMetro } from './audio/engine'
import { KeyPicker, Slide, Toast } from './ui/kit'
import { Piano } from './ui/Piano'
import { Home } from './views/Home'
import { Songs, importFiles } from './views/Songs'
import { Player } from './views/Player'
import { Learn, LessonView } from './views/Learn'
import { Practice } from './views/Practice'
import { PiecePlayer } from './views/Piece'
import { Studio } from './views/Studio'
import { KeyFinder } from './views/KeyFinder'
import { SettingsView } from './views/Settings'
import { pcHue } from './music/theory'

const NAV = [['home', 'Today', HomeIcon], ['songs', 'Songs', Music], ['learn', 'Learn', GraduationCap], ['practice', 'Practice', Target], ['studio', 'Studio', AudioLines], ['key', 'Key finder', Compass]] as const
const OWNER: Record<string, string> = { song: 'songs', lesson: 'learn', piece: 'practice' }

export function App() {
  const path = route.use(s => s.path), [page, a, b] = path.split('/').map(decodeURIComponent), { key, theme } = settings.use(s => s), m = metro.use(s => s), { midi, mic } = input.use(s => s)
  const quiet = page === 'studio' || page === 'songs' || page === 'settings' || page === 'learn' || (page === 'practice' && (!a || a === 'pieces')), [force, setForce] = useState<boolean | null>(null), [drag, setDrag] = useState(false), piano = force ?? !quiet
  useEffect(() => setForce(null), [quiet])
  useEffect(() => {
    const q = matchMedia('(prefers-color-scheme: light)'), f = () => { const l = theme === 'light' || (theme === 'auto' && q.matches); document.documentElement.dataset.theme = l ? 'light' : 'dark'; document.querySelector('meta[name=theme-color]')!.setAttribute('content', l ? '#f1f2f4' : '#15171c') }
    f(); q.addEventListener('change', f); return () => q.removeEventListener('change', f)
  }, [theme])
  useEffect(() => document.documentElement.style.setProperty('--h', String(pcHue(key.tonic))), [key.tonic])
  useEffect(() => { navigator.permissions?.query({ name: 'midi' as PermissionName }).then(p => { if (p.state === 'granted') void connectMidi(true) }).catch(() => {}) }, [])
  const V = page === 'songs' ? <Songs /> : page === 'song' ? <Player key={a} id={a} /> : page === 'learn' ? <Learn /> : page === 'lesson' ? <LessonView key={a} id={a} /> : page === 'practice' ? <Practice sub={a} arg={b} /> : page === 'piece' ? <PiecePlayer key={a} id={a} /> : page === 'studio' ? <Studio id={a} piano={piano} onPiano={() => setForce(!piano)} /> : page === 'key' ? <KeyFinder sub={a} /> : page === 'settings' ? <SettingsView /> : <Home />
  return <div className={'app ' + (drag ? 'drop' : '')} onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDrag(true) } }} onDragLeave={e => e.currentTarget === e.target && setDrag(false)} onDrop={e => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files.length) void importFiles(e.dataTransfer.files) }}>
    <nav className="nav" aria-label="Main"><img className="mark" src="./icon.svg" alt="RitPiano" />{NAV.map(([id, n, I]) => <a key={id} href={'#/' + id} aria-current={(OWNER[page] ?? page) === id ? 'page' : undefined}><I size={21} />{n}</a>)}<span className="gap" /><a href="#/settings" className="wide" aria-current={page === 'settings' ? 'page' : undefined}><Cog size={21} />Settings</a></nav>
    <div className="main">
      <header className="top" hidden={page === 'studio' && !!a}>{!OWNER[page] && <KeyPicker label="My key" value={key} onChange={k => settings.set({ key: k })} />}<span className="gap" />
        {m.on && <Slide label="" min={40} max={200} value={m.bpm} onChange={bpm => metro.set({ bpm })} show={v => v + ' BPM'} />}
        <button className={'btn icon ' + (m.on ? 'on' : 'bare')} aria-label="Metronome" title="Metronome" aria-pressed={m.on} onClick={toggleMetro}><Timer size={20} /></button>
        {(midi.length > 0 || mic) && <span className="chip wide" data-h="">{mic ? <><Mic size={14} />Listening</> : midi[0]}</span>}
        <button className={'btn icon ' + (piano ? 'on' : 'bare')} aria-label="Show piano" title="Show piano" aria-pressed={piano} onClick={() => setForce(!piano)}><KeyboardMusic size={20} /></button>
        <a className="btn bare icon" href="#/settings" aria-label="Settings"><Cog size={20} /></a></header>
      <main className="view" key={page + a}>{V}</main>
    </div>
    {piano && <Piano bar={page !== 'piece'} />}<Toast />
  </div>
}
