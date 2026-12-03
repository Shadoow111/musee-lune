// L'astronaute contrôlé par le joueur : déplacement, collisions, orientation et animation de marche.

import * as THREE from 'three';
import { astronaute, propulseur, type Astronaute } from '../world/models';
import { SOL } from '../world/WorldRenderer';

const VITESSE = 5; // cases par seconde
export const RAYON_JOUEUR = 0.28;

export class Player {
  modele: Astronaute;
  x: number;
  z: number;
  vitesseBonus = 1;
  private angle = 0;
  private phase = 0;

  // Propulseur dorsal (dôme 2016) : visible une fois obtenu, actif avec la touche F.
  private dos = propulseur();
  private survol = 0; // hauteur de vol stationnaire actuelle
  propulseurActif = false;

  constructor(x: number, z: number) {
    this.modele = astronaute();
    this.dos.position.set(0, 0.5, -0.32);
    this.dos.visible = false;
    this.modele.corps.add(this.dos);
    this.x = x;
    this.z = z;
    this.placer();
  }

  set aLePropulseur(oui: boolean) {
    this.dos.visible = oui;
  }

  basculerPropulseur(actif: boolean) {
    this.propulseurActif = actif;
    this.vitesseBonus = actif ? 1.5 : 1;
  }

  /** Position (monde) sous les tuyères, pour émettre les flammes. */
  tuyeres() {
    return this.dos.localToWorld(new THREE.Vector3(0, -0.1, 0));
  }

  get objet() {
    return this.modele.racine;
  }

  /**
   * Déplace le joueur dans la direction demandée.
   * `bloque(x, z)` indique si un cercle de rayon RAYON_JOUEUR centré en (x, z) touche un obstacle.
   * Les axes sont traités séparément : le joueur glisse le long des parois au lieu de s'y coller.
   */
  update(dt: number, dir: { x: number; z: number }, bloque: (x: number, z: number) => boolean) {
    const v = VITESSE * this.vitesseBonus * dt;
    const bouge = dir.x !== 0 || dir.z !== 0;
    if (bouge) {
      const nx = this.x + dir.x * v;
      if (!bloque(nx, this.z)) this.x = nx;
      const nz = this.z + dir.z * v;
      if (!bloque(this.x, nz)) this.z = nz;

      // Rotation douce vers la direction de marche
      const cible = Math.atan2(dir.x, dir.z);
      let delta = cible - this.angle;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      this.angle += delta * Math.min(1, dt * 14);
      this.phase += dt * 11 * this.vitesseBonus;
    } else {
      this.phase = 0;
    }
    this.survol += ((this.propulseurActif ? 0.35 : 0) - this.survol) * Math.min(1, dt * 6);
    this.animer(bouge);
    this.placer();
  }

  /** Arrête l'animation (pendant un dialogue, par exemple). */
  immobile() {
    this.phase = 0;
    this.animer(false);
  }

  private animer(bouge: boolean) {
    const { jambes, bras, corps } = this.modele;
    const s = bouge ? Math.sin(this.phase) : 0;
    jambes[0].rotation.x = s * 0.6;
    jambes[1].rotation.x = -s * 0.6;
    bras[0].rotation.x = -s * 0.5;
    bras[1].rotation.x = s * 0.5;
    corps.position.y = bouge ? Math.abs(Math.cos(this.phase)) * 0.05 : 0;
  }

  private placer() {
    this.objet.position.set(this.x, SOL + this.survol + (this.propulseurActif ? Math.sin(performance.now() / 180) * 0.03 : 0), this.z);
    this.objet.rotation.y = this.angle;
  }

  /** Téléporte le joueur (utilisé au chargement et, plus tard, par le casque téléporteur). */
  placerEn(x: number, z: number) {
    this.x = x;
    this.z = z;
    this.placer();
  }
}

export const vecteur = (p: Player) => new THREE.Vector3(p.x, SOL, p.z);
