// Construit la base lunaire en 3D voxel à partir de la grille logique (MapBuilder).
// Repère : 1 case = 1 unité ; x vers l'est, z vers le sud (z = ligne de la carte), y vers le haut.

import * as THREE from 'three';
import { Ecrivain, MAT, hex, teinte } from '../engine/voxel';
import { rng } from '../engine/rng';
import { Nature, TOUS_LES_DOMES, type Carte } from './MapBuilder';
import { CRATERES, DRAPEAU, HUB } from './mapData';
import { ACCENT_ZONE, PAL } from './palette';
import * as M from './models';

export const HAUTEUR = {
  [Nature.Vide]: 0,
  [Nature.Sol]: 0.25,
  [Nature.Couloir]: 0.25,
  [Nature.Porte]: 0.25,
  [Nature.Gouffre]: -3,
  [Nature.Mur]: 0.45,
};
export const SOL = 0.25; // hauteur du sol intérieur
const HAUT_MUR = 1.65;

export interface Obstacle { x: number; z: number; r: number }

export interface Monde {
  racine: THREE.Group;
  portes: Record<string, THREE.Group>;
  coupoles: { id: string; verre: THREE.MeshStandardMaterial; aretes: THREE.LineBasicMaterial }[];
  obstacles: Obstacle[];
  astreHolo: THREE.Group;
}

const REGOLITHE = PAL.regolithe.map(hex);

export function construireMonde(carte: Carte): Monde {
  const racine = new THREE.Group();
  const obstacles: Obstacle[] = [];
  const alea = rng(42);

  // ---- Hauteurs et couleurs de chaque case (cratères compris)
  const h = carte.nature.map((ligne) => ligne.map((n) => HAUTEUR[n]));
  const coul = carte.nature.map((ligne, y) =>
    ligne.map((n, x) => {
      const pair = (x + y) % 2 === 0;
      switch (n) {
        case Nature.Vide: return REGOLITHE[Math.floor(alea() * 4)];
        case Nature.Sol: return carte.zone[y][x] === 'hub' ? (pair ? 0x9da1a9 : 0xa5a9b0) : pair ? 0x8f939b : 0x969aa2;
        case Nature.Couloir: case Nature.Porte: return pair ? 0x767a82 : 0x70747b;
        case Nature.Mur: return 0x7c8792;
        case Nature.Gouffre: return 0x1a1a20;
      }
    }),
  );
  for (const c of CRATERES) {
    for (let y = c.y - c.taille - 1; y <= c.y + c.taille + 1; y++) {
      for (let x = c.x - c.taille - 1; x <= c.x + c.taille + 1; x++) {
        if (carte.nature[y]?.[x] !== Nature.Vide) continue;
        const d = Math.hypot(x - c.x, y - c.y);
        if (d < c.taille) { h[y][x] = -0.18; coul[y][x] = 0x5c5c62; }
        else if (d < c.taille + 1) { h[y][x] = 0.12; coul[y][x] = 0x8a8a91; }
      }
    }
  }

  // ---- Terrain : dessus de chaque case + flancs là où la voisine est plus basse
  const terrain = new Ecrivain();
  const hauteurEn = (x: number, y: number) => h[y]?.[x] ?? 0;
  for (let y = 0; y < carte.hauteur; y++) {
    for (let x = 0; x < carte.largeur; x++) {
      const hy = h[y][x], c = coul[y][x];
      terrain.quad([[x, hy, y + 1], [x + 1, hy, y + 1], [x + 1, hy, y], [x, hy, y]], [0, 1, 0], c);
      const flanc = (hn: number, coins: [number, number, number][], n: [number, number, number]) => {
        if (hn >= hy) return;
        const haut = teinte(c, -0.22), bas = teinte(c, -0.22 - Math.min(0.55, (hy - hn) * 0.18));
        terrain.quad(coins, n, [bas, haut, haut, bas]);
      };
      let hn = hauteurEn(x + 1, y);
      flanc(hn, [[x + 1, hn, y], [x + 1, hy, y], [x + 1, hy, y + 1], [x + 1, hn, y + 1]], [1, 0, 0]);
      hn = hauteurEn(x - 1, y);
      flanc(hn, [[x, hn, y + 1], [x, hy, y + 1], [x, hy, y], [x, hn, y]], [-1, 0, 0]);
      hn = hauteurEn(x, y + 1);
      flanc(hn, [[x + 1, hn, y + 1], [x + 1, hy, y + 1], [x, hy, y + 1], [x, hn, y + 1]], [0, 0, 1]);
      hn = hauteurEn(x, y - 1);
      flanc(hn, [[x, hn, y], [x, hy, y], [x + 1, hy, y], [x + 1, hn, y]], [0, 0, -1]);
    }
  }
  const sol = new THREE.Mesh(terrain.geometrie(), MAT.mat);
  sol.receiveShadow = true;
  racine.add(sol);

  // Plaine lunaire au-delà de la carte (estompée par le brouillard)
  const plaine = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshStandardMaterial({ color: 0x6f6f75, roughness: 1 }));
  plaine.rotation.x = -Math.PI / 2;
  plaine.position.set(carte.largeur / 2, -0.01, carte.hauteur / 2);
  plaine.receiveShadow = true;
  racine.add(plaine);

  // ---- Parois de verre, rambarde métallique et lumières colorées au sol
  const verre = new Ecrivain(), metal = new Ecrivain(), lumieres = new Ecrivain();
  const estMur = (x: number, y: number) => carte.nature[y]?.[x] === Nature.Mur;
  for (let y = 0; y < carte.hauteur; y++) {
    for (let x = 0; x < carte.largeur; x++) {
      if (estMur(x, y)) {
        // faces : +X, -X, +Y, -Y, +Z, -Z ; on retire celles collées à une autre paroi
        const faces = (estMur(x + 1, y) ? 0 : 1) | (estMur(x - 1, y) ? 0 : 2) | 4 | (estMur(x, y + 1) ? 0 : 16) | (estMur(x, y - 1) ? 0 : 32);
        verre.pave(x, HAUTEUR[Nature.Mur], y, 1, HAUT_MUR - HAUTEUR[Nature.Mur], 1, 0xcfe8ff, faces & ~4);
        metal.pave(x, HAUT_MUR, y, 1, 0.08, 1, 0x8792a0, faces);
      } else if (carte.bord[y][x]) {
        const z = carte.zone[y][x]!;
        lumieres.pave(x + 0.32, SOL, y + 0.32, 0.36, 0.05, 0.36, hex(ACCENT_ZONE[z]), 0b110111);
      }
    }
  }
  const mVerre = new THREE.Mesh(verre.geometrie(), MAT.verre);
  mVerre.renderOrder = 2;
  const mMetal = new THREE.Mesh(metal.geometrie(), MAT.mat);
  mMetal.castShadow = true;
  racine.add(mVerre, mMetal, new THREE.Mesh(lumieres.geometrie(), MAT.lumiere));

  // ---- Portes verrouillées (un groupe par porte, pour pouvoir les animer)
  const portes: Monde['portes'] = {};
  for (const [id, cases] of Object.entries(carte.portes)) {
    const e = new Ecrivain(), lum = new Ecrivain();
    const dans = new Set(cases.map(([x, y]) => `${x},${y}`));
    const porteEn = (x: number, y: number) => dans.has(`${x},${y}`);
    for (const [x, y] of cases) {
      const faces = (porteEn(x + 1, y) ? 0 : 1) | (porteEn(x - 1, y) ? 0 : 2) | 4 | (porteEn(x, y + 1) ? 0 : 16) | (porteEn(x, y - 1) ? 0 : 32);
      e.pave(x, SOL, y, 1, HAUT_MUR - SOL, 1, (x + y) % 2 ? hex(PAL.porte) : hex(PAL.porteSombre), faces);
      lum.pave(x - 0.01, 0.95, y - 0.01, 1.02, 0.1, 1.02, hex(PAL.jaune));
    }
    const g = new THREE.Group();
    const corps = new THREE.Mesh(e.geometrie(), MAT.mat);
    corps.castShadow = corps.receiveShadow = true;
    g.add(corps, new THREE.Mesh(lum.geometrie(), MAT.lumiere));
    portes[id] = g;
    racine.add(g);
  }

  // ---- Coupoles de verre et années au sol
  const coupoles: Monde['coupoles'] = [];
  for (const d of TOUS_LES_DOMES) {
    const forme = new THREE.SphereGeometry(d.r + 0.8, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const verreMat = new THREE.MeshStandardMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide, flatShading: true, roughness: 0.1 });
    const aretesMat = new THREE.LineBasicMaterial({ color: 0xe4f2ff, transparent: true, opacity: 0.22 });
    const coupole = new THREE.Group();
    coupole.add(new THREE.Mesh(forme, verreMat), new THREE.LineSegments(new THREE.EdgesGeometry(forme), aretesMat));
    coupole.position.set(d.cx, HAUT_MUR, d.cy);
    coupole.scale.y = 0.45;
    coupole.renderOrder = 3;
    racine.add(coupole);
    coupoles.push({ id: d.id, verre: verreMat, aretes: aretesMat });

    if (d.id !== 'hub') {
      const annee = M.texteAuSol(d.id === 'final' ? '???' : d.id, hex(ACCENT_ZONE[d.id]));
      annee.position.set(d.cx, SOL + 0.01, d.cy - d.r + 2.2);
      racine.add(annee);
    }
  }

  // ---- Décors
  const poser = (g: THREE.Object3D, x: number, z: number, r = 0, y = SOL) => {
    g.position.set(x, y, z);
    racine.add(g);
    if (r) obstacles.push({ x, z, r });
    return g;
  };

  const cx = HUB.cx, cz = HUB.cy;
  const holo = M.hologramme();
  poser(holo.groupe, cx, cz, 0.8);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    poser(M.jardiniere(i + 1), cx + Math.cos(a) * 5.75, cz + Math.sin(a) * 5.75, 0.5);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const b = poser(M.banc(), cx + Math.cos(a) * 3.3, cz + Math.sin(a) * 3.3, 0.55);
    b.rotation.y = -a + Math.PI / 2;
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    poser(M.lampadaire(), cx + Math.cos(a) * 9.4, cz + Math.sin(a) * 9.4, 0.2);
  }
  poser(M.borne(), cx - 1.9, cz - 4.4, 0.4);

  poser(M.drapeau(), DRAPEAU.x + 0.5, DRAPEAU.y + 0.5, 0, 0);
  const modelesRochers = Array.from({ length: 6 }, (_, i) => M.rocher(i + 10));
  for (let i = 0; i < 80; i++) {
    const tx = Math.floor(alea() * carte.largeur), ty = Math.floor(alea() * carte.hauteur);
    let libre = true;
    for (let dy = -2; dy <= 2 && libre; dy++) for (let dx = -2; dx <= 2; dx++) if (carte.nature[ty + dy]?.[tx + dx] !== Nature.Vide) libre = false;
    if (!libre) continue;
    const r = modelesRochers[i % 6].clone();
    r.rotation.y = alea() * Math.PI * 2;
    poser(r, tx + alea(), ty + alea(), 0, h[ty][tx]);
  }

  return { racine, portes, coupoles, obstacles, astreHolo: holo.astre };
}
