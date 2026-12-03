# Musée sur la Lune

Jeu d’exploration et d’énigmes en 3D voxel dans un musée lunaire (Nuit de l’Info 2026). Three.js, TypeScript et Vite. Licence MIT.
Tous les modèles voxel sont construits cube par cube dans le code (`src/world/models.ts`, `src/world/WorldRenderer.ts`).

## Lancer

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # site statique dans dist/
```

Options de test dans l'URL : `?zone=2016` (démarrer dans un dôme), `?debug` (collisions), `?vue` (carte entière), `?reset` (nouvelle partie), `?fps` (images par seconde dans le titre).

## Contrôles

ZQSD ou flèches : se déplacer. E : interagir. F : propulseur (après le dôme 2016). Clic gauche : se téléporter (après le dôme 2046). Molette : zoom.
