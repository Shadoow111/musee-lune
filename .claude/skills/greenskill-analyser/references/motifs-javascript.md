# Motifs gourmands : JavaScript / TypeScript (web, Node, Three.js)

Chaque motif : ce qui consomme, comment le repérer, la correction type.

## Rendu et animation (le plus gros poste sur une page ouverte longtemps)

- **Boucle de rendu sans limite ni pause.** `requestAnimationFrame` / `renderer.setAnimationLoop` tournent à la fréquence de l'écran (60 à 240 Hz) et continuent quand l'onglet est caché selon les navigateurs et les modes. → Limiter la cadence (ex. 60 i/s pour un jeu, moins pour une animation décorative) et arrêter la boucle sur `document.visibilitychange` quand `document.hidden`.
- **Créer des objets GPU à chaque image ou à chaque particule.** `new THREE.MeshBasicMaterial(...)`, `new THREE.BoxGeometry(...)` dans une fonction appelée souvent : allocation, compilation ou recherche de programme, puis `dispose()`. → Partager les matériaux et géométries (cache par couleur ou par paramètres), ou utiliser `InstancedMesh` / `Points` pour les particules.
- **Allouer des vecteurs dans la boucle.** `new THREE.Vector3()` / `.clone()` à chaque image → pression sur le ramasse-miettes (pauses). → Vecteurs temporaires réutilisés, déclarés une fois hors de la boucle.
- **Parcourir toute la scène régulièrement.** `scene.traverse(...)` toutes les N images pour « rattraper » des objets ajoutés. → Faire le travail une fois, au moment où l'objet est ajouté.
- **Ombres et post-traitements surdimensionnés.** Carte d'ombre 4096², ombres sur des objets invisibles. → Taille adaptée, `castShadow` seulement là où ça se voit.

## Calcul

- **Clés de chaînes construites dans une boucle.** `` map.get(`${x},${y},${z}`) `` dans une triple boucle : une chaîne créée puis jetée à chaque accès. → Clé numérique (`(x + o) + (y + o) * L + (z + o) * L * L`) ou tableau typé.
- **Recherche linéaire dans une boucle.** `tableau.includes / find / indexOf` dans un `for` sur un autre tableau : O(n²). → `Set` ou `Map` construits une fois.
- **Copie profonde par `JSON.parse(JSON.stringify(x))`.** Lent et gourmand. → `structuredClone`, ou ne pas copier.
- **Recalcul du même résultat.** Même calcul pur appelé à chaque image avec les mêmes entrées. → Mémoriser.
- **Concaténation de chaînes en boucle** pour construire un gros texte ou du HTML. → Tableau + `join`, ou `DocumentFragment` pour le DOM.

## DOM

- **Lire puis écrire la mise en page en alternance** (`offsetWidth`, `getBoundingClientRect` puis `style.x = …` dans une boucle) : recalcul forcé à chaque tour. → Lire tout, puis écrire tout.
- **`querySelector` dans une boucle d'animation.** → Garder la référence.
- **`setInterval` de sondage** (vérifier un état toutes les 100 ms). → Événements, `IntersectionObserver`, `ResizeObserver`.

## Réseau et chargement

- **`await fetch` dans une boucle** : requêtes en série. → `Promise.all` avec limite, ou une seule requête groupée côté serveur.
- **Dépendances lourdes pour un petit usage** (bibliothèque entière pour une fonction). → Import ciblé, ou quelques lignes maison.
- **Ressources non compressées / non mises en cache.** Images trop grandes, pas de `Cache-Control`. → Formats modernes, tailles adaptées, cache long sur les fichiers versionnés.

## Node

- **Lecture synchrone de fichiers dans un serveur** (`readFileSync` à chaque requête). → Lire une fois au démarrage ou en asynchrone avec cache.
- **Journaux verbeux en production** (`console.log` dans les chemins chauds). → Niveau de log.
