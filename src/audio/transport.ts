// One playback interface for audio files, video files and YouTube.
import { audio, bus, ready } from './engine'

export interface Transport {
  duration: number; playing: boolean
  canPitch: boolean
  time(): number
  play(): void; pause(): void; seek(t: number): void
  setRate(r: number): void; setPitch(semitones: number): void; setLoop(l: [number, number] | null): void
  onState?: () => void
  dispose(): void
}

export class FileTransport implements Transport {
  playing = false; canPitch = true; duration: number; onState?: () => void
  private node!: AudioWorkletNode; private t = 0; private at = 0; private rate = 1
  private constructor(buf: AudioBuffer, private video: HTMLVideoElement | null) { this.duration = buf.duration }
  static async create(buf: AudioBuffer, video: HTMLVideoElement | null = null) {
    await ready()
    const c = audio(), f = new FileTransport(buf, video)
    f.node = new AudioWorkletNode(c, 'stretch', { numberOfInputs: 0, outputChannelCount: [2] })
    f.node.connect(bus.song)
    const ch = Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, i) => buf.getChannelData(i).slice())
    f.node.port.postMessage({ load: ch }, ch.map(x => x.buffer))
    f.node.port.onmessage = ({ data }) => {
      if (data.t !== undefined) { f.t = data.t; f.at = c.currentTime }
      if (data.ended) { f.playing = false; f.syncVideo(); f.onState?.() }
      if (data.looped) f.syncVideo(true)
      if (f.playing) f.syncVideo()
    }
    if (video) video.muted = true
    return f
  }
  private syncVideo(force = false) {
    const v = this.video
    if (!v) return
    v.playbackRate = this.rate
    if (force || Math.abs(v.currentTime - this.time()) > 0.15) v.currentTime = this.time()
    if (this.playing && v.paused) void v.play().catch(() => {})
    if (!this.playing && !v.paused) v.pause()
  }
  time() { return Math.min(this.duration, Math.max(0, this.t + (this.playing ? Math.min(0.08, audio().currentTime - this.at) * this.rate : 0) - (audio().outputLatency || 0) * (this.playing ? this.rate : 0))) }
  play() { if (this.time() > this.duration - 0.1) this.seek(0); this.playing = true; this.at = audio().currentTime; this.node.port.postMessage({ play: true }); this.syncVideo(); this.onState?.() }
  pause() { this.t = this.time(); this.playing = false; this.node.port.postMessage({ play: false }); this.syncVideo(); this.onState?.() }
  seek(t: number) { this.t = Math.max(0, Math.min(this.duration, t)); this.at = audio().currentTime; this.node.port.postMessage({ seek: this.t }); this.syncVideo(true); this.onState?.() }
  setRate(r: number) { this.rate = r; this.node.port.postMessage({ tempo: r }); this.syncVideo() }
  setPitch(n: number) { this.node.port.postMessage({ pitch: 2 ** (n / 12) }) }
  setLoop(loop: [number, number] | null) { this.node.port.postMessage({ loop }) }
  dispose() { this.playing = false; this.video?.pause(); this.node.port.postMessage({ play: false, close: true }); this.node.disconnect() }
}

interface YTPlayer { getCurrentTime(): number; getDuration(): number; playVideo(): void; pauseVideo(): void; seekTo(t: number, a: boolean): void; setPlaybackRate(r: number): void; destroy(): void; getVideoData(): { title: string; author: string } }
declare global { interface Window { YT?: { Player: new (el: HTMLElement, o: object) => YTPlayer }; onYouTubeIframeAPIReady?: () => void; rit?: { desktop: true; platform: string; browseYouTube(text?: string): Promise<string | null> } } }
let api: Promise<void> | null = null
const loadYT = () => (api ??= new Promise<void>((ok, no) => {
  if (window.YT?.Player) { ok(); return }
  window.onYouTubeIframeAPIReady = () => ok()
  const s = document.createElement('script')
  s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { api = null; no(new Error('YouTube could not be reached. Check your connection.')) }
  document.head.append(s)
}))
export class VideoBlocked extends Error {}
const YT_ERR: Record<number, string> = { 2: 'That YouTube link isn’t valid.', 5: 'YouTube couldn’t play this video here.', 100: 'This video was removed or is private.', 101: 'The owner doesn’t allow this video to play in other apps. Try another upload of the song.', 150: 'The owner doesn’t allow this video to play in other apps. Try another upload of the song.', 153: 'YouTube refused to play the video in this app.' }

export class YouTubeTransport implements Transport {
  playing = false; canPitch = false; duration = 0; onState?: () => void; onEnded?: () => void
  private p!: YTPlayer; private loop: [number, number] | null = null; private iv = 0; private base = 0; private at = 0; private rate = 1
  title = ''; author = ''
  static async create(el: HTMLElement, id: string) {
    await Promise.race([loadYT(), new Promise<never>((_, no) => setTimeout(() => no(new Error('YouTube is taking too long to answer. Check your connection and try again.')), 20000))])
    const y = new YouTubeTransport()
    await new Promise<void>((ok, no) => {
      y.p = new window.YT!.Player(el, {
        videoId: id, width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0, origin: location.origin },
        events: {
          onReady: () => ok(),
          onError: (e: { data: number }) => no(new VideoBlocked(YT_ERR[e.data] ?? 'YouTube could not play this video.')),
          onStateChange: (e: { data: number }) => { y.playing = e.data === 1; y.duration = y.p.getDuration() || y.duration; y.mark(); y.onState?.(); if (e.data === 0) y.onEnded?.() },
        },
      })
    })
    y.duration = y.p.getDuration()
    const d = y.p.getVideoData(); y.title = d.title; y.author = d.author
    y.iv = window.setInterval(() => { y.mark(); if (y.loop && y.playing && y.time() >= y.loop[1]) y.seek(y.loop[0]) }, 50)
    return y
  }
  /** YouTube reports time in coarse steps; interpolate between them. */
  private mark() { const t = this.p.getCurrentTime(); if (t !== this.base) { this.base = t; this.at = performance.now() } }
  time() { return this.base + (this.playing ? Math.min(0.4, (performance.now() - this.at) / 1000) * this.rate : 0) }
  play() { this.p.playVideo() }
  pause() { this.p.pauseVideo() }
  seek(t: number) { this.p.seekTo(t, true); this.base = t; this.at = performance.now(); this.onState?.() }
  setRate(r: number) { this.rate = r; this.p.setPlaybackRate(r) }
  setPitch() { /* YouTube audio can't be pitch-shifted; the piano shifts instead. */ }
  setLoop(l: [number, number] | null) { this.loop = l }
  dispose() { clearInterval(this.iv); this.p.destroy() }
}
