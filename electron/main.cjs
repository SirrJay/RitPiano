// Desktop shell. Serves the built app from a local address so YouTube embeds, storage and microphone access all work.
const { app, BrowserWindow, ipcMain, session, shell, Menu } = require('electron')
const http = require('node:http'), fs = require('node:fs'), path = require('node:path')

const ROOT = path.join(__dirname, '..', 'dist')
const PORT = 41730 // fixed, because saved songs and progress belong to this address
const ORIGIN = `http://localhost:${PORT}`
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.pno': 'application/octet-stream' }
let win

function serve() {
  return new Promise((ok, no) => {
    const s = http.createServer((q, r) => {
      // Only answer this app: a wrong Host header means another site is pointing at us.
      if (q.headers.host !== `localhost:${PORT}`) { r.writeHead(403).end(); return }
      const rel = decodeURIComponent(new URL(q.url, ORIGIN).pathname), file = path.normalize(path.join(ROOT, rel === '/' ? 'index.html' : rel))
      if (!file.startsWith(ROOT + path.sep)) { r.writeHead(403).end(); return }
      fs.readFile(file, (e, d) => { if (e) { r.writeHead(404).end(); return } r.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(d) })
    })
    s.once('error', no); s.listen(PORT, 'localhost', ok)
  })
}
const isApp = u => { try { return new URL(u).origin === ORIGIN } catch { return false } }

function create() {
  win = new BrowserWindow({
    width: 1320, height: 860, minWidth: 380, minHeight: 560, backgroundColor: '#15171c', title: 'RitPiano', autoHideMenuBar: true, icon: path.join(ROOT, 'icon-512.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false },
  })
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) void shell.openExternal(url); return { action: 'deny' } })
  win.webContents.on('will-navigate', (e, u) => { if (!isApp(u)) { e.preventDefault(); if (/^https:/.test(u)) void shell.openExternal(u) } })
  // Bluetooth MIDI: connect to the first MIDI keyboard that answers, or give up after 20 seconds.
  win.webContents.on('select-bluetooth-device', (e, list, pick) => { e.preventDefault(); clearTimeout(bt.timer); bt.pick = pick; if (list.length) { bt.pick = null; pick(list[0].deviceId) } else bt.timer = setTimeout(() => { if (bt.pick) { bt.pick = null; pick('') } }, 20000) })
  void win.loadURL(ORIGIN)
}
const bt = { pick: null, timer: null }

/** A normal YouTube window. Choosing a video hands its link back to the app. */
ipcMain.handle('browse-youtube', (e, text) => {
  if (!isApp(e.senderFrame.url)) return null
  return new Promise(done => {
    const y = new BrowserWindow({ parent: win, width: 1100, height: 760, title: 'Choose a video', autoHideMenuBar: true, webPreferences: { sandbox: true, contextIsolation: true, partition: 'persist:youtube' } })
    let sent = false
    const check = (ev, url) => { if (!sent && /^https:\/\/(www|m)\.youtube\.com\/(watch\?|shorts\/)/.test(url)) { sent = true; done(url); setImmediate(() => y.destroy()) } }
    y.webContents.on('did-navigate', check); y.webContents.on('did-navigate-in-page', check); y.webContents.on('did-start-navigation', d => d.isMainFrame && check(null, d.url))
    y.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); y.webContents.setAudioMuted(true)
    y.on('closed', () => { if (!sent) done(null) })
    void y.loadURL(text ? 'https://www.youtube.com/results?search_query=' + encodeURIComponent(String(text)) : 'https://www.youtube.com/')
  })
})

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } })
  app.whenReady().then(async () => {
    const s = session.defaultSession, allow = ['media', 'midi', 'midiSysex', 'display-capture', 'fullscreen', 'clipboard-sanitized-write', 'persistent-storage', 'speaker-selection', 'screen-wake-lock']
    s.setPermissionRequestHandler((wc, p, cb, d) => cb(allow.includes(p) && (isApp(d.requestingUrl) || p === 'fullscreen')))
    s.setPermissionCheckHandler((wc, p, origin) => allow.includes(p) && isApp(origin))
    // "Listen to this tab" captures the app's own sound directly: no picker, no screen-recording permission.
    s.setDisplayMediaRequestHandler((req, cb) => cb(isApp(req.securityOrigin) ? { video: req.frame, audio: req.frame, enableLocalEcho: true } : {}))
    if (process.platform !== 'darwin') Menu.setApplicationMenu(null)
    try { await serve() } catch { const { dialog } = require('electron'); dialog.showErrorBox('RitPiano can’t start', `Another program is using port ${PORT}. Close it and open RitPiano again.`); app.quit(); return }
    create()
    app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) create() })
  })
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
}
