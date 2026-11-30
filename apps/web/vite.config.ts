import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

// In development the app container (compose.dev.yaml) serves /api and /game on localhost:8080.
export default defineConfig({
  plugins: [vue(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:8080',
      '/up': 'http://127.0.0.1:8080',
      '/game': { target: 'http://127.0.0.1:8080', ws: true },
    },
  },
  // Pre-bundle what only lazily loaded routes import, so the dev server never has to re-optimise mid-session
  // (that left /dev/race with a 504 "Outdated Optimize Dep").
  optimizeDeps: { include: ['phaser', '@colyseus/sdk'] },
  build: {
    chunkSizeWarningLimit: 2000,
  },
});
