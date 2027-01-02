// Bottom panels: recording editor, sound browser, effects and mixer.
import { useEffect, useMemo, useRef, useState } from 'react'
import { analyseAudio, mono } from '../../services/songs'
import { keyName } from '../../music/theory'
import { ArrowLeft, ArrowRight, AudioLines, Heart, Music, Plus, Power, Search, Trash2, WandSparkles } from '../../ui/icons'
import { Seg, Slide } from '../../ui/kit'
import { createStore, say } from '../../state'
import { audition, level, reduction } from '../engine'
import { CHAINS, PLUGIN, PLUGINS, defaults, makeFx, type Param } from '../fx'
import { TRACK_HUES, edit, editClip, editGroup, editTrack, melodyOf, newTrack, studio, takeOf, uid, addTake, type Clip, type Fx, type Project, type Track } from '../model'
import { GENRES, GROUPS, SOUNDS, TONES, isKit, soundName, soundOf } from '../sounds'
import { stretch } from '../master'
import { ui, useFrame, wave } from './parts'

const dB = (v: number) => (v <= -60 ? 'Off' : `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`), pct = (v: number) => Math.round(v * 100) + '%'

/** Chords of a song or take, placed on the project's bars. */
export function chordsFrom(a: Awaited<ReturnType<typeof analyseAudio>>, at: (sec: number) => number, limit: number) {
  const out: Project['chords'] = []
  for (const c of a.chords) { if (c.root < 0) continue; const t = Math.max(0, Math.round(at(c.t0) * 2) / 2), e = Math.min(limit, Math.round(at(c.t1) * 2) / 2); if (e - t >= 0.5) out.push({ t, len: e - t, c: { root: c.root, type: c.type, ...(c.bass !== undefined ? { bass: c.bass } : {}) } }) }
  return out
}
export function AudioEditor({ p, t, c }: { p: Project; t: Track; c: Clip }) {
  const spb = 60 / p.bpm, a = c.audio!, [busy, setBusy] = useState(''), [semi, setSemi] = useState(0), [bars, setBars] = useState(0), d = useMemo(() => wave(c, spb, 900), [c, spb]), buf = takeOf(a.ref), set = (f: Partial<Clip['audio'] & object>, tag: string) => editClip(c.id, { audio: { ...a, ...f } }, tag)
  const slice = () => { const x = mono(buf!), s = Math.floor(a.off * buf!.sampleRate); return x.slice(s, s + Math.floor(c.len * spb * buf!.sampleRate)) }
  const chords = async () => {
    setBusy('Listening for chords')
    try { const r = await analyseAudio(slice(), buf!.sampleRate, m => setBusy(m)), m = chordsFrom(r, s => c.t + s / spb, c.t + c.len); if (!m.length) say('No clear chords found in this recording.'); else { edit(q => ({ chords: [...q.chords.filter(x => x.t + x.len <= c.t || x.t >= c.t + c.len), ...m].sort((x, y) => x.t - y.t) })); say(`Found ${m.length} chords. The recording sounds like ${keyName(r.key)}.`) } } catch (e) { say((e as Error).message) }
    setBusy('')
  }
  const notes = () => { const n = melodyOf(buf!, a.off, c.len * spb, p.bpm).filter(x => x.t < c.len); if (!n.length) { say('No clear single melody found. Sing or play one note at a time.'); return } const tr = { ...newTrack('inst', p.tracks.length, 'FluidR3_GM-acoustic_grand_piano.natural', `${t.name} melody`), clips: [{ id: uid(), name: 'Melody', t: c.t, len: c.len, notes: n }] }; edit(q => ({ tracks: q.tracks.flatMap(x => (x.id === t.id ? [x, tr] : [x])) })); studio.set({ track: tr.id, clip: tr.clips[0].id }); say(`Wrote ${n.length} notes on a new piano track. Change its sound to anything you like.`) }
  const reshape = async () => {
    const sec = Math.min(c.len * spb, buf!.duration - a.off), len = bars ? bars * p.meter : c.len, rate = sec / (len * spb); if (Math.abs(rate - 1) < 0.002 && !semi) { say('Choose a new length or pitch first.'); return } if (rate < 0.4 || rate > 2.5) { say('That change is too large to sound good. Pick a length closer to the original.'); return }
    setBusy('Reshaping'); try { const ref = await addTake(await stretch(buf!, a.off, sec, rate, semi)); editClip(c.id, { len, audio: { ...a, ref, off: 0 } }); setSemi(0); setBars(0) } catch (e) { say((e as Error).message) } setBusy('')
  }
  if (!buf) return <p className="empty">This recording is missing from storage.</p>
  return <div className="audioed"><div className="tools">
    <Slide label="Level" min={-24} max={18} step={0.5} value={a.gain} onChange={gain => set({ gain }, 'cg')} show={dB} /><Slide label="Fade in" min={0} max={4} step={0.05} value={a.fi} onChange={fi => set({ fi }, 'fi')} show={v => v.toFixed(1) + ' s'} /><Slide label="Fade out" min={0} max={6} step={0.05} value={a.fo} onChange={fo => set({ fo }, 'fo')} show={v => v.toFixed(1) + ' s'} />
    <span className="row tight small mute">Timing<button className="btn sm" onClick={() => editClip(c.id, { t: Math.max(0, c.t - 0.01 / spb) }, 'nudge')}>10 ms earlier</button><button className="btn sm" onClick={() => editClip(c.id, { t: c.t + 0.01 / spb }, 'nudge')}>10 ms later</button></span>
  </div><svg viewBox="0 0 900 1" preserveAspectRatio="none" className="bigwave" style={{ '--h': t.hue } as React.CSSProperties} data-h=""><path d={d} /></svg>
    <div className="tools"><button className="btn sm" disabled={!!busy} onClick={chords}><AudioLines size={16} />{busy || 'Find its chords'}</button><button className="btn sm" onClick={notes}><Music size={16} />Turn singing into notes</button><button className="btn sm" onClick={() => { let m = 0; const x = slice(); for (const v of x) m = Math.max(m, Math.abs(v)); if (m > 0) set({ gain: Math.max(-24, Math.min(18, Math.round(-20 * Math.log10(m) * 2 - 2) / 2)) }, '') }}>Bring to full level</button>{!t.fx.some(f => f.type === 'tune') && <button className="btn sm" onClick={() => { addFx(t.id, 'tune', 'Natural'); ui.set({ tab: 'fx', bus: false }) }}><WandSparkles size={16} />Tune to {keyName(p.key)}</button>}
      <span className="row tight small mute">Pitch<select className="btn sm" aria-label="Shift pitch" value={semi} onChange={e => setSemi(+e.target.value)}>{Array.from({ length: 25 }, (_, i) => 12 - i).map(n => <option key={n} value={n}>{n > 0 ? '+' : ''}{n}</option>)}</select>Length<select className="btn sm" aria-label="Fit to bars" value={bars} onChange={e => setBars(+e.target.value)}><option value={0}>Keep</option>{[1, 2, 3, 4, 6, 8, 12, 16, 32].map(n => <option key={n} value={n}>Fit to {n} bar{n > 1 ? 's' : ''}</option>)}</select><button className="btn sm" disabled={!!busy} onClick={() => void reshape()}>Apply</button></span></div>
  </div>
}

// ── Sounds ──
export const fav = createStore<{ ids: string[] }>({ ids: (() => { try { return JSON.parse(localStorage.getItem('rit.favs') ?? '[]') } catch { return [] } })() })
fav.sub(() => localStorage.setItem('rit.favs', JSON.stringify(fav.get().ids)))
export function SoundPanel({ p, t }: { p: Project; t: Track }) {
  const favs = fav.use(s => s.ids), [q, setQ] = useState(''), [group, setGroup] = useState(''), [genre, setGenre] = useState(''), [max, setMax] = useState(60), cur = soundOf(t.sound), list = useRef<HTMLDivElement>(null)
  const drum = t.kind === 'drum'
  const found = useMemo(() => { const w = q.toLowerCase().split(/\s+/).filter(Boolean); return SOUNDS.filter(s => isKit(s) === drum && (group === '♥' ? favs.includes(s.id) : !group || s.group === group) && (!genre || s.genres.includes(genre)) && w.every(x => `${s.name} ${s.group} ${s.genres.join(' ')} ${s.engine}`.toLowerCase().includes(x))) }, [q, group, genre, favs, drum])
  useEffect(() => { setMax(60); list.current?.scrollTo(0, 0) }, [q, group, genre, t.id])
  if (t.kind === 'audio') return <p className="empty">This is an audio track, so its sound is whatever you record or import. Shape it in Effects.</p>
  const pick = (id: string) => { const own = t.name === soundName(t.sound).replace(/ \(.*?\)/, ''); editTrack(t.id, { sound: id, ...(own ? { name: soundName(id).replace(/ \(.*?\)/, '') } : {}) }); void audition(id, t.id) }
  return <div className="soundp">
    <div className="browse">
      <div className="tools"><label className="field slim"><Search size={16} /><input value={q} onChange={e => setQ(e.target.value)} placeholder={`Search ${TONES.toLocaleString()} tones`} aria-label="Search sounds" /></label>
        {!drum && <select className="btn sm" aria-label="Instrument family" value={group} onChange={e => setGroup(e.target.value)}><option value="">All families</option><option value="♥">Favourites</option>{GROUPS.filter(g => g !== 'Drum kits').map(g => <option key={g}>{g}</option>)}</select>}
        <select className="btn sm" aria-label="Genre" value={genre} onChange={e => setGenre(e.target.value)}><option value="">All genres</option>{GENRES.map(g => <option key={g}>{g}</option>)}</select></div>
      <div className="slist" ref={list} onScroll={e => { const b = e.currentTarget; if (b.scrollTop + b.clientHeight > b.scrollHeight - 200 && max < found.length) setMax(max + 60) }}>{found.slice(0, max).map(s => <div key={s.id} className={'sitem' + (s.id === cur?.id ? ' on' : '')}><button onClick={() => pick(s.variations[0].id)}><b>{s.name}</b><span>{s.group}{s.genres[0] && `, ${s.genres.slice(0, 3).join(', ')}`}</span></button><button className="heart" aria-label={`Favourite ${s.name}`} aria-pressed={favs.includes(s.id)} onClick={() => fav.set(f => ({ ids: f.ids.includes(s.id) ? f.ids.filter(x => x !== s.id) : [...f.ids, s.id] }))}><Heart size={15} fill={favs.includes(s.id) ? 'currentColor' : 'none'} /></button></div>)}{!found.length && <p className="mute small" style={{ padding: 12 }}>{group === '♥' ? 'Tap the heart beside a sound to keep it here.' : 'No sounds match. Try fewer words or another genre.'}</p>}</div>
    </div>
    <div className="shape">
      <h3>{cur?.name}</h3><p className="small mute">{cur?.engine === 'Sampled' ? 'Real recorded instrument. Downloads once, then works offline.' : cur?.engine === 'Recorded drums' ? 'A real kit, recorded at several strengths. Works offline.' : cur?.engine === 'SoundFont' ? 'From a SoundFont you added. Stored on this device.' : 'Made live by RitPiano, always works offline.'} {cur?.variations.length} characters:</p>
      <div className="chips">{cur?.variations.map(v => <button key={v.id} className={'btn sm ' + (v.id === t.sound ? 'on' : '')} onClick={() => pick(v.id)}>{v.name}</button>)}</div>
      {!drum && <><h3>Playing helpers</h3>
        <div className="row"><label className="row tight small">Arpeggiator<select className="btn sm" value={t.arp} onChange={e => editTrack(t.id, { arp: e.target.value as Track['arp'] })}><option value="off">Off</option><option value="up">Up</option><option value="down">Down</option><option value="updown">Up and down</option><option value="random">Random</option></select></label>
          {t.arp !== 'off' && <label className="row tight small">Speed<select className="btn sm" value={t.arpRate} onChange={e => editTrack(t.id, { arpRate: +e.target.value })}><option value={0.5}>1/8</option><option value={1 / 3}>1/8 triplet</option><option value={0.25}>1/16</option><option value={0.125}>1/32</option></select></label>}
          <label className="row tight small">One-finger chords<select className="btn sm" value={t.chord} onChange={e => editTrack(t.id, { chord: e.target.value as Track['chord'] })}><option value="off">Off</option><option value="triad">Triads</option><option value="seventh">Sevenths</option></select></label></div>
        <label className="check"><input type="checkbox" checked={t.lock} onChange={e => editTrack(t.id, { lock: e.target.checked })} />Scale lock: every key you press lands in {keyName(p.key)}</label>
        <label className="check"><input type="checkbox" checked={t.follow} onChange={e => editTrack(t.id, { follow: e.target.checked })} />Follow the chord track: recorded notes bend to fit each chord</label></>}
    </div>
  </div>
}

// ── Effects ──
const fxOf = (p: Project, id: string) => (id === 'master' ? p.master.fx : p.groups?.find(g => g.id === id)?.fx ?? (p.tracks.find(t => t.id === id)?.fx ?? []))
const setFx = (id: string, f: (x: Fx[]) => Fx[], tag = '') => (id === 'master' ? edit(p => ({ master: { ...p.master, fx: f(p.master.fx) } }), tag && tag + 'm') : studio.get().p?.groups?.some(g => g.id === id) ? editGroup(id, { fx: f(fxOf(studio.get().p!, id)) }, tag) : editTrack(id, t => ({ fx: f(t.fx) }), tag))
export { makeFx }
export const addFx = (id: string, type: string, preset?: string) => setFx(id, x => [...x, makeFx(type, preset)])
const show = (a: Param, v: number) => (a.opts ? a.opts[v] : a.u === '%' ? pct(v) : a.u === 'Hz' ? (v >= 1000 ? (v / 1000).toFixed(1) + ' kHz' : v < 10 ? v.toFixed(2) + ' Hz' : Math.round(v) + ' Hz') : a.u === 's' ? (v < 1 ? Math.round(v * 1000) + ' ms' : v.toFixed(1) + ' s') : `${Math.abs(v) < 10 ? v.toFixed(1) : Math.round(v)}${a.u ? (a.u.startsWith(':') ? a.u : ' ' + a.u) : ''}`)
export function Knob({ a, v, on }: { a: Param; v: number; on: (v: number) => void }) {
  if (a.opts) return <label className="knob"><span>{a.n}</span><select className="btn sm" value={v} onChange={e => on(+e.target.value)}>{a.opts.map((o, i) => <option key={o} value={i}>{o}</option>)}</select></label>
  const f = a.log ? Math.log(v / a.min) / Math.log(a.max / a.min) : (v - a.min) / (a.max - a.min)
  return <label className="knob" onDoubleClick={() => on(a.def)} title="Double-click to reset"><span>{a.n}<output>{show(a, v)}</output></span><input type="range" aria-label={a.n} min={0} max={1000} value={Math.round(f * 1000)} onChange={e => { const x = +e.target.value / 1000; on(a.log ? a.min * (a.max / a.min) ** x : a.min + x * (a.max - a.min)) }} /></label>
}
function EqCurve({ v }: { v: Record<string, number> }) {
  const d = useMemo(() => {
    const c = new OfflineAudioContext(1, 1, 44100), n = 120, f = Float32Array.from({ length: n }, (_, i) => 20 * 1000 ** (i / (n - 1))), sum = new Float32Array(n), m = new Float32Array(n), ph = new Float32Array(n)
    for (const [t, fr, g, q] of [['highpass', v.hp, 0, 0.7], ['lowshelf', v.lf, v.lg, 0.7], ['peaking', v.af, v.ag, 1], ['peaking', v.bf, v.bg, 1], ['highshelf', v.hf, v.hg, 0.7]] as [BiquadFilterType, number, number, number][]) { const b = c.createBiquadFilter(); b.type = t; b.frequency.value = fr; b.gain.value = g; b.Q.value = q; b.getFrequencyResponse(f, m, ph); for (let i = 0; i < n; i++) sum[i] += 20 * Math.log10(m[i] || 1e-6) }
    return 'M' + [...sum].map((y, i) => `${i} ${(20 - Math.max(-20, Math.min(20, y))).toFixed(1)}`).join('L')
  }, [v])
  return <svg className="eq" viewBox="0 0 119 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 20H119" className="mid" /><path d={d + 'L119 40L0 40Z'} className="fill" /><path d={d} /></svg>
}
function Meter({ id, fx }: { id: string; fx: string }) { const r = useRef<HTMLElement>(null); useFrame(() => { if (r.current) r.current.style.transform = `scaleX(${Math.min(1, -reduction(id, fx) / 20)})` }); return <div className="gr" title="How much it is turning down"><i ref={r} /></div> }
export function FxPanel({ p, t }: { p: Project; t: Track | undefined }) {
  const { bus, group } = ui.use(s => s), id = p.groups?.some(g => g.id === group) ? group : bus || !t ? 'master' : t.id, src = p.tracks.filter(x => x.kind !== 'audio' && x.id !== t?.id), list = fxOf(p, id), [add, setAdd] = useState(false)
  const swap = (i: number, d: number) => setFx(id, x => { const y = [...x], k = i + d; if (k < 0 || k >= y.length) return x; [y[i], y[k]] = [y[k], y[i]]; return y })
  return <div className="fxp"><div className="tools"><Seg label="Effects on" value={id === 'master' ? 'm' : id === t?.id ? 't' : id} onChange={v => ui.set({ bus: v === 'm', group: v === 'm' || v === 't' ? '' : v })} options={[...(t ? [['t', t.name] as [string, string]] : []), ...(p.groups ?? []).map(g => [g.id, g.name] as [string, string]), ['m', 'Whole mix']]} />
    <button className={'btn sm ' + (add ? 'on' : 'go')} aria-expanded={add} onClick={() => setAdd(!add)}><Plus size={16} />Add plugin</button>
    <select className="btn sm" aria-label="Load a ready-made chain" value="" onChange={e => { const c = CHAINS[+e.target.value]; setFx(id, () => c[1].map(([x, y]) => makeFx(x, y))); say(`${c[0]} chain loaded.`) }}><option value="" disabled>Ready-made chains</option>{CHAINS.map(([n], i) => <option key={n} value={i}>{n}</option>)}</select>
    {t && id === t.id && src.length > 0 && <label className="row tight small mute" title="Makes room for the kick or another part, each time it plays">Duck under<select className="btn sm" value={t.duck?.from ?? ''} onChange={e => editTrack(t.id, { duck: e.target.value ? { amt: 0.6, rel: 0.25, ...t.duck, from: e.target.value } : undefined })}><option value="">Nothing</option>{src.map(x => <option key={x.id} value={x.id}>{x.kind === 'drum' ? `${x.name} kick` : x.name}</option>)}</select></label>}
    {t?.duck && id === t.id && <><Slide label="Depth" min={0.1} max={1} step={0.05} value={t.duck.amt} onChange={amt => editTrack(t.id, { duck: { ...t.duck!, amt } }, 'duck')} show={pct} /><Slide label="Recover" min={0.05} max={0.8} step={0.01} value={t.duck.rel} onChange={rel => editTrack(t.id, { duck: { ...t.duck!, rel } }, 'duck')} show={v => Math.round(v * 1000) + ' ms'} /></>}</div>
    {add && <div className="plug">{[...new Set(PLUGINS.map(x => x.group))].map(g => <div key={g}><h3>{g}</h3>{PLUGINS.filter(x => x.group === g).map(x => <button key={x.type} onClick={() => { addFx(id, x.type); setAdd(false) }}><b>{x.name}</b><span>{x.about}</span></button>)}</div>)}</div>}
    <div className="rack">{list.map((f, i) => { const P = PLUGIN[f.type]; if (!P) return null; const upd = (o: Record<string, number>, tag = '') => setFx(id, x => x.map(y => (y.id === f.id ? { ...y, p: { ...y.p, ...o } } : y)), tag && tag + f.id)
      return <section key={f.id} className={'unit-fx' + (f.on ? '' : ' off')} aria-label={P.name}><header><button className={'btn icon sm ' + (f.on ? 'on' : 'bare')} aria-label={`${P.name} on`} aria-pressed={f.on} onClick={() => setFx(id, x => x.map(y => (y.id === f.id ? { ...y, on: !y.on } : y)))}><Power size={15} /></button><h3>{P.name}</h3><span className="push" /><button className="btn icon sm bare" aria-label="Move earlier" disabled={!i} onClick={() => swap(i, -1)}><ArrowLeft size={15} /></button><button className="btn icon sm bare" aria-label="Move later" disabled={i === list.length - 1} onClick={() => swap(i, 1)}><ArrowRight size={15} /></button><button className="btn icon sm bare" aria-label={`Remove ${P.name}`} onClick={() => setFx(id, x => x.filter(y => y.id !== f.id))}><Trash2 size={15} /></button></header>
        <select className="btn sm" aria-label={`${P.name} preset`} value={P.presets.findIndex(([, o]) => Object.entries({ ...defaults(f.type), ...o }).every(([k, v]) => Math.abs(v - f.p[k]) < 1e-6))} onChange={e => upd({ ...defaults(f.type), ...(P.presets[+e.target.value]?.[1] ?? {}) })}><option value={-1}>Your own setting</option>{P.presets.map(([n], k) => <option key={n} value={k}>{n}</option>)}</select>
        {f.type === 'eq' && <EqCurve v={f.p} />}{['comp', 'limit', 'deess'].includes(f.type) && <Meter id={id} fx={f.id} />}
        <div className="knobs">{P.params.map(a => <Knob key={a.k} a={a} v={f.p[a.k] ?? a.def} on={v => upd({ [a.k]: v }, a.k)} />)}</div></section> })}
      {!list.length && !add && <p className="empty">{id === 'master' ? 'Effects here shape the whole song. The “Master” chain is a good start for a loud, finished mix.' : 'No effects yet. Add a plugin, or load a ready-made chain such as “Lead vocal”.'}</p>}</div>
  </div>
}

// ── Mixer ──
function Lights({ id }: { id: string }) { const r = useRef<HTMLElement>(null), hold = useRef(0); useFrame(() => { const v = level(id); hold.current = Math.max(v, hold.current * 0.93); if (r.current) { const d = Math.max(0, 1 + Math.log10(hold.current + 1e-5) / 2.4); r.current.style.clipPath = `inset(${(1 - Math.min(1, d)) * 100}% 0 0)` } }); return <div className="lights"><i ref={r} /></div> }
export function Mixer({ p }: { p: Project }) {
  const sel = studio.use(s => s.track)
  return <div className="mixer">{p.tracks.map(t => <section key={t.id} className={'strip' + (t.id === sel ? ' on' : '')} data-h="" style={{ '--h': t.hue } as React.CSSProperties} onPointerDown={() => studio.get().track !== t.id && studio.set({ track: t.id })} aria-label={t.name}>
    <button className="fxn" onClick={() => { studio.set({ track: t.id }); ui.set({ tab: 'fx', bus: false }) }}>{t.fx.length ? `${t.fx.length} effect${t.fx.length > 1 ? 's' : ''}` : 'Add effect'}</button>
    <label><span>Reverb</span><input type="range" min={0} max={1} step={0.01} value={t.rev} onChange={e => editTrack(t.id, { rev: +e.target.value }, 'rev')} /></label><label><span>Echo</span><input type="range" min={0} max={1} step={0.01} value={t.del} onChange={e => editTrack(t.id, { del: +e.target.value }, 'del')} /></label>
    <label onDoubleClick={() => editTrack(t.id, { pan: 0 })}><span>{Math.abs(t.pan) < 0.02 ? 'Centre' : `${t.pan < 0 ? 'L' : 'R'} ${Math.round(Math.abs(t.pan) * 100)}`}</span><input type="range" aria-label="Pan" min={-1} max={1} step={0.02} value={t.pan} onChange={e => editTrack(t.id, { pan: +e.target.value }, 'pan')} /></label>
    <select className="fxn" aria-label={`${t.name} goes to`} value={t.group ?? ''} onChange={e => { if (e.target.value === '+') { const g = { id: 'g-' + uid(), name: `Group ${(p.groups?.length ?? 0) + 1}`, hue: TRACK_HUES[(7 + (p.groups?.length ?? 0) * 3) % 10], vol: 0, pan: 0, mute: false, fx: [] }; edit(q => ({ groups: [...(q.groups ?? []), g], tracks: q.tracks.map(x => (x.id === t.id ? { ...x, group: g.id } : x)) })) } else editTrack(t.id, { group: e.target.value || undefined }) }}><option value="">To main mix</option>{p.groups?.map(g => <option key={g.id} value={g.id}>To {g.name}</option>)}<option value="+">New group</option></select>
    <div className="fad"><input type="range" aria-label={`${t.name} volume`} className="vert" min={-60} max={12} step={0.5} value={t.vol} onDoubleClick={() => editTrack(t.id, { vol: 0 })} onChange={e => editTrack(t.id, { vol: +e.target.value }, 'vol')} /><Lights id={t.id} /></div><output>{dB(t.vol)}</output>
    <div className="row tight"><button className={'ms' + (t.mute ? ' m' : '')} aria-pressed={t.mute} aria-label={`Mute ${t.name}`} onClick={() => editTrack(t.id, { mute: !t.mute })}>M</button><button className={'ms' + (t.solo ? ' s' : '')} aria-pressed={t.solo} aria-label={`Solo ${t.name}`} onClick={() => editTrack(t.id, { solo: !t.solo })}>S</button></div><b title={t.name}>{t.name}</b></section>)}
    {p.groups?.map(g => <section key={g.id} className="strip group" data-h="" style={{ '--h': g.hue } as React.CSSProperties} aria-label={g.name}><input className="fxn" aria-label="Group name" value={g.name} onChange={e => editGroup(g.id, { name: e.target.value }, 'gn')} /><button className="fxn" onClick={() => ui.set({ tab: 'fx', bus: false, group: g.id })}>{g.fx.length ? `${g.fx.length} effect${g.fx.length > 1 ? 's' : ''}` : 'Add effect'}</button><span className="small mute">{(n => n + (n === 1 ? ' track' : ' tracks'))(p.tracks.filter(t => t.group === g.id).length)}</span><label><span>Pan</span><input type="range" aria-label={`${g.name} pan`} min={-1} max={1} step={0.02} value={g.pan} onChange={e => editGroup(g.id, { pan: +e.target.value }, 'gp')} /></label>
      <div className="fad"><input type="range" aria-label={`${g.name} volume`} className="vert" min={-60} max={12} step={0.5} value={g.vol} onChange={e => editGroup(g.id, { vol: +e.target.value }, 'gv')} /><Lights id={g.id} /></div><output>{dB(g.vol)}</output><div className="row tight"><button className={'ms' + (g.mute ? ' m' : '')} aria-pressed={g.mute} aria-label={`Mute ${g.name}`} onClick={() => editGroup(g.id, { mute: !g.mute })}>M</button><button className="ms" aria-label={`Remove ${g.name}`} title="Remove group. Its tracks go to the main mix." onClick={() => edit(q => ({ groups: q.groups?.filter(x => x.id !== g.id), tracks: q.tracks.map(t => (t.group === g.id ? { ...t, group: undefined } : t)) }))}><Trash2 size={12} /></button></div></section>)}
    <section className="strip main" aria-label="Main mix"><button className="fxn" onClick={() => ui.set({ tab: 'fx', bus: true })}>{p.master.fx.length ? `${p.master.fx.length} effect${p.master.fx.length > 1 ? 's' : ''}` : 'Add effect'}</button><span style={{ flex: 1 }} />
      <div className="fad"><input type="range" aria-label="Main volume" className="vert" min={-60} max={12} step={0.5} value={p.master.vol} onChange={e => edit(q => ({ master: { ...q.master, vol: +e.target.value } }), 'mv')} /><Lights id="master" /></div><output>{dB(p.master.vol)}</output><b>Main mix</b></section>
  </div>
}
