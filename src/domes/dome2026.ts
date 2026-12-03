// Dôme 2026 : l'IA. Le module installé dans Anthica lui permet de se matérialiser et de suivre le joueur.

import * as M from '../world/models';
import { hex } from '../engine/voxel';
import { PAL } from '../world/palette';
import { SOL } from '../world/WorldRenderer';
import { progression } from '../systems/Progress';
import { exposer, decorer } from './commun';
import type { Jeu } from './Jeu';

export function installer(jeu: Jeu) {
  const coeur = M.coeurIA();
  const { x, z } = exposer(jeu, {
    dome: '2026', objet: coeur, obstacle: 0.7, rayon: 2.2,
    flag: 'ia', dialogue: 'ia', revoir: 'ia-revoir',
    texte: 'Examiner le cœur d’IA', texteRevoir: 'Revoir le cœur d’IA',
  });
  const couleurs = [PAL.magenta, PAL.violet, PAL.cyan, PAL.magenta].map(hex);
  [[-5, -3], [5, -3], [-5, 3], [5, 3]].forEach(([dx, dz], i) => decorer(jeu, '2026', M.baie(couleurs[i]), dx, dz, 0.45, dx < 0 ? Math.PI / 2 : -Math.PI / 2));

  [[6, 0.3, -Math.PI / 2], [-6, -1, Math.PI / 2]].forEach(([dx, dz, r], i) => decorer(jeu, '2026', M.bureau(i % 2 ? hex(PAL.cyan) : hex(PAL.magenta)), dx, dz, 0.55, r));
  decorer(jeu, '2026', M.plateforme(), 0, 4.5); // la fusée peut se poser ici, de l'autre côté du cratère
  decorer(jeu, '2026', M.colonneServeurs(), 3.5, -6, 0.5);

  // Écrans holographiques qui flottent autour du cœur
  const ecrans = [[-3, -5.5, 0.3], [3, -5.5, -0.3], [-6.5, 0, 1.3], [6.5, 0, -1.3]].map(([dx, dz, r], i) => {
    const e = decorer(jeu, '2026', M.ecranHolo(i % 2 ? hex(PAL.cyan) : hex(PAL.magenta)), dx, dz, 0, r);
    e.position.y += 1.2;
    return e;
  });

  // Le cœur pulse doucement, les écrans flottent
  jeu.chaqueImage((_dt, t) => {
    coeur.scale.setScalar(1 + Math.sin(t * 3) * 0.015);
    ecrans.forEach((e, i) => (e.position.y = 1.45 + Math.sin(t * 1.3 + i) * 0.12));
  });

  // Action de dialogue « materialiser » : Anthica apparaît à côté du cœur
  jeu.action('materialiser', async () => {
    const a = jeu.creerAnthica(x + 1.4, z + 1.2);
    for (let i = 0; i < 6; i++) jeu.etincelles(a.objet.position.x, SOL + 0.3 + i * 0.25, a.objet.position.z, [hex(PAL.bleuAnthica), 0xffffff], 3, 0.5);
    await a.materialiser();
  });

  // Partie déjà avancée : Anthica est là dès le chargement
  if (progression.a('ia')) jeu.creerAnthica(jeu.joueur.x + 1, jeu.joueur.z + 1);
}
