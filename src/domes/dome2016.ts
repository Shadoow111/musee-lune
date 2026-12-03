// Dôme 2016 : l'aire de lancement de la fusée réutilisable (la fusée elle-même est gérée par Game : voyages).

import * as M from '../world/models';
import { hex } from '../engine/voxel';
import { PAL } from '../world/palette';
import { decorer } from './commun';
import type { Jeu } from './Jeu';

export function installer(jeu: Jeu) {
  decorer(jeu, '2016', M.plateforme(), 0, -1);
  // Ambiance aire de lancement : tour en treillis, réservoirs, caisses
  decorer(jeu, '2016', M.tour(), -5.5, -1.5, 0.5);
  decorer(jeu, '2016', M.reservoir(), 5, -3, 0.5);
  decorer(jeu, '2016', M.reservoir(), 6, -0.5, 0.5);
  decorer(jeu, '2016', M.caisse(hex(PAL.orange)), -5, 3.5, 0.4, 0.3);
  decorer(jeu, '2016', M.caisse(hex(PAL.cyan)), -4.2, 4.6, 0.4, -0.2);
  decorer(jeu, '2016', M.caisse(hex(PAL.orange)), 5.2, 3.8, 0.4, 0.7);

  decorer(jeu, '2016', M.caisse(hex(PAL.jaune)), -6.2, 1.8, 0.4, 0.5);
  decorer(jeu, '2016', M.miniExpo('satellite', hex(PAL.cyan)), 2.5, -5.8, 0.4);
  decorer(jeu, '2016', M.conduite(3), 3.5, -2, 0, 1.2);
}
