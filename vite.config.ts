import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate', injectRegister: null,
    includeAssets: ['icon.svg', 'icon-192.png', 'icon-512.png', 'worklets.js'],
    workbox: { globPatterns: ['**/*.{js,mjs,css,html,woff2,pno,svg,png}'], maximumFileSizeToCacheInBytes: 5e6 },
    manifest: {
      name: 'RitPiano', short_name: 'RitPiano', description: 'Learn piano in every key, and play along with the chords of any song.',
      display: 'standalone', start_url: './', scope: './', background_color: '#15171c', theme_color: '#15171c', orientation: 'any', categories: ['music', 'education'],
      icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
      share_target: { action: './', method: 'GET', enctype: 'application/x-www-form-urlencoded', params: { title: 'title', text: 'text', url: 'url' } },
    },
  })],
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30000 },
})
