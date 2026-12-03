import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// base relative : le build fonctionne aussi dans un sous-dossier (GitHub Pages).
// Deux pages : le jeu et la démo du paquet litha-loader.
export default defineConfig({
  base: './',
  server: { port: 5173 },
  build: {
    rollupOptions: {
      input: {
        jeu: resolve(__dirname, 'index.html'),
        litha: resolve(__dirname, 'litha-demo.html'),
      },
    },
  },
});
