// Transforme la description géométrique (mapData) en grille logique :
// sol des dômes, couloirs, parois de verre, portes et gouffre. Le rendu 3D lit cette grille.

import { CARTE, DOMES, HUB, LARGEUR_COULOIR, CRATERE_METEORITE, type Dome } from './mapData';

export enum Nature { Vide, Sol, Couloir, Mur, Porte, Gouffre }

export interface Carte {
  largeur: number;
  hauteur: number;
  nature: Nature[][];
  zone: (string | null)[][]; // dôme ou couloir auquel appartient la case
  bord: boolean[][]; // case de sol au bord d'un dôme (lumières colorées)
  portes: Record<string, [number, number][]>; // id du dôme -> cases de la porte
  gouffre: [number, number][];
  cratere: { x: number; z: number; r: number; rayonEn: (angle: number) => number };
}

export const marchable = (n: Nature) => n === Nature.Sol || n === Nature.Couloir || n === Nature.Porte || n === Nature.Gouffre;
export const TOUS_LES_DOMES: Dome[] = [HUB, ...DOMES];
export const domeParId = (id: string) => TOUS_LES_DOMES.find((d) => d.id === id)!;

// Distance d'un point au segment AB et position projetée (en tuiles depuis A)
function projection(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay;
  const long = Math.hypot(dx, dy);
  const s = Math.max(0, Math.min(long, ((px - ax) * dx + (py - ay) * dy) / long));
  const qx = ax + (dx / long) * s, qy = ay + (dy / long) * s;
  return { dist: Math.hypot(px - qx, py - qy), s, long };
}

export function construireCarte(): Carte {
  const { largeur, hauteur } = CARTE;
  const grille = <V>(v: V) => Array.from({ length: hauteur }, () => Array<V>(largeur).fill(v));
  const nature = grille<Nature>(Nature.Vide);
  const zone = grille<string | null>(null);
  const bord = grille(false);
  const portes: Carte['portes'] = {};
  const gouffre: [number, number][] = [];

  // 1. Sol des dômes (et cases de bord, qui portent les lumières colorées)
  for (const d of TOUS_LES_DOMES) {
    for (let y = 0; y < hauteur; y++) {
      for (let x = 0; x < largeur; x++) {
        const dist = Math.hypot(x + 0.5 - d.cx, y + 0.5 - d.cy);
        if (dist <= d.r) {
          nature[y][x] = Nature.Sol;
          zone[y][x] = d.id;
          bord[y][x] = dist > d.r - 1.3 && (x + y) % 2 === 0;
        }
      }
    }
  }

  // 2. Couloirs entre le hub et chaque dôme, avec porte ou gouffre
  for (const d of DOMES.filter((d) => d.couloir)) {
    if (d.porte) portes[d.id] = [];
    for (let y = 0; y < hauteur; y++) {
      for (let x = 0; x < largeur; x++) {
        if (nature[y][x] !== Nature.Vide) continue;
        const p = projection(x + 0.5, y + 0.5, HUB.cx, HUB.cy, d.cx, d.cy);
        if (p.dist > LARGEUR_COULOIR) continue;
        nature[y][x] = Nature.Couloir;
        zone[y][x] = `couloir-${d.id}`;
        const finCouloir = p.long - d.r; // le couloir rejoint le dôme ici
        if (d.porte && p.s >= finCouloir - 2.5 && p.s <= finCouloir - 0.5) {
          nature[y][x] = Nature.Porte;
          portes[d.id].push([x, y]);
        }
      }
    }
  }

  // 3. Parois : toute case vide qui touche (même en diagonale) une case marchable
  for (let y = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++) {
      if (nature[y][x] !== Nature.Vide) continue;
      voisins: for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const n = nature[y + dy]?.[x + dx];
          if (n !== undefined && marchable(n)) {
            nature[y][x] = Nature.Mur;
            break voisins;
          }
        }
      }
    }
  }

  // 4. Le cratère de météorite : il a traversé le couloir de 2026, parois comprises.
  //    Bord irrégulier : le rayon varie avec l'angle (somme de sinusoïdes).
  const dc = DOMES.find((d) => d.gouffre)!;
  const long = Math.hypot(dc.cx - HUB.cx, dc.cy - HUB.cy);
  const s0 = HUB.r + CRATERE_METEORITE.distance;
  const cratere = {
    x: HUB.cx + ((dc.cx - HUB.cx) / long) * s0,
    z: HUB.cy + ((dc.cy - HUB.cy) / long) * s0,
    r: CRATERE_METEORITE.rayon,
    rayonEn: (a: number) => CRATERE_METEORITE.rayon * (1 + 0.14 * Math.sin(3 * a + 1) + 0.09 * Math.sin(5 * a + 2.3) + 0.06 * Math.sin(9 * a)),
  };
  for (let y = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++) {
      const dx = x + 0.5 - cratere.x, dz = y + 0.5 - cratere.z;
      if (Math.hypot(dx, dz) > cratere.rayonEn(Math.atan2(dz, dx))) continue;
      nature[y][x] = Nature.Gouffre;
      zone[y][x] = `couloir-${dc.id}`;
      gouffre.push([x, y]);
    }
  }

  return { largeur, hauteur, nature, zone, bord, portes, gouffre, cratere };
}
