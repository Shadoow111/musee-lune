# Modèle de rapport GreenSkill

## Projet analysé
Nom, lien, langage, portion analysée, usage réel retenu (ex. « page ouverte 30 min par visiteur »).

## Méthode de mesure
Outil, durée, nombre de répétitions, machine.

## Problèmes détectés
| # | Fichier:ligne | Problème | Pourquoi ça consomme | Fréquence d'exécution | Corrigé ? |
|---|---|---|---|---|---|

Indiquer aussi les signalements du scanner écartés après lecture (faux positifs), et pourquoi.

## Résultats
| Mesure | Avant (médiane, min–max) | Après | Gain |
|---|---|---|---|

## Estimation énergétique
Hypothèses (puissance par cœur, durée d'utilisation, nombre d'utilisateurs) puis calcul.

## Coût de l'analyse
- Tokens d'entrée : …  (skill, scanner, code lu)
- Tokens de sortie : … (explications, corrections)
- Hypothèse `E_token` et point d'équilibre.

## Limites
Ce qui n'a pas été mesuré, incertitudes, effets non captés (GPU, réseau).
