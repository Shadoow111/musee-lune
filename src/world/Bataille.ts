// « Reconstitution historique (très) approximative de la course à l'espace » : sur la plaine au nord
// de la base, des tanks américains et russes se canardent à coups d'obus lumineux.
// C'est du cartoon : un tank touché fait un bond, tourne sur lui-même et fume, puis repart.

import * as THREE from 'three';
import { tank, panneauTexte, type ModeleTank } from './models';
import { courberScene } from '../engine/courbure';

interface Char {
  camp: 'us' | 'ru';
  m: ModeleTank;
  x: number;
  z: number;
  angle: number;
  cible: { x: number; z: number };
  recharge: number;
  touche: number; // > 0 : vient d'être touché (bond et vrille)
  recul: number;
}

interface Obus { mesh: THREE.Mesh; p: THREE.Vector3; v: THREE.Vector3; camp: 'us' | 'ru' }

// Zones de manœuvre (en cases de la carte) : les Américains à l'ouest, les Russes à l'est
const ZONES = { us: { x0: 26, x1: 38, z0: 4, z1: 11 }, ru: { x0: 58, x1: 70, z0: 4, z1: 11 } };
const GRAVITE = 1.62; // m/s² : la Lune, on y tient

export class Bataille {
  groupe = new THREE.Group();
  private chars: Char[] = [];
  private obus: Obus[] = [];
  private geoObus = new THREE.SphereGeometry(0.14, 6, 4);
  // Un matériau par camp, partagé par tous les obus (GreenSkill)
  private matObus = { us: new THREE.MeshBasicMaterial({ color: 0x6fd3ff, toneMapped: false }), ru: new THREE.MeshBasicMaterial({ color: 0xff5a3a, toneMapped: false }) };

  constructor(private effet: (x: number, y: number, z: number, couleurs: number[], n: number, vy: number) => void) {
    for (const camp of ['us', 'ru'] as const) {
      for (let i = 0; i < 3; i++) {
        const z = ZONES[camp];
        const c: Char = {
          camp,
          m: tank(camp),
          x: z.x0 + Math.random() * (z.x1 - z.x0),
          z: z.z0 + 1 + i * 2.5,
          angle: camp === 'us' ? Math.PI / 2 : -Math.PI / 2,
          cible: { x: 0, z: 0 },
          recharge: 1 + Math.random() * 3,
          touche: 0,
          recul: 0,
        };
        this.nouvelleCible(c);
        this.chars.push(c);
        this.groupe.add(c.m.groupe);
      }
    }
    const pancarte = panneauTexte(['RECONSTITUTION HISTORIQUE', '(TRÈS) APPROXIMATIVE'], '#3a2c22');
    pancarte.position.set(48, 0, 12.5);
    this.groupe.add(pancarte);
  }

  private nouvelleCible(c: Char) {
    const z = ZONES[c.camp];
    c.cible = { x: z.x0 + Math.random() * (z.x1 - z.x0), z: z.z0 + Math.random() * (z.z1 - z.z0) };
  }

  update(dt: number, t: number) {
    for (const c of this.chars) {
      // Manœuvre : le tank roule vers un point de sa zone, puis en choisit un autre
      if (c.touche <= 0) {
        const dx = c.cible.x - c.x, dz = c.cible.z - c.z, d = Math.hypot(dx, dz);
        if (d < 0.3) this.nouvelleCible(c);
        else {
          let da = Math.atan2(dx, dz) - c.angle;
          da = Math.atan2(Math.sin(da), Math.cos(da));
          c.angle += da * Math.min(1, dt * 1.5);
          if (Math.abs(da) < 0.6) {
            c.x += Math.sin(c.angle) * 1.4 * dt;
            c.z += Math.cos(c.angle) * 1.4 * dt;
          }
        }
      }
      // La tourelle vise l'ennemi le plus proche
      const ennemis = this.chars.filter((e) => e.camp !== c.camp);
      const e = ennemis.reduce((a, b) => (Math.hypot(a.x - c.x, a.z - c.z) < Math.hypot(b.x - c.x, b.z - c.z) ? a : b));
      const visee = Math.atan2(e.x - c.x, e.z - c.z) - c.angle;
      c.m.tourelle.rotation.y += (Math.atan2(Math.sin(visee), Math.cos(visee)) - c.m.tourelle.rotation.y) * Math.min(1, dt * 3);
      // Tir en cloche (gravité lunaire), avec un peu d'imprécision
      if ((c.recharge -= dt) <= 0 && c.touche <= 0) {
        c.recharge = 2.5 + Math.random() * 2.5;
        c.recul = 1;
        const a = c.angle + c.m.tourelle.rotation.y;
        const depart = new THREE.Vector3(c.x + Math.sin(a) * 1.2, 0.9, c.z + Math.cos(a) * 1.2);
        const cx = e.x + (Math.random() - 0.5) * 2.5, cz = e.z + (Math.random() - 0.5) * 2.5;
        const duree = 1.6;
        const v = new THREE.Vector3((cx - depart.x) / duree, (GRAVITE * duree) / 2 + (0.2 - depart.y) / duree, (cz - depart.z) / duree);
        const mesh = new THREE.Mesh(this.geoObus, this.matObus[c.camp]);
        courberScene(mesh);
        mesh.position.copy(depart);
        this.groupe.add(mesh);
        this.obus.push({ mesh, p: depart, v, camp: c.camp });
        this.effet(depart.x, depart.y, depart.z, [0xffffff, 0xffe03a], 4, 0.5);
      }
      // Animation : recul du canon, bond et vrille quand il est touché
      c.recul = Math.max(0, c.recul - dt * 4);
      c.m.canon.position.z = 0.45 - c.recul * 0.25;
      let y = 0;
      if (c.touche > 0) {
        c.touche -= dt;
        const k = 1 - c.touche / 1.4;
        y = Math.sin(k * Math.PI) * 1.6;
        c.angle += dt * 9;
        if (Math.random() < 0.5) this.effet(c.x, 0.8, c.z, [0x55585f, 0x7d7d84, 0x2a2d33], 1, 0.6);
      }
      c.m.groupe.position.set(c.x, y + Math.abs(Math.sin(t * 9 + c.x)) * 0.02, c.z);
      c.m.groupe.rotation.set(c.touche > 0 ? Math.sin(c.touche * 8) * 0.3 : 0, c.angle, 0);
    }

    // Obus : vol en cloche, impact au sol, et tank touché s'il est assez près
    for (let i = this.obus.length - 1; i >= 0; i--) {
      const o = this.obus[i];
      o.v.y -= GRAVITE * dt;
      o.p.addScaledVector(o.v, dt);
      o.mesh.position.copy(o.p);
      if (o.p.y > 0.2) continue;
      this.effet(o.p.x, 0.3, o.p.z, [0xffe03a, 0xff8a1f, 0xffffff, 0x9a9aa2], 14, 1.8);
      for (const c of this.chars) if (c.camp !== o.camp && c.touche <= 0 && Math.hypot(c.x - o.p.x, c.z - o.p.z) < 1.3) c.touche = 1.4;
      o.mesh.removeFromParent();
      this.obus.splice(i, 1);
    }
  }
}
