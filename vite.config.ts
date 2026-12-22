import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './', // relative URLs, so the build runs from any path or host
  plugins: [
    react(),
    VitePWA({
      injectRegister: null, // src/pwa.ts registers it
      workbox: { globPatterns: ['**/*.{html,js,css,svg,png}'] },
      manifest: {
        name: 'Saltwick Sixes',
        short_name: 'Saltwick',
        description: 'A 3D seaside cricket adventure.',
        lang: 'en',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#0a4a59',
        theme_color: '#0a4a59',
        categories: ['games', 'sports'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { include: ['src/**/*.test.ts'] },
  build: { assetsInlineLimit: 60_000, chunkSizeWarningLimit: 900 },
});
