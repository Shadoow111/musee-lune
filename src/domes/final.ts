// Dôme final : un portail réglé sur le 3 décembre 2026. Le joueur rentre construire le futur qu'il a vu.

import * as THREE from 'three';
import * as M from '../world/models';
import { hex } from '../engine/voxel';
import { animer, lisse } from '../engine/anim';
import { domeParId } from '../world/MapBuilder';
import { SOL } from '../world/WorldRenderer';
import { PAL } from '../world/palette';
import { progression } from '../systems/Progress';
import { ui } from '../ui/Interface';
import type { Jeu } from './Jeu';

export function installer(jeu: Jeu) {
  const d = domeParId('final');
  const p = M.portail();
  p.groupe.position.set(d.cx, SOL, d.cy - 2);
  jeu.racine.add(p.groupe);
  jeu.ajouterObstacle(d.cx - 1.4, d.cy - 2, 0.3);
  jeu.ajouterObstacle(d.cx + 1.4, d.cy - 2, 0.3);

  const or = [0xfff2b0, 0xffe03a, 0xffffff];
  let prochaine = 0;
  jeu.chaqueImage((dt, t) => {
    const v = p.voile.material as THREE.MeshBasicMaterial;
    v.opacity = 0.45 + Math.sin(t * 2.2) * 0.15;
    v.color.setHSL(0.13 + Math.sin(t * 0.8) * 0.03, 1, 0.75);
    if ((prochaine -= dt) <= 0) {
      prochaine = 0.15;
      jeu.etincelles(d.cx + (Math.random() - 0.5) * 2, SOL + 0.3 + Math.random() * 2, d.cy - 2, or, 1, 0.3);
    }
    // Première arrivée dans le dôme : Anthica découvre le portail
    const zone = jeu.carte.zone[Math.floor(jeu.joueur.z)]?.[Math.floor(jeu.joueur.x)];
    if (zone === 'final' && jeu.libre && !progression.a('final-vu')) {
      progression.poser('final-vu');
      jeu.jouer('final-arrivee');
    }
  });

  jeu.ajouterInteractif({
    x: d.cx, z: d.cy - 1.2, rayon: 1.8, texte: 'Traverser le portail',
    actif: () => progression.a('final-vu'),
    agir: () => jeu.jouer('final-depart'),
  });

  // Action « fin » : le joueur se dissout en lumière dans le portail, puis l'écran de fin
  jeu.action('fin', async () => {
    const j = jeu.joueur;
    const depart = { x: j.x, z: j.z };
    await animer(1.2, (k) => {
      j.placerEn(depart.x + (d.cx - depart.x) * lisse(k), depart.z + (d.cy - 2 - depart.z) * lisse(k));
      if (Math.random() < 0.6) jeu.etincelles(j.x, SOL + 0.6, j.z, [hex(PAL.jaune), 0xffffff], 2);
    });
    await animer(0.8, (k) => j.objet.scale.set(1 - k, 1 + k * 2, 1 - k));
    progression.poser('fin');
    ui.ecranFin();
  });
}
