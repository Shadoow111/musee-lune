// Outils partagés par les dômes : poser un objet exposé avec son dialogue.

import type * as THREE from 'three';
import { domeParId } from '../world/MapBuilder';
import { SOL } from '../world/WorldRenderer';
import { progression } from '../systems/Progress';
import type { Jeu } from './Jeu';

interface Exposition {
  dome: string;
  objet: THREE.Object3D;
  dx?: number; // décalage par rapport au centre du dôme
  dz?: number;
  obstacle: number; // rayon bloquant
  rayon: number; // distance d'interaction
  flag: string; // posé par le dialogue quand l'objet a été découvert
  dialogue: string;
  revoir: string;
  texte: string;
  texteRevoir?: string;
}

/** Pose l'objet au sol du dôme et branche son dialogue (premier passage, puis « revoir »). */
export function exposer(jeu: Jeu, e: Exposition) {
  const d = domeParId(e.dome);
  const x = d.cx + (e.dx ?? 0), z = d.cy + (e.dz ?? 0);
  e.objet.position.set(x, SOL, z);
  jeu.racine.add(e.objet);
  jeu.ajouterObstacle(x, z, e.obstacle);
  jeu.ajouterInteractif({
    x, z, rayon: e.rayon,
    get texte() {
      return progression.a(e.flag) ? (e.texteRevoir ?? 'Revoir l’objet') : e.texte;
    },
    actif: () => true,
    agir: () => jeu.jouer(progression.a(e.flag) ? e.revoir : e.dialogue),
  });
  return { x, z };
}

/** Pose un décor (sans interaction) dans un dôme, avec un obstacle optionnel. */
export function decorer(jeu: Jeu, dome: string, objet: THREE.Object3D, dx: number, dz: number, obstacle = 0, rotation = 0) {
  const d = domeParId(dome);
  objet.position.set(d.cx + dx, SOL, d.cy + dz);
  objet.rotation.y = rotation;
  jeu.racine.add(objet);
  if (obstacle) jeu.ajouterObstacle(d.cx + dx, d.cy + dz, obstacle);
  return objet;
}
