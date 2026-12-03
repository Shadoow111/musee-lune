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

  decorer(jeu, '2046', M.obelisque(), 0, -7, 0.45);

  decorer(jeu, '2046', M.banquette(hex(PAL.violet)), -3, 5.5, 0.6);
  decorer(jeu, '2046', M.banquette(hex(PAL.magenta)), 3, 5.5, 0.6);
  decorer(jeu, '2046', M.miniExpo('atome', hex(PAL.violet)), -6.5, 2, 0.4);
  decorer(jeu, '2046', M.miniExpo('globe', hex(PAL.magenta)), 6.5, 2, 0.4);

  // Cubes lumineux en apesanteur
  const cubes = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    const cube = decorer(jeu, '2046', M.cubeFlottant(i % 3 ? hex(PAL.violet) : hex(PAL.magenta)), Math.cos(a) * 6, Math.sin(a) * 6 + 1);
    cube.position.y += 1 + (i % 3) * 0.4;
    return cube;
  });

  jeu.chaqueImage((dt, t) => {
    cubes.forEach((cube, i) => {
      cube.rotation.x += dt * (0.5 + i * 0.07);
      cube.rotation.y += dt * 0.8;
      cube.position.y = 1.3 + (i % 3) * 0.4 + Math.sin(t * 1.2 + i) * 0.2;
    });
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
