// Dôme 2036 : la puce quantique. Anthica ouvre d'abord la porte blindée avec son empreinte ;
// la puce calcule ensuite le mot de passe de la porte du dôme 2046.

import * as M from '../world/models';
import { hex } from '../engine/voxel';
import { attendre } from '../engine/anim';
import { HUB } from '../world/mapData';
import { PAL } from '../world/palette';
import { ui } from '../ui/Interface';
import { exposer, decorer } from './commun';
import type { Jeu } from './Jeu';

export function installer(jeu: Jeu) {
  exposer(jeu, {
    dome: '2036', objet: M.cerveauPuce(), obstacle: 0.6, rayon: 1.8,
    flag: 'puce', dialogue: 'puce', revoir: 'puce-revoir',
    texte: 'Examiner la vitrine', texteRevoir: 'Revoir la puce',
  });
  [[-4, -2], [4, -2], [-3, 4], [3, 4]].forEach(([dx, dz], i) => decorer(jeu, '2036', M.neurones(i + 3), dx, dz, 0.25));
  decorer(jeu, '2036', M.adn(), 0, -6, 0.45);
  decorer(jeu, '2036', M.hydroponie(), -6, -2.5, 0.6, Math.PI / 2);
  decorer(jeu, '2036', M.hydroponie(), 6, -2.5, 0.6, -Math.PI / 2);
  // Ambiance laboratoire-serre : paillasses et grandes plantes
  decorer(jeu, '2036', M.paillasse(), -5.5, 1, 0.8, Math.PI / 2);
  decorer(jeu, '2036', M.paillasse(), 5.5, 1, 0.8, -Math.PI / 2);
  [[-5, -5], [5, -5], [-1.5, 6.5], [1.5, 6.5]].forEach(([dx, dz], i) => decorer(jeu, '2036', M.plante(i + 20), dx, dz, 0.35));

  // Action « empreinte » : Anthica se place devant la porte, la scanne, puis la porte s'ouvre.
  jeu.action('empreinte', async () => {
    const a = jeu.anthica;
    const porte = jeu.centreDe(jeu.carte.portes['2036']);
    if (a) {
      // Se poster du côté du hub, juste devant la porte
      const vx = HUB.cx - porte.x, vz = HUB.cy - porte.z, l = Math.hypot(vx, vz);
      await a.allerA(porte.x + (vx / l) * 1.3, porte.z + (vz / l) * 1.3);
      for (let i = 0; i < 8; i++) {
        jeu.etincelles(porte.x, 0.6 + i * 0.12, porte.z, [hex(PAL.bleuAnthica), 0xffffff], 3, 0.4);
        await attendre(0.08);
      }
    }
    await jeu.ouvrirPorte('2036', true);
    if (a) a.libre = true;
  });

  // Action « calcul:CODE » : écran de calcul quantique (utilisé devant la porte 2046)
  jeu.action('calcul', (code) => ui.calcul(code));
}
