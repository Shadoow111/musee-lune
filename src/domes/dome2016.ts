// Dôme 2016 : la fusée réutilisable (exposée) et une mini-fusée qu'on chevauche (F) pour franchir le cratère.

import * as M from '../world/models';
import { hex } from '../engine/voxel';
import { PAL } from '../world/palette';
import { domeParId } from '../world/MapBuilder';
import { exposer, decorer } from './commun';
import type { Jeu } from './Jeu';

export function installer(jeu: Jeu) {
  decorer(jeu, '2016', M.plateforme(), 0, -1);
  exposer(jeu, {
    dome: '2016', objet: M.fusee(), dz: -1, obstacle: 1.3, rayon: 2.8,
    flag: 'fusee', dialogue: 'fusee', revoir: 'fusee-revoir',
    texte: 'Examiner la fusée', texteRevoir: 'Revoir la fusée',
  });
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

  // La mini-fusée de démonstration, garée au sud de la plateforme
  const d = domeParId('2016');
  jeu.garerMiniFusee(d.cx + 2.5, d.cy + 3, -0.6);
}
