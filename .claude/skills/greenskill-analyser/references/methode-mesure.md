# Mesurer avant et après

## Règles communes
- Mêmes conditions : même machine, mêmes données, même durée, rien d'autre de lourd en parallèle.
- Au moins 3 mesures ; donner la médiane et l'écart (min–max).
- Mesurer ce que l'utilisateur subit réellement (une page restée ouverte, un traitement complet), pas seulement une micro-fonction.

## Page web ou jeu dans le navigateur
`scripts/mesurer-page.mjs` ouvre la page dans Chrome sans interface, attend qu'elle se stabilise, puis relève sur une durée donnée, via le protocole DevTools :
- **ScriptDuration** : temps CPU passé dans le JavaScript, en ms par seconde de page ouverte ;
- **TaskDuration** : temps CPU total du fil principal (script, rendu, mise en page…), en ms par seconde ;
- **JSHeapUsedSize** : mémoire JavaScript utilisée ;
- **images par seconde** (compteur `requestAnimationFrame` injecté).

```sh
node scripts/mesurer-page.mjs http://localhost:5173/ 20 3   # 20 s de mesure, 3 répétitions
```

Le GPU n'est pas compté par ces métriques : réduire le nombre d'images par seconde ou d'objets dessinés le soulage aussi, ce qui s'ajoute au gain CPU mesuré.

## Fonction ou script
- JavaScript : `performance.now()` autour de N appels, après quelques appels de chauffe.
- Python : `timeit` ou `python -m cProfile -s cumtime`.
- C# : BenchmarkDotNet ; Java : JMH.
- Ligne de commande : `hyperfine 'commande'`.

## Passer du temps CPU à l'énergie (estimation)
Énergie ≈ temps CPU économisé × puissance moyenne d'un cœur sollicité.
- Hypothèse par défaut : **10 W par cœur** sur un ordinateur portable récent (à ajuster selon le matériel).
- 100 ms de CPU économisées par seconde ≈ 0,1 × 10 W = 1 W, soit **1 Wh par heure d'utilisation et par utilisateur**.
Toujours écrire l'hypothèse de puissance à côté du résultat : c'est une estimation, pas une mesure au wattmètre.

## Coût de l'analyse en tokens
Compter les tokens réellement consommés par l'analyse (le compteur de la session si disponible, sinon environ 1 token pour 4 caractères lus ou écrits) :
- entrée : instructions du skill, sortie du scanner, extraits de code lus ;
- sortie : explications, corrections écrites.
L'énergie par token dépend du modèle et du centre de données et n'est pas publiée de façon fiable : la noter comme hypothèse explicite (paramètre `E_token`), et calculer le **point d'équilibre** :

  heures d'utilisation pour compenser = (tokens × E_token) ÷ (gain en W × nombre d'utilisateurs simultanés)
