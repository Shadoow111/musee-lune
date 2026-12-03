// Cap Canaveral, 3 décembre 2026 : le pas de tir où la fusée se pose sur Terre.
// La zone est construite loin de la base lunaire (x = TERRE.x) dans la même scène.

import * as THREE from 'three';
import { Ecrivain, MAT } from '../engine/voxel';
import { rng } from '../engine/rng';
import { SOL } from './WorldRenderer';
import * as M from './models';

export const TERRE = { x: 1000, z: 50, demi: 26 }; // centre du pas de tir, demi-taille de la zone marchable

export interface ZoneTerre {
  racine: THREE.Group;
  ocean: THREE.Mesh;
  obstacles: { x: number; z: number; r: number }[];
  rectangles: { x0: number; z0: number; x1: number; z1: number }[];
}

export function construireTerre(): ZoneTerre {
  const racine = new THREE.Group();
  const obstacles: ZoneTerre['obstacles'] = [];
  const rectangles: ZoneTerre['rectangles'] = [];
  const alea = rng(2026);
  const { x: cx, z: cz } = TERRE;

  // Sol : herbe, sable côté océan, béton du pas de tir et route
  const sol = new Ecrivain();
  for (let z = -60; z < 60; z++) {
    for (let x = -60; x < 40; x++) {
      const plage = x > 18;
      const beton = Math.abs(x) <= 6 && Math.abs(z) <= 6;
      const route = Math.abs(x + 1) <= 1 && z > 6 && z < 40;
      const c = beton ? (((x + z) & 1) ? 0xb9bcc2 : 0xc3c6cb) : route ? 0x55585f : plage ? (alea() < 0.5 ? 0xe8d6a8 : 0xdfcc9c) : alea() < 0.5 ? 0x5f9a4a : 0x6aa653;
      const y = beton ? SOL + 0.05 : SOL;
      sol.quad([[cx + x, y, cz + z + 1], [cx + x + 1, y, cz + z + 1], [cx + x + 1, y, cz + z], [cx + x, y, cz + z]], [0, 1, 0], c);
    }
  }
  const mSol = new THREE.Mesh(sol.geometrie(), MAT.mat);
  mSol.receiveShadow = true;
  racine.add(mSol);
  // Tranchée d'évacuation des flammes, au nord du pas de tir
  const tranchee = new THREE.Mesh(new THREE.BoxGeometry(4, 0.1, 3), new THREE.MeshStandardMaterial({ color: 0x2a2a2e }));
  tranchee.position.set(cx, SOL + 0.06, cz - 7.8);
  racine.add(tranchee);

  // Océan (animé dans la boucle) et ciel bleu géré par le jeu
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(300, 300, 60, 60), new THREE.MeshStandardMaterial({ color: 0x2d7fc0, roughness: 0.25, metalness: 0.1, flatShading: true }));
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.set(cx + 190, SOL - 0.35, cz);
  racine.add(ocean);

  const poser = (o: THREE.Object3D, x: number, z: number, r = 0, rot = 0) => {
    o.position.set(cx + x, SOL, cz + z);
    o.rotation.y = rot;
    racine.add(o);
    if (r) obstacles.push({ x: cx + x, z: cz + z, r });
    return o;
  };

  poser(M.tourService(), 3.2, -1.2, 0.7);
  const h = poser(M.hangar(), -24, -24);
  rectangles.push({ x0: cx - 27, z0: cz - 26.5, x1: cx - 21, z1: cz - 21.5 });
  void h;
  poser(M.panneauTexte(['CAP CANAVERAL', 'PAS DE TIR 39A']), -3, 9, 0.4);
  poser(M.panneauTexte(['3 DÉCEMBRE 2026', 'LANCEMENT : NON PRÉVU'], '#d04040'), 4, 9, 0.4);
  for (let i = 0; i < 14; i++) poser(M.palmier(i), 19 + alea() * 6, -24 + i * 3.6 + alea(), 0.35, alea() * 6);
  for (let i = 0; i < 6; i++) poser(M.palmier(i + 40), -14 + alea() * 6, 12 + i * 3, 0.35, alea() * 6);
  poser(M.reservoir(), -9, -4, 0.5);
  poser(M.reservoir(), -9, -1, 0.5);
  poser(M.caisse(0xd04040), 8, 4, 0.4, 0.3);
  poser(M.caisse(0x2a5aa8), 9, 5.2, 0.4, -0.2);
  poser(M.rover(), -6, 14, 0.8, 1.2);
  return { racine, ocean, obstacles, rectangles };
}
