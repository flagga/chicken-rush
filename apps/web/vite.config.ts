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
  build: {
    chunkSizeWarningLimit: 2000,
  },
});
