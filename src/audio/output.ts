// Which speakers, mixer or interface the whole app plays through.
import { createStore, say } from '../state'
import { keepIn, remember } from '../services/store'
import { audio } from './engine'

export const output = createStore<{ id: string; list: { id: string; name: string }[] }>({ ...remember('rit.out', { id: '' }), list: [] })
type Sink = AudioContext & { setSinkId?(id: string): Promise<void> }
export const canChoose = () => 'setSinkId' in AudioContext.prototype
export async function setOutput(id: string, quiet = false) {
  try { await (audio() as Sink).setSinkId?.(id); output.set({ id }); keepIn('rit.out', { id }) } catch { if (!quiet) say('That output couldn’t be used. Check that it’s plugged in.'); output.set({ id: '' }); keepIn('rit.out', { id: '' }) }
}
/** Names stay hidden until the browser trusts the page, so asking opens the microphone for a moment. */
export async function listOutputs(ask = false) {
  if (!navigator.mediaDevices) return
  if (ask) try { (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach(t => t.stop()) } catch { say('Allow the microphone once so your browser can show device names. Nothing is recorded.') }
  output.set({ list: (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput' && d.label && d.deviceId !== 'default' && d.deviceId !== 'communications').map(d => ({ id: d.deviceId, name: d.label })) })
}
if (output.get().id && canChoose()) addEventListener('pointerdown', () => void setOutput(output.get().id, true), { once: true })
export const latency = () => { const c = audio(); return Math.round(((c.baseLatency || 0) + (c.outputLatency || 0)) * 1000) }
