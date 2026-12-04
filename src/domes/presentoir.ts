// Présentoir d'œuvre voxel : socle doré, plateau tournant et petit cartel.
// Sert à l'atelier du dôme final (ta réussite) et à la vitrine du futur du hub (la tienne, ou celle reçue par lien).

import * as THREE from 'three';
import { Modele } from '../engine/voxel';
import { courberScene } from '../engine/courbure';
import { SOL } from '../world/WorldRenderer';
import { modeleOeuvre, type Oeuvre } from '../systems/Oeuvre';
import type { Jeu } from './Jeu';

function socle() {
  const m = new Modele();
  m.mat.box(-8, 0, -8, 8, 4, 8, (x, y, z) => (y === 3 ? 0xd9b23a : Math.abs(x) === 8 || Math.abs(z) === 8 ? 0x3a3d44 : 0x4a5160));
  for (let a = 0; a < 40; a++) {
    const t = (a / 40) * Math.PI * 2;
    m.lumiere.set(Math.round(Math.cos(t) * 6.5), 4, Math.round(Math.sin(t) * 6.5), 0xffe03a);
  }
  return m.groupe();
}

/** Cartel : texte sur une petite plaque inclinée devant le socle. */
function cartel(titre: string, sousTitre: string) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#1d1a16';
  x.fillRect(0, 0, 512, 128);
  x.strokeStyle = '#d9b23a';
  x.lineWidth = 6;
  x.strokeRect(4, 4, 504, 120);
  x.textAlign = 'center';
  x.fillStyle = '#ffffff';
  let taille = 38;
  do x.font = `bold ${taille--}px system-ui, sans-serif`;
  while (x.measureText(titre).width > 470 && taille > 16);
  x.fillText(titre, 256, 62);
  x.fillStyle = '#d9b23a';
  x.font = '24px system-ui, sans-serif';
  x.fillText(sousTitre, 256, 102);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.375), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  plaque.position.set(0, 0.32, 0.95);
  plaque.rotation.x = -0.6;
  return plaque;
}

export class Presentoir {
  readonly x: number;
  readonly z: number;
  oeuvre: Oeuvre | null = null;
  private groupe = new THREE.Group();
  private plateau = new THREE.Group();
  private plaque?: THREE.Mesh;

  constructor(jeu: Jeu, x: number, z: number, private texteVide: [string, string]) {
    this.x = x;
    this.z = z;
    this.groupe.position.set(x, SOL, z);
    this.groupe.add(socle());
    this.plateau.position.y = 0.45;
    this.plateau.scale.setScalar(1.25);
    this.groupe.add(this.plateau);
    courberScene(this.groupe);
    jeu.racine.add(this.groupe);
    jeu.ajouterObstacle(x, z, 0.85);
    jeu.chaqueImage((dt) => (this.plateau.rotation.y += dt * 0.5));
    this.afficher(null, '');
  }

  /** Expose une œuvre (ou rien) avec le sous-titre du cartel. */
  afficher(o: Oeuvre | null, sousTitre: string) {
    this.oeuvre = o;
    this.plateau.clear();
    if (o) this.plateau.add(modeleOeuvre(o));
    this.plaque?.removeFromParent();
    this.plaque = o ? cartel(`« ${o.nom} »`, sousTitre) : cartel(...this.texteVide);
    this.groupe.add(this.plaque);
    courberScene(this.groupe);
  }
}
