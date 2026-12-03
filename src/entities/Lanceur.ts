// La grande fusée réutilisable (dôme 2016). On monte dedans pour voyager entre les plateformes :
// dôme 2016, dôme 2026 (de l'autre côté du cratère) et Cap Canaveral, sur Terre.
// Elle tourne autour d'un pivot placé à mi-hauteur : vrilles et backflips sans quitter sa trajectoire.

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

const MI_HAUTEUR = 2.4;
const ARC_EN_CIEL = [0xff3b3b, 0xff8a1f, 0xffe03a, 0x45f07a, 0x2fe6ff, 0x9b5cff, 0xff3fa4].map((c) => new THREE.Color(c));

export class Lanceur {
  objet = new THREE.Group();
  pivot = new THREE.Group(); // rotations acrobatiques (vrille, backflip)
  private flamme: THREE.Group;
  private materiauxFlamme: THREE.MeshBasicMaterial[] = [];
  altitude = 0; // hauteur au-dessus de la plateforme
  poussee = 0; // 0 à 1 : taille de la flamme
  arcEnCiel = false; // flammes arc-en-ciel pendant les acrobaties
  pad: Plateforme;

  constructor(pad: Plateforme) {
    this.pad = pad;
    this.pivot.position.y = MI_HAUTEUR;
    const corps = new THREE.Group();
    corps.position.y = -MI_HAUTEUR;
    corps.add(fusee());
    this.flamme = flammeMoteur();
    this.flamme.position.y = 0.25;
    corps.add(this.flamme);
    this.flamme.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
        o.material = m;
        this.materiauxFlamme.push(m);
      }
    });
    this.pivot.add(corps);
    this.objet.add(this.pivot);
    this.poser(pad);
  }

  poser(pad: Plateforme) {
    this.pad = pad;
    this.objet.position.set(pad.x, SOL, pad.z);
    this.pivot.rotation.set(0, 0, 0);
  }

  /** Pointe de la tuyère, en coordonnées du monde (pour les particules). */
  tuyere() {
    return this.pivot.localToWorld(new THREE.Vector3(0, -MI_HAUTEUR, 0));
  }

  update(t = 0) {
    this.objet.position.y = SOL + this.altitude;
    const p = this.poussee;
    this.flamme.visible = p > 0.02;
    this.flamme.scale.set(0.8 + p * 0.5, 0.3 + p * (1.6 + Math.random() * 0.4), 0.8 + p * 0.5);
    for (const m of this.materiauxFlamme) {
      if (this.arcEnCiel) m.color.copy(ARC_EN_CIEL[Math.floor(t * 12) % ARC_EN_CIEL.length]);
      else m.color.set(0xffffff);
    }
  }
}
