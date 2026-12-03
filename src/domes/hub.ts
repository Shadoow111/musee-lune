// Le hub, hors progression principale :
//  - la machine Litha Espresso : un café (loader du défi Litha) donne un coup de boost à la marche ;
//  - l'inspecteur T.U.R.I.N.G. : il soupçonne le visiteur d'être une IA (défi « Une IA vous interroge »).

import * as M from '../world/models';
import { HUB } from '../world/mapData';
import { SOL } from '../world/WorldRenderer';
import { progression } from '../systems/Progress';
import { LithaLoader } from '../../packages/litha-loader/index.js';
import { Interrogatoire } from '../ui/Interrogatoire';
import type { Jeu } from './Jeu';

const DUREE_BOOST = 25; // secondes

export function installer(jeu: Jeu) {
  // ---- Machine Litha Espresso, au sud-est du socle d'arrivée
  const cafe = { x: HUB.cx + 3.75, z: HUB.cy + 6.5 };
  const machine = M.machineLitha();
  machine.position.set(cafe.x, SOL, cafe.z);
  jeu.racine.add(machine);
  jeu.ajouterObstacle(cafe.x, cafe.z, 0.65);
  jeu.ajouterInteractif({
    x: cafe.x, z: cafe.z + 0.4, rayon: 1.6, texte: 'Prendre un café Litha', actif: () => true,
    agir: () => jeu.jouer(progression.a('cafe') ? 'cafe-encore' : 'cafe-1'),
  });

  let boost = 0;
  jeu.action('cafe', async () => {
    progression.poser('cafe');
    // Le loader est le même que celui du paquet npm ; ici la « progression réelle », c'est l'extraction.
    const loader = new LithaLoader({ titre: 'Un café lunaire, un !', textePret: 'Café prêt. Attention, c’est chaud.', texteFermer: 'Boire', fermetureAuto: 1800 });
    const ferme = new Promise<void>((ok) => loader.on('fermeture', () => ok()));
    loader.ouvrir();
    await new Promise((r) => setTimeout(r, 900)); // le temps de moudre
    for (let p = 0; p <= 100; p += 4) {
      loader.progression(p);
      await new Promise((r) => setTimeout(r, 70));
    }
    await ferme;
    boost = DUREE_BOOST;
  });

  // Effet du café : on marche plus vite, une petite vapeur s'échappe du casque
  let vapeur = 0;
  jeu.chaqueImage((dt) => {
    if (boost <= 0) return (jeu.joueur.bonus = 1);
    boost -= dt;
    jeu.joueur.bonus = 1.35;
    if ((vapeur -= dt) <= 0) {
      vapeur = 0.25;
      jeu.etincelles(jeu.joueur.x, SOL + 1.5, jeu.joueur.z, [0xffffff, 0xf3e3c3], 1, 0.4);
    }
  });

  // ---- Inspecteur T.U.R.I.N.G., au sud-ouest du socle
  const insp = { x: HUB.cx - 3.75, z: HUB.cy + 6.5 };
  const bureau = M.bureauInterrogatoire();
  bureau.position.set(insp.x - 0.7, SOL, insp.z - 0.1);
  const robot = M.inspecteur();
  robot.position.set(insp.x, SOL, insp.z - 0.7);
  jeu.racine.add(bureau, robot);
  jeu.ajouterObstacle(insp.x, insp.z, 0.9);
  jeu.chaqueImage((_dt, t) => {
    // Il tourne la tête vers le joueur, l'air soupçonneux
    robot.rotation.y = Math.atan2(jeu.joueur.x - insp.x, jeu.joueur.z - insp.z) * 0.6 + Math.sin(t * 0.7) * 0.05;
  });
  jeu.ajouterInteractif({
    x: insp.x, z: insp.z + 0.6, rayon: 1.8, texte: 'Parler à l’inspecteur', actif: () => true,
    agir: async () => {
      await jeu.jouer('inspecteur');
      await new Interrogatoire().ouvrir();
    },
  });
}
