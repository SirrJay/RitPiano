import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/hanken-grotesk'
import '@fontsource/noto-music/music-400.css'
import './styles.css'
import { Component, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { audio } from './audio/engine'
import './audio/rack'
import { ytId, ytSong } from './services/songs'
import { openSong } from './views/Songs'

// A link shared into the app (Android share sheet, or ?url=…) opens straight in the player.
const shared = new URLSearchParams(location.search), link = [shared.get('url'), shared.get('text')].map(s => ytId(s ?? '')).find(Boolean)
if (link) { history.replaceState(null, '', location.pathname); openSong(ytSong(link, shared.get('title') ?? undefined)) }

class Guard extends Component<{ children: ReactNode }, { e: Error | null }> {
  state = { e: null as Error | null }
  static getDerivedStateFromError(e: Error) { return { e } }
  render() { return this.state.e ? <div className="page"><h1>Something went wrong</h1><p>Your songs and progress are safe. Reload to continue.</p><p className="small mute">{this.state.e.message}</p><button className="btn go" style={{ justifySelf: 'start' }} onClick={() => { location.hash = ''; location.reload() }}>Reload</button></div> : this.props.children }
}
createRoot(document.getElementById('root')!).render(<Guard><App /></Guard>)
// Offline support for the web version. Installed apps already carry their files, and a cache would hold back updates.
const native = !!window.rit || !!(window as { Capacitor?: { isNativePlatform?(): boolean } }).Capacitor?.isNativePlatform?.()
if (import.meta.env.PROD && !native && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js').catch(() => {})

// Fetch the piano samples up front so the very first note is a real piano.
setTimeout(audio, 300)
