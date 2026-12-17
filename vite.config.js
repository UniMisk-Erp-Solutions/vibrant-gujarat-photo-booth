import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { localApiOnly } from './dev/localApiOnly.js';
import { startBackend } from './dev/startBackend.js';

const backend = { target: 'http://127.0.0.1:8000', changeOrigin: true };
// /d/ holds the download pages a QR code opens
const proxy = { '/api': backend, '^/d/': backend };

export default defineConfig({
  plugins: [
    react(),
    localApiOnly(),
    startBackend(),
    VitePWA({
      // The app applies updates itself, only between visitors (pwaService.js)
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: '/',
        name: 'Vibrant Gujarat Photo Booth',
        short_name: 'Gujarat Booth',
        description: 'Take home a memory of Gujarat.',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#244A3B',
        background_color: '#FAF7F0',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      // Only the files of the build are cached. There is deliberately no
      // runtime caching: photos, results, links and API responses are never
      // stored by the service worker.
      workbox: {
        globPatterns: ['**/*.{html,js,css,woff2,webp,svg,png}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/d\//],
      },
    }),
  ],
  // The app and the Python backend share one address, so no CORS is needed
  server: { port: 5173, proxy },
  preview: { port: 4173, strictPort: true, proxy },
});
