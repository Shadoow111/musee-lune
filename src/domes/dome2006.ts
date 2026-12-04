// Dôme 2006 : le téléphone. Anthica y parle pour la première fois et ouvre la porte du dôme 2016.

import * as THREE from 'three';
import * as M from '../world/models';
import { hex } from '../engine/voxel';
import { domeParId } from '../world/MapBuilder';
import { SOL } from '../world/WorldRenderer';
import { ACCENT_ZONE, PAL } from '../world/palette';
import { progression } from '../systems/Progress';
import { decorer } from './commun';
import type { Jeu } from './Jeu';

export function installer(jeu: Jeu) {
  const d = domeParId('2006');
  const vit = M.vitrine(hex(ACCENT_ZONE['2006']));
  vit.position.set(d.cx, SOL, d.cy);
  jeu.racine.add(vit);
  jeu.ajouterObstacle(d.cx, d.cy, 0.6);

  // Ambiance années 2000 : téléviseurs cathodiques, ordinateur portable, poufs
  decorer(jeu, '2006', M.televiseur(1), -4.5, -3, 0.6, 0.5);
  decorer(jeu, '2006', M.televiseur(2), 4.5, -3, 0.6, -0.5);
  decorer(jeu, '2006', M.portable(), -4.5, 2.5, 0.6, 0.8);
  // Poufs contre la paroi sud, tournés vers les téléviseurs (le dossier côté paroi)
  [[110, PAL.orange], [90, PAL.magenta], [70, PAL.cyan]].forEach(([deg, c]) => {
    const a = ((deg as number) * Math.PI) / 180, r = 6.3;
    const dx = Math.cos(a) * r, dz = Math.sin(a) * r;
    decorer(jeu, '2006', M.pouf(hex(c as string)), dx, dz, 0.5, Math.atan2(-dx, -dz));
  });

  decorer(jeu, '2006', M.colonneCD(), 5.5, -0.5, 0.3);
  decorer(jeu, '2006', M.colonneCD(), -6, -0.5, 0.3);
  decorer(jeu, '2006', M.distributeur(hex(PAL.orange)), 3.5, -5.3, 0.45, 0.4);
  decorer(jeu, '2006', M.tourIcones(), -3.5, -5.2, 0.5, 0.3); // verticalité, au fond du dôme

  const tel = M.telephone();
  tel.groupe.position.set(d.cx, SOL + 0.7, d.cy);
  jeu.racine.add(tel.groupe);
  const bulle = M.bulle();
  bulle.position.set(d.cx, SOL + 2.2, d.cy);
  jeu.racine.add(bulle);

  // Tant qu'on n'a pas répondu, le téléphone sonne : écran qui clignote, bulle « ! », léger tremblement.
  const ECRAN_ETEINT = new THREE.Color(0x11151c), ECRAN_ALLUME = new THREE.Color(PAL.bleuAnthica);
  let sonne = !progression.a('telephone');
  jeu.chaqueImage((_dt, t) => {
    if (!sonne) return;
    const allume = Math.floor(t * 2.2) % 2;
    tel.ecran.color.copy(allume ? ECRAN_ALLUME : ECRAN_ETEINT);
    tel.groupe.rotation.y = Math.sin(t * 40) * 0.06 * allume;
    bulle.position.y = SOL + 2.2 + Math.sin(t * 4) * 0.08;
  });
  const raccrocher = () => {
    sonne = false;
    bulle.visible = false;
    tel.groupe.rotation.y = 0;
    tel.ecran.color.copy(ECRAN_ALLUME);
  };
  if (!sonne) raccrocher();

  jeu.ajouterInteractif({
    x: d.cx, z: d.cy + 0.3, rayon: 1.6,
    get texte() {
      return progression.a('telephone') ? 'Écouter le téléphone' : 'Décrocher le téléphone';
    },
    actif: () => true,
    agir: async () => {
      if (progression.a('telephone')) return jeu.jouer('telephone-veille');
      raccrocher();
      await jeu.jouer('telephone');
    },
  });
}
