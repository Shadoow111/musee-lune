// Dôme 2046 : le casque téléporteur. Une fois pris, un clic téléporte le joueur (voir systems/Teleport.ts).

import * as M from '../world/models';
import { hex } from '../engine/voxel';
import { PAL } from '../world/palette';
import { progression } from '../systems/Progress';
import { exposer, decorer } from './commun';
import type { Jeu } from './Jeu';

export function installer(jeu: Jeu) {
  const c = M.casque();
  exposer(jeu, {
    dome: '2046', objet: c.groupe, obstacle: 0.6, rayon: 1.9,
    flag: 'teleporteur', dialogue: 'teleporteur', revoir: 'teleporteur-revoir',
    texte: 'Examiner le casque', texteRevoir: 'Regarder le socle',
  });
  decorer(jeu, '2046', M.arche(hex(PAL.violet)), -5, -2, 0, Math.PI / 2.5);
  decorer(jeu, '2046', M.arche(hex(PAL.magenta)), 5, -2, 0, -Math.PI / 2.5);

  jeu.chaqueImage((dt, t) => {
    c.anneaux.rotation.y += dt * 1.2;
    c.objet.position.y = 1.0 + Math.sin(t * 2) * 0.06;
  });

  const prendre = () => {
    c.objet.visible = false;
    jeu.majCommandes();
  };
  if (progression.a('teleporteur')) prendre();
  jeu.action('flag', (f) => {
    if (f === 'teleporteur') prendre();
  });
}
