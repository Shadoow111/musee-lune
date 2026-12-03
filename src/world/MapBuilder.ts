// Transforme la description géométrique (mapData) en grille de tuiles :
// sol des dômes, couloirs, parois de verre, portes et gouffre.

import { CARTE, DOMES, HUB, LARGEUR_COULOIR, GOUFFRE, type Dome } from './mapData';
import { TUILE, ZONES_ACCENT, rng } from './textures';

export enum Nature { Vide, Sol, Couloir, Mur, Porte, Gouffre }

export interface Carte {
  largeur: number;
  hauteur: number;
  tuiles: number[][]; // index de rendu
  nature: Nature[][];
  zone: (string | null)[][]; // dôme ou couloir auquel appartient la case
  portes: Record<string, [number, number][]>; // id du dôme -> cases de la porte
  gouffre: [number, number][];
}

const marchable = (n: Nature) => n === Nature.Sol || n === Nature.Couloir || n === Nature.Porte || n === Nature.Gouffre;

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
  const portes: Carte['portes'] = {};
  const gouffre: [number, number][] = [];

  // 1. Sol des dômes
  const tousLesDomes: Dome[] = [HUB, ...DOMES];
  for (const d of tousLesDomes) {
    for (let y = 0; y < hauteur; y++) {
      for (let x = 0; x < largeur; x++) {
        if (Math.hypot(x + 0.5 - d.cx, y + 0.5 - d.cy) <= d.r) {
          nature[y][x] = Nature.Sol;
          zone[y][x] = d.id;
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
        if (d.gouffre && p.s >= HUB.r + GOUFFRE.debut && p.s <= HUB.r + GOUFFRE.fin) {
          nature[y][x] = Nature.Gouffre;
          gouffre.push([x, y]);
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

  // 4. Choix de la tuile affichée pour chaque case
  const alea = rng(42);
  const tuiles = grille<number>(0);
  for (let y = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++) {
      const n = nature[y][x];
      const dessous = nature[y + 1]?.[x];
      const dessus = nature[y - 1]?.[x];
      switch (n) {
        case Nature.Vide:
          tuiles[y][x] = TUILE.VIDE + (alea() < 0.04 ? 3 : Math.floor(alea() * 3));
          break;
        case Nature.Mur:
          // Si le sol est juste en dessous, on voit la face de la paroi : c'est la fausse 3D.
          tuiles[y][x] = dessous !== undefined && marchable(dessous) ? TUILE.MUR_FACE : TUILE.MUR_HAUT;
          break;
        case Nature.Couloir:
          tuiles[y][x] = TUILE.COULOIR;
          break;
        case Nature.Porte:
          tuiles[y][x] = TUILE.PORTE;
          break;
        case Nature.Gouffre:
          tuiles[y][x] = dessus !== Nature.Gouffre ? TUILE.FALAISE : TUILE.GOUFFRE;
          break;
        case Nature.Sol: {
          const id = zone[y][x]!;
          const d = tousLesDomes.find((dd) => dd.id === id)!;
          const bord = Math.hypot(x + 0.5 - d.cx, y + 0.5 - d.cy) > d.r - 1.3;
          if (bord && (x + y) % 2 === 0) tuiles[y][x] = TUILE.ACCENT + ZONES_ACCENT.indexOf(id);
          else tuiles[y][x] = (id === 'hub' ? TUILE.HUB : TUILE.SOL) + ((x + y) % 2);
          break;
        }
      }
    }
  }

  return { largeur, hauteur, tuiles, nature, zone, portes, gouffre };
}

export { marchable };
