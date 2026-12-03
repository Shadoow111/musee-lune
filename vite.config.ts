import { defineConfig } from 'vite';

// base relative : le build fonctionne aussi dans un sous-dossier (GitHub Pages).
export default defineConfig({
  base: './',
  server: { port: 5173 },
});
