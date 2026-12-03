// Anthica matérialisée (après le dôme 2026) : un hologramme bleu qui suit le joueur en flottant.

import * as THREE from 'three';
import { anthica } from '../world/models';
import { animer, lisse } from '../engine/anim';
import { SOL } from '../world/WorldRenderer';

export class Anthica {
  objet: THREE.Group;
  private mat: THREE.MeshBasicMaterial;
  private pos = new THREE.Vector3();
  private t = 0;
  /** Quand elle n'est pas libre (cinématique), elle ne suit plus le joueur. */
  libre = true;

  constructor(x: number, z: number) {
    const m = anthica();
    this.objet = m.groupe;
    this.mat = m.mat;
    this.pos.set(x, SOL, z);
    this.objet.position.copy(this.pos);
  }

  /** Apparition : elle se « dessine » de bas en haut en scintillant. */
  async materialiser() {
    this.objet.scale.set(1, 0.01, 1);
    await animer(1.6, (k) => {
      this.objet.scale.y = lisse(k);
      this.mat.opacity = (0.3 + 0.5 * k) * (Math.random() < 0.25 ? 0.4 : 1);
    });
    this.mat.opacity = 0.75;
  }

  /** Se déplace jusqu'à (x, z) en glissant. */
  async allerA(x: number, z: number, duree = 0.9) {
    this.libre = false;
    const depart = this.pos.clone(), arrivee = new THREE.Vector3(x, SOL, z);
    this.objet.lookAt(x, this.objet.position.y, z);
    await animer(duree, (k) => this.pos.lerpVectors(depart, arrivee, lisse(k)));
  }

  /** Réapparaît instantanément à côté du joueur (après une téléportation). */
  placerEn(x: number, z: number) {
    this.pos.set(x, SOL, z);
  }

  update(dt: number, joueur: { x: number; z: number }) {
    this.t += dt;
    if (this.libre) {
      // Se tient un peu derrière le joueur, sans le coller
      const dx = joueur.x - this.pos.x, dz = joueur.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 1.6) {
        const k = 1 - Math.exp(-dt * 3);
        this.pos.x += dx * (1 - 1.4 / d) * k;
        this.pos.z += dz * (1 - 1.4 / d) * k;
      }
      if (d > 0.01) this.objet.rotation.y = Math.atan2(dx, dz);
    }
    // Flottement et scintillement d'hologramme
    this.objet.position.set(this.pos.x, SOL + 0.15 + Math.sin(this.t * 2) * 0.07, this.pos.z);
    if (this.objet.scale.y > 0.99) this.mat.opacity = 0.72 + Math.sin(this.t * 13) * 0.04 + (Math.random() < 0.01 ? -0.4 : 0);
  }
}
