// YouTube inside the app: search without an account, browse YouTube itself, and find another upload when one is blocked.
import { Capacitor } from '@capacitor/core'
import { settings } from '../state'
import { keepIn, remember } from './store'

export interface Video { id: string; title: string; by: string; sec?: number }
/* eslint-disable @typescript-eslint/no-explicit-any */
const q = encodeURIComponent, ID = /^[\w-]{11}$/
export const ytId = (u: string) => /(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([\w-]{11})(?![\w-])/.exec(u)?.[1] ?? null
const get = async (u: string, ms = 9000) => { const r = await fetch(u, { signal: AbortSignal.timeout(ms), referrerPolicy: 'no-referrer', credentials: 'omit' }); if (!r.ok) throw new Error(String(r.status)); return r.json() }
const tidy = (v: Video[]) => { const seen = new Set<string>(); return v.filter(x => ID.test(x.id) && x.title && !seen.has(x.id) && seen.add(x.id)).slice(0, 24) }

// Public front ends that answer search requests from any page. They come and go, so several are kept and the last good one goes first.
type Host = { kind: 'piped' | 'inv'; url: string }
const KNOWN: Host[] = [{ kind: 'piped', url: 'https://api.piped.private.coffee' }, { kind: 'inv', url: 'https://invidious.f5.si' }]
const SPARE: Host[] = ['https://pipedapi.reallyaweso.me', 'https://pipedapi.ducks.party', 'https://pipedapi.nosebs.ru', 'https://piped-api.privacy.com.de'].map(url => ({ kind: 'piped', url }))
export const readPiped = (j: any): Video[] => tidy((j?.items ?? []).filter((x: any) => x.type === 'stream' && !x.isShort).map((x: any) => ({ id: ytId(String(x.url)) ?? '', title: String(x.title ?? ''), by: String(x.uploaderName ?? ''), sec: x.duration > 0 ? x.duration : undefined })))
export const readInvidious = (j: any): Video[] => tidy((Array.isArray(j) ? j : []).filter((x: any) => x.type === 'video').map((x: any) => ({ id: String(x.videoId), title: String(x.title ?? ''), by: String(x.author ?? ''), sec: x.lengthSeconds > 0 ? x.lengthSeconds : undefined })))
const ask = async (h: Host, t: string) => { const v = h.kind === 'piped' ? readPiped(await get(`${h.url}/search?q=${q(t)}&filter=videos`)) : readInvidious(await get(`${h.url}/api/v1/search?q=${q(t)}&type=video`)); if (!v.length) throw new Error('empty'); keepIn('rit.yt', h); return v }
const found = async (): Promise<Host[]> => (await get('https://api.invidious.io/instances.json?sort_by=api,type', 6000)).filter(([, d]: any) => d?.api && d?.cors && d?.type === 'https').slice(0, 5).map(([, d]: any): Host => ({ kind: 'inv', url: String(d.uri).replace(/\/$/, '') }))

const cache = new Map<string, Video[]>()
export async function searchYouTube(text: string): Promise<Video[]> {
  const t = text.trim(), hit = cache.get(t)
  if (hit) return hit
  const keep = (v: Video[]) => { cache.set(t, v); return v }
  const key = settings.get().ytKey
  let why = ''
  if (key) try {
    const d = new DOMParser()
    return keep(tidy((await get(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=24&q=${q(t)}&key=${q(key)}`)).items.map((v: any) => ({ id: v.id.videoId, title: d.parseFromString(v.snippet.title, 'text/html').body.textContent ?? '', by: v.snippet.channelTitle }))))
  } catch (e) { why = /^4/.test((e as Error).message) ? ' Your YouTube key was refused or has reached its daily limit.' : '' }
  const last = remember<Partial<Host>>('rit.yt', {}), first = [...(last.url && last.kind ? [last as Host] : []), ...KNOWN.filter(h => h.url !== last.url)]
  let empty = 0
  const any = (hs: Host[]) => Promise.any(hs.map(h => ask(h, t).catch(e => { if ((e as Error).message === 'empty') empty++; throw e })))
  try { return keep(await any(first)) } catch { /* try the rest */ }
  try { return keep(await any([...SPARE, ...(await found().catch(() => []))])) } catch { /* nothing answered */ }
  if (empty) return []
  throw new Error(navigator.onLine === false ? 'You’re offline. YouTube needs a connection.' : `YouTube search isn’t answering right now.${why} Browse YouTube below, or paste a video’s link.`)
}

/** Opens YouTube itself inside the app. Resolves with the video the player picked, or null. */
export async function browseYouTube(text = ''): Promise<string | null> {
  if (window.rit) { const u = await window.rit.browseYouTube(text); return u ? ytId(u) : null }
  const url = text ? `https://m.youtube.com/results?search_query=${q(text)}` : 'https://m.youtube.com/'
  if (Capacitor.isNativePlatform()) {
    const { InAppBrowser, DefaultWebViewOptions } = await import('@capacitor/inappbrowser')
    return new Promise(done => {
      let id: string | null = null, over = false
      const end = () => { if (over) return; over = true; void InAppBrowser.removeAllListeners(); done(id) }
      void (async () => {
        await InAppBrowser.addListener('browserPageNavigationCompleted', d => { const v = ytId(d.url ?? ''); if (v && !over) { id = v; void InAppBrowser.close().catch(() => {}); end() } })
        await InAppBrowser.addListener('browserClosed', end)
        await InAppBrowser.openInWebView({ url, options: { ...DefaultWebViewOptions, showURL: false, closeButtonText: 'Back to RitPiano' } })
      })().catch(end)
    })
  }
  open(url.replace('m.youtube', 'www.youtube'), '_blank', 'noopener')
  return null
}
export const canBrowse = () => !!window.rit || Capacitor.isNativePlatform()
