import { useEffect, useState } from 'react'
import { ArrowRight, Church, Disc, Drum, Flame, Repeat, SlidersHorizontal, Youtube } from '../ui/icons'
import { go, progress, settings, streak, today, useKey } from '../state'
import { ALL_LESSONS } from '../music/curriculum'
import { allSongs, type Song } from '../services/songs'
import { hue } from '../ui/kit'
import { chordName, diatonic, keyName, mod12, pcName, spelling, voiceLead } from '../music/theory'
import { audio, playSeq } from '../audio/engine'
import { showNotes } from '../state'
import { openSong } from './Songs'

export function Home() {
  const p = progress.use(s => s), key = useKey(), [songs, setSongs] = useState<Song[]>([]), next = ALL_LESSONS.find(l => !p.done[l.id]), n = streak(p.days), pts = p.days[today()] ?? 0
  useEffect(() => { allSongs().then(s => setSongs(s.slice(0, 4))).catch(() => {}) }, [])
  const dayKey = mod12(Math.floor(Date.now() / 864e5) * 7), reps = (t: number) => Object.entries(p.reps).reduce((s, [k, v]) => (k.startsWith(t + '-') ? s + v : s), 0), flats = spelling(key)
  const plan: [string, string, string][] = [
    next ? [next.title, `Lesson in ${next.unit.title}`, 'lesson/' + next.id] : ['Repeat a lesson in a new key', 'You’ve finished the path', 'learn'],
    [`${pcName(dayKey)} scales and chords`, 'Today’s key. It moves round the circle daily.', 'practice/scales'],
    songs[0] ? [songs[0].title, 'Pick up where you left off', 'song/' + songs[0].id] : ['Play along with a song', 'Search online or open a file', 'songs'],
    ['Warm up your hands', 'Four exercises, new each day', 'learn/technique'], ['Five minutes of ear training', 'Start with intervals', 'practice/ear'],
  ]
  return <div className="page">
    <div className="head"><div><h1>{Object.keys(p.days).length ? 'Today’s practice' : 'Learn piano with the songs you love'}</h1><p className="mute">{pts ? `${pts} practice ${pts === 1 ? 'point' : 'points'} so far today.` : 'Pick one thing and play for ten minutes.'}</p></div>{n > 0 && <span className="chip" data-h="" style={{ fontSize: 15, padding: '6px 12px' }}><Flame size={17} />{n}-day streak</span>}</div>
    <div className="cols">
      <div className="list panel" style={{ gap: 0, padding: '6px 14px' }}>{plan.map(([t, d, to], i) => <button key={i} className="item" onClick={() => { if (i === 1) settings.set({ key: { tonic: dayKey, mode: key.mode } }); go(to) }}><span className="t"><b>{t}</b><span className="small mute">{d}</span></span><ArrowRight size={18} opacity={0.6} /></button>)}</div>
      <div className="panel" {...hue(key.tonic)}><h2>Your key: {keyName(key)}</h2><p className="small mute">Tap a chord to hear it and see where your fingers go.</p><div className="prog">{diatonic(key).map(d => <button key={d.roman} {...hue(d.chord.root)} onClick={() => { const v = voiceLead(d.chord, null); showNotes(v); audio(); playSeq([v], 1, 1.4) }}><b>{chordName(d.chord, flats)}</b>{d.roman}</button>)}</div></div>
    </div>
    <section style={{ display: 'grid', gap: 10 }}><h2>Explore</h2><div className="tiles explore">{([['learn/gospel', 'Gospel and worship', 'Passing chords, highlife praise, hymns and playing for a congregation', Church], ['drums', 'Drum kit', 'Play by touch, keys or electronic pads, or build a beat', Drum], ['sounds', 'Sound library', 'Pianos, organs, strings, choirs and synths, layered or split', SlidersHorizontal], ['record', 'Record yourself', 'Keep takes, compare them and share them', Disc], ['practice/progressions', 'Progressions', 'Any progression in any key, with a band', Repeat], ['learn/videos', 'Video lessons', 'YouTube teachers, with slow motion and repeat', Youtube]] as const).map(([to, n, d, I]) => <button key={to} className="tile" onClick={() => go(to)}><I size={22} /><h3>{n}</h3><span className="small mute">{d}</span></button>)}</div></section>
    <section style={{ display: 'grid', gap: 10 }}><h2>Keys you’ve practised</h2><div className="map">{Array.from({ length: 12 }, (_, i) => mod12(i * 7)).map(t => { const r = reps(t); return <button key={t} {...hue(t, { '--fill': `${Math.min(85, r * 5)}%` } as React.CSSProperties)} className={t === dayKey ? 'today' : ''} aria-label={`${pcName(t)}: ${r} practice points${t === dayKey ? ', today’s key' : ''}`} onClick={() => { settings.set({ key: { tonic: t, mode: key.mode } }); go('practice/scales') }}>{pcName(t)}</button> })}</div><p className="small mute">Keys fill with colour as you practise them. The outlined key is today’s.</p></section>
    {!!songs.length && <section style={{ display: 'grid', gap: 10 }}><h2>Recent songs</h2><div className="tiles">{songs.map(s => <button key={s.id} className="tile" onClick={() => openSong(s)}><b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.title}</b><span className="small mute">{s.analysis ? keyName(s.analysis.key) : 'Not charted yet'}</span></button>)}</div></section>}
  </div>
}
