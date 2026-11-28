import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

// In development the API (Laravel) and game server run via compose.dev.yaml on localhost.
export default defineConfig({
  plugins: [vue(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:8000',
      '/up': 'http://127.0.0.1:8000',
      '/game': { target: 'http://127.0.0.1:2567', ws: true, rewrite: (path) => path.replace(/^\/game/, '') },
    },
  },
  build: {
    chunkSizeWarningLimit: 2000,
  },
});
