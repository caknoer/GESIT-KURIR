import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/GESIT-LITE/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'pwa.svg'],
      manifest: {
        name: 'GESIT Lite',
        short_name: 'GESIT',
        description: 'Pencatatan paket kurir sederhana dan offline.',
        theme_color: '#101827',
        background_color: '#f4f6fa',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/GESIT-LITE/',
        start_url: '/GESIT-LITE/',
        icons: [
          { src: '/GESIT-LITE/pwa.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        navigateFallback: 'index.html'
      }
    })
  ]
});