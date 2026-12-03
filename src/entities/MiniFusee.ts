// La mini-fusée du dôme 2016 : on la chevauche (F) et on la pilote.
//   ZQSD / flèches : diriger (comme à pied, mais avec de l'élan)
//   Espace : turbo avec backflip (recharge 2 s)      F : descendre
// Elle glisse, s'incline dans les virages, ralentit d'elle-même près des murs et survole le cratère.

import * as THREE from 'three';
import { miniFusee } from '../world/models';
import { clavier } from '../engine/Input';
import { SOL } from '../world/WorldRenderer';

export const RAYON_FUSEE = 0.42;
const POUSSEE = 14, VMAX = 6.5, VMAX_TURBO = 10;

export class MiniFusee {
  objet: THREE.Group;
  private flamme: THREE.Group;
  x: number;
  z: number;
  angle = 0;
  vx = 0;
  vz = 0;
  pilotee = false;
  altitude = 0; // 0 = posée au sol, 1 = en vol (animé au décollage et à l'atterrissage)
  private turbo = 0; // durée restante du turbo
  private recharge = 0;
  private inclinaison = 0;
  flip = 0; // backflip en cours (0 = aucun, puis de 0 à 1)
  private t = 0;

  constructor(x: number, z: number, angle = 0) {
    const m = miniFusee();
    this.objet = m.groupe;
    this.flamme = m.flamme;
    this.x = x;
    this.z = z;
    this.angle = angle;
  }

  get vitesse() {
    return Math.hypot(this.vx, this.vz);
  }

  /** Commandes de vol. `bloque(x, z)` teste la collision de la fusée. Renvoie l'intensité de la poussée (flammes). */
  piloter(dt: number, bloque: (x: number, z: number) => boolean) {
    const dir = clavier.direction();
    const pousse = dir.x !== 0 || dir.z !== 0;

    this.recharge = Math.max(0, this.recharge - dt);
    this.turbo = Math.max(0, this.turbo - dt);
    if (clavier.pressee('Space') && this.recharge === 0) {
      this.turbo = 0.8;
      this.recharge = 2;
      this.flip = 0.001; // le turbo se fait en backflip
    }

    // Accélération vers la direction demandée ; sans touche, la fusée freine doucement
    const acc = POUSSEE * (this.turbo > 0 ? 1.8 : 1);
    this.vx += dir.x * acc * dt;
    this.vz += dir.z * acc * dt;
    const frottement = Math.exp(-dt * (pousse ? 1.4 : 2.6));
    this.vx *= frottement;
    this.vz *= frottement;
    const vmax = this.turbo > 0 ? VMAX_TURBO : VMAX;
    const v = this.vitesse;
    if (v > vmax) {
      this.vx *= vmax / v;
      this.vz *= vmax / v;
    }

    // Aide au pilotage : si un mur approche sur un axe, on freine sur cet axe avant le choc
    if (bloque(this.x + this.vx * 0.22, this.z)) this.vx *= Math.exp(-dt * 9);
    if (bloque(this.x, this.z + this.vz * 0.22)) this.vz *= Math.exp(-dt * 9);

    // Déplacement axe par axe : contre un mur, on glisse le long au lieu de rebondir
    const nx = this.x + this.vx * dt;
    if (!bloque(nx, this.z)) this.x = nx; else this.vx = 0;
    const nz = this.z + this.vz * dt;
    if (!bloque(this.x, nz)) this.z = nz; else this.vz = 0;

    // Le nez suit la trajectoire ; la fusée s'incline dans les virages
    let virage = 0;
    if (this.vitesse > 0.4) {
      let d = Math.atan2(this.vx, this.vz) - this.angle;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const pas = d * Math.min(1, dt * 7);
      this.angle += pas;
      virage = THREE.MathUtils.clamp(pas / Math.max(dt, 1e-3) / 4, -1, 1);
    }
    this.inclinaison += (virage * 0.45 - this.inclinaison) * Math.min(1, dt * 6);

    const poussee = this.turbo > 0 ? 1.6 : pousse ? 1 : 0.2;
    this.flamme.scale.set(1, 1, 0.3 + poussee * (0.7 + Math.random() * 0.3));
    return pousse || this.turbo > 0 ? poussee : 0;
  }

  /** Mise à jour visuelle (pilotée ou garée). */
  update(dt: number) {
    this.t += dt;
    if (!this.pilotee) {
      this.vx = this.vz = 0;
      this.inclinaison *= 0.9;
      if (this.altitude === 0) this.flamme.scale.set(1, 1, 0.01);
    }
    if (this.flip > 0) this.flip = this.flip + dt / 0.7 >= 1 ? 0 : this.flip + dt / 0.7;
    const bond = this.flip > 0 ? Math.sin(this.flip * Math.PI) * 0.9 : 0; // elle monte pendant la figure
    this.objet.position.set(this.x, SOL + 0.03 + bond + this.altitude * (0.32 + Math.sin(this.t * 3) * 0.05), this.z);
    this.objet.rotation.set(0, this.angle, 0);
    this.objet.rotateZ(-this.inclinaison);
    if (this.flip > 0) this.objet.rotateX(-this.flip * Math.PI * 2);
  }

  /** Taille de la flamme pendant le décollage et l'atterrissage. */
  flammeDecollage(k: number) {
    this.flamme.scale.set(1.3, 1.3, 0.2 + k * (1.6 + Math.random() * 0.4));
  }

  /** Point arrière (tuyère), pour les particules. */
  tuyere() {
    return this.objet.localToWorld(new THREE.Vector3(0, 0.25, -0.35));
  }
}
