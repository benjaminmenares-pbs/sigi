import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      // El registro lo hace src/lib/serviceWorker.ts, que además recarga cuando llega una
      // versión nueva. El script que inyecta el plugin solo registra y nunca recarga.
      injectRegister: null,
      includeAssets: ['favicon.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Sigi',
        short_name: 'Sigi',
        description: 'Gastos, presupuestos e ingresos en pareja',
        lang: 'es-CL',
        theme_color: '#713600',
        background_color: '#FDFBD4',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        importScripts: ['/push-sw.js'],
      },
      devOptions: { enabled: true, type: 'module' },
    }),
  ],
})
