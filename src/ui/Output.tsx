import { useEffect, useState } from 'react'
import { canChoose, latency, listOutputs, output, setOutput } from '../audio/output'

export function OutputPicker() {
  const o = output.use(s => s), [ms, setMs] = useState(0)
  useEffect(() => { void listOutputs(); const f = () => void listOutputs(), t = setInterval(() => setMs(latency()), 1000); navigator.mediaDevices?.addEventListener('devicechange', f); return () => { clearInterval(t); navigator.mediaDevices?.removeEventListener('devicechange', f) } }, [])
  return <div style={{ display: 'grid', gap: 10 }}>{canChoose() ? <div className="row"><select className="btn" aria-label="Sound output" value={o.id} onChange={e => void setOutput(e.target.value)}><option value="">System default</option>{o.list.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>{!o.list.length && <button className="btn sm" onClick={() => void listOutputs(true)}>Show my devices</button>}</div> : <p className="small mute">This device chooses the output itself. Change it in the system’s sound settings.</p>}
    <p className="small"><b className="num">{ms ? `${ms} ms` : 'Measuring'}</b> <span className="mute">from a hit to the speaker, as reported by this device. Under about 15 ms feels immediate. Use a wired output: Bluetooth speakers usually add 100 to 200 ms.</span></p></div>
}
