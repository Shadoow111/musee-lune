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

// ---------------------------------------------------------------- Dôme 2016 : fusée réutilisable

/** Premier étage de fusée posé sur ses pieds d'atterrissage (design original, inspiré des lanceurs réutilisables). */
export function fusee() {
  const m = new Modele();
  const R = 5.2; // rayon du fût, en voxels
  const corps = (x: number, z: number) => Math.hypot(x + 0.5, z + 0.5) <= R;
  // fût blanc, bas noirci par les rentrées dans l'atmosphère, inter-étage gris
  m.mat.box(-6, 4, -6, 6, 48, 6, (x, y, z) => (!corps(x, z) ? -1 : y < 13 ? (y % 3 === 0 ? 0x3a3d44 : 0x55585f) : y > 42 ? 0x9aa3ae : x === -5 || z === -5 ? C.blancOmbre : C.blanc));
  m.mat.box(-6, 32, -6, 6, 35, 6, (x, _y, z) => (corps(x, z) ? C.cyan : -1)); // bande aux couleurs du musée
  // ailerons-grilles en haut
  for (const [x, z] of [[-7, -1], [6, -1], [-1, -7], [-1, 6]]) m.mat.box(x, 40, z, x + 1, 44, z + 2, C.grisFonce);
  // moteurs et pieds d'atterrissage déployés
  m.mat.box(-3, 2, -3, 3, 4, 3, 0x2a2d33);
  m.lumiere.box(-2, 1, -2, 2, 2, 2, C.orange);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (let i = 0; i < 8; i++) m.mat.box(dx * (5 + i) - (dz ? 1 : 0), Math.max(0, 12 - i * 1.6) | 0, dz * (5 + i) - (dx ? 1 : 0), dx * (5 + i) + 1, (Math.max(0, 12 - i * 1.6) | 0) + 1, dz * (5 + i) + 1, 0x3a3d44);
    m.mat.box(dx * 12 - (dz ? 2 : 0), 0, dz * 12 - (dx ? 2 : 0), dx * 12 + (dz ? 2 : 1), 1, dz * 12 + (dx ? 2 : 1), C.grisFonce);
  }
  return m.groupe();
}

/** Plateforme d'atterrissage : disque sombre avec une croix et un cercle lumineux. */
export function plateforme() {
  const m = new Modele();
  m.mat.box(-26, 0, -26, 26, 1, 26, (x, _y, z) => (Math.hypot(x + 0.5, z + 0.5) <= 26 ? 0x3c4048 : -1));
  for (let a = 0; a < 120; a++) m.lumiere.set(Math.round(Math.cos((a / 120) * Math.PI * 2) * 22), 1, Math.round(Math.sin((a / 120) * Math.PI * 2) * 22), C.cyan);
  m.mat.box(-15, 1, -2, 15, 2, 2, 0xd9dde3).box(-2, 1, -15, 2, 2, 15, 0xd9dde3);
  return m.groupe();
}

// ---------------------------------------------------------------- Dôme 2026 : IA

/** Cœur de calcul : une colonne de serveurs traversée de lumières. */
export function coeurIA() {
  const m = new Modele();
  m.mat.box(-5, 0, -5, 5, 2, 5, C.socle);
  m.mat.box(-4, 2, -4, 4, 22, 4, (x, _y, z) => ((x === -4 || x === 3) && (z === -4 || z === 3) ? 0x9aa3ae : 0x2a2440));
  for (let y = 4; y < 21; y += 3) {
    m.lumiere.box(-3, y, 4, 3, y + 1, 5, y % 2 ? C.magenta : C.violet);
    m.lumiere.box(-3, y + 1, -5, 3, y + 2, -4, y % 2 ? C.cyan : C.magenta);
  }
  m.lumiere.boule(0, 25, 0, 2.5, C.magenta);
  return m.groupe();
}

/** Baie de serveurs décorative. */
export function baie(couleur: number) {
  const m = new Modele();
  m.mat.box(0, 0, 0, 6, 14, 4, 0x2f3340);
  for (let y = 2; y < 13; y += 2) m.lumiere.box(1, y, 4, 2 + (y % 4), y + 1, 5, couleur);
  return m.groupe();
}

/** Anthica, holographique : silhouette bleue translucide (cheveux attachés, longue tunique). */
export function anthica() {
  const m = new Modele();
  const b = C.bleu, clair = 0xc8f0ff, fonce = 0x2c8fd0;
  m.lumiere.box(-2, 0, -1, 2, 9, 2, (_x, y) => (y < 2 ? fonce : b)); // tunique
  m.lumiere.box(-3, 2, -1, 3, 4, 2, b);
  m.lumiere.box(-2, 9, -1, 2, 13, 2, clair); // buste
  m.lumiere.box(-4, 9, 0, -2, 13, 1, b).box(2, 9, 0, 4, 13, 1, b); // bras
  m.lumiere.box(-2, 13, -2, 2, 17, 2, clair); // tête
  m.lumiere.box(-2, 15, 2, 2, 16, 3, 0x0b3a66).set(-1, 15, 2, 0xffffff).set(1, 15, 2, 0xffffff); // yeux
  m.lumiere.box(-2, 17, -2, 2, 18, 2, fonce).box(-1, 15, -3, 1, 19, -2, fonce); // cheveux et chignon
  const g = m.groupe(false);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  g.traverse((o) => o instanceof THREE.Mesh && (o.material = mat));
  return { groupe: g, mat };
}

// ---------------------------------------------------------------- Dôme 2036 : puce quantique

/** Cerveau stylisé sous verre, relié à une minuscule puce verte. */
export function cerveauPuce() {
  const m = new Modele();
  m.mat.box(0, 0, 0, 10, 6, 10, (_x, y) => (y === 0 ? C.socle : y === 2 ? C.vert : C.blanc));
  m.mat.box(0, 6, 0, 10, 7, 10, C.metal);
  m.mat.boule(5, 10.5, 5, 3.3, (x, y, z) => ((x + y + z) % 3 === 0 ? 0xe58ab0 : 0xf3a7c6));
  m.mat.box(5, 7, 5, 6, 8, 6, 0x9aa3ae);
  m.lumiere.box(4, 7, 8, 7, 8, 9, C.vert).set(5, 9, 8, C.vert).set(3, 11, 7, C.cyan).set(7, 12, 7, C.cyan);
  m.verre.box(1, 7, 1, 9, 15, 9, 0xcfe8ff);
  m.mat.box(1, 15, 1, 9, 16, 9, C.metal);
  return m.groupe();
}

/** Arbre de « neurones » lumineux décoratif. */
export function neurones(graine: number) {
  const r = rng(graine);
  const m = new Modele();
  m.mat.box(0, 0, 0, 3, 1, 3, C.socle);
  let x = 1, z = 1;
  for (let y = 1; y < 16; y++) {
    m.lumiere.set(x, y, z, y % 4 === 0 ? C.cyan : C.vert);
    if (r() < 0.4) x += r() < 0.5 ? 1 : -1;
    if (r() < 0.4) z += r() < 0.5 ? 1 : -1;
  }
  m.lumiere.boule(x, 16, z, 1.6, C.vert);
  return m.groupe();
}

// ---------------------------------------------------------------- Dôme 2046 : téléporteur

/** Casque téléporteur flottant sur un socle violet ; les anneaux sont renvoyés à part pour être animés. */
export function casque() {
  const socle = new Modele();
  socle.mat.box(-5, 0, -5, 5, 5, 5, (x, y, z) => (Math.hypot(x + 0.5, z + 0.5) > 5 ? -1 : y === 4 ? teinte(C.violet, 0.3) : C.violet));
  socle.lumiere.box(-3, 5, -3, 3, 6, 3, (x, _y, z) => (Math.hypot(x + 0.5, z + 0.5) <= 3 ? 0xd3b6ff : -1));
  const g = socle.groupe();
  const tete = new Modele();
  tete.mat.box(0, 0, 0, 6, 4, 6, (x, y, z) => (y === 3 || x === 0 || x === 5 || z === 0 || z === 5 ? 0xe9e3ff : -1));
  tete.lumiere.box(1, 1, 6, 5, 3, 7, C.violet).box(2, 4, 2, 4, 5, 4, C.magenta);
  const objet = tete.groupe();
  objet.position.y = 1.0;
  g.add(objet);
  const anneaux = new THREE.Group();
  for (let i = 0; i < 2; i++) {
    const a = new Modele();
    for (let k = 0; k < 36; k++) a.lumiere.set(Math.round(Math.cos((k / 36) * Math.PI * 2) * 6), 0, Math.round(Math.sin((k / 36) * Math.PI * 2) * 6), i ? C.magenta : C.violet);
    const ga = a.groupe(false);
    ga.rotation.x = i ? 0.6 : -0.6;
    anneaux.add(ga);
  }
  anneaux.position.y = 1.2;
  g.add(anneaux);
  return { groupe: g, objet, anneaux };
}

/** Arche de portail décorative. */
export function arche(couleur: number) {
  const m = new Modele();
  for (let a = 0; a <= 24; a++) {
    const t = (a / 24) * Math.PI;
    m.lumiere.set(Math.round(Math.cos(t) * 8), Math.round(Math.sin(t) * 10), 0, couleur);
  }
  m.mat.box(-9, 0, -1, -7, 2, 2, C.socle).box(7, 0, -1, 9, 2, 2, C.socle);
  return m.groupe();
}

// ---------------------------------------------------------------- Mini-fusée à chevaucher (dôme 2016)

/**
 * Mini-fusée couchée, nez vers +z. La selle est sur le dessus.
 * `flamme` est renvoyée à part : sa taille suit la poussée.
 */
export function miniFusee() {
  const m = new Modele();
  const R = 2.4;
  const rond = (x: number, y: number) => Math.hypot(x + 0.5, y - 2.5 + 0.5) <= R;
  m.mat.box(-3, 0, 0, 3, 6, 15, (x, y, z) => (!rond(x, y) ? -1 : z >= 6 && z <= 7 ? C.cyan : y <= 1 ? C.blancOmbre : C.blanc));
  for (let z = 15; z < 20; z++) {
    const r = R * (1 - (z - 14) / 6);
    m.mat.box(-3, 0, z, 3, 6, z + 1, (x, y) => (Math.hypot(x + 0.5, y - 2.5 + 0.5) <= r ? (z >= 18 ? 0xffd166 : C.orange) : -1));
  }
  // ailerons, tuyère, selle et guidon
  m.mat.box(-5, 1, 0, -3, 2, 4, C.cyan).box(3, 1, 0, 5, 2, 4, C.cyan).box(-1, 5, 0, 1, 8, 3, C.cyan);
  m.mat.box(-2, 1, -2, 2, 5, 0, 0x3a3d44);
  m.mat.box(-1, 5, 6, 2, 6, 11, 0x2a2d33);
  m.mat.box(-3, 6, 12, 4, 7, 13, C.grisFonce);
  m.lumiere.box(-1, 4, 13, 2, 5, 14, C.vert); // voyant de bord
  const groupe = m.groupe();
  const f = new Modele();
  f.lumiere.box(-1, 0, -6, 2, 3, 0, (_x, _y, z) => (z < -4 ? C.jaune : C.orange)).box(0, 1, -8, 1, 2, -6, 0xffffff);
  const flamme = f.groupe(false);
  flamme.position.set(0, 0.15, -0.2);
  groupe.add(flamme);
  return { groupe, flamme };
}

// ---------------------------------------------------------------- Cratère de météorite

/** La météorite au fond du cratère : croûte sombre fendue de lave. */
export function meteorite() {
  const r = rng(77);
  const m = new Modele();
  for (let x = -6; x <= 6; x++)
    for (let y = -5; y <= 5; y++)
      for (let z = -6; z <= 6; z++) {
        const d = Math.hypot(x + 0.5, (y + 0.5) * 1.2, z + 0.5);
        if (d > 5.6 + r() * 0.8) continue;
        if (r() < 0.3 && d > 3.5) m.lumiere.set(x, y + 5, z, [C.orange, 0xff5a1f, C.jaune][Math.floor(r() * 3)]);
        else m.mat.set(x, y + 5, z, [0x2a201b, 0x3a2c24, 0x1d1714][Math.floor(r() * 3)]);
      }
  return m.groupe();
}

/** Débris : éclats de roche et de métal tordu projetés autour du cratère. */
export function debris(graine: number) {
  const r = rng(graine);
  const m = new Modele();
  const tons = [0x6a625c, 0x7a716a, 0x4e4844, 0x8c96a1];
  for (let i = 0; i < 4 + r() * 4; i++) {
    const x = Math.floor(r() * 6) - 3, z = Math.floor(r() * 6) - 3;
    m.mat.box(x, 0, z, x + 1 + Math.floor(r() * 2), 1 + Math.floor(r() * 2), z + 1 + Math.floor(r() * 2), tons[Math.floor(r() * 4)]);
  }
  return m.groupe();
}

/** Éclats de paroi de verre brisée. */
export function eclatsVerre(graine: number) {
  const r = rng(graine);
  const m = new Modele();
  for (let i = 0; i < 6; i++) {
    const x = Math.floor(r() * 8) - 4, z = Math.floor(r() * 8) - 4;
    m.verre.box(x, 0, z, x + 1 + Math.floor(r() * 3), 1, z + 1, 0xcfe8ff);
  }
  m.mat.box(-1, 0, -1, 2, 3, 0, C.metal); // morceau de montant tordu
  return m.groupe();
}

// ---------------------------------------------------------------- Décors d'ambiance des dômes

/** Panneau indicateur du hub : un poteau et l'année du dôme en voxels lumineux. */
export function panneau(texte: string, couleur: number) {
  const m = new Modele();
  m.mat.box(0, 0, 0, 1, 16, 1, 0x9aa2ab);
  const l = texte.length * 4 + 1;
  const g0 = -Math.floor(l / 2);
  m.mat.box(g0, 16, 0, g0 + l, 23, 1, 0x2a2d33);
  [...texte].forEach((car, i) => POLICE[car]?.forEach((ligne, rangee) => [...ligne].forEach((b, col) => b === '1' && m.lumiere.set(g0 + 1 + i * 4 + col, 21 - rangee, 1, couleur))));
  return m.groupe();
}

/** 2006 : téléviseur cathodique sur un meuble. */
export function televiseur(graine: number) {
  const r = rng(graine);
  const m = new Modele();
  m.mat.box(0, 0, 0, 10, 4, 6, 0x6b4a33);
  m.mat.box(1, 4, 0, 9, 12, 7, 0xb9b2a3);
  const barres = [C.blanc, C.jaune, C.cyan, C.vert, C.magenta, 0xff4444, 0x3355ff];
  m.lumiere.box(2, 5, 7, 8, 11, 8, (x) => barres[(x + Math.floor(r() * 2)) % barres.length]);
  m.mat.box(4, 12, 3, 5, 15, 4, C.grisFonce).box(6, 12, 3, 7, 14, 4, C.grisFonce); // antennes
  return m.groupe();
}

/** 2006 : ordinateur portable ouvert sur un bureau. */
export function portable() {
  const m = new Modele();
  m.mat.box(0, 0, 0, 1, 6, 1, C.socle).box(11, 0, 0, 12, 6, 1, C.socle).box(0, 0, 6, 1, 6, 7, C.socle).box(11, 0, 6, 12, 6, 7, C.socle);
  m.mat.box(0, 6, 0, 12, 7, 7, 0xc9b79a);
  m.mat.box(3, 7, 2, 9, 8, 6, 0xdadde2);
  m.mat.box(3, 8, 1, 9, 13, 2, 0xdadde2);
  m.lumiere.box(4, 9, 2, 8, 12, 3, 0x3f8cff);
  return m.groupe();
}

/**
 * 2006 : pouf poire. Dossier relevé à l'arrière (−z), devant bas (+z), assise creusée au milieu
 * (plus foncée, bordée d'une couture claire) : on voit tout de suite où l'on s'assoit.
 */
export function pouf(couleur: number) {
  const m = new Modele();
  const clair = teinte(couleur, 0.3), fonce = teinte(couleur, -0.3), couture = teinte(couleur, 0.55);
  const R = 5;
  for (let x = -R; x <= R; x++) {
    for (let z = -R; z <= R; z++) {
      const d = Math.hypot(x, z * 1.05);
      if (d > R) continue;
      // Hauteur : bas devant, dossier qui monte vers l'arrière, bord arrondi
      const dossier = z < -1 ? Math.min(5, (-z - 1) * 1.6) : 0;
      const bord = d > R - 1 ? -1 : 0;
      let h = 3 + dossier + bord;
      // Assise : un creux ovale au centre, légèrement vers l'avant
      const dAssise = Math.hypot(x / 2.6, (z - 0.8) / 2.2);
      const creux = dAssise < 1;
      if (creux) h -= 1;
      for (let y = 0; y < h; y++) {
        let c = y === 0 ? fonce : couleur;
        if (y === h - 1) c = creux ? fonce : clair; // dessus : assise foncée, rebord clair
        if (y === h - 1 && !creux && dAssise < 1.35) c = couture; // couture autour de l'assise
        if (y === 1 && (x + z) % 3 === 0 && d > R - 1.5) c = fonce; // plis sur les côtés
        m.mat.set(x, y, z, c);
      }
    }
  }
  return m.groupe();
}

/** 2016 : réservoir de carburant. */
export function reservoir() {
  const m = new Modele();
  m.mat.box(-4, 0, -4, 4, 18, 4, (x, y, z) => (Math.hypot(x + 0.5, z + 0.5) > 4 ? -1 : y % 6 === 5 ? C.cyan : C.blanc));
  m.mat.box(-1, 18, -1, 1, 20, 1, C.grisFonce);
  return m.groupe();
}

/** 2016 : tour de lancement en treillis. */
export function tour() {
  const m = new Modele();
  for (let y = 0; y < 40; y++) {
    for (const [x, z] of [[0, 0], [5, 0], [0, 5], [5, 5]]) m.mat.set(x, y, z, 0x8a8f99);
    if (y % 5 === 0) m.mat.box(0, y, 0, 6, y + 1, 6, (x, _y, z) => (x === 0 || x === 5 || z === 0 || z === 5 ? 0x8a8f99 : -1));
  }
  m.lumiere.box(2, 40, 2, 4, 41, 4, 0xff3030); // feu de signalisation
  return m.groupe();
}

/** Caisse de matériel. */
export function caisse(couleur: number) {
  const m = new Modele();
  m.mat.box(0, 0, 0, 6, 5, 6, (x, y, z) => (x === 0 || x === 5 || z === 0 || z === 5 || y === 4 ? teinte(couleur, -0.25) : couleur));
  return m.groupe();
}

/** 2026 : écran holographique flottant. */
export function ecranHolo(couleur: number) {
  const m = new Modele();
  m.lumiere.box(0, 0, 0, 10, 6, 1, (x, y) => (y === 0 || y === 5 || x === 0 || x === 9 ? couleur : (x * 3 + y * 5) % 7 === 0 ? 0xffffff : teinte(couleur, -0.55)));
  const g = m.groupe(false);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.7, toneMapped: false });
  });
  return g;
}

/** 2036 : paillasse de laboratoire avec flacons. */
export function paillasse() {
  const m = new Modele();
  m.mat.box(0, 0, 0, 14, 7, 6, (_x, y) => (y === 6 ? 0xe8eeea : 0xcfd8d3));
  m.verre.box(2, 7, 2, 4, 11, 4, 0xcfe8ff).box(6, 7, 1, 8, 10, 3, 0xcfe8ff).box(10, 7, 2, 12, 12, 4, 0xcfe8ff);
  m.lumiere.box(2, 7, 2, 4, 9, 4, C.vert).box(6, 7, 1, 8, 8, 3, C.cyan).box(10, 7, 2, 12, 10, 4, C.vert);
  return m.groupe();
}

/** 2036 : grande plante de serre en pot blanc. */
export function plante(graine: number) {
  const r = rng(graine);
  const m = new Modele();
  m.mat.box(-3, 0, -3, 3, 5, 3, 0xeef2ef);
  for (let i = 0; i < 5; i++) m.mat.boule(Math.round((r() - 0.5) * 4), 7 + i * 2.5, Math.round((r() - 0.5) * 4), 2.6 - i * 0.3, () => [0x1fbf73, C.vert, 0x15a35f][Math.floor(r() * 3)]);
  m.lumiere.set(1, 13, 2, C.cyan).set(-2, 10, 1, C.cyan);
  return m.groupe();
}

/** 2046 : petit cube lumineux qui flotte. */
export function cubeFlottant(couleur: number) {
  const m = new Modele();
  m.lumiere.box(0, 0, 0, 3, 3, 3, (x, y, z) => ((x + y + z) % 2 ? couleur : teinte(couleur, 0.5)));
  return m.groupe(false);
}

// ---------------------------------------------------------------- Ciel : la Terre

export function terre() {
  const m = new Modele(1);
  const r = rng(3);
  m.mat.boule(0, 0, 0, 10, (x, y, z) => {
    const n = Math.sin(x * 0.5) + Math.cos(z * 0.45 + y * 0.3) + r() * 0.5;
    if (Math.abs(y) > 8) return 0xf2f6ff; // calottes
    if (r() < 0.07) return 0xffffff; // nuages
    return n > 0.9 ? (n > 1.3 ? 0x6b8f3a : 0x3f9a4a) : 0x2a6fd6;
  });
  return m.groupe(false);
}

// ---------------------------------------------------------------- Chiffres voxel (années au sol)

const POLICE: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'], '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'], '4': ['101', '101', '111', '001', '001'], '6': ['111', '100', '111', '101', '111'],
  '?': ['111', '001', '011', '000', '010'],
  S: ['111', '100', '111', '001', '111'], E: ['111', '100', '110', '100', '111'], L: ['100', '100', '100', '100', '111'],
  N: ['101', '111', '111', '111', '101'], I: ['111', '010', '010', '010', '111'], T: ['111', '010', '010', '010', '010'],
  A: ['010', '101', '111', '101', '101'], H: ['101', '101', '111', '101', '101'],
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

// ---------------------------------------------------------------- Grandes pièces verticales (fond des dômes)

/** 2006 : tour d'icônes d'applications empilées. */
export function tourIcones() {
  const m = new Modele();
  const couleurs = [C.orange, C.cyan, C.vert, C.magenta, C.jaune, 0x3f8cff];
  m.mat.box(-4, 0, -4, 4, 2, 4, C.socle);
  for (let i = 0; i < 6; i++) {
    const y = 2 + i * 6, c = couleurs[i];
    m.mat.box(-3, y, -3, 3, y + 5, 3, (x, yy, z) => ((x === -3 || x === 2) && (z === -3 || z === 2) ? -1 : yy === y + 4 ? teinte(c, 0.3) : c));
    m.lumiere.box(-1, y + 1, 3, 1, y + 4, 4, 0xffffff); // pictogramme
  }
  return m.groupe();
}

/** 2026 : colonne de serveurs reliée au plafond par des câbles lumineux. */
export function colonneServeurs() {
  const m = new Modele();
  m.mat.box(-4, 0, -4, 4, 44, 4, (x, y, z) => ((x === -4 || x === 3) && (z === -4 || z === 3) ? 0x9aa3ae : y % 8 === 7 ? 0x4a4560 : 0x2a2440));
  for (let y = 3; y < 44; y += 4) m.lumiere.box(-3, y, 4, 3, y + 1, 5, y % 8 === 3 ? C.magenta : C.cyan).box(-3, y, -5, 3, y + 1, -4, C.violet);
  m.lumiere.box(-1, 44, -1, 1, 52, 1, C.magenta);
  return m.groupe();
}

/** 2036 : double hélice d'ADN lumineuse. */
export function adn() {
  const m = new Modele();
  m.mat.box(-4, 0, -4, 4, 2, 4, 0xeef2ef);
  for (let y = 2; y < 48; y++) {
    const a = y * 0.32;
    const x1 = Math.round(Math.cos(a) * 3), z1 = Math.round(Math.sin(a) * 3);
    m.lumiere.set(x1, y, z1, C.vert).set(-x1, y, -z1, C.cyan);
    if (y % 4 === 0) for (let k = -2; k <= 2; k++) m.mat.set(Math.round((x1 * k) / 3), y, Math.round((z1 * k) / 3), 0xdfe8e3);
  }
  return m.groupe();
}

/** 2046 : obélisque de verre violet traversé de lumière. */
export function obelisque() {
  const m = new Modele();
  m.mat.box(-4, 0, -4, 4, 3, 4, C.socle);
  m.verre.box(-3, 3, -3, 3, 40, 3, 0xd3b6ff);
  m.lumiere.box(-1, 3, -1, 1, 46, 1, (_x, y) => (y % 6 < 3 ? C.violet : C.magenta));
  return m.groupe();
}

/** Mât de bannière : poteau et drapeau vertical coloré. */
export function mat(couleur: number) {
  const m = new Modele();
  m.mat.box(-1, 0, -1, 2, 1, 2, C.socle).box(0, 1, 0, 1, 42, 1, 0xa9b4c0);
  m.mat.box(1, 22, 0, 6, 40, 1, (_x, y) => (y % 6 === 0 ? teinte(couleur, 0.35) : couleur));
  m.lumiere.box(0, 42, 0, 1, 43, 1, couleur);
  return m.groupe();
}

/** Anneau de lumières suspendu au-dessus du hub. */
export function anneauSuspendu(rayon: number) {
  const m = new Modele();
  const n = Math.round(rayon * 6.5);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.round(Math.cos(a) * rayon), z = Math.round(Math.sin(a) * rayon);
    m.mat.set(x, 0, z, 0x8792a0);
    if (i % 3 === 0) m.lumiere.set(x, -1, z, i % 6 ? C.jaune : 0xfff1d6);
  }
  return m.groupe(false);
}

// ---------------------------------------------------------------- Extérieur de la base

/** Panneau solaire incliné sur son pied. */
export function panneauSolaire() {
  const m = new Modele();
  m.mat.box(4, 0, 2, 6, 6, 4, 0x9aa2ab);
  for (let x = 0; x < 10; x++) for (let z = 0; z < 6; z++) m.mat.set(x, 6 + Math.floor(z / 2), z, x % 3 === 2 || z % 3 === 2 ? 0xa9b4c0 : 0x1f3f8a);
  return m.groupe();
}

/** Antenne parabolique. */
export function parabole() {
  const m = new Modele();
  m.mat.box(-1, 0, -1, 2, 14, 2, 0x9aa2ab).box(-3, 0, -3, 4, 1, 4, C.socle);
  for (let x = -7; x <= 7; x++) for (let y = -7; y <= 7; y++) {
    const d = Math.hypot(x, y);
    if (d <= 7) m.mat.set(x, 18 + y, Math.round(d * d * 0.06), d > 6 ? 0x9aa2ab : 0xe6eaef);
  }
  m.mat.box(0, 18, 0, 1, 19, 6, 0x9aa2ab);
  m.lumiere.set(0, 18, 6, 0xff3030);
  return m.groupe();
}

/** Petit rover lunaire. */
export function rover() {
  const m = new Modele();
  for (const [x, z] of [[-6, -6], [4, -6], [-6, 6], [4, 6]]) m.mat.box(x, 0, z, x + 3, 3, z + 2, 0x2a2d33);
  m.mat.box(-6, 3, -6, 7, 5, 8, (x, y) => (y === 4 && x % 4 === 0 ? C.orange : 0xd9dde3));
  m.mat.box(-3, 5, -3, 3, 7, 3, 0x9aa2ab);
  m.mat.box(-1, 7, -1, 1, 13, 1, 0x9aa2ab);
  m.mat.box(-3, 13, -2, 4, 14, 2, 0x1f3f8a);
  m.lumiere.box(5, 4, -5, 7, 5, -3, C.jaune).box(5, 4, 5, 7, 5, 7, C.jaune);
  return m.groupe();
}

/** Ancien atterrisseur lunaire, posé sur ses quatre pieds. */
export function atterrisseur() {
  const m = new Modele();
  for (const [x, z] of [[-9, -9], [8, -9], [-9, 8], [8, 8]]) {
    m.mat.box(x, 0, z, x + 2, 1, z + 2, 0x9aa2ab);
    for (let i = 0; i < 7; i++) m.mat.set(Math.round(x * (1 - i / 9)), i + 1, Math.round(z * (1 - i / 9)), 0x9aa2ab);
  }
  m.mat.box(-6, 7, -6, 6, 13, 6, (x, y, z) => (y === 12 ? 0x8a6d3b : (x + z) % 3 === 0 ? 0xd4a84a : 0xe0b95a)); // feuille dorée
  m.mat.box(-4, 13, -4, 4, 19, 4, 0xc9ccd2);
  m.mat.box(-2, 15, 4, 2, 17, 5, 0x1b2733);
  m.lumiere.set(0, 19, 0, C.cyan);
  return m.groupe();
}

/** Conduite qui court sur le sol. */
export function conduite(longueur: number) {
  const m = new Modele();
  m.mat.box(0, 1, 0, longueur * 10, 3, 2, 0xa9b4c0);
  for (let x = 0; x < longueur * 10; x += 8) m.mat.box(x, 0, -1, x + 2, 1, 3, C.socle).box(x, 1, 0, x + 1, 3, 2, C.cyan);
  return m.groupe();
}

// ---------------------------------------------------------------- Hub et dômes : petits objets

/** Distributeur de boissons spatiales. */
export function distributeur(couleur: number) {
  const m = new Modele();
  m.mat.box(0, 0, 0, 7, 16, 5, (_x, y) => (y === 15 ? teinte(couleur, 0.3) : couleur));
  m.lumiere.box(1, 6, 5, 5, 14, 6, 0xdff4ff);
  for (let y = 7; y < 14; y += 2) for (let x = 1; x < 5; x += 1) m.mat.set(x, y, 5, [C.orange, C.vert, C.magenta, C.jaune][(x + y) % 4]);
  m.mat.box(5, 3, 5, 6, 6, 6, 0x2a2d33);
  return m.groupe();
}

/** Mini-exposition du hub : petit socle et maquette (satellite, globe ou atome). */
export function miniExpo(type: 'satellite' | 'globe' | 'atome', couleur: number) {
  const m = new Modele();
  m.mat.box(-3, 0, -3, 3, 6, 3, (_x, y) => (y === 5 ? teinte(couleur, 0.3) : y === 2 ? couleur : C.blanc));
  if (type === 'satellite') {
    m.mat.box(-1, 7, -1, 1, 10, 1, 0xd4a84a);
    m.mat.box(-6, 8, 0, -1, 9, 1, 0x1f3f8a).box(1, 8, 0, 6, 9, 1, 0x1f3f8a);
  } else if (type === 'globe') {
    m.mat.boule(0, 10, 0, 3, (x, y, z) => ((x * 3 + y + z * 2) % 4 === 0 ? 0x3f9a4a : 0x2a6fd6));
    m.mat.set(0, 6, 0, C.grisFonce);
  } else {
    m.lumiere.boule(0, 10, 0, 1.2, C.jaune);
    for (let a = 0; a < 24; a++) {
      const t = (a / 24) * Math.PI * 2;
      m.lumiere.set(Math.round(Math.cos(t) * 4), 10 + Math.round(Math.sin(t) * 2), 0, couleur);
      m.lumiere.set(0, 10 + Math.round(Math.sin(t) * 2), Math.round(Math.cos(t) * 4), couleur);
    }
  }
  return m.groupe();
}

/** Robot de nettoyage (il circule dans le hub). */
export function robotNettoyeur() {
  const m = new Modele();
  m.mat.box(-2, 0, -2, 3, 2, 3, (_x, y) => (y === 1 ? 0xf2f4f7 : C.socle));
  m.mat.box(-1, 2, -1, 2, 3, 2, C.orange);
  m.lumiere.set(0, 3, 0, C.vert).set(0, 1, 3, C.cyan);
  return m.groupe();
}

/** 2026 : bureau avec écran et chaise. */
export function bureau(couleur: number) {
  const m = new Modele();
  m.mat.box(0, 6, 0, 10, 7, 5, 0x3a3d48).box(0, 0, 0, 1, 6, 5, C.socle).box(9, 0, 0, 10, 6, 5, C.socle);
  m.mat.box(3, 7, 1, 7, 8, 2, C.socle).box(2, 8, 1, 8, 12, 2, 0x2a2d33);
  m.lumiere.box(3, 9, 2, 7, 11, 3, couleur);
  m.mat.box(3, 3, 6, 7, 4, 9, 0x2a2d33).box(3, 4, 9, 7, 9, 10, 0x2a2d33).box(4, 0, 7, 6, 3, 8, C.socle);
  return m.groupe();
}

/** 2036 : étagère de culture hydroponique. */
export function hydroponie() {
  const m = new Modele();
  for (const y of [0, 6, 12]) {
    m.mat.box(0, y, 0, 12, y + 1, 4, 0xdfe8e3);
    for (let x = 1; x < 12; x += 2) m.mat.box(x, y + 1, 1, x + 1, y + 3 + (x % 3), 3, x % 4 === 1 ? C.vert : 0x1fbf73);
    m.lumiere.box(0, y + 5, 1, 12, y + 6, 3, 0xd8b6ff);
  }
  m.mat.box(0, 0, 0, 1, 18, 1, 0x9aa2ab).box(11, 0, 0, 12, 18, 1, 0x9aa2ab).box(0, 0, 3, 1, 18, 4, 0x9aa2ab).box(11, 0, 3, 12, 18, 4, 0x9aa2ab);
  return m.groupe();
}

/** 2046 : banquette flottante. */
export function banquette(couleur: number) {
  const m = new Modele();
  m.mat.box(0, 3, 0, 12, 5, 4, (x) => (x % 4 === 0 ? teinte(couleur, 0.3) : couleur));
  m.lumiere.box(1, 2, 1, 11, 3, 3, couleur);
  return m.groupe();
}

/** 2006 : colonne de CD. */
export function colonneCD() {
  const m = new Modele();
  m.mat.box(0, 0, 0, 4, 16, 4, 0x2a2d33);
  for (let y = 1; y < 15; y++) m.mat.box(1, y, 3, 3, y + 1, 4, [C.orange, C.cyan, C.magenta, C.jaune, C.vert][y % 5]);
  return m.groupe();
}

// ---------------------------------------------------------------- Statue SÉLÉNÉ (centre du hub)

/** Logo de la base : un grand croissant de lune sur un socle gravé « SELENE ». L'anneau tourne à part. */
export function statueSelene() {
  const socle = new Modele();
  socle.mat.box(-9, 0, -9, 9, 6, 9, (x, y, z) => (Math.hypot(x + 0.5, z + 0.5) > 9 ? -1 : y === 5 ? 0xc9d2dc : y === 0 ? C.socle : 0xa9b4c0));
  socle.lumiere.box(-9, 2, -9, 9, 3, 9, (x, _y, z) => (Math.abs(Math.hypot(x + 0.5, z + 0.5) - 8.6) < 0.6 ? C.jaune : -1));
  // Nom gravé, face au sud (vers la caméra)
  const texte = 'SELENE';
  const g0 = -Math.floor((texte.length * 4 - 1) / 2);
  [...texte].forEach((car, i) => POLICE[car]?.forEach((ligne, rangee) => [...ligne].forEach((b, col) => b === '1' && socle.lumiere.set(g0 + i * 4 + col, 13 - rangee, 9, C.jaune))));
  socle.mat.box(g0 - 1, 7, 8, g0 + texte.length * 4, 15, 9, 0x2a2d33);
  socle.mat.box(-2, 6, -2, 2, 16, 2, 0x9aa2ab);
  const g = socle.groupe();

  // Croissant : une boule dont on retire une boule décalée
  const lune = new Modele();
  const R = 13;
  for (let x = -R; x <= R; x++) for (let y = -R; y <= R; y++) for (let z = -3; z <= 3; z++) {
    if (Math.hypot(x, y) > R || Math.hypot(x - 7, y + 3) < R - 1) continue;
    const cratere = Math.hypot(x + 8, y - 4) < 2.2 || Math.hypot(x + 4, y + 8) < 1.6 || Math.hypot(x + 10, y + 2) < 1.4;
    lune.mat.set(x, y + R, z, cratere ? 0xcfc6a8 : Math.abs(z) === 3 ? 0xe8dfc0 : 0xfff3cf);
  }
  const croissant = lune.groupe();
  croissant.position.y = 1.6;
  croissant.rotation.z = -0.35;
  g.add(croissant);

  const anneau = new Modele();
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2;
    anneau.lumiere.set(Math.round(Math.cos(a) * 17), 0, Math.round(Math.sin(a) * 17), i % 9 === 0 ? 0xffffff : C.cyan);
  }
  const orbite = anneau.groupe(false);
  orbite.position.y = 2.9;
  orbite.rotation.x = 0.45;
  g.add(orbite);
  return { groupe: g, orbite, croissant };
}

/** Socle d'arrivée (devant la statue). */
export function socleArrivee() {
  const m = new Modele();
  m.mat.box(-8, 0, -8, 8, 1, 8, (x, _y, z) => (Math.hypot(x + 0.5, z + 0.5) > 8 ? -1 : 0x7c8792));
  for (let a = 0; a < 48; a++) m.lumiere.set(Math.round(Math.cos((a / 48) * Math.PI * 2) * 6.5), 1, Math.round(Math.sin((a / 48) * Math.PI * 2) * 6.5), C.cyan);
  return m.groupe();
}

// ---------------------------------------------------------------- Dôme final : le portail vers 2026

export function portail() {
  const m = new Modele();
  m.mat.box(-16, 0, -4, 16, 3, 4, (x) => (Math.abs(x) > 13 ? C.socle : 0x8a7a50));
  for (let a = 0; a <= 64; a++) {
    const t = (a / 64) * Math.PI;
    const x = Math.round(Math.cos(t) * 13), y = Math.round(Math.sin(t) * 16) + 3;
    m.mat.box(x - 1, y - 1, -2, x + 2, y + 2, 2, 0xd4a84a);
    if (a % 4 === 0) m.lumiere.set(x, y, 2, 0xfff2b0);
  }
  const g = m.groupe();
  // Le voile lumineux du portail (animé : opacité et rotation des couleurs)
  const voile = new THREE.Mesh(
    new THREE.CircleGeometry(1.25, 24, 0, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.55, side: THREE.DoubleSide, toneMapped: false, depthWrite: false }),
  );
  voile.scale.set(1, 1.25, 1);
  voile.position.set(0, 0.3, 0);
  g.add(voile);
  return { groupe: g, voile };
}

// ---------------------------------------------------------------- Inspecteur T.U.R.I.N.G. (défi détective)

/** Robot détective : imperméable beige, chapeau, loupe, œil lumineux. */
export function inspecteur() {
  const m = new Modele();
  m.mat.box(-3, 0, -2, -1, 4, 1, 0x3a3d44).box(1, 0, -2, 3, 4, 1, 0x3a3d44); // jambes
  m.mat.box(-4, 4, -3, 4, 13, 2, (x, y) => (y < 6 ? 0xa88f62 : x === 0 ? 0x8a744d : 0xc4a97a)); // imperméable
  m.mat.box(-5, 8, -2, -4, 12, 1, 0xc4a97a).box(4, 8, -2, 5, 12, 1, 0xc4a97a); // bras
  m.mat.box(-3, 13, -3, 3, 18, 2, 0x9aa3ae); // tête de robot
  m.lumiere.box(-2, 15, 2, 3, 16, 3, 0xff3040); // visière rouge
  m.mat.box(-5, 18, -5, 5, 19, 4, 0x4a3a2a).box(-3, 19, -3, 3, 22, 2, 0x4a3a2a); // chapeau
  m.mat.box(5, 9, 0, 6, 12, 1, 0x6b5a3a); // manche de la loupe
  m.mat.box(5, 12, -1, 8, 15, 2, 0x9aa2ab);
  m.verre.box(6, 13, 0, 7, 14, 1, 0xcfe8ff);
  return m.groupe();
}

/** Bureau d'interrogatoire avec sa lampe. */
export function bureauInterrogatoire() {
  const m = new Modele();
  m.mat.box(0, 6, 0, 14, 7, 7, 0x5a4636).box(0, 0, 0, 1, 6, 7, 0x3a2c22).box(13, 0, 0, 14, 6, 7, 0x3a2c22);
  m.mat.box(10, 7, 2, 11, 13, 3, 0x2a2d33).box(8, 12, 1, 12, 13, 4, 0x2a2d33);
  m.lumiere.box(9, 11, 2, 11, 12, 3, C.jaune);
  m.mat.box(2, 7, 2, 7, 8, 5, 0xeee6d0); // dossier
  m.mat.box(3, 8, 3, 6, 9, 4, 0xd04040);
  return m.groupe();
}

// ---------------------------------------------------------------- Machine Litha Espresso (défi loader)

export function machineLitha() {
  const m = new Modele();
  m.mat.box(0, 0, 0, 12, 7, 7, 0x5a4636); // comptoir
  m.mat.box(1, 7, 1, 11, 17, 6, (x, y) => (y === 16 ? 0xc8782a : x === 1 || x === 10 ? 0x3a3330 : 0x2b2523));
  m.mat.box(3, 10, 6, 9, 11, 8, 0xc8782a).box(5, 9, 7, 7, 10, 8, 0x3a3330); // groupe et bec
  m.verre.box(5, 7, 6, 7, 9, 8, 0xffffff);
  m.mat.box(5, 7, 6, 7, 8, 8, 0x4a2a17);
  m.lumiere.box(2, 14, 6, 10, 15, 7, (x) => (x % 2 ? 0xc8782a : 0xf3e3c3)); // enseigne LITHA
  m.lumiere.set(9, 12, 6, 0x4fd66b);
  m.mat.box(1, 17, 2, 4, 19, 5, 0xf3e3c3).box(5, 17, 2, 8, 18, 5, 0xf3e3c3); // tasses posées dessus
  return m.groupe();
}

// ---------------------------------------------------------------- Personnages non joueurs

/**
 * Personnage articulé (mêmes pivots que l'astronaute, pour réutiliser l'animation de marche).
 * `tenue`, `peau`, `cheveux` : couleurs. `chapeau` : casquette de couleur, optionnelle.
 */
export function personnage(tenue: number, peau: number, cheveux: number, pantalon = 0x3a3d48, chapeau?: number): Astronaute {
  const racine = new THREE.Group();
  const corps = new THREE.Group();
  racine.add(corps);
  const jambe = () => {
    const m = new Modele();
    m.mat.box(0, 1, 0, 2, 4, 2, pantalon).box(0, 0, 0, 2, 1, 2, 0x2a2d33);
    return m.groupe();
  };
  const jambes: [THREE.Group, THREE.Group] = [pivot(jambe(), -0.11, 0.4, 0, -0.4), pivot(jambe(), 0.11, 0.4, 0, -0.4)];
  racine.add(...jambes);
  const torse = new Modele();
  torse.mat.box(0, 0, 0, 5, 5, 3, (_x, y) => (y === 4 ? teinte(tenue, 0.2) : tenue));
  const t = torse.groupe();
  t.position.y = 0.4;
  corps.add(t);
  const unBras = () => {
    const m = new Modele();
    m.mat.box(0, 1, 0, 1, 4, 1, tenue).box(0, 0, 0, 1, 1, 1, peau);
    return m.groupe();
  };
  const bras: [THREE.Group, THREE.Group] = [pivot(unBras(), -0.3, 0.86, 0, -0.4), pivot(unBras(), 0.3, 0.86, 0, -0.4)];
  corps.add(...bras);
  const tete = new Modele();
  tete.mat.box(0, 0, 0, 4, 4, 4, peau);
  tete.mat.box(0, 3, 0, 4, 5, 4, chapeau ?? cheveux).box(0, 1, 0, 4, 4, 1, cheveux); // cheveux (arrière)
  if (chapeau) tete.mat.box(0, 3, 4, 4, 4, 6, chapeau); // visière
  tete.mat.set(1, 2, 4, 0x1b1b22).set(2, 2, 4, peau).set(3, 2, 4, 0x1b1b22); // yeux
  const g = tete.groupe();
  g.position.y = 0.9;
  corps.add(g);
  return { racine, corps, jambes, bras };
}

/** Drone de surveillance : corps lumineux et quatre rotors. */
export function drone(couleur: number) {
  const m = new Modele();
  m.mat.box(-2, 0, -2, 2, 2, 2, 0xd9dde3);
  m.lumiere.box(-1, -1, -1, 1, 0, 1, couleur);
  for (const [x, z] of [[-4, -4], [3, -4], [-4, 3], [3, 3]]) {
    m.mat.box(x, 1, z, x + 1, 2, z + 1, C.socle);
    m.mat.box(x - 1, 2, z, x + 2, 3, z + 1, 0x9aa2ab);
  }
  m.mat.box(-3, 1, -1, 3, 2, 1, C.socle).box(-1, 1, -3, 1, 2, 3, C.socle);
  return m.groupe(false);
}

/** Flamme de moteur de la grande fusée (taille animée). */
export function flammeMoteur() {
  const m = new Modele();
  for (let y = 0; y < 18; y++) {
    const r = 3.2 * (1 - y / 22);
    m.lumiere.box(-4, -y - 1, -4, 4, -y, 4, (x, _y, z) => (Math.hypot(x + 0.5, z + 0.5) > r ? -1 : y < 4 ? 0xffffff : y < 10 ? C.jaune : C.orange));
  }
  return m.groupe(false);
}

// ---------------------------------------------------------------- Terre : Cap Canaveral

export function palmier(graine: number) {
  const r = rng(graine);
  const m = new Modele();
  let x = 0;
  for (let y = 0; y < 26; y++) {
    if (y % 6 === 5) x += r() < 0.5 ? 1 : 0;
    m.mat.box(x, y, 0, x + 2, y + 1, 2, y % 3 === 0 ? 0x8a6a42 : 0x9c7a4e);
  }
  for (let a = 0; a < 6; a++) {
    const t = (a / 6) * Math.PI * 2;
    for (let i = 1; i < 9; i++) m.mat.set(x + Math.round(Math.cos(t) * i), 26 - Math.floor(i * i * 0.06), Math.round(Math.sin(t) * i), i % 2 ? 0x2f9e4a : 0x3fbf5a);
  }
  return m.groupe();
}

/** Grand hangar d'assemblage (inspiré des bâtiments de Floride, design original). */
export function hangar() {
  const m = new Modele();
  m.mat.box(0, 0, 0, 60, 80, 50, (x, y, z) => (z === 49 && x >= 18 && x < 42 && y < 70 ? (y % 6 === 0 ? 0x9aa2ab : 0xc9ccd2) : x % 12 === 0 || y % 10 === 0 ? 0xdfe3e8 : 0xf2f4f7));
  m.mat.box(4, 50, 50, 14, 74, 51, (_x, y) => (y % 4 < 2 ? 0xd04040 : 0xf2f4f7)); // bandes peintes
  m.mat.box(46, 50, 50, 56, 74, 51, 0x2a5aa8);
  return m.groupe();
}

/** Tour de service du pas de tir, avec bras d'accès. */
export function tourService() {
  const m = new Modele();
  for (let y = 0; y < 70; y++) {
    for (const [x, z] of [[0, 0], [7, 0], [0, 7], [7, 7]]) m.mat.set(x, y, z, 0x6f747c);
    if (y % 6 === 0) m.mat.box(0, y, 0, 8, y + 1, 8, (x, _y, z) => (x === 0 || x === 7 || z === 0 || z === 7 ? 0x8a8f99 : -1));
  }
  m.mat.box(8, 52, 3, 18, 54, 5, 0x8a8f99); // bras d'accès vers la fusée
  m.lumiere.box(3, 70, 3, 5, 72, 5, 0xff3030);
  return m.groupe();
}

/** Panneau d'entrée (texte peint sur une texture). */
export function panneauTexte(lignes: string[], fond = '#2a5aa8') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const x = c.getContext('2d')!;
  x.fillStyle = fond;
  x.fillRect(0, 0, 256, 96);
  x.fillStyle = '#ffffff';
  x.font = 'bold 22px system-ui, sans-serif';
  x.textAlign = 'center';
  lignes.forEach((l, i) => x.fillText(l, 128, 38 + i * 30));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group();
  const p = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  p.position.y = 1.4;
  const pied = new Modele();
  pied.mat.box(-12, 0, 0, -11, 9, 1, 0x9aa2ab).box(11, 0, 0, 12, 9, 1, 0x9aa2ab);
  g.add(pied.groupe(), p);
  return g;
}

// ---------------------------------------------------------------- Chèvres et biquettes (et version spatiale)

export interface ModeleChevre {
  racine: THREE.Group;
  corps: THREE.Group;
  pattes: THREE.Group[];
  tete: THREE.Group;
}

/** Chèvre voxel (biquette si `petite`), avec casque de verre et réservoir si `spatiale`. */
export function chevre(petite: boolean, spatiale: boolean, graine: number, astronaute = false): ModeleChevre {
  const r = rng(graine);
  // En combinaison d'astronaute : blanc et gris clair, comme les vraies
  const robe = astronaute ? 0xf2f4f7 : [0xf2efe6, 0xe8dcc4, 0x8a6a4a, 0x5a4636][Math.floor(r() * 4)];
  const tache = astronaute ? 0xc9ced6 : teinte(robe, robe > 0xa00000 ? -0.3 : 0.35);
  const racine = new THREE.Group();
  const corps = new THREE.Group();
  racine.add(corps);
  const ech = petite ? 0.65 : 1;
  racine.scale.setScalar(ech);

  const tronc = new Modele();
  tronc.mat.box(-3, 0, -5, 3, 5, 5, (x, y, z) => ((x + z) % 5 === 0 && y > 1 ? tache : robe));
  tronc.mat.box(-1, 4, -6, 1, 6, -5, robe); // queue
  if (spatiale && !astronaute) tronc.mat.box(-2, 5, -3, 2, 8, 1, 0xd9dde3).box(-1, 8, -2, 1, 9, 0, C.cyan); // réservoir d'oxygène
  if (astronaute) {
    tronc.mat.box(-3, 5, -4, 3, 9, 1, 0xd9dde3).box(-2, 6, -5, 2, 8, -4, 0x9aa3ae); // sac de survie
    tronc.lumiere.set(-2, 8, 1, C.vert).set(1, 8, 1, 0xff3030);
    tronc.mat.box(3, 2, 1, 4, 4, 4, (_x, y, z) => (y === 3 ? (z % 2 ? 0xd04040 : 0xf2f4f7) : 0x2a5aa8)); // écusson
    tronc.mat.box(-4, 1, -4, -3, 4, 4, 0xc9ced6).box(3, 1, -4, 4, 2, 0, 0xc9ced6); // replis de la combinaison
  }
  const t = tronc.groupe();
  t.position.y = 0.4;
  corps.add(t);

  const pattes: THREE.Group[] = [];
  for (const [x, z] of [[-0.2, 0.35], [0.2, 0.35], [-0.2, -0.35], [0.2, -0.35]]) {
    const p = new Modele();
    p.mat.box(0, 1, 0, 1, 4, 1, robe).box(0, 0, 0, 1, 1, 1, 0x2a2420);
    pattes.push(pivot(p.groupe(), x, 0.42, z, -0.4));
  }
  racine.add(...pattes);

  const crane = new Modele();
  crane.mat.box(-2, 0, 0, 2, 4, 5, robe);
  crane.mat.box(-1, 0, 5, 1, 2, 6, 0xd9a0a0); // museau
  crane.mat.box(-1, -2, 3, 1, 0, 4, tache); // barbichette
  crane.mat.set(-2, 2, 4, 0x1d1a16).set(1, 2, 4, 0x1d1a16); // yeux
  crane.mat.box(-3, 2, 1, -2, 3, 3, robe).box(2, 2, 1, 3, 3, 3, robe); // oreilles
  if (!petite) crane.mat.box(-2, 4, 1, -1, 7, 2, 0xb9a88a).box(1, 4, 1, 2, 7, 2, 0xb9a88a).set(-2, 7, 0, 0xb9a88a).set(1, 7, 0, 0xb9a88a); // cornes
  if (spatiale && !astronaute) crane.verre.box(-4, -3, -2, 4, 8, 8, 0xcfe8ff); // casque de verre
  if (astronaute) {
    // Casque de scaphandre blanc, visière dorée sur l'avant
    crane.mat.box(-4, -3, -2, 4, 8, 7, (x, y, z) => (z === 6 && y >= -1 && y <= 5 && Math.abs(x + 0.5) < 3 ? -1 : Math.hypot(x + 0.5, y - 2.5, z - 2.5) > 5.6 ? -1 : 0xf2f4f7));
    crane.lumiere.box(-3, -1, 6, 3, 6, 8, (x, y) => (x === -3 && y === 5 ? 0xfff2b0 : 0xd4a84a));
  }
  const tete = crane.groupe();
  tete.position.set(0, 0.8, 0.45);
  corps.add(tete);
  return { racine, corps, pattes, tete };
}

// ---------------------------------------------------------------- Bataille de tanks (reconstitution burlesque)

export interface ModeleTank {
  groupe: THREE.Group;
  tourelle: THREE.Group;
  canon: THREE.Group;
}

/** Tank voxel. `camp` : 'us' (sable, étoile blanche) ou 'ru' (vert, étoile rouge). Canon vers +z. */
export function tank(camp: 'us' | 'ru'): ModeleTank {
  const coque = camp === 'us' ? 0xb8a26a : 0x4f6a3a;
  const sombre = teinte(coque, -0.3);
  const m = new Modele();
  m.mat.box(-7, 0, -9, -4, 4, 10, (_x, y, z) => (y === 0 || z % 3 === 0 ? 0x2a2d33 : 0x3a3d44)); // chenilles
  m.mat.box(4, 0, -9, 7, 4, 10, (_x, y, z) => (y === 0 || z % 3 === 0 ? 0x2a2d33 : 0x3a3d44));
  m.mat.box(-5, 2, -10, 5, 7, 11, (_x, y) => (y === 6 ? teinte(coque, 0.15) : coque)); // caisse
  m.mat.box(-5, 3, 11, 5, 5, 12, sombre);
  const groupe = m.groupe();

  const t = new Modele();
  t.mat.box(-4, 0, -4, 5, 4, 5, (_x, y) => (y === 3 ? teinte(coque, 0.15) : coque));
  // Étoile peinte sur le dessus
  for (const [x, z] of [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1], [-1, 2], [1, 2]]) t.lumiere.set(x, 4, z, camp === 'us' ? 0xffffff : 0xd02020);
  // Antenne et drapeau
  t.mat.box(-4, 4, -4, -3, 12, -3, 0x2a2d33);
  if (camp === 'us') t.mat.box(-3, 9, -4, 3, 12, -3, (x, y) => (x < 0 && y >= 11 ? 0x2a4aa0 : y % 2 ? 0xd02020 : 0xf2f4f7));
  else t.mat.box(-3, 9, -4, 3, 12, -3, (_x, y) => (y === 11 ? 0xf2f4f7 : y === 10 ? 0x2a4aa0 : 0xd02020));
  const tourelle = t.groupe();
  tourelle.position.y = 0.7;
  groupe.add(tourelle);

  const c = new Modele();
  c.mat.box(-1, -1, 0, 1, 1, 10, 0x2a2d33).box(-1, -1, 10, 1, 1, 11, 0x111111);
  const canon = c.groupe();
  canon.position.set(0, 0.2, 0.45);
  tourelle.add(canon);
  return { groupe, tourelle, canon };
}

// ---------------------------------------------------------------- Arrière-plan : missiles

/** Missile : corps blanc, bande au sigle radioactif jaune et noir, coiffe rouge, ailerons. Pointe vers +y. */
export function missile() {
  const m = new Modele();
  const rond = (x: number, z: number) => Math.hypot(x + 0.5, z + 0.5) <= 2.4;
  m.mat.box(-3, 0, -3, 3, 34, 3, (x, y, z) => (!rond(x, z) ? -1 : y >= 14 && y <= 19 ? ((Math.atan2(z + 0.5, x + 0.5) * 3 / Math.PI + 6) % 2 < 1 ? 0xffe03a : 0x1d1a16) : y < 2 ? 0x55585f : 0xe8eaee));
  for (let y = 34; y < 40; y++) {
    const r = 2.4 * (1 - (y - 33) / 7);
    m.mat.box(-3, y, -3, 3, y + 1, 3, (x, _y, z) => (Math.hypot(x + 0.5, z + 0.5) <= r ? 0xd02020 : -1));
  }
  for (const [x, z] of [[-4, 0], [3, 0], [0, -4], [0, 3]]) m.mat.box(x, 0, z, x + 1, 6, z + 1, 0xd02020);
  m.lumiere.box(-2, -3, -2, 2, 0, 2, C.orange).box(-1, -6, -1, 1, -3, 1, C.jaune);
  return m.groupe(false);
}

// ---------------------------------------------------------------- Habitants de la station : des robots

/** Robot humanoïde (mêmes articulations que l'astronaute). `couleur` : accents de peinture. */
export function robot(couleur: number, corpulence = 1): Astronaute {
  const racine = new THREE.Group();
  const corps = new THREE.Group();
  racine.add(corps);
  racine.scale.setScalar(corpulence);
  const metal = 0xc9ced6, sombre = 0x5d6670;
  const jambe = () => {
    const m = new Modele();
    m.mat.box(0, 1, 0, 2, 4, 2, metal).box(0, 2, 0, 2, 3, 2, sombre).box(-1, 0, -1, 3, 1, 3, sombre);
    return m.groupe();
  };
  const jambes: [THREE.Group, THREE.Group] = [pivot(jambe(), -0.12, 0.4, 0, -0.4), pivot(jambe(), 0.12, 0.4, 0, -0.4)];
  racine.add(...jambes);
  const torse = new Modele();
  torse.mat.box(0, 0, 0, 6, 5, 4, (x, y) => (y === 4 || x === 0 || x === 5 ? couleur : metal));
  torse.lumiere.box(2, 1, 4, 4, 3, 5, couleur).set(2, 3, 4, 0xffffff);
  const t = torse.groupe();
  t.position.y = 0.4;
  corps.add(t);
  const unBras = () => {
    const m = new Modele();
    m.mat.box(0, 1, 0, 1, 4, 1, metal).box(-1, 0, -1, 2, 1, 2, sombre);
    return m.groupe();
  };
  const bras: [THREE.Group, THREE.Group] = [pivot(unBras(), -0.36, 0.86, 0, -0.4), pivot(unBras(), 0.36, 0.86, 0, -0.4)];
  corps.add(...bras);
  const tete = new Modele();
  tete.mat.box(0, 0, 0, 5, 4, 4, (_x, y) => (y === 3 ? couleur : metal));
  tete.mat.box(1, 1, 4, 4, 3, 5, 0x1b2733); // écran du visage
  tete.lumiere.set(1, 2, 5, 0x6fd3ff).set(3, 2, 5, 0x6fd3ff); // yeux
  tete.mat.box(2, 4, 2, 3, 6, 3, sombre);
  tete.lumiere.set(2, 6, 2, couleur); // antenne
  const g = tete.groupe();
  g.position.y = 0.9;
  corps.add(g);
  return { racine, corps, jambes, bras };
}

// ---------------------------------------------------------------- CHÈVRE-TRACK : collier et bulle d'alerte

/** Collier connecté (anneau voxel) ; la LED est renvoyée à part pour changer de couleur. */
export function collier() {
  const m = new Modele();
  for (let a = 0; a < 16; a++) {
    const t = (a / 16) * Math.PI * 2;
    m.mat.set(Math.round(Math.cos(t) * 2.6), 0, Math.round(Math.sin(t) * 2.6), 0x2a2d33);
  }
  m.mat.box(-1, -1, 2, 1, 1, 4, 0x9aa3ae); // boîtier du capteur, sous le cou
  const groupe = m.groupe(false);
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x45f07a, toneMapped: false });
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.08), ledMat);
  led.position.set(0, 0.02, 0.4);
  groupe.add(led);
  return { groupe, ledMat };
}

/** Bulle de texte en pixel art (au-dessus d'une chèvre en détresse). */
export function bulleTexte(texte: string, couleur = '#ff3fa4') {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 24;
  const x = c.getContext('2d')!;
  x.fillStyle = '#ffffff';
  x.fillRect(2, 0, 60, 18);
  x.fillRect(0, 2, 64, 14);
  x.fillRect(28, 18, 8, 3);
  x.fillRect(30, 21, 4, 2);
  x.fillStyle = couleur;
  x.font = 'bold 12px monospace';
  x.textAlign = 'center';
  x.fillText(texte, 32, 13);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, toneMapped: false, depthTest: false }));
  s.scale.set(1.2, 0.45, 1);
  s.renderOrder = 10;
  return s;
}

/**
 * Console CHÈVRE-TRACK : pupitre voxel avec un écran incliné (texture dessinée en direct) et un gros bouton rouge.
 * `ecran` : le canvas à redessiner ; `texture` : à marquer `needsUpdate` après chaque dessin.
 */
export function consoleChevreTrack() {
  const m = new Modele();
  m.mat.box(-9, 0, -4, 9, 9, 5, (x, y) => (y === 8 ? 0x9aa3ae : Math.abs(x) === 9 ? 0x3a3d48 : 0x4a5160)); // corps
  for (let z = -4; z < 1; z++) m.mat.box(-9, 9, z, 9, 9 + (z + 4) * -1 + 5, z + 1, (x) => (Math.abs(x) === 9 ? 0x3a3d48 : 0x2a2d33)); // dossier d'écran
  m.mat.box(-8, 9, 1, 8, 10, 5, 0x3a3d48); // plan de travail
  m.mat.box(3, 10, 2, 7, 11, 5, 0x8a1010); // socle du bouton
  m.lumiere.box(4, 11, 3, 6, 12, 5, 0xff3030); // gros bouton rouge
  m.lumiere.set(-6, 10, 3, 0x45f07a).set(-4, 10, 3, 0xffe03a).set(-2, 10, 3, 0x2fe6ff); // voyants
  const groupe = m.groupe();
  const ecran = document.createElement('canvas');
  ecran.width = 256;
  ecran.height = 128;
  const texture = new THREE.CanvasTexture(ecran);
  texture.colorSpace = THREE.SRGBColorSpace;
  const dalle = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.55), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  dalle.position.set(0, 1.27, -0.18);
  dalle.rotation.x = -0.78;
  groupe.add(dalle);
  return { groupe, ecran, texture };
}

// ---------------------------------------------------------------- Bug dans la matrice : pigeon et carabine

/** Pigeon voxel (le drone « tel qu'il était avant le patch ») : ailes renvoyées à part pour battre. */
export function pigeon() {
  const m = new Modele();
  const gris = 0x8e96a3, fonce = 0x5d6470;
  m.mat.box(-2, 0, -3, 2, 3, 3, gris); // corps
  m.mat.box(-1, 0, -5, 1, 1, -3, fonce); // queue
  m.mat.box(-2, 3, 1, 2, 5, 4, (_x, y) => (y === 3 ? 0x3f8f6a : 0x7a4f9a)); // cou irisé vert et violet
  m.mat.box(-1, 5, 2, 1, 7, 5, gris); // tête
  m.mat.set(-1, 6, 4, 0xff8a2a).set(0, 6, 4, 0xff8a2a); // yeux orange
  m.mat.box(-1, 5, 5, 1, 6, 6, 0xe8d8b8); // bec
  m.mat.box(-1, -1, 0, 0, 0, 1, 0xd2557a).box(0, -1, 0, 1, 0, 1, 0xd2557a); // pattes roses
  const groupe = m.groupe(false);
  const ailes: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const a = new Modele();
    a.mat.box(0, 0, -3, 5, 1, 2, (x) => (x > 3 ? fonce : 0xa9b0bb));
    a.mat.box(4, 0, -3, 5, 1, -2, 0x2f343c).box(2, 0, -3, 3, 1, -2, 0x2f343c); // barres noires des ailes
    const g = a.groupe(false);
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.2, 0.25, 0);
    g.scale.x = s;
    g.position.x = s * 0.25;
    pivot.add(g);
    groupe.add(pivot);
    ailes.push(pivot);
  }
  return { groupe, ailes };
}

/** Carabine de fête foraine : crosse en bois, canon d'acier, guidon orange. */
export function carabine() {
  const m = new Modele();
  m.mat.box(-1, -2, -6, 1, 1, 0, 0x7a4a26); // crosse
  m.mat.box(-1, -1, 0, 1, 1, 4, 0x3a3d44); // boîtier
  m.mat.box(0, 0, 4, 1, 1, 13, 0x2a2d33); // canon
  m.mat.box(0, -1, 4, 1, 0, 9, 0x8a5a30); // garde-main
  m.lumiere.set(0, 1, 12, 0xff8a2a); // guidon
  return m.groupe(false);
}
