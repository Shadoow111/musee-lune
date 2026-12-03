// Dôme 2016 : la fusée réutilisable. On y obtient le propulseur dorsal (touche F),
// qui fait aller plus vite et permet de survoler le gouffre du couloir de 2026.

import * as M from '../world/models';
import { hex } from '../engine/voxel';
import { clavier } from '../engine/Input';
import { PAL } from '../world/palette';
import { progression } from '../systems/Progress';
import { ui } from '../ui/Interface';
import { exposer, decorer } from './commun';
import type { Jeu } from './Jeu';

export function installer(jeu: Jeu) {
  decorer(jeu, '2016', M.plateforme(), 0, -0.5);
  exposer(jeu, {
    dome: '2016', objet: M.fusee(), dz: -0.5, obstacle: 1.3, rayon: 2.8,
    flag: 'fusee', dialogue: 'fusee', revoir: 'fusee-revoir',
    texte: 'Examiner la fusée', texteRevoir: 'Revoir la fusée',
  });
  for (const [dx, dz] of [[-5, 2], [5, 2], [-4, -4], [4, -4]]) decorer(jeu, '2016', M.lampadaire(), dx, dz, 0.2);

  const donner = () => {
    jeu.joueur.aLePropulseur = true;
    jeu.majCommandes();
  };
  if (progression.a('fusee')) donner();
  jeu.action('flag', (f) => {
    if (f === 'fusee') donner();
  }); // complète l'action générique « flag »

  // Touche F : allumer / éteindre le propulseur
  const flammes = [hex(PAL.orange), hex(PAL.jaune), hex(PAL.cyan)];
  let prochaineFlamme = 0;
  jeu.chaqueImage((dt) => {
    const j = jeu.joueur;
    if (jeu.libre && progression.a('fusee') && clavier.pressee('KeyF')) {
      if (j.propulseurActif && jeu.surGouffre(j.x, j.z)) ui.afficherMessage('Impossible de couper le propulseur au-dessus du vide !');
      else j.basculerPropulseur(!j.propulseurActif);
    }
    if (j.propulseurActif && (prochaineFlamme -= dt) <= 0) {
      prochaineFlamme = 0.05;
      const p = j.tuyeres();
      jeu.etincelles(p.x, p.y, p.z, flammes, 2, -1.5);
    }
  });
}
