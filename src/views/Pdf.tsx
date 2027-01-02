// PDF sheet music: pages to read from, with hands-free scrolling. A PDF is a picture, so its notes can't be played back.
import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { ArrowLeft, Minus, Pause, Play, Plus, Printer } from '../ui/icons'
import { getSong, pending, type Song } from '../services/songs'
import { go } from '../state'
import { Slide } from '../ui/kit'

export function Pdf({ id }: { id: string }) {
  const [song, setSong] = useState<Song | null>(null), [doc, setDoc] = useState<PDFDocumentProxy | null>(null), [err, setErr] = useState(''), [zoom, setZoom] = useState(1), [roll, setRoll] = useState(false), [pace, setPace] = useState(20), box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let dead = false, d: PDFDocumentProxy | null = null
    void (async () => { try { const s = pending.get(id) ?? (await getSong(id)); if (!s?.blob) throw new Error('This file isn’t in your library any more.'); if (dead) return; setSong(s); const [lib, w] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]); lib.GlobalWorkerOptions.workerSrc = w.default; d = await lib.getDocument({ data: new Uint8Array(await s.blob.arrayBuffer()), isEvalSupported: false } as never).promise; if (dead) void d.loadingTask.destroy(); else setDoc(d) } catch (e) { if (!dead) setErr(/password/i.test((e as Error).message) ? 'This PDF is locked with a password.' : (e as Error).message || 'This PDF couldn’t be opened.') } })()
    return () => { dead = true; void d?.loadingTask.destroy() }
  }, [id])
  useEffect(() => { if (!roll) return; let raf = 0, last = performance.now(), y = box.current!.scrollTop; const f = (n: number) => { raf = requestAnimationFrame(f); const b = box.current!; y += ((n - last) / 1000) * pace; last = n; if (Math.abs(b.scrollTop - y) > 40) y = b.scrollTop; b.scrollTop = y; if (y + b.clientHeight >= b.scrollHeight - 2) setRoll(false) }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf) }, [roll, pace])
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.target instanceof HTMLElement && /INPUT|SELECT|BUTTON/.test(e.target.tagName)) return; const d = e.code === 'PageDown' || e.code === 'ArrowDown' || e.code === 'Space' ? 1 : e.code === 'PageUp' || e.code === 'ArrowUp' ? -1 : 0; if (d) { e.preventDefault(); box.current?.scrollBy({ top: d * box.current.clientHeight * 0.85, behavior: 'smooth' }) } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [])
  const print = () => { const u = URL.createObjectURL(song!.blob!), f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0'; f.src = u; f.onload = () => { try { f.contentWindow!.print() } catch { open(u, '_blank') } setTimeout(() => { f.remove(); URL.revokeObjectURL(u) }, 120000) }; document.body.append(f) }
  return <div className="page fill"><div className="row"><button className="btn bare icon" aria-label="Back" onClick={() => go('practice/pieces')}><ArrowLeft size={20} /></button><h2 style={{ flex: 1, minWidth: 0 }}>{song?.title ?? 'Opening'}</h2>
    <button className={'btn sm ' + (roll ? 'on' : '')} aria-pressed={roll} onClick={() => setRoll(!roll)}>{roll ? <Pause size={15} /> : <Play size={15} />}Scroll for me</button><Slide label="Pace" min={4} max={80} value={pace} onChange={setPace} /><button className="btn icon sm" aria-label="Smaller" onClick={() => setZoom(z => Math.max(0.5, z - 0.15))}><Minus size={16} /></button><button className="btn icon sm" aria-label="Larger" onClick={() => setZoom(z => Math.min(2.5, z + 0.15))}><Plus size={16} /></button>{doc && <button className="btn sm" onClick={print}><Printer size={15} />Print</button>}</div>
    {err ? <p role="alert">{err}</p> : !doc && <p className="mute" role="status">Opening the pages</p>}
    <div className="pdfbox" ref={box}>{doc && Array.from({ length: doc.numPages }, (_, i) => <Page key={i} doc={doc} n={i + 1} zoom={zoom} />)}</div>
    <p className="small mute">A PDF is a picture of music, so RitPiano shows it but can’t play it or check your notes. For that, import the MusicXML or MIDI version.</p></div>
}
function Page({ doc, n, zoom }: { doc: PDFDocumentProxy; n: number; zoom: number }) {
  const ref = useRef<HTMLCanvasElement>(null), [near, setNear] = useState(n < 3), [ratio, setRatio] = useState(1.414)
  useEffect(() => { const o = new IntersectionObserver(e => e.some(x => x.isIntersecting) && setNear(true), { rootMargin: '900px' }); o.observe(ref.current!); return () => o.disconnect() }, [])
  useEffect(() => {
    if (!near) return
    const job: { now?: { cancel(): void; promise: Promise<void> } } = {}; let dead = false
    void (async () => { const p = await doc.getPage(n), c = ref.current; if (!c || dead) return; const v1 = p.getViewport({ scale: 1 }); setRatio(v1.height / v1.width); const s = (c.clientWidth * Math.min(2, devicePixelRatio)) / v1.width, v = p.getViewport({ scale: s }); c.width = v.width; c.height = v.height; job.now = p.render({ canvas: c, viewport: v } as never) as unknown as { cancel(): void; promise: Promise<void> }; await job.now.promise.catch(() => {}) })().catch(() => {})
    return () => { dead = true; job.now?.cancel() }
  }, [doc, n, zoom, near])
  return <canvas ref={ref} role="img" aria-label={`Page ${n}`} style={{ width: `${Math.min(100, 74 * zoom)}%`, minWidth: zoom > 1.3 ? 900 * zoom : undefined, aspectRatio: `1 / ${ratio}` }} />
}
