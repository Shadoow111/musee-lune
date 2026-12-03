// Personnages non joueurs qui se baladent. Sur la Lune, ce sont des hologrammes de visiteurs
// enregistrés en 2046 ; sur Terre, des humains de 2026. Ils s'arrêtent et se tournent vers le joueur
// quand il approche, et donnent des indices sur l'époque et sur la suite de l'aventure.

import * as THREE from 'three';
import { personnage, type Astronaute } from '../world/models';
import { SOL } from '../world/WorldRenderer';

export interface DefPnj {
  id: string;
  nom: string;
  x: number; // point d'attache : il se promène autour
  z: number;
  rayon: number; // rayon de promenade
  hologramme: boolean;
  couleurs: { tenue: number; peau: number; cheveux: number; pantalon?: number; chapeau?: number };
}

const VITESSE = 1.1;

export class Pnj {
  modele: Astronaute;
  x: number;
  z: number;
  private cible = { x: 0, z: 0 };
  private pause = 0;
  private phase = 0;
  private angle = 0;
  private t = Math.random() * 10;

  constructor(public def: DefPnj) {
    const c = def.couleurs;
    this.modele = personnage(c.tenue, c.peau, c.cheveux, c.pantalon, c.chapeau);
    this.x = def.x;
    this.z = def.z;
    this.choisirCible();
    if (def.hologramme) {
      // Les visiteurs enregistrés sont des hologrammes bleutés, légèrement transparents
      this.modele.racine.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const m = (o.material as THREE.Material).clone() as THREE.MeshStandardMaterial;
        m.transparent = true;
        m.opacity = 0.72;
        m.emissive = new THREE.Color(0x1d5a8a);
        m.emissiveIntensity = 0.6;
        o.material = m;
        o.castShadow = false;
      });
    }
  }

  get objet() {
    return this.modele.racine;
  }

  private choisirCible() {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * this.def.rayon;
    this.cible = { x: this.def.x + Math.cos(a) * r, z: this.def.z + Math.sin(a) * r };
  }

  /** `bloque(x, z)` : collision ; `joueur` : il s'arrête et le regarde s'il est proche. */
  update(dt: number, joueur: { x: number; z: number }, bloque: (x: number, z: number) => boolean) {
    this.t += dt;
    const dj = Math.hypot(joueur.x - this.x, joueur.z - this.z);
    let bouge = false;
    if (dj < 2.4) {
      this.tourner(Math.atan2(joueur.x - this.x, joueur.z - this.z), dt);
    } else if (this.pause > 0) {
      this.pause -= dt;
    } else {
      const dx = this.cible.x - this.x, dz = this.cible.z - this.z, d = Math.hypot(dx, dz);
      if (d < 0.2) {
        this.pause = 1.5 + Math.random() * 3;
        this.choisirCible();
      } else {
        const nx = this.x + (dx / d) * VITESSE * dt, nz = this.z + (dz / d) * VITESSE * dt;
        if (bloque(nx, nz)) {
          this.choisirCible();
        } else {
          this.x = nx;
          this.z = nz;
          bouge = true;
          this.tourner(Math.atan2(dx, dz), dt);
        }
      }
    }
    this.phase = bouge ? this.phase + dt * 8 : 0;
    const s = Math.sin(this.phase);
    const { jambes, bras } = this.modele;
    jambes[0].rotation.x = s * 0.5;
    jambes[1].rotation.x = -s * 0.5;
    bras[0].rotation.x = -s * 0.4;
    bras[1].rotation.x = s * 0.4;
    this.objet.position.set(this.x, SOL + (this.def.hologramme ? 0.05 + Math.sin(this.t * 2) * 0.03 : 0), this.z);
    this.objet.rotation.y = this.angle;
  }

  private tourner(cible: number, dt: number) {
    let d = cible - this.angle;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.angle += d * Math.min(1, dt * 8);
  }
}
