// Modèles voxel du jeu (1 voxel = 1/10 de case). Tous originaux, construits cube par cube.

import * as THREE from 'three';
import { Modele, hex, teinte } from '../engine/voxel';
import { rng } from '../engine/rng';
import { PAL } from './palette';

const C = {
  blanc: 0xf2f4f7, blancOmbre: 0xd9dee5, gris: 0xb8bec7, grisFonce: 0x7d8590, metal: 0x8c96a1, socle: hex(PAL.socle),
  cyan: hex(PAL.cyan), magenta: hex(PAL.magenta), orange: hex(PAL.orange), vert: hex(PAL.vert), jaune: hex(PAL.jaune), violet: hex(PAL.violet),
  bleu: hex(PAL.bleuAnthica),
};

// ---------------------------------------------------------------- Astronaute (joueur)

export interface Astronaute {
  racine: THREE.Group;
  corps: THREE.Group;
  jambes: [THREE.Group, THREE.Group];
  bras: [THREE.Group, THREE.Group];
}

/** Place un groupe-pivot : la pièce pend sous (ou se pose sur) le point d'articulation. */
function pivot(piece: THREE.Group, x: number, y: number, z: number, decalageY: number) {
  const p = new THREE.Group();
  p.position.set(x, y, z);
  piece.position.y = decalageY;
  p.add(piece);
  return p;
}

export function astronaute(): Astronaute {
  const racine = new THREE.Group();
  const corps = new THREE.Group(); // tout ce qui « rebondit » à la marche
  racine.add(corps);

  const jambe = () => {
    const m = new Modele();
    m.mat.box(0, 1, 0, 2, 4, 2, C.gris).box(0, 0, 0, 2, 1, 2, C.grisFonce);
    return m.groupe();
  };
  const jambes: [THREE.Group, THREE.Group] = [pivot(jambe(), -0.12, 0.4, 0, -0.4), pivot(jambe(), 0.12, 0.4, 0, -0.4)];
  racine.add(...jambes);

  const torse = new Modele();
  torse.mat.box(0, 0, 0, 6, 5, 4, (_x, y) => (y === 0 ? C.gris : C.blanc));
  torse.lumiere.box(2, 2, 4, 4, 4, 5, C.cyan).set(1, 1, 4, C.magenta); // panneau de poitrine
  torse.mat.box(1, 0, -2, 5, 5, 0, (_x, y) => (y === 3 ? C.orange : 0x9aa3ae)); // sac à dos
  const t = torse.groupe();
  t.position.set(0, 0.4, 0);
  corps.add(t);

  const unBras = () => {
    const m = new Modele();
    m.mat.box(0, 0, 0, 1, 4, 2, C.gris).box(0, 0, 0, 1, 1, 2, C.blancOmbre);
    return m.groupe();
  };
  const bras: [THREE.Group, THREE.Group] = [pivot(unBras(), -0.35, 0.88, 0, -0.4), pivot(unBras(), 0.35, 0.88, 0, -0.4)];
  corps.add(...bras);

  const casque = new Modele();
  casque.mat.box(0, 0, 0, 6, 5, 6, (x, y, z) => ((x === 0 || x === 5) && (y === 4 || z === 0 || z === 5) ? C.blancOmbre : C.blanc));
  casque.mat.box(1, 1, 6, 5, 4, 7, C.orange); // visière
  casque.lumiere.box(1, 3, 6, 3, 4, 7, 0xffd39a); // reflet
  casque.mat.box(2, 5, 2, 4, 6, 4, C.gris); // antenne
  casque.lumiere.set(2, 6, 2, C.magenta);
  const tete = casque.groupe();
  tete.position.set(0, 0.9, -0.05);
  corps.add(tete);

  return { racine, corps, jambes, bras };
}

// ---------------------------------------------------------------- Exposition

export function vitrine(accent: number) {
  const m = new Modele();
  m.mat.box(0, 0, 0, 10, 6, 10, (_x, y) => (y === 0 ? C.socle : y === 2 || y === 3 ? (y === 3 ? teinte(accent, 0.3) : accent) : C.blanc));
  m.mat.box(0, 6, 0, 10, 7, 10, C.metal);
  m.verre.box(1, 7, 1, 9, 15, 9, 0xcfe8ff);
  m.mat.box(1, 15, 1, 9, 16, 9, C.metal);
  return m.groupe();
}

/** Téléphone tactile debout sur un petit support ; l'écran est un maillage séparé pour pouvoir l'allumer. */
export function telephone() {
  const m = new Modele();
  m.mat.box(0, 0, 0, 3, 1, 2, C.metal).box(0, 1, 1, 3, 6, 2, 0x2a2d33);
  const groupe = m.groupe();
  const ecranMat = new THREE.MeshBasicMaterial({ color: 0x11151c, toneMapped: false });
  const ecran = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.38, 0.02), ecranMat);
  ecran.position.set(0, 0.36, 0.1);
  groupe.add(ecran);
  return { groupe, ecran: ecranMat };
}

// ---------------------------------------------------------------- Décors du hub

export function hologramme() {
  // Disque épais : les voxels hors du cercle sont laissés vides (-1)
  const disque = new Modele();
  disque.mat.box(-7, 0, -7, 7, 2, 7, (x, y, z) => (Math.hypot(x + 0.5, z + 0.5) <= 7 ? (y === 1 ? 0x9aa4ae : C.socle) : -1));
  const g = disque.groupe();
  const anneau = new Modele();
  for (let a = 0; a < 40; a++) anneau.lumiere.set(Math.round(Math.cos((a / 40) * Math.PI * 2) * 5), 0, Math.round(Math.sin((a / 40) * Math.PI * 2) * 5), C.cyan);
  const ga = anneau.groupe();
  ga.position.y = 0.2;
  g.add(ga);

  const lune = new Modele();
  lune.lumiere.boule(0, 0, 0, 4, (x, y, z) => ((x * 7 + y * 3 + z * 5) % 9 === 0 ? 0x1aa9c4 : C.cyan));
  const astre = lune.groupe(false);
  astre.position.y = 1.0;
  astre.children.forEach((c) => (((c as THREE.Mesh).material as THREE.Material) = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, toneMapped: false })));
  g.add(astre);
  return { groupe: g, astre };
}

export function jardiniere(graine: number) {
  const r = rng(graine);
  const m = new Modele();
  m.mat.box(0, 0, 0, 8, 4, 8, (_x, y) => (y === 3 ? teinte(C.orange, 0.3) : y === 0 ? teinte(C.orange, -0.35) : C.orange));
  m.mat.box(1, 4, 1, 7, 5, 7, 0x5a4636);
  const verts = [0x1fbf73, C.vert, 0x2ad6a0, 0x15a35f];
  m.mat.boule(2.5, 6.5, 3, 2.6, () => verts[Math.floor(r() * 4)]);
  m.mat.boule(5.5, 7.5, 5, 2.8, () => verts[Math.floor(r() * 4)]);
  m.mat.boule(4, 9, 3.5, 2.2, () => verts[Math.floor(r() * 4)]);
  for (let i = 0; i < 6; i++) m.lumiere.set(1 + Math.floor(r() * 6), 7 + Math.floor(r() * 4), Math.floor(r() * 2) ? 0 + Math.floor(r() * 2) : 6 + Math.floor(r() * 2), C.magenta);
  return m.groupe();
}

export function banc() {
  const m = new Modele();
  m.mat.box(1, 0, 1, 2, 2, 3, C.socle).box(10, 0, 1, 11, 2, 3, C.socle);
  m.mat.box(0, 2, 0, 12, 3, 4, (_x, _y, z) => (z === 3 ? teinte(C.orange, 0.3) : C.orange));
  return m.groupe();
}

export function lampadaire() {
  const m = new Modele();
  m.mat.box(-1, 0, -1, 2, 1, 2, C.socle).box(0, 1, 0, 1, 14, 1, 0x9aa2ab);
  m.lumiere.box(-1, 14, -1, 2, 16, 2, C.jaune);
  m.mat.box(-1, 16, -1, 2, 17, 2, C.metal);
  return m.groupe();
}

export function borne() {
  const m = new Modele();
  m.mat.box(0, 0, 0, 6, 10, 4, (_x, y) => (y === 9 ? teinte(C.violet, 0.35) : C.violet));
  m.lumiere.box(1, 4, 4, 5, 9, 5, 0x1b1033).box(1, 7, 4, 3, 8, 5, C.cyan).box(1, 6, 4, 5, 7, 5, C.magenta).box(1, 5, 4, 4, 6, 5, C.jaune);
  return m.groupe();
}

export function drapeau() {
  const m = new Modele();
  m.mat.box(0, 0, 0, 1, 18, 1, 0xd9dde3);
  m.mat.box(1, 12, 0, 10, 17, 1, (x, y) => (x >= 4 && x <= 6 && y >= 13 && y <= 15 ? C.jaune : C.magenta));
  return m.groupe();
}

export function rocher(graine: number) {
  const r = rng(graine);
  const m = new Modele();
  const tons = [0x7d7d84, 0x8a8a91, 0x6c6c72];
  const taille = 1.5 + r() * 1.8;
  m.mat.boule(0, taille * 0.6, 0, taille, () => tons[Math.floor(r() * 3)]);
  if (r() < 0.5) m.mat.boule(taille, taille * 0.4, 1, taille * 0.6, () => tons[Math.floor(r() * 3)]);
  return m.groupe();
}

// ---------------------------------------------------------------- Chiffres voxel (années au sol)

const POLICE: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'], '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'], '4': ['101', '101', '111', '001', '001'], '6': ['111', '100', '111', '101', '111'],
  '?': ['111', '001', '011', '000', '010'],
};

/** Texte en voxels lumineux posé à plat au sol (lisible depuis la caméra). */
export function texteAuSol(texte: string, couleur: number) {
  const m = new Modele(1 / 4);
  [...texte].forEach((car, i) => {
    POLICE[car]?.forEach((ligne, rangee) => {
      [...ligne].forEach((b, col) => b === '1' && m.lumiere.set(i * 4 + col, 0, rangee, couleur));
    });
  });
  const g = m.groupe(false);
  g.scale.y = 0.2; // presque plat
  return g;
}

// ---------------------------------------------------------------- Bulle « ! »

export function bulle() {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(2, 1, 12, 11);
  ctx.fillRect(1, 2, 14, 9);
  ctx.fillRect(6, 12, 4, 1);
  ctx.fillRect(7, 13, 2, 1);
  ctx.fillStyle = PAL.magenta;
  ctx.fillRect(7, 3, 2, 5);
  ctx.fillRect(7, 9, 2, 1);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, toneMapped: false, depthTest: false }));
  s.scale.set(0.5, 0.5, 1);
  s.renderOrder = 10;
  return s;
}
