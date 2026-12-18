import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// En desarrollo, las rutas del servicio van al servidor Python local (uvicorn en :8080).
const target = 'http://localhost:8080';

export default defineConfig({
  plugins: [svelte()],
  base: './',
  server: {
    proxy: {
      '/api': target,
      '/config.json': target,
      '/ws': { target: target.replace('http', 'ws'), ws: true },
    },
  },
});
