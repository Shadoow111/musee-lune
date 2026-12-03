// La mini-fusée du dôme 2016 : on la chevauche (F) et on la pilote avec ses propres commandes.
//   Z / ↑ : poussée      S / ↓ : frein et marche arrière
//   Q / D : tourner      Espace : turbo (recharge 2 s)      F : descendre
// Elle a de l'inertie, s'incline dans les virages et survole le cratère.

import * as THREE from 'three';
import { miniFusee } from '../world/models';
import { clavier } from '../engine/Input';
import { SOL } from '../world/WorldRenderer';

export const RAYON_FUSEE = 0.42;
const POUSSEE = 10, FREIN = 7, VMAX = 8, VMAX_TURBO = 13, VIRAGE = 2.8;

export class MiniFusee {
  objet: THREE.Group;
  private flamme: THREE.Group;
  x: number;
  z: number;
  angle = 0;
  vitesse = 0;
  pilotee = false;
  private turbo = 0; // durée restante du turbo
  private recharge = 0;
  private inclinaison = 0;
  private t = 0;

  constructor(x: number, z: number, angle = 0) {
    const m = miniFusee();
    this.objet = m.groupe;
    this.flamme = m.flamme;
    this.x = x;
    this.z = z;
    this.angle = angle;
  }

  /** Commandes de vol. `bloque(x, z)` teste la collision de la fusée. Renvoie l'intensité de la poussée (flammes). */
  piloter(dt: number, bloque: (x: number, z: number) => boolean) {
    const avant = clavier.enfoncee('KeyW', 'ArrowUp') ? 1 : 0;
    const arriere = clavier.enfoncee('KeyS', 'ArrowDown') ? 1 : 0;
    const virage = (clavier.enfoncee('KeyA', 'ArrowLeft') ? 1 : 0) - (clavier.enfoncee('KeyD', 'ArrowRight') ? 1 : 0);

    this.recharge = Math.max(0, this.recharge - dt);
    this.turbo = Math.max(0, this.turbo - dt);
    if (clavier.pressee('Space') && this.recharge === 0) {
      this.turbo = 0.7;
      this.recharge = 2;
    }

    this.vitesse += (avant * POUSSEE + (this.turbo > 0 ? 18 : 0) - arriere * FREIN) * dt;
    this.vitesse *= Math.exp(-dt * 1.1); // frottement (on reste dans une base, pas dans le vide spatial)
    this.vitesse = THREE.MathUtils.clamp(this.vitesse, -3, this.turbo > 0 ? VMAX_TURBO : VMAX);
    this.angle += virage * VIRAGE * dt * Math.min(1, 0.35 + Math.abs(this.vitesse) / 4);

    // Déplacement axe par axe ; un choc fait rebondir mollement
    const dx = Math.sin(this.angle) * this.vitesse * dt, dz = Math.cos(this.angle) * this.vitesse * dt;
    let choc = false;
    if (!bloque(this.x + dx, this.z)) this.x += dx; else choc = true;
    if (!bloque(this.x, this.z + dz)) this.z += dz; else choc = true;
    if (choc) this.vitesse *= -0.3;

    this.inclinaison += (virage * Math.min(1, Math.abs(this.vitesse) / 5) * 0.35 - this.inclinaison) * Math.min(1, dt * 6);
    const poussee = Math.max(avant, this.turbo > 0 ? 1.6 : 0);
    this.flamme.scale.set(1, 1, 0.3 + poussee * (0.7 + Math.random() * 0.3));
    return poussee;
  }

  /** Mise à jour visuelle (pilotée ou garée). */
  update(dt: number) {
    this.t += dt;
    if (!this.pilotee) {
      this.vitesse = 0;
      this.inclinaison *= 0.9;
      this.flamme.scale.set(1, 1, 0.15);
    }
    this.objet.position.set(this.x, SOL + 0.35 + Math.sin(this.t * 3) * 0.05, this.z);
    this.objet.rotation.set(0, this.angle, 0);
    this.objet.rotateZ(-this.inclinaison);
  }

  /** Point arrière (tuyère), pour les particules. */
  tuyere() {
    return this.objet.localToWorld(new THREE.Vector3(0, 0.25, -0.35));
  }
}
