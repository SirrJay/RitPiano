import { useEffect, useRef } from 'react'
import { geom, keyBox } from './Piano'
import { isBlack, pcHue } from '../music/theory'
import type { RollNote } from '../music/pieces'

/** Notes falling onto the keyboard. Reads time every frame, so it never re-renders React. */
export function Roll({ notes, time, span = 6, meter, state }: { notes: RollNote[]; time: () => number; span?: number; meter: number; state: React.RefObject<Map<RollNote, 'hit' | 'miss'>> }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d')!
    let id = 0
    const draw = () => {
      id = requestAnimationFrame(draw)
      const r = c.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio), { lo, hi } = geom.get(), W = r.width, H = r.height
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr) }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H)
      const t = time(), light = document.documentElement.dataset.theme === 'light', y = (b: number) => H - ((b - t) / span) * H
      g.lineWidth = 1
      for (let m = lo; m <= hi; m++) if (m % 12 === 0 || m % 12 === 5) { const [x] = keyBox(m, lo, hi, W); g.strokeStyle = light ? '#0001' : '#ffffff0d'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke() }
      for (let b = Math.ceil(t); b < t + span; b++) { g.strokeStyle = b % meter === 0 ? (light ? '#0003' : '#ffffff2e') : light ? '#0000000d' : '#ffffff0f'; g.beginPath(); g.moveTo(0, y(b)); g.lineTo(W, y(b)); g.stroke() }
      for (const n of notes) {
        if (n.t > t + span || n.t + n.d < t - 0.05) continue
        const [x, w] = keyBox(n.m, lo, hi, W), y1 = Math.min(H, y(n.t)), y0 = y(n.t + n.d) + 2, st = state.current?.get(n), L = (light ? 0.6 : 0.78) - (isBlack(n.m) ? 0.12 : 0)
        g.fillStyle = st === 'miss' ? 'oklch(.6 .17 25)' : `oklch(${st === 'hit' ? L + 0.12 : L} ${n.hand === 'L' ? 0.08 : 0.15} ${pcHue(n.m)})`
        g.beginPath(); g.roundRect(x + 1, y0, w - 2, Math.max(5, y1 - y0), 5); g.fill()
        if (n.hand === 'L') { g.strokeStyle = light ? '#0006' : '#fff8'; g.lineWidth = 1.5; g.stroke() }
      }
    }
    draw()
    return () => cancelAnimationFrame(id)
  }, [notes, time, span, meter, state])
  return <canvas ref={ref} aria-hidden="true" />
}
