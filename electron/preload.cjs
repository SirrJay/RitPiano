const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('rit', { desktop: true, platform: process.platform, browseYouTube: text => ipcRenderer.invoke('browse-youtube', String(text ?? '').slice(0, 200)) })
