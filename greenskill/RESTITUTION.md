# Défi GreenSkill · Restitution

**Le skill** : [`.claude/skills/greenskill-analyser/`](../.claude/skills/greenskill-analyser/) (skill Claude : `SKILL.md`, catalogues de motifs par langage, scanner, outil de mesure, modèle de rapport).
Il s'active quand on dit « réduis la consommation de… » ou avec `/greenskill-analyser [chemin]`.

**Installation** : le dossier est déjà au bon endroit pour ce projet (Claude Code charge les skills de `.claude/skills/`). Pour l'avoir dans tous ses projets : copier `greenskill-analyser/` dans `~/.claude/skills/`.

## Ce que fait le skill
1. **Cadrer** la portion de code et l'usage réel.
2. **Repérer vite** avec `scripts/scan.mjs` : 18 règles (JavaScript/TypeScript, Python, C#, Java, SQL), avec repérage approximatif des boucles et du code exécuté à chaque image pour classer par gravité. L'IA ne lit ensuite que les lignes signalées, ce qui économise des tokens.
3. **Mesurer avant** avec `scripts/mesurer-page.mjs` (Chrome sans interface, protocole DevTools : temps CPU de script et de tâches par seconde, mémoire JS, images par seconde), 3 répétitions.
4. **Corriger** du plus rentable au moins rentable, sans changer le comportement.
5. **Mesurer après** dans les mêmes conditions, et comparer le gain au coût de l'analyse en tokens.

## Projet analysé : Musée sur la Lune (ce dépôt, open source, licence MIT)
Jeu 3D voxel (Three.js, TypeScript), 5 255 lignes. Usage réel retenu : une page ouverte longtemps par chaque visiteur, avec une boucle de rendu qui tourne en continu. C'est elle, le chemin chaud.

### Problèmes détectés (scanner, puis vérification en lisant le code)
| # | Fichier | Problème | Pourquoi ça consomme | Corrigé |
|---|---|---|---|---|
| 1 | `src/Game.ts` (boucle de rendu) | Rendu à la fréquence de l'écran (106 à 144 images/s), même onglet caché | CPU et GPU travaillent 2 à 2,4 fois plus que nécessaire pour un jeu d'exploration | Oui : 60 images/s, pause quand l'onglet est caché |
| 2 | `src/Game.ts` `etincelles()` | Un matériau GPU créé puis détruit **pour chaque particule** (centaines par seconde) | Allocations, recherche de programme GPU, ramasse-miettes | Oui : un matériau partagé par couleur |
| 3 | `src/world/Bataille.ts` | Idem pour chaque obus | Idem | Oui : un matériau par camp |
| 4 | `src/Game.ts` | `scene.traverse` de toute la scène toutes les 20 images | Parcours de ~2 000 objets pour rien | Oui : courbure appliquée une fois, à l'ajout |
| 5 | `src/engine/voxel.ts` | Clé de voxel en chaîne `` `${x},${y},${z}` `` créée à chaque accès | Des centaines de milliers de chaînes au chargement | Oui : clé numérique |
| 6 | `src/Game.ts` `majCamera()` | 3 `new Vector3` à chaque image | Allocations inutiles | Oui : vecteurs temporaires réutilisés |

Signalements écartés après lecture (faux positifs) : `requestAnimationFrame` ponctuels (une seule image, `Interface.ts`), créations de matériaux au chargement (exécutées une seule fois), `includes`/`find` sur de petites listes.

### Résultats mesurés
Mesure : `mesurer-page.mjs`, 20 s de jeu après 8 s de stabilisation, 3 répétitions, même machine (Chrome sans interface, Windows 11). Fichiers bruts dans [`mesures/`](mesures/).

| Mesure | Avant (médiane, min–max) | Après | Gain |
|---|---|---|---|
| CPU JavaScript (ms par seconde de jeu) | 212 (201–221) | **126** (124–129) | **−40 %** |
| CPU total du fil principal (ms/s) | 228 (215–237) | **141** (139–144) | **−38 %** |
| Images calculées par seconde | 106 | 60 | −43 % (autant de travail GPU en moins) |
| Mémoire JS (Mo) | 33 (23–57, forte oscillation) | 34 (34–36, stable) | moins de ramasse-miettes |
| Temps de chargement (ms) | 1 179 (1 125–1 186) | **981** (975–1 026) | **−17 %** |

**Répartition honnête des gains.** Une mesure de contrôle de la version corrigée **sans plafond de cadence** (`?sanslimite`) donne 204 ms/s pour 104 images/s, soit 1,96 ms par image contre 2,00 ms avant. Conclusions :
- le gain CPU de 40 % vient presque entièrement du **plafond à 60 images/s** (correction 1) ;
- les corrections 2, 3, 4 et 6 n'ont pas d'effet CPU mesurable (environ 2 %, dans le bruit), mais **réduisent la mémoire** : 21 Mo contre 33 Mo en médiane dans cette mesure de contrôle, sans les grandes oscillations dues au ramasse-miettes ;
- la correction 5 explique le **gain au chargement** (−17 %).
- Non mesuré mais certain : **onglet caché = 0 calcul et 0 rendu**, au lieu d'une boucle qui continuait.

### Estimation énergétique
Hypothèse : 10 W par cœur de CPU sollicité (ordinateur portable récent), GPU non compté.
- Gain : 87 ms de CPU par seconde, soit 0,087 × 10 W ≈ **0,9 W par visiteur**, tant que le jeu est ouvert.
- Une heure de jeu : ≈ **0,9 Wh économisés par visiteur**, plus le travail GPU en moins (−43 % d'images) et l'arrêt total en arrière-plan.

## Coût de l'analyse en tokens
Estimation à partir de la taille réelle des contenus (environ 4 caractères par token) :

| Poste | Taille | Tokens |
|---|---|---|
| Instructions du skill (`SKILL.md` + `motifs-javascript.md` + `methode-mesure.md`) | 10 500 car. | ≈ 2 600 |
| Sortie du scanner | 4 700 car. | ≈ 1 200 |
| Lecture ciblée du code signalé (19 signalements graves × ~30 lignes) | ≈ 25 600 car. | ≈ 6 400 |
| Résultats de mesure | ≈ 4 800 car. | ≈ 1 200 |
| **Entrée** | | **≈ 11 400** |
| Corrections écrites (diff) | 10 500 car. | ≈ 2 600 |
| Explications et rapport | ≈ 10 000 car. | ≈ 2 500 |
| **Sortie** | | **≈ 5 100** |
| **Total** | | **≈ 16 500 tokens** (hors contexte fixe de la session) |

**Le scanner divise le coût de lecture par 5 environ.** Lire tout le code du jeu (228 000 caractères) aurait coûté ≈ 57 000 tokens d'entrée, contre ≈ 7 600 pour la sortie du scanner et la lecture ciblée.

### Point d'équilibre
L'énergie par token n'est pas publiée de façon fiable. On prend donc deux hypothèses explicites, d'après des ordres de grandeur publics de quelques dixièmes de Wh par requête de chatbot :
- **Hypothèse basse**, 0,0003 Wh par token : 16 500 tokens ≈ 5 Wh, **compensés après ≈ 6 heures de jeu cumulées** (tous visiteurs confondus).
- **Hypothèse haute**, 0,003 Wh par token : ≈ 50 Wh, **compensés après ≈ 55 heures de jeu cumulées**.

L'analyse est faite une fois ; le gain est récolté à chaque partie, et le skill se réutilise sur d'autres projets sans être réécrit.

## Autres projets passés au scanner
| Projet | Lignes | Signalements graves | Après lecture |
|---|---|---|---|
| [Site « Musée des Réussites »](https://github.com/Shadoow111/musee-lune) (`nuit-info-2026/js`) | 973 | 4 | Faux positifs : `majEntete` n'est appelée qu'au changement d'état, pas à chaque image ; le `requestAnimationFrame` est ponctuel. Rien à corriger. |
| Paquet npm `litha-loader` | 312 | 1 | Boucle d'animation active seulement pendant un chargement, arrêtée à la fermeture, et figée si `prefers-reduced-motion`. Acceptable. |

Ces cas montrent l'intérêt de la règle du skill : **le scanner propose, la lecture du code dispose**.

## Limites
- Mesures en Chrome sans interface sur une seule machine. Les valeurs absolues changeront ailleurs, mais les écarts avant/après sont faits dans les mêmes conditions.
- Le GPU et l'écran ne sont pas mesurés. Le gain réel est donc probablement supérieur au gain CPU affiché.
- Le comptage de tokens est une estimation à partir des tailles. Le compteur exact de la session n'est pas exposé ici.
