# Musée sur la Lune

Jeu d'exploration et d'énigmes dans un musée lunaire (Nuit de l'Info 2026). Phaser 3, TypeScript et Vite. Licence MIT.
Tous les graphismes sont dessinés par le code (`src/world/textures.ts`).

## Lancer

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # site statique dans dist/
```

Options de test dans l'URL : `?zone=2016` (démarrer dans un dôme), `?debug` (collisions), `?vue` (carte entière).

## Contrôles

ZQSD ou flèches : se déplacer. E : interagir. F : équipement de la fusée. Clic gauche : se téléporter.
