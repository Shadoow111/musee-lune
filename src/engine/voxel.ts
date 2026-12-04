// Outils de construction voxel : on empile des cubes colorés, puis on fusionne le tout
// en une seule géométrie (en ne gardant que les faces visibles) pour que le rendu reste rapide.

import * as THREE from 'three';

type V3 = [number, number, number];

// Les 6 faces d'un cube unité : normale + 4 coins dans le sens trigonométrique vu de l'extérieur.
const FACES: { n: V3; c: V3[] }[] = [
  { n: [1, 0, 0], c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { n: [-1, 0, 0], c: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, 1], c: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]] },
  { n: [0, 0, -1], c: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] },
];

const couleur = new THREE.Color();

/** Accumule des quadrilatères (positions, normales, couleurs) puis produit une BufferGeometry. */
export class Ecrivain {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private idx: number[] = [];

  quad(coins: V3[], n: V3, couleurs: number | number[]) {
    const base = this.pos.length / 3;
    coins.forEach((p, i) => {
      this.pos.push(...p);
      this.nor.push(...n);
      couleur.setHex(Array.isArray(couleurs) ? couleurs[i] : couleurs); // sRGB -> linéaire
      this.col.push(couleur.r, couleur.g, couleur.b);
    });
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** Pavé plein (toutes ses faces), coin inférieur en (x, y, z). */
  pave(x: number, y: number, z: number, w: number, h: number, d: number, c: number, faces = 0b111111) {
    FACES.forEach((f, i) => {
      if (!(faces & (1 << i))) return;
      this.quad(f.c.map(([a, b, e]) => [x + a * w, y + b * h, z + e * d] as V3), f.n, c);
    });
  }

  get vide() {
    return this.idx.length === 0;
  }

  geometrie() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

/** Grille de voxels (coordonnées entières) ; seules les faces non cachées sont générées. */
// Clé numérique d'un voxel : évite de créer une chaîne « x,y,z » à chaque accès (GreenSkill).
// Coordonnées acceptées : de -512 à 511 sur chaque axe.
const cle = (x: number, y: number, z: number) => (x + 512) + (y + 512) * 1024 + (z + 512) * 1048576;
const decoder = (k: number): [number, number, number] => [(k % 1024) - 512, (Math.floor(k / 1024) % 1024) - 512, Math.floor(k / 1048576) - 512];

export class Voxels {
  private cases = new Map<number, number>();
  min: V3 = [Infinity, Infinity, Infinity];
  max: V3 = [-Infinity, -Infinity, -Infinity];

  set(x: number, y: number, z: number, c: number) {
    this.cases.set(cle(x, y, z), c);
    this.min = [Math.min(this.min[0], x), Math.min(this.min[1], y), Math.min(this.min[2], z)];
    this.max = [Math.max(this.max[0], x), Math.max(this.max[1], y), Math.max(this.max[2], z)];
    return this;
  }

  /** Remplit un pavé [x0, x1[ × [y0, y1[ × [z0, z1[ ; la couleur peut dépendre de la position (-1 = laisser vide). */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: number | ((x: number, y: number, z: number) => number)) {
    for (let x = x0; x < x1; x++)
      for (let y = y0; y < y1; y++)
        for (let z = z0; z < z1; z++) {
          const v = typeof c === 'number' ? c : c(x, y, z);
          if (v >= 0) this.set(x, y, z, v);
        }
    return this;
  }

  /** Sphère pleine. */
  boule(cx: number, cy: number, cz: number, r: number, c: number | ((x: number, y: number, z: number) => number)) {
    for (let x = Math.floor(cx - r); x <= cx + r; x++)
      for (let y = Math.floor(cy - r); y <= cy + r; y++)
        for (let z = Math.floor(cz - r); z <= cz + r; z++)
          if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 + (z + 0.5 - cz) ** 2 <= r * r) this.set(x, y, z, typeof c === 'number' ? c : c(x, y, z));
    return this;
  }

  get vide() {
    return this.cases.size === 0;
  }

  /** Géométrie à l'échelle `taille`, décalée de `origine` (en voxels). */
  geometrie(taille: number, origine: V3 = [0, 0, 0]) {
    const e = new Ecrivain();
    for (const [k, c] of this.cases) {
      const [x, y, z] = decoder(k);
      FACES.forEach((f) => {
        if (this.cases.has(cle(x + f.n[0], y + f.n[1], z + f.n[2]))) return; // face cachée
        e.quad(f.c.map(([a, b, d]) => [(x + a - origine[0]) * taille, (y + b - origine[1]) * taille, (z + d - origine[2]) * taille] as V3), f.n, c);
      });
    }
    return e.geometrie();
  }
}

// ---------------------------------------------------------------- Matériaux partagés

export const MAT = {
  mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.05 }),
  lumiere: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  verre: new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.32, roughness: 0.1, metalness: 0.2, depthWrite: false }),
};

/**
 * Un modèle voxel en trois couches : opaque, lumineuse (non éclairée, « brille ») et verre.
 * Le groupe produit est centré en x/z et posé au sol (y = 0).
 */
export class Modele {
  mat = new Voxels();
  lumiere = new Voxels();
  verre = new Voxels();

  constructor(private taille = 1 / 10) {}

  groupe(ombres = true) {
    const couches = [this.mat, this.lumiere, this.verre].filter((v) => !v.vide);
    const min = [0, 1, 2].map((i) => Math.min(...couches.map((v) => v.min[i])));
    const max = [0, 1, 2].map((i) => Math.max(...couches.map((v) => v.max[i])));
    const origine: V3 = [(min[0] + max[0] + 1) / 2, min[1], (min[2] + max[2] + 1) / 2];
    const g = new THREE.Group();
    const ajouter = (v: Voxels, m: THREE.Material, projette: boolean) => {
      if (v.vide) return;
      const mesh = new THREE.Mesh(v.geometrie(this.taille, origine), m);
      mesh.castShadow = projette && ombres;
      mesh.receiveShadow = m !== MAT.verre;
      g.add(mesh);
    };
    ajouter(this.mat, MAT.mat, true);
    ajouter(this.lumiere, MAT.lumiere, false);
    ajouter(this.verre, MAT.verre, false);
    return g;
  }
}

export const hex = (s: string) => parseInt(s.slice(1), 16);

export function teinte(c: number, f: number) {
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  const t = (v: number) => Math.max(0, Math.min(255, Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f))));
  return (t(r) << 16) | (t(g) << 8) | t(b);
}
