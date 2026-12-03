// Construit la base lunaire en 3D voxel à partir de la grille logique (MapBuilder).
// Repère : 1 case = 1 unité ; x vers l'est, z vers le sud (z = ligne de la carte), y vers le haut.

import * as THREE from 'three';
import { Ecrivain, MAT, hex, teinte } from '../engine/voxel';
import { rng } from '../engine/rng';
import { sansCourbure } from '../engine/courbure';
import { Nature, TOUS_LES_DOMES, type Carte } from './MapBuilder';
import { CRATERES, DOMES, DRAPEAU, HUB } from './mapData';
import { ACCENT_ZONE, AMBIANCE, PAL } from './palette';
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
export const DEPART_HUB = 3.4; // le socle d'arrivée est à cette distance au sud du centre du hub
const HAUT_MUR = 1.65;

export interface Obstacle { x: number; z: number; r: number }

export interface Monde {
  racine: THREE.Group;
  ciel: THREE.Group; // étoiles et Terre : suivent la caméra
  terre: THREE.Object3D;
  portes: Record<string, THREE.Group>;
  coupoles: { id: string; verre: THREE.MeshStandardMaterial; aretes: THREE.LineBasicMaterial }[];
  obstacles: Obstacle[];
  astreHolo: THREE.Group;
  robots: { objet: THREE.Object3D; rayon: number; vitesse: number; phase: number }[]; // robots de nettoyage du hub
  fondCratere: THREE.Vector3; // position de la météorite (pour les braises)
}

const REGOLITHE = PAL.regolithe.map(hex);
void REGOLITHE;

/** Bruit doux (somme de sinusoïdes) : dessine des « mers » lunaires sombres et des hautes terres claires. */
const bruitLune = (x: number, y: number) =>
  Math.sin(x * 0.071 + Math.cos(y * 0.053) * 1.7) * 0.5 + Math.sin(y * 0.089 - x * 0.031) * 0.35 + Math.sin((x + y) * 0.19) * 0.15;

function couleurRegolithe(x: number, y: number, r: number) {
  const n = bruitLune(x, y); // environ -1 à 1
  const base = n < -0.25 ? 0x5d5d63 : n < 0.15 ? 0x6c6c72 : n < 0.5 ? 0x77777d : 0x828288;
  return teinte(base, (r - 0.5) * 0.12);
}

/** Profil d'un cratère : cuvette, puis bourrelet. `d` = distance au centre / rayon. */
function profilCratere(d: number, profondeur: number) {
  if (d < 1) return -profondeur * (1 - d * d);
  if (d < 1.45) return profondeur * 0.45 * Math.sin(((d - 1) / 0.45) * Math.PI);
  return 0;
}

export function construireMonde(carte: Carte): Monde {
  const racine = new THREE.Group();
  const obstacles: Obstacle[] = [];
  const alea = rng(42);
  const cr = carte.cratere;
  /** Position relative au cratère : 0 au centre, 1 sur le bord (bord irrégulier). */
  const uCratere = (x: number, y: number) => {
    const dx = x + 0.5 - cr.x, dz = y + 0.5 - cr.z;
    return Math.hypot(dx, dz) / cr.rayonEn(Math.atan2(dz, dx));
  };

  // ---- Hauteurs et couleurs de chaque case
  const h = carte.nature.map((ligne) => ligne.map((n) => HAUTEUR[n]));
  const coul = carte.nature.map((ligne, y) =>
    ligne.map((n, x) => {
      const pair = (x + y) % 2 === 0;
      switch (n) {
        case Nature.Vide: return couleurRegolithe(x, y, alea());
        case Nature.Sol: return AMBIANCE[carte.zone[y][x]!].sol[pair ? 0 : 1];
        case Nature.Couloir: case Nature.Porte: return pair ? 0x767a82 : 0x70747b;
        case Nature.Mur: return 0x7c8792;
        case Nature.Gouffre: return 0x2a2420;
      }
    }),
  );

  // Cratères procéduraux : uniquement sur le régolithe, loin des parois
  const libreAutour = (cx: number, cy: number, r: number) => {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if (carte.nature[y]?.[x] !== Nature.Vide) return false;
    return true;
  };
  const crateres = [...CRATERES.map((c) => ({ ...c }))];
  for (let i = 0; i < 260 && crateres.length < 70; i++) {
    const taille = 1 + Math.floor(alea() * alea() * 5);
    const c = { x: Math.floor(alea() * carte.largeur), y: Math.floor(alea() * carte.hauteur), taille };
    if (libreAutour(c.x, c.y, taille + 2)) crateres.push(c);
  }
  for (const c of crateres) {
    const prof = 0.12 + c.taille * 0.07;
    for (let y = Math.floor(c.y - c.taille * 1.5); y <= c.y + c.taille * 1.5; y++) {
      for (let x = Math.floor(c.x - c.taille * 1.5); x <= c.x + c.taille * 1.5; x++) {
        if (carte.nature[y]?.[x] !== Nature.Vide) continue;
        const d = Math.hypot(x - c.x, y - c.y) / c.taille;
        const dh = profilCratere(d, prof);
        if (dh === 0) continue;
        h[y][x] = Math.round(dh * 16) / 16; // marches nettes, façon voxel
        coul[y][x] = dh < 0 ? teinte(coul[y][x], -0.12 - (1 - d) * 0.12) : teinte(coul[y][x], 0.14);
      }
    }
  }
  // Les cratères du schéma gardent leur forme d'origine (anciens rebords)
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

  // Le cratère de météorite : une cuvette irrégulière, plus sombre et plus chaude vers le fond,
  // entourée d'un bourrelet d'éjectas sur le régolithe.
  let fondY = 0;
  for (let y = 0; y < carte.hauteur; y++) {
    for (let x = 0; x < carte.largeur; x++) {
      const u = uCratere(x, y);
      if (carte.nature[y][x] === Nature.Gouffre) {
        // Les parois descendent en marches, puis plongent dans un noir sans fond
        const prof = u > 0.72 ? 0.4 + (1 - u) * 4 + alea() * 0.2 : 14;
        h[y][x] = -prof;
        fondY = Math.min(fondY, -prof);
        coul[y][x] = u > 0.85 ? teinte(0x5e5650, -alea() * 0.2) : u > 0.72 ? teinte(0x2a2622, -alea() * 0.2) : 0x000000;
      } else if (carte.nature[y][x] === Nature.Vide && u < 1.7) {
        h[y][x] = 0.1 + (1.7 - u) * 0.35 + alea() * 0.12;
        coul[y][x] = teinte(0x8a8580, -alea() * 0.15);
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

  // Plaine lunaire au-delà de la carte (subdivisée pour bien suivre la courbure)
  const formePlaine = new THREE.PlaneGeometry(800, 800, 220, 220);
  formePlaine.rotateX(-Math.PI / 2);
  formePlaine.translate(carte.largeur / 2, -0.01, carte.hauteur / 2);
  const grandsCrateres = Array.from({ length: 140 }, () => ({ x: carte.largeur / 2 + (alea() - 0.5) * 700, z: carte.hauteur / 2 + (alea() - 0.5) * 700, r: 3 + alea() * alea() * 22 }));
  const posPlaine = formePlaine.getAttribute('position');
  const coulPlaine: number[] = [];
  const cc = new THREE.Color();
  for (let i = 0; i < posPlaine.count; i++) {
    const x = posPlaine.getX(i), z = posPlaine.getZ(i);
    const dansCarte = x > -4 && x < carte.largeur + 4 && z > -4 && z < carte.hauteur + 4;
    // Sous la base, la plaine s'enfonce loin : sinon elle masquerait le fond du cratère
    const sousLaBase = x > 3 && x < carte.largeur - 3 && z > 3 && z < carte.hauteur - 3;
    let y = sousLaBase ? -40 : -0.01, ombre = 0;
    if (!dansCarte) {
      for (const c of grandsCrateres) {
        const d = Math.hypot(x - c.x, z - c.z) / c.r;
        if (d < 1.45) {
          y += profilCratere(d, c.r * 0.16);
          ombre += d < 1 ? -0.1 : 0.06;
        }
      }
      y += Math.sin(x * 0.05) * Math.cos(z * 0.043) * 0.6;
    }
    posPlaine.setY(i, y);
    cc.setHex(teinte(couleurRegolithe(x, z, 0.5), ombre));
    coulPlaine.push(cc.r, cc.g, cc.b);
  }
  formePlaine.setAttribute('color', new THREE.Float32BufferAttribute(coulPlaine, 3));
  formePlaine.computeVertexNormals();
  const plaine = new THREE.Mesh(formePlaine, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  plaine.receiveShadow = true;
  racine.add(plaine);

  // ---- Parois de verre (soufflées près du cratère), rambarde, lumières et motifs au sol
  const verre = new Ecrivain(), metal = new Ecrivain(), lumieres = new Ecrivain();
  const estMur = (x: number, y: number) => carte.nature[y]?.[x] === Nature.Mur;
  for (let y = 0; y < carte.hauteur; y++) {
    for (let x = 0; x < carte.largeur; x++) {
      if (estMur(x, y)) {
        if (uCratere(x, y) < 1.9) continue; // paroi soufflée par l'impact
        const faces = (estMur(x + 1, y) ? 0 : 1) | (estMur(x - 1, y) ? 0 : 2) | 4 | (estMur(x, y + 1) ? 0 : 16) | (estMur(x, y - 1) ? 0 : 32);
        verre.pave(x, HAUTEUR[Nature.Mur], y, 1, HAUT_MUR - HAUTEUR[Nature.Mur], 1, 0xcfe8ff, faces & ~4);
        metal.pave(x, HAUT_MUR, y, 1, 0.08, 1, 0x8792a0, faces);
        if ((x * 3 + y * 5) % 4 === 0) {
          metal.pave(x + 0.41, HAUTEUR[Nature.Mur], y + 0.41, 0.18, HAUT_MUR - HAUTEUR[Nature.Mur], 0.18, 0x6c7684); // montant
          metal.pave(x + 0.33, HAUT_MUR + 0.08, y + 0.33, 0.34, 0.1, 0.34, 0x9aa5b2); // chapeau
        }
        // liseré lumineux côté intérieur, à la couleur du dôme voisin
        const voisin = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy]) => carte.zone[y + dy]?.[x + dx]).find((z) => z && ACCENT_ZONE[z]);
        if (voisin) lumieres.pave(x, HAUTEUR[Nature.Mur], y, 1, 0.04, 1, teinte(hex(ACCENT_ZONE[voisin]), -0.35), 0b110111);
        continue;
      }
      if (carte.nature[y][x] !== Nature.Sol) continue;
      const zone = carte.zone[y][x]!;
      const accent = hex(ACCENT_ZONE[zone]);
      if (carte.bord[y][x]) lumieres.pave(x + 0.32, SOL, y + 0.32, 0.36, 0.05, 0.36, accent, 0b110111);
      // Motifs propres à chaque dôme
      else if (zone === '2026' && (x * 7 + y * 13) % 5 === 0) lumieres.pave(x, SOL, y + 0.46, 1, 0.02, 0.08, accent, 0b110111); // pistes de circuit
      else if (zone === '2026' && (x * 11 + y * 3) % 7 === 0) lumieres.pave(x + 0.46, SOL, y, 0.08, 0.02, 1, teinte(accent, -0.3), 0b110111);
      else if (zone === '2046' && (x * 5 + y * 9) % 6 === 0) lumieres.pave(x + 0.45, SOL, y + 0.45, 0.1, 0.02, 0.1, 0xe6d9ff, 0b110111); // poussière d'étoiles
      else if (zone === '2036' && (x + y) % 4 === 0) lumieres.pave(x, SOL, y + 0.97, 1, 0.01, 0.03, teinte(accent, -0.35), 0b110111); // quadrillage de labo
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

  // ---- Coupoles de verre, années au sol et lumière d'ambiance de chaque dôme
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

    const amb = AMBIANCE[d.id];
    const lampe = new THREE.PointLight(amb.lumiere, amb.intensite, d.r * 1.8, 1.3);
    lampe.position.set(d.cx, 4, d.cy);
    racine.add(lampe);

    if (d.id !== 'hub') {
      const annee = M.texteAuSol(d.id === 'final' ? '???' : d.id, hex(ACCENT_ZONE[d.id]));
      annee.position.set(d.cx, SOL + 0.01, d.cy - d.r + 2.2);
      racine.add(annee);
    }
  }

  // ---- Décors du hub
  const poser = (g: THREE.Object3D, x: number, z: number, r = 0, y = SOL) => {
    g.position.set(x, y, z);
    racine.add(g);
    if (r) obstacles.push({ x, z, r });
    return g;
  };

  const cx = HUB.cx, cz = HUB.cy;
  // Statue du logo de la base au centre ; socle d'arrivée juste devant (on y apparaît)
  const statue = M.statueSelene();
  poser(statue.groupe, cx, cz, 1.0);
  poser(M.socleArrivee(), cx, cz + DEPART_HUB, 0, SOL - 0.08);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    poser(M.jardiniere(i + 1), cx + Math.cos(a) * 5.75, cz + Math.sin(a) * 5.75, 0.5);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const b = poser(M.banc(), cx + Math.cos(a) * 3.6, cz + Math.sin(a) * 3.6, 0.55);
    b.rotation.y = -a + Math.PI / 2;
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    poser(M.lampadaire(), cx + Math.cos(a) * 9.4, cz + Math.sin(a) * 9.4, 0.2);
  }
  poser(M.borne(), cx - 1.9, cz - 7.4, 0.4);
  // Un panneau à l'entrée de chaque couloir
  for (const d of DOMES.filter((dd) => dd.couloir)) {
    const l = Math.hypot(d.cx - cx, d.cy - cz), ux = (d.cx - cx) / l, uz = (d.cy - cz) / l;
    poser(M.panneau(d.id, hex(ACCENT_ZONE[d.id])), cx + ux * (HUB.r - 2.2) - uz * 2.2, cz + uz * (HUB.r - 2.2) + ux * 2.2, 0.2);
  }

  // Arches métalliques au-dessus des couloirs, tous les 3 m (sauf au-dessus du cratère)
  for (const d of DOMES.filter((dd) => dd.couloir)) {
    const l = Math.hypot(d.cx - cx, d.cy - cz), ux = (d.cx - cx) / l, uz = (d.cy - cz) / l;
    for (let s = HUB.r + 1.5; s < l - d.r - 0.5; s += 3) {
      const px = cx + ux * s, pz = cz + uz * s;
      if (uCratere(Math.floor(px), Math.floor(pz)) < 2) continue;
      const arche = new Ecrivain();
      arche.pave(-2.3, 0, -0.08, 4.6, 0.14, 0.16, 0x8792a0);
      arche.pave(-2.3, -1.6, -0.08, 0.16, 1.6, 0.16, 0x6c7684);
      arche.pave(2.14, -1.6, -0.08, 0.16, 1.6, 0.16, 0x6c7684);
      const g = new THREE.Mesh(arche.geometrie(), MAT.mat);
      g.castShadow = true;
      g.position.set(px, HAUT_MUR + 0.15, pz);
      g.rotation.y = Math.atan2(ux, uz) + Math.PI / 2;
      racine.add(g);
      const feu = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.1), MAT.lumiere.clone());
      (feu.material as THREE.MeshBasicMaterial).vertexColors = false;
      (feu.material as THREE.MeshBasicMaterial).color.set(ACCENT_ZONE[d.id]);
      feu.position.set(px, HAUT_MUR + 0.12, pz);
      feu.rotation.y = g.rotation.y;
      racine.add(feu);
    }
  }
  // Anneau de lumières suspendu au-dessus du socle d'arrivée, et mâts à bannières au fond du hub
  const anneau = M.anneauSuspendu(40);
  anneau.position.set(cx, 4.6, cz);
  racine.add(anneau);
  [[-7, -12, PAL.cyan], [-2.5, -14, PAL.orange], [2.5, -14, PAL.magenta], [7, -12, PAL.vert]].forEach(([dx, dz, c]) =>
    poser(M.mat(hex(c as string)), cx + (dx as number), cz + (dz as number), 0.2));

  // Petites expositions et distributeurs entre les couloirs, robots de nettoyage
  const entre = [[48, 'satellite', PAL.cyan], [111, 'globe', PAL.vert], [180, 'atome', PAL.magenta], [-22, 'satellite', PAL.orange]] as const;
  entre.forEach(([deg, type, c], i) => {
    const a = (deg * Math.PI) / 180;
    poser(M.miniExpo(type, hex(c)), cx + Math.cos(a) * 12.5, cz + Math.sin(a) * 12.5, 0.4);
    const d = poser(M.distributeur(hex(i % 2 ? PAL.violet : PAL.orange)), cx + Math.cos(a + 0.22) * 14.5, cz + Math.sin(a + 0.22) * 14.5, 0.45);
    d.rotation.y = -a - Math.PI / 2;
  });
  const robots: Monde['robots'] = [
    { objet: poser(M.robotNettoyeur(), cx, cz), rayon: 8.6, vitesse: 0.35, phase: 0 },
    { objet: poser(M.robotNettoyeur(), cx, cz), rayon: 10.8, vitesse: -0.22, phase: 2 },
  ];

  // Extérieur : champs solaires, antennes, rover, ancien atterrisseur près du drapeau
  const dehorsLibre = (x: number, z: number, marge: number) => {
    for (let dy = -marge; dy <= marge; dy++) for (let dx = -marge; dx <= marge; dx++) if (carte.nature[Math.floor(z) + dy]?.[Math.floor(x) + dx] !== Nature.Vide) return false;
    return uCratere(Math.floor(x), Math.floor(z)) > 2.2;
  };
  const dehors = (obj: THREE.Object3D, x: number, z: number, rot = 0, marge = 2) => {
    if (!dehorsLibre(x, z, marge)) return;
    obj.rotation.y = rot;
    poser(obj, x, z, 0, h[Math.floor(z)][Math.floor(x)]);
  };
  for (const [ox, oz] of [[93, 80], [63, 20], [112, 96]]) {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) dehors(M.panneauSolaire(), ox + i * 1.4, oz + j * 1.3, 0, 1);
  }
  dehors(M.parabole(), 30, 63, 0.6);
  dehors(M.parabole(), 113, 30, -0.4);
  dehors(M.parabole(), 6, 34, 1.2);
  dehors(M.rover(), 58, 102, 0.8);
  dehors(M.rover(), 120, 54, -1.4);
  dehors(M.atterrisseur(), 15, 92, 0.3, 3);
  // Verticalité à l'extérieur : pylônes de signalisation et grand radiotélescope (ils ne cachent pas l'intérieur des dômes)
  for (const [x, z] of [[8, 12], [124, 10], [124, 104], [4, 60], [96, 106], [100, 4]]) dehors(M.tour(), x, z, 0, 1);
  const grand = M.parabole();
  grand.scale.setScalar(2.2);
  dehors(grand, 118, 74, -0.8, 3);
  for (const [x, z, l, r] of [[88, 78, 5, 0.3], [60, 24, 4, -0.2]] as const) dehors(M.conduite(l), x, z, r, 1);

  poser(M.drapeau(), DRAPEAU.x + 0.5, DRAPEAU.y + 0.5, 0, 0);
  const modelesRochers = Array.from({ length: 6 }, (_, i) => M.rocher(i + 10));
  for (let i = 0; i < 110; i++) {
    const tx = Math.floor(alea() * carte.largeur), ty = Math.floor(alea() * carte.hauteur);
    let libre = true;
    for (let dy = -2; dy <= 2 && libre; dy++) for (let dx = -2; dx <= 2; dx++) if (carte.nature[ty + dy]?.[tx + dx] !== Nature.Vide) libre = false;
    if (!libre) continue;
    const r = modelesRochers[i % 6].clone();
    r.rotation.y = alea() * Math.PI * 2;
    poser(r, tx + alea(), ty + alea(), 0, h[ty][tx]);
  }

  // ---- Le cratère : un abîme noir, débris et éclats de verre autour
  const fond = new THREE.Vector3(cr.x, fondY + 0.15, cr.z);
  // Un disque noir mat couvre le fond : on ne voit rien, ce qui est précisément le but
  const abime = new THREE.Mesh(new THREE.CircleGeometry(cr.r * 1.3, 24), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false }));
  abime.rotation.x = -Math.PI / 2;
  abime.position.set(cr.x, -3.5, cr.z);
  racine.add(abime);
  for (let i = 0; i < 26; i++) {
    const a = alea() * Math.PI * 2, u = 1.05 + alea() * 0.7;
    const x = cr.x + Math.cos(a) * cr.rayonEn(a) * u, z = cr.z + Math.sin(a) * cr.rayonEn(a) * u;
    const tx = Math.floor(x), ty = Math.floor(z);
    const n = carte.nature[ty]?.[tx];
    if (n === undefined || n === Nature.Gouffre) continue;
    const obj = n === Nature.Mur || (n === Nature.Couloir && i % 3 === 0) ? M.eclatsVerre(i) : M.debris(i);
    obj.rotation.y = alea() * Math.PI * 2;
    poser(obj, x, z, 0, h[ty][tx] + (n === Nature.Mur ? -0.2 : 0));
  }

  // ---- Le ciel : étoiles et Terre (hors courbure, ils suivent la caméra)
  const ciel = new THREE.Group();
  const etoiles = new THREE.BufferGeometry();
  const pos: number[] = [];
  for (let i = 0; i < 2500; i++) {
    const v = new THREE.Vector3(alea() * 2 - 1, alea() * 2 - 1, alea() * 2 - 1).normalize().multiplyScalar(450);
    pos.push(v.x, v.y, v.z);
  }
  etoiles.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  ciel.add(new THREE.Points(etoiles, sansCourbure(new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false }))));
  const terre = M.terre();
  terre.traverse((o) => {
    if (o instanceof THREE.Mesh) o.material = sansCourbure(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  });
  terre.scale.setScalar(2.4);
  terre.position.copy(new THREE.Vector3(-0.35, -0.62, -1).normalize().multiplyScalar(300));
  ciel.add(terre);

  return { racine, ciel, terre, portes, coupoles, obstacles, astreHolo: statue.orbite, robots, fondCratere: fond };
}
