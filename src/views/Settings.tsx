import { useState } from 'react'
import { Mic, Plug } from '../ui/icons'
import { progress, say, settings } from '../state'
import { connectMidi, input, toggleMic } from '../audio/input'
import { Seg, Slide } from '../ui/kit'

export function SettingsView() {
  const s = settings.use(x => x), { midi, midiState, mic } = input.use(x => x), [sure, setSure] = useState(false), pct = (v: number) => Math.round(v * 100) + '%'
  return <div className="page"><h1>Settings</h1><div className="cols">
    <div className="panel"><h2>Your piano</h2><p className="small mute">{midiState === 'none' ? 'This browser can’t connect MIDI keyboards. Use Chrome, Edge or the desktop app.' : midi.length ? `Connected: ${midi.join(', ')}` : 'Connect a keyboard by USB or Bluetooth MIDI for touch, timing and pedal.'}</p><div className="row"><button className="btn" onClick={() => connectMidi()} disabled={midiState === 'none'}><Plug size={18} />Connect MIDI keyboard</button></div>
      <p className="small mute">Acoustic piano? Let RitPiano listen. It follows single notes and clear chords well, and dense ones less so.</p><div className="row"><button className={'btn ' + (mic ? 'on' : '')} onClick={toggleMic}><Mic size={18} />{mic ? 'Stop listening' : 'Use the microphone'}</button></div></div>
    <div className="panel"><h2>Sound</h2><Slide label="Piano" min={0} max={1} step={0.05} value={s.piano} onChange={v => settings.set({ piano: v })} show={pct} /><Slide label="Songs" min={0} max={1} step={0.05} value={s.song} onChange={v => settings.set({ song: v })} show={pct} /><Slide label="Band" min={0} max={1} step={0.05} value={s.band} onChange={v => settings.set({ band: v })} show={pct} /></div>
    <div className="panel"><h2>Appearance</h2><Seg label="Theme" value={s.theme} onChange={theme => settings.set({ theme })} options={[['auto', 'Match device'], ['dark', 'Dark'], ['light', 'Light']]} /><h3>Names on keys</h3><Seg label="Names on keys" value={s.labels} onChange={labels => settings.set({ labels })} options={[['all', 'All white keys'], ['c', 'Only C'], ['none', 'None']]} /></div>
    <div className="panel"><h2>YouTube search</h2><p className="small mute">Pasting links works without this. To search YouTube inside RitPiano, create a free key for “YouTube Data API v3” in Google Cloud Console. It stays on this device.</p><label className="field"><span className="sr">YouTube API key</span><input value={s.ytKey} onChange={e => settings.set({ ytKey: e.target.value.trim() })} placeholder="API key" autoComplete="off" spellCheck={false} /></label></div>
    <div className="panel"><h2>Progress</h2><p className="small mute">Saved on this device only.</p>{sure ? <div className="row"><button className="btn wrong" onClick={() => { progress.set({ done: {}, reps: {}, days: {}, best: {} }); setSure(false); say('Progress cleared.') }}>Erase all progress</button><button className="btn" onClick={() => setSure(false)}>Keep it</button></div> : <button className="btn" style={{ justifySelf: 'start' }} onClick={() => setSure(true)}>Reset progress</button>}</div>
    <div className="panel"><h2>Credits</h2><p className="small mute">Piano sound: Salamander Grand Piano by Alexander Holm, CC BY 3.0. Studio instruments: FluidR3 GM by Frank Wen (CC BY 3.0), MusyngKite and FatBoy (CC BY-SA 3.0), prepared by Benjamin Gleitzman’s midi-js-soundfonts. Song search by Audius, Internet Archive and Apple. Videos by YouTube.</p></div>
  </div></div>
}
