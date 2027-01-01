import { analyse, resample, SR } from './dsp'
self.onmessage = (e: MessageEvent<{ x: Float32Array; sr: number }>) => {
  try {
    const a = analyse(resample(e.data.x, e.data.sr, SR), (p, stage) => self.postMessage({ p, stage }))
    self.postMessage({ result: a })
  } catch (err) { self.postMessage({ error: (err as Error).message }) }
}
