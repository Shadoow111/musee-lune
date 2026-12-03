# litha-loader ☕

Un indicateur de chargement en **fenêtre modale** : une machine à café **Litha Espresso** remplit un verre de café pendant que votre application travaille. Quand le chargement est terminé, le café est prêt et la fenêtre peut se fermer.

- JavaScript pur, **aucune dépendance**, aucun framework.
- **Durée indéterminée** (le verre se remplit doucement) ou **progression réelle** de 0 à 100 %.
- **Accessible** : `role="dialog"`, barre `role="progressbar"` avec `aria-valuenow`, annonces `aria-live`, focus gardé dans la fenêtre puis rendu à l'élément précédent, Échap pour fermer une fois prêt.
- Respecte **`prefers-reduced-motion`** : plus de jet animé ni de vapeur, remplissage sans mouvement continu.
- **Responsive** et **personnalisable** (couleurs, textes, fermeture automatique).

Démo en ligne : https://shadoow111.github.io/musee-lune/litha-demo.html

## Installation

```sh
npm install litha-loader
```

Ou sans outil de build :

```html
<script type="module">
  import { LithaLoader } from 'https://cdn.jsdelivr.net/npm/litha-loader@1/index.js';
</script>
```

## Utilisation

```js
import { LithaLoader } from 'litha-loader';

const loader = new LithaLoader();

// 1. Durée indéterminée
loader.ouvrir('Chargement des données…');
await fetch('/api/donnees');
loader.terminer(); // café prêt, bouton « Déguster »

// 2. Progression réelle
loader.ouvrir();
for (let i = 0; i <= 100; i += 10) {
  loader.progression(i); // à 100, le café est prêt automatiquement
  await travail();
}

// 3. Le temps d'une promesse
const resultat = await loader.pendant(fetch('/api/lourd'), 'Patience…');

// Fermer à tout moment, et réagir à la fermeture
loader.on('fermeture', ({ pret }) => console.log('fermé, café prêt :', pret));
loader.fermer();
```

## API

| Méthode | Rôle |
|---|---|
| `new LithaLoader(options?)` | Crée le loader (rien n'est affiché). |
| `ouvrir(titre?)` | Affiche la fenêtre, en mode durée indéterminée. |
| `progression(n)` | Progression réelle de 0 à 100. À 100, appelle `terminer()`. |
| `terminer()` | Café prêt : vapeur, message, bouton de fermeture. |
| `fermer()` | Ferme la fenêtre et rend le focus. |
| `on('fermeture', f)` | `f({ pret })` est appelée à la fermeture. |
| `pendant(promesse, titre?)` | Ouvre, attend la promesse, termine. Renvoie son résultat. |
| `ouvert` | `true` si la fenêtre est affichée. |

## Personnalisation

```js
new LithaLoader({
  titre: 'Préparation de votre café…',
  texteEnCours: 'Extraction en cours',
  textePret: 'Votre café est prêt !',
  texteFermer: 'Déguster',
  fermetureAuto: 1500, // ferme seul 1,5 s après terminer()
  fermerAvecEchap: true,
  conteneur: document.body,
  couleurs: {
    machine: '#2b2523',
    accent: '#c8782a',
    creme: '#f3e3c3',
    cafe: '#4a2a17',
    mousse: '#d9a66b',
  },
});
```

Les styles sont injectés une seule fois, avec des classes préfixées `litha-` pour ne pas entrer en conflit avec votre CSS.

## Licence

MIT
