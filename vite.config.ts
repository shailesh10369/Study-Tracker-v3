import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'node:path';

// GitHub Pages project sites live under /<repository-name>/.
// The workflow sets VITE_BASE_PATH. Local development keeps the root path.
const base = process.env.VITE_BASE_PATH || '/';

export default defineConfig({
  base,
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('/@supabase/')) return 'supabase';
          if (/\/(framer-motion|motion|motion-dom|motion-utils)\//.test(id)) return 'animation';
          if (/\/(react|react-dom|scheduler|react-router|react-router-dom|@remix-run)\//.test(id))
            return 'react';
          if (id.includes('/@radix-ui/')) return 'radix';
        },
      },
    },
  },
  test: { setupFiles: ['./src/testSetup.ts'] },
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  worker: { format: 'es' },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      // The manifest lives in public/manifest.webmanifest so its URLs can use
      // relative paths, which keeps it valid under any GitHub Pages base path.
      manifest: false,
      includeAssets: ['icons/*.png', 'icons/*.svg', 'offline.html'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,webp,ico,woff2,webmanifest,wasm,data}'],
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/api\//, /\/sky-strike(?:\.html)?(?:\?|$)/],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: false,
        ignoreURLParametersMatching: [/^from$/, /^utm_/, /^fbclid$/],
        // Authenticated Supabase responses are never cached by the service worker.
        runtimeCaching: [],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
  },
});
