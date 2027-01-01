const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('rit', { desktop: true, platform: process.platform, browseYouTube: () => ipcRenderer.invoke('browse-youtube') })
