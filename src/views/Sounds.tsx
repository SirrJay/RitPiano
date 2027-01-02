// The sound library: choose, layer, split and shape what the piano plays.
import { useEffect, useRef, useState } from 'react'
import { Eye, EyeOff, FileMusic, Plus, Save, Trash2 } from '../ui/icons'
import { Seg, Slide } from '../ui/kit'
import { FxRack, SoundBrowser } from '../ui/Browser'
import { PRESETS, PRESET_CATS, editLayer, layer, rack, usePreset, GRAND, rackSound, type Preset } from '../audio/rack'
import { press, release } from '../audio/input'
import { say, settings } from '../state'
import { SOUNDS, TONES, addFont, dropFont, soundName } from '../studio/sounds'
import { closeFont, fontShelf, readFont, type FontFile } from '../studio/sf2'
import { noteName } from '../music/theory'

const dB = (v: number) => (v <= -40 ? 'Off' : `${v > 0 ? '+' : ''}${v} dB`), pct = (v: number) => Math.round(v * 100) + '%'
/** Let the player hear the current sound right away. */
export function taste(notes = [48, 60, 64, 67, 72]) { notes.forEach((m, i) => setTimeout(() => { press(m, 0.7); setTimeout(() => release(m), 900 - i * 60) }, i * 110)) }
const later = (f: () => void) => { let k = 0; const go = () => { if (rack.get().busy && k++ < 60) setTimeout(go, 150); else f() }; setTimeout(go, 60) }

export function Sounds() {
  const r = rack.use(s => s), vol = settings.use(s => s.piano), [cat, setCat] = useState<string>('Piano'), [sel, setSel] = useState(r.layers[0]?.id ?? ''), [tab, setTab] = useState<'presets' | 'library' | 'layers' | 'fx' | 'fonts'>('presets'), cur = r.layers.find(l => l.id === sel) ?? r.layers[0]
  const cats = [...PRESET_CATS, ...(r.own.length ? ['Yours'] : [])], list = cat === 'Yours' ? r.own : PRESETS.filter(p => p.cat === cat), [name, setName] = useState('')
  const use = (p: Preset) => { usePreset(p); later(() => taste()) }
  const save = () => { const n = name.trim() || `My sound ${r.own.length + 1}`, p: Preset = { id: 'o' + Date.now(), name: n, cat: 'Yours', layers: r.layers, fx: r.fx }; rack.set(s => ({ own: [...s.own, p], id: p.id, name: n })); setName(''); say(`${n} saved with your sounds.`) }
  return <div className="page"><div className="head"><div><h1>Sound library</h1><p className="mute">{TONES.toLocaleString()} tones in {SOUNDS.length} instruments. Whatever you choose here plays on the piano below, on your MIDI keyboard, in lessons and in recordings.</p></div></div>
    <div className="panel nowplaying"><div className="row"><div><span className="small mute">Playing now</span><h2>{r.name || r.layers.map(l => soundName(l.sound)).join(' and ')}</h2></div>{r.busy && <span className="chip" role="status">Loading</span>}<Slide label="Volume" min={0} max={1.3} step={0.01} value={vol} onChange={piano => settings.set({ piano })} show={pct} />
      <label className="row tight small">Touch<select className="btn sm" value={r.touch} onChange={e => rack.set({ touch: e.target.value as typeof r.touch })}><option value="light">Light</option><option value="normal">Normal</option><option value="heavy">Heavy</option><option value="fixed">Fixed</option></select></label></div>
      <form className="row tight" onSubmit={e => { e.preventDefault(); save() }}><input className="txt" value={name} onChange={e => setName(e.target.value)} placeholder="Name this sound" aria-label="Name this sound" /><button className="btn sm"><Save size={15} />Save preset</button></form></div>
    <Seg label="Section" value={tab} onChange={setTab} options={[['presets', 'Presets'], ['library', 'All tones'], ['layers', `Layers and splits (${r.layers.length})`], ['fx', `Effects (${r.fx.length})`], ['fonts', 'SoundFonts']]} />
    {tab === 'presets' && <><div className="row tight" role="group" aria-label="Family">{cats.map(c => <button key={c} className={'btn sm ' + (c === cat ? 'on' : '')} aria-pressed={c === cat} onClick={() => setCat(c)}>{c}</button>)}</div>
      <div className="tiles">{list.map(p => <div key={p.id} className="tile prow" aria-pressed={p.id === r.id}><button className="plain" onClick={() => use(p)}><h3>{p.name}</h3><span className="small mute">{p.layers.map(l => soundName(l.sound).replace(/ \(.*?\)/, '')).join(' + ')}</span></button>{cat === 'Yours' && <button className="btn bare icon sm" aria-label={`Delete ${p.name}`} onClick={() => rack.set(s => ({ own: s.own.filter(x => x.id !== p.id) }))}><Trash2 size={16} /></button>}</div>)}</div></>}
    {tab === 'library' && cur && <><p className="small mute">Choosing a tone replaces {r.layers.length > 1 ? 'the selected layer. Pick another layer in Layers and splits.' : 'what’s playing. Add it as a second layer in Layers and splits.'}</p><SoundBrowser value={cur.sound} height={420} onPick={id => { if (r.layers.length > 1) editLayer(cur.id, { sound: id }); else rackSound(id); rack.set({ id: '', name: '' }); later(() => taste()) }} /></>}
    {tab === 'layers' && <div className="cols">{r.layers.map((l, i) => <section key={l.id} className={'panel lay' + (l.id === cur?.id ? ' sel' : '')} onPointerDown={() => setSel(l.id)}><div className="row tight"><button className={'btn icon sm ' + (l.on ? 'on' : '')} aria-label={`Layer ${i + 1} on`} aria-pressed={l.on} onClick={() => editLayer(l.id, { on: !l.on })}>{l.on ? <Eye size={16} /> : <EyeOff size={16} />}</button><h3 style={{ flex: 1 }}>{soundName(l.sound)}</h3><button className="btn sm" onClick={() => { setSel(l.id); setTab('library') }}>Change</button>{r.layers.length > 1 && <button className="btn icon sm bare" aria-label={`Remove layer ${i + 1}`} onClick={() => rack.set(s => ({ layers: s.layers.filter(x => x.id !== l.id) }))}><Trash2 size={16} /></button>}</div>
      <Slide label="Level" min={-40} max={10} value={l.vol} onChange={v => editLayer(l.id, { vol: v <= -40 ? -60 : v })} show={dB} /><Slide label="Pan" min={-1} max={1} step={0.05} value={l.pan} onChange={pan => editLayer(l.id, { pan })} show={v => (Math.abs(v) < 0.03 ? 'Centre' : (v < 0 ? 'L ' : 'R ') + Math.round(Math.abs(v) * 100))} /><Slide label="Octave" min={-3} max={3} value={l.oct} onChange={oct => editLayer(l.id, { oct })} show={v => (v > 0 ? '+' : '') + v} />
      <Slide label="Reverb" min={0} max={1} step={0.01} value={l.rev} onChange={rev => editLayer(l.id, { rev })} show={pct} /><Slide label="Echo" min={0} max={1} step={0.01} value={l.del} onChange={del => editLayer(l.id, { del })} show={pct} />
      <div className="row tight small">Keys<select className="btn sm" aria-label="Lowest key" value={l.lo} onChange={e => editLayer(l.id, { lo: +e.target.value })}>{RANGE.map(m => <option key={m} value={m}>{m === 0 ? 'Lowest' : noteName(m)}</option>)}</select>to<select className="btn sm" aria-label="Highest key" value={l.hi} onChange={e => editLayer(l.id, { hi: +e.target.value })}>{RANGE.slice(1).map(m => <option key={m} value={m}>{m === 127 ? 'Highest' : noteName(m)}</option>)}</select></div>
      <label className="check"><input type="checkbox" checked={l.sus} onChange={e => editLayer(l.id, { sus: e.target.checked })} />Sustain pedal holds this layer</label></section>)}
      {r.layers.length < 6 && <div className="panel"><h3>Add to this sound</h3><div className="row"><button className="btn" onClick={() => { const n = layer('MusyngKite-string_ensemble_1.swell', { vol: -9, rev: 0.3 }); rack.set(s => ({ layers: [...s.layers, n], id: '', name: '' })); setSel(n.id); setTab('library') }}><Plus size={17} />Layer</button>
        {r.layers.length === 1 && <button className="btn" onClick={() => { const a = r.layers[0], n = layer('FluidR3_GM-electric_bass_finger.natural', { hi: 52, sus: false }); rack.set({ layers: [n, { ...a, lo: 53 }], id: '', name: '' }); setSel(n.id) }}>Split at F3, bass on the left</button>}</div><p className="small mute">Up to six layers. Give each a key range to split the keyboard.</p></div>}</div>}
    {tab === 'fx' && <div className="panel"><p className="mute small">Reverb, chorus, delay, equaliser and the rest of the studio’s plugins, on your live sound.</p><FxRack list={r.fx} set={fx => rack.set({ fx })} /></div>}
    {tab === 'fonts' && <Fonts onUse={id => { rackSound(id); later(() => taste()) }} />}
    {!r.layers.length && <button className="btn" onClick={() => rackSound(GRAND)}>Back to the grand piano</button>}
  </div>
}
const RANGE = [0, ...Array.from({ length: 73 }, (_, i) => 24 + i), 127]

function Fonts({ onUse }: { onUse: (id: string) => void }) {
  const [list, setList] = useState<FontFile[]>([]), [busy, setBusy] = useState(false), file = useRef<HTMLInputElement>(null), load = () => void fontShelf.all().then(setList).catch(() => {})
  useEffect(load, [])
  const add = async (f: File) => {
    setBusy(true)
    try { const s = readFont(await f.arrayBuffer()); if (!s.presets.length) throw new Error('This SoundFont has no instruments in it.'); const x: FontFile = { id: crypto.randomUUID().slice(0, 8), name: f.name.replace(/\.sf2$/i, ''), presets: s.presets, blob: f, size: f.size }; await fontShelf.put(x); addFont(x); load(); say(`${x.presets.length} instruments added to your library.`) } catch (e) { say((e as Error).message || 'That file couldn’t be opened.') }
    setBusy(false)
  }
  return <div className="panel"><div className="row"><h2>Your SoundFonts</h2><button className="btn go push" disabled={busy} onClick={() => file.current!.click()}><FileMusic size={17} />{busy ? 'Reading' : 'Add an .sf2 file'}</button><input ref={file} type="file" hidden accept=".sf2" onChange={e => { if (e.target.files?.[0]) void add(e.target.files[0]); e.target.value = '' }} /></div>
    <p className="mute small">SoundFonts are free or paid instrument collections used by many keyboards and music programs. Their instruments work here, in lessons, in the drum kit and in the studio, and they stay on this device.</p>
    {list.map(f => <details key={f.id} className="fontf"><summary><b>{f.name}</b> <span className="small mute">{f.presets.length} instruments, {(f.size / 1e6).toFixed(1)} MB</span></summary><div className="chips">{f.presets.map(p => <button key={p.bank + '-' + p.prog} className="btn sm" onClick={() => onUse(`sf-${f.id}-${p.bank}-${p.prog}.original`)}>{p.name || `Program ${p.prog + 1}`}</button>)}</div><button className="btn sm" onClick={() => { void fontShelf.del(f.id).then(load); dropFont(f.id); closeFont(f.id) }}><Trash2 size={15} />Remove from this device</button></details>)}
    <h3>VST and AU plugins</h3><p className="small">RitPiano can’t load VST or AU plugins inside itself. To use one, run it in a plugin host on the same computer, choose a virtual MIDI cable as the MIDI output in <a href="#/connect">MIDI and devices</a>, and everything you play here drives the plugin.</p></div>
}
