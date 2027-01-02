// MIDI and devices: what's plugged in, what it sends, and where sound and notes go.
import { useEffect } from 'react'
import { Bluetooth, Mic, Plug } from '../ui/icons'
import { Slide } from '../ui/kit'
import { OutputPicker } from '../ui/Output'
import { bindMidi, canBluetooth, connectBluetooth, connectMidi, input, midi, toggleMic, watchMidi } from '../audio/input'
import { chordName, identifyChord, noteName, spelling } from '../music/theory'
import { useKey } from '../state'

export function Connect() {
  const m = midi.use(s => s), { midiState, mic, held } = input.use(s => s), flats = spelling(useKey()), names = identifyChord([...held])
  useEffect(() => { void connectMidi(true); watchMidi(true); return () => watchMidi(false) }, [])
  return <div className="page"><div className="head"><div><h1>MIDI and devices</h1><p className="mute">Connect a digital piano, controller or drum kit. Lessons, pieces, drums, recording and the studio all hear it.</p></div></div>
    <div className="cols">
      <div className="panel"><h2>Keyboards and controllers</h2>
        {midiState === 'none' ? <p>This browser can’t connect MIDI devices. On iPhone and iPad, Apple’s web view doesn’t offer MIDI. Use Chrome or Edge, the Android app, or the desktop app, or let RitPiano listen with the microphone.</p> : m.ins.length ? <div className="list">{m.ins.map(p => <label key={p.id} className="item check"><input type="checkbox" checked={!m.off.includes(p.id)} onChange={e => { midi.set({ off: e.target.checked ? m.off.filter(x => x !== p.id) : [...m.off, p.id] }); bindMidi() }} /><span className="t"><b>{p.name}</b><span className="small mute">{p.maker || 'MIDI input'}</span></span></label>)}</div> : <p>Nothing found yet. Plug in by USB and switch the instrument on. It connects by itself.</p>}
        <div className="row"><button className="btn go" disabled={midiState === 'none'} onClick={() => void connectMidi()}><Plug size={17} />Look for devices</button><button className="btn" onClick={() => void connectBluetooth()}><Bluetooth size={17} />{m.ble || 'Bluetooth keyboard'}</button></div>
        {!canBluetooth() && <p className="small mute">Bluetooth pairing from inside RitPiano isn’t available here. Pair the keyboard in the system’s Bluetooth settings and it will appear in the list if the system offers it as MIDI.</p>}
        <div className="row"><label className="row tight small">Listen to<select className="btn sm" value={m.channel} onChange={e => midi.set({ channel: +e.target.value })}><option value={0}>All channels</option>{Array.from({ length: 16 }, (_, i) => <option key={i} value={i + 1}>Channel {i + 1}</option>)}</select></label><Slide label="Shift" min={-24} max={24} value={m.shift} onChange={shift => midi.set({ shift })} show={v => `${v > 0 ? '+' : ''}${v}`} /></div>
        <label className="check"><input type="checkbox" checked={m.drums} onChange={e => midi.set({ drums: e.target.checked })} />Channel 10 plays the drum kit on every page</label></div>
      <div className="panel"><h2>What RitPiano hears</h2><p className="huge" style={{ fontSize: 40 }}>{names[0] ? chordName(names[0], flats) : held.size ? [...held].map(n => noteName(n, flats)).join(' ') : 'Play something'}</p><div className="midilog" aria-live="off">{m.log.map((l, i) => <div key={l.t + '-' + i}><span className="mute">{l.from}</span> {l.text}</div>)}{!m.log.length && <span className="mute small">Messages from your instrument appear here.</span>}</div></div>
      <div className="panel"><h2>Send notes out</h2><label className="row tight">MIDI output<select className="btn sm" value={m.out} onChange={e => midi.set({ out: e.target.value })}><option value="">None</option>{m.outs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><p className="small mute">Everything you play goes to this output as well, so it can drive a sound module or another program.</p>
        <h3>Using VST and AU plugins</h3><p className="small">RitPiano doesn’t load plugins itself. To play one from here, open it in a plugin host on this computer, connect the two with a virtual MIDI cable (the IAC Driver on a Mac, or loopMIDI on Windows), and pick that cable above.</p></div>
      <div className="panel"><h2>Sound output</h2><OutputPicker /></div>
      <div className="panel"><h2>Acoustic piano</h2><p>RitPiano can follow a real piano through the microphone. It hears single notes and clear chords well, and dense ones less well. It can’t measure touch or pedal.</p><div className="row"><button className={'btn ' + (mic ? 'on' : '')} aria-pressed={mic} onClick={() => void toggleMic()}><Mic size={17} />{mic ? 'Stop listening' : 'Listen with the microphone'}</button></div></div>
    </div></div>
}
