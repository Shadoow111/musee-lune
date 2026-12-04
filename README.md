# Musée sur la Lune

🎬 **Trailer (59 s)** : [docs/trailer-musee-sur-la-lune.mp4](docs/trailer-musee-sur-la-lune.mp4)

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

ZQSD ou flèches : se déplacer. E : interagir. Clic gauche : se téléporter (après le dôme 2046). Molette : zoom.

## Défi « Une IA vous interroge » : l'inspecteur T.U.R.I.N.G.
Dans le hub, au sud-ouest du socle d'arrivée : le robot en imperméable derrière son bureau (touche E). Il pose 6 questions et analyse comment chaque réponse arrive (frappe ou collage), comment elle est écrite (tics d'IA, marques humaines) et ce qu'elle dit (heure réelle, mot à l'envers, cohérence de l'âge), puis rend un verdict argumenté avec une probabilité. Aucun modèle de langage : tout tourne dans le navigateur.
Document de rendu (stratégie, limites, deux conversations de test avec leurs verdicts) : [docs/une-ia-vous-interroge.pdf](docs/une-ia-vous-interroge.pdf) · Vidéo de démonstration (1 min 26) : [docs/demo-inspecteur.mp4](docs/demo-inspecteur.mp4)

## Ta réussite de 2046
Dans le dôme final, avant de passer le portail, le joueur construit en voxels la réussite qu'il veut accomplir, avec l'**Atelier du futur** : éditeur 3D, grille 12 × 12 × 12, 16 couleurs dont 3 lumineuses, symétrie, annulation. Il lui donne un nom et une phrase.
L'œuvre est exposée sur un socle tournant du dôme final et dans la **vitrine du futur** du hub. L'écran de fin propose un **lien de partage** : l'œuvre y est entièrement encodée (environ 200 caractères), sans serveur. Un ami qui ouvre le lien la voit exposée dans la vitrine de son propre hub.

## Défi « Bug dans la matrice » : document explicatif

> ⚠️ **Divulgâchage.** Cette section décrit toutes les incohérences cachées du jeu. À lire après l'évaluation.
>
> Version PDF : [docs/bug-dans-la-matrice.pdf](docs/bug-dans-la-matrice.pdf)

**Le projet.** *Musée sur la Lune* est un jeu d'exploration en 3D voxel (Three.js, TypeScript) jouable dans le navigateur. Le joueur visite un musée des réussites de l'humanité (2006 à 2046) installé sur une base lunaire, dôme après dôme, guidé par des robots. Tous les habitants de la base sont des robots, et les seuls êtres vivants sont des chèvres, suivies par les colliers connectés CHÈVRE-TRACK.

**Nombre d'incohérences : 3**, reliées entre elles et signalées par **3 indices** donnés par les robots.

### 1. Le chat photoréaliste qui bêle
- **Où :** dehors, sur le régolithe, juste devant la paroi vitrée sud du hub. On le voit depuis l'intérieur en dézoomant.
- **Ce qui cloche :**
  - **son rendu** : c'est le seul objet non-voxel du jeu. Il a des volumes lisses, une fourrure tigrée en couches de poils, des yeux vernis à pupille fendue et des moustaches, au milieu d'un monde entièrement cubique ;
  - **sa présence** : il se promène sans casque dans le vide spatial, alors que les chèvres dehors portent toutes une combinaison ;
  - **son cri** : quand on clique dessus, il ne miaule pas, il **bêle** (bêlement synthétisé, avec le chevrotement caractéristique). Il se fige alors, couche les oreilles, fouette de la queue et fixe la caméra, comme s'il savait qu'on l'observe.
- **Intention :** un objet qui « n'a pas été converti » dans le moteur du monde, comme une texture chargée depuis une autre réalité. Il paraît normal tant qu'on ne compare pas son rendu au reste. Ses mouvements, très réalistes (marche au pas diagonal, respiration, toilette, sieste en « pain », clignements lents, tête qui suit le joueur), le rendent d'autant plus troublant.
- **Indice :** la robot Inès : « Il y a un chat dehors. Sans casque. J'ai signalé l'anomalie trois fois. Ticket fermé : *comportement attendu*. »

### 2. Minou, la quinzième « chèvre » de CHÈVRE-TRACK
- **Où :** la console CHÈVRE-TRACK du hub (pupitre, touche E).
- **Ce qui cloche :**
  - la console suit 15 chèvres, mais la base n'en compte que 14 ;
  - **Minou** est déclarée « Chèvre astronaute », mais ses constantes sont celles d'un **chat** : environ 145 bpm au repos (une chèvre est à 70–90), et 38,6 °C ;
  - son **oxygène reste toujours à 100 %**, alors qu'elle n'a pas de casque. Même un dépassement simulé remonte aussitôt ;
  - sur la carte, son point est exactement là où se promène le chat.
- **Intention :** une contradiction dans les données affichées, qui relie l'objet connecté au monde. Un joueur attentif compare les courbes de Minou à celles des autres chèvres, va voir l'endroit indiqué… et trouve un chat.
- **Indice :** le robot Sacha : « CHÈVRE-TRACK suit quinze chèvres. J'en ai compté quatorze. Je recompte depuis mardi. »

### 3. Le Konami code et le tir au pigeon
- **Où :** n'importe où dans la base, en tapant **↑ ↑ ↓ ↓ ← → ← →**.
- **Ce qui se passe :**
  - un message d'erreur système annonce une « carabine importée d'une autre réalité » ;
  - le personnage reçoit une carabine pour **30 secondes**, et un chrono qui « glitche » s'affiche ;
  - un clic tire sur les drones de surveillance. Un drone touché explose, puis **revient 3 secondes plus tard sous forme de pigeon**, 2,6 fois plus rapide : c'est un tir au pigeon ;
  - à la fin du temps, l'arme disparaît et les pigeons **redeviennent des drones**. Le système affiche : « Correctif appliqué. Il n'y a jamais eu de pigeons ici. »
- **Intention :** suggérer que les drones ne sont qu'un « habillage » posé sur autre chose. Le correctif qui efface les traces, et le message qui nie l'évidence, entretiennent le doute plutôt que de le dissiper.
- **Indice :** le robot Okafor : « Une suite de touches traîne dans ma mémoire depuis 1986 : ↑ ↑ ↓ ↓ ← → ← →. Je ne sais pas à quoi elle sert. Les drones, eux, ont l'air de le savoir. »

### Démarche d'enquête prévue
1. Les robots du hub glissent les indices au fil de leurs répliques : on parle à chacun plusieurs fois.
2. La console CHÈVRE-TRACK donne une piste chiffrée : Minou, ses constantes impossibles et sa position.
3. On va à l'endroit indiqué, on trouve le chat, on clique… et il bêle.
4. Le code donné par Okafor révèle la nature des drones.

Tout est généré par le code : modèles, textures et sons sont synthétisés, sans aucune ressource externe.
