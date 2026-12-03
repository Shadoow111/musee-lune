// La grande fusée réutilisable (dôme 2016). On monte dedans pour voyager entre les plateformes :
// dôme 2016, dôme 2026 (de l'autre côté du cratère) et Cap Canaveral, sur Terre.

import * as THREE from 'three';
import { fusee, flammeMoteur } from '../world/models';
import { SOL } from '../world/WorldRenderer';

export interface Plateforme {
  id: string;
  nom: string;
  x: number;
  z: number;
  surTerre: boolean;
}

export class Lanceur {
  objet = new THREE.Group();
  private flamme: THREE.Group;
  altitude = 0; // hauteur au-dessus de la plateforme
  poussee = 0; // 0 à 1 : taille de la flamme
  pad: Plateforme;

  constructor(pad: Plateforme) {
    this.pad = pad;
    this.objet.add(fusee());
    this.flamme = flammeMoteur();
    this.flamme.position.y = 0.25;
    this.objet.add(this.flamme);
    this.poser(pad);
  }

  poser(pad: Plateforme) {
    this.pad = pad;
    this.objet.position.set(pad.x, SOL, pad.z);
  }

  update() {
    this.objet.position.y = SOL + this.altitude;
    const p = this.poussee;
    this.flamme.visible = p > 0.02;
    this.flamme.scale.set(0.8 + p * 0.4, 0.3 + p * (1.4 + Math.random() * 0.3), 0.8 + p * 0.4);
  }
}
