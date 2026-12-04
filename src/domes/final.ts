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
import { ouvrirAtelier } from '../ui/Atelier';
import { chargerOeuvre, sauver } from '../systems/Oeuvre';
import { Presentoir } from './presentoir';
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

  // ---- Atelier du futur : le socle vide où le joueur construit sa réussite de 2046
  const atelier = new Presentoir(jeu, d.cx, d.cy + 3.4, ['Socle libre', 'Réservé à la prochaine réussite']);
  const deja = chargerOeuvre();
  if (deja) atelier.afficher(deja, 'Ta réussite de 2046');
  jeu.ajouterInteractif({
    x: atelier.x, z: atelier.z - 1.1, rayon: 1.6,
    get texte() {
      return atelier.oeuvre ? 'Retoucher ta réussite de 2046' : 'Créer ta réussite de 2046';
    },
    actif: () => true,
    agir: async () => {
      const o = await ouvrirAtelier(atelier.oeuvre);
      if (!o) return;
      const premiere = !progression.a('oeuvre');
      sauver(o);
      progression.poser('oeuvre');
      atelier.afficher(o, 'Ta réussite de 2046');
      dispatchEvent(new CustomEvent('oeuvre-exposee', { detail: o }));
      for (let i = 0; i < 6; i++) jeu.etincelles(atelier.x, SOL + 0.6 + i * 0.25, atelier.z, [hex(PAL.jaune), 0xffffff, hex(PAL.cyan)], 4, 0.6);
      await jeu.jouerRepliques(premiere ? [
        { qui: 'Anthica', humeur: 'surprise', texte: `« ${o.nom} ». Je l’ajoute au catalogue.` },
        { qui: 'Anthica', humeur: 'joie', texte: 'Elle sera aussi dans la vitrine du hub. Les visiteurs de 2046 la verront en premier.' },
        { qui: 'Anthica', humeur: 'neutre', texte: 'Il ne te reste plus qu’à rentrer la construire pour de vrai. Le portail t’attend.', action: 'objectif:Traverser le portail pour rentrer en 2026.' },
      ] : [{ qui: 'Anthica', humeur: 'joie', texte: 'Retouche enregistrée. Les artistes ne finissent jamais vraiment, hein.' }]);
    },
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
