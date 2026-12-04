import { Game } from './Game';
import { LithaLoader } from '../packages/litha-loader/index.js';

// L'écran de chargement du jeu est le loader du défi Litha Espresso, avec la vraie progression
// du chargement (construction de la base, des dômes, compilation des shaders).
const auto = new URLSearchParams(location.search).has('auto'); // tests : on n'attend pas le clic
const loader = new LithaLoader({
  titre: 'Ouverture du musée…',
  texteEnCours: 'Chargement de la base lunaire',
  textePret: 'Le café est prêt. La Lune aussi.',
  texteFermer: 'Entrer dans le musée',
  fermetureAuto: auto ? 1 : 0,
  couleurs: { creme: '#f3e3c3' },
});

(async () => {
  loader.ouvrir();
  const jeu = await Game.creer(document.getElementById('jeu')!, (p) => loader.progression(Math.min(p, 99)));
  (window as unknown as { __chargementMs: number }).__chargementMs = performance.now(); // mesure GreenSkill
  loader.on('fermeture', () => jeu.demarrer());
  loader.terminer();
})();
