---
name: greenskill-analyser
description: Détecte et corrige le code qui surconsomme des ressources (CPU, mémoire, entrées/sorties, réseau, GPU) pour réduire l'impact écologique d'un logiciel, puis mesure le gain. À utiliser quand l'utilisateur dit « réduis la consommation de… », « optimise l'impact écologique de… », « rends ce code plus sobre », « éco-conception », ou appelle /greenskill-analyser (avec ou sans chemin). Couvre JavaScript/TypeScript (web, Node, Three.js), Python, C#, Java et SQL.
---

# GreenSkill : analyser et réduire la consommation du code

Objectif : trouver les endroits où le code consomme plus de ressources que nécessaire, les corriger sans changer le comportement, et **prouver le gain par une mesure**, en le comparant au coût de l'analyse elle-même (tokens).

Principe directeur : **mesurer d'abord, optimiser ensuite, mesurer encore.** Une optimisation non mesurée n'est qu'une hypothèse. Et une optimisation sur du code qui ne tourne presque jamais ne rapporte rien : on vise les chemins chauds (boucles, code exécuté à chaque image, à chaque requête, à chaque élément d'une grosse collection).

## Déroulé

### 1. Cadrer (pas plus de 2 questions)
- Quelle portion de code ? Si l'utilisateur donne un fichier ou une fonction, on s'y limite. Sinon, tout le projet.
- Quel usage réel ? (page web ouverte longtemps, script lancé une fois, API très sollicitée…) C'est ce qui décide où est le vrai coût.
Si la réponse est évidente d'après le code, ne pas demander : annoncer l'hypothèse retenue.

### 2. Repérer vite, pour peu de tokens
Lancer le scanner avant de lire le code : il signale les motifs suspects avec fichier et ligne, et évite de lire des fichiers entiers pour rien.

```sh
node <dossier du skill>/scripts/scan.mjs <chemin> [--json]
```

Le scanner fait des hypothèses (expressions régulières, repérage approximatif des boucles et des fonctions appelées à chaque image). **Chaque signalement doit être vérifié en lisant le code autour** : on ne corrige que les vrais problèmes. Lire seulement les lignes signalées et leur fonction, pas le fichier entier.

Pour les motifs que le scanner ne voit pas (architecture, requêtes en cascade, rendu en continu…), consulter le catalogue du langage :
- `references/motifs-javascript.md` (web, Node, Three.js, React)
- `references/motifs-python.md`
- `references/motifs-csharp-java.md`
- `references/motifs-sql-reseau.md` (bases de données, appels réseau, tous langages)

### 3. Mesurer l'état de départ
Choisir une mesure reproductible adaptée au code (voir `references/methode-mesure.md`) :
- page web : `node <dossier du skill>/scripts/mesurer-page.mjs <url> [secondes]` (temps CPU de script et de tâches par seconde, mémoire, images par seconde) ;
- fonction ou script : chronométrer N exécutions (micro-benchmark), en notant la médiane ;
- service : requêtes par seconde et temps CPU par requête.
Toujours mesurer **dans les mêmes conditions** avant et après, et répéter au moins 3 fois.

### 4. Corriger, du plus rentable au moins rentable
Classer les problèmes confirmés par **gain attendu × fréquence d'exécution ÷ risque**. Pour chacun :
- expliquer en une phrase pourquoi il consomme (ex. « un nouveau matériau GPU est créé puis détruit pour chaque particule, 300 fois par seconde ») ;
- appliquer la correction la plus simple qui garde le même comportement ;
- vérifier que le projet compile et que les tests passent.
Ne pas toucher au style, ni réécrire ce qui n'est pas signalé.

### 5. Mesurer le gain et le comparer au coût de l'analyse
Refaire exactement la même mesure. Puis remplir le rapport (`references/rapport.md`) :
- gain par correction (ms de CPU par seconde, Mo de mémoire, requêtes évitées…), avec l'écart entre les mesures ;
- estimation énergétique (avec les hypothèses écrites noir sur blanc) ;
- **coût de l'analyse en tokens** (entrée et sortie) et point d'équilibre : au bout de combien d'heures d'utilisation du code le gain compense-t-il l'analyse.

## Règles
- Ne jamais annoncer un gain sans mesure. Si on ne peut pas mesurer, écrire « gain estimé, non mesuré » et dire pourquoi.
- Ne pas casser le comportement : même résultat, même rendu, mêmes sorties.
- Préférer supprimer du travail inutile (ne pas faire) à faire plus vite.
- Rester économe en tokens : scanner d'abord, lire ciblé, ne pas recopier de gros fichiers dans la réponse.
