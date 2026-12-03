// Tous les graphismes sont dessinés ici, pixel par pixel, à partir de la palette.
// Aucun fichier image externe : tout est original et libre.

import Phaser from 'phaser';
import { PAL, ACCENT_ZONE } from './palette';

export const T = 16; // taille d'une tuile en pixels

// Index des tuiles dans le tileset généré
export const TUILE = {
  VIDE: 0, // 0 à 3 : variantes de régolithe
  SOL: 4, // 4 et 5
  HUB: 6, // 6 et 7
  COULOIR: 8,
  MUR_HAUT: 9,
  MUR_FACE: 10,
  PORTE: 11,
  GOUFFRE: 12,
  FALAISE: 13,
  ACCENT: 14, // 14 + index de zone
} as const;

export const ZONES_ACCENT = Object.keys(ACCENT_ZONE);
export const NB_TUILES = TUILE.ACCENT + ZONES_ACCENT.length;

// Générateur pseudo-aléatoire déterministe : les textures sont identiques à chaque partie.
export function rng(graine: number) {
  return () => {
    graine |= 0;
    graine = (graine + 0x6d2b79f5) | 0;
    let t = Math.imul(graine ^ (graine >>> 15), 1 | graine);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Ctx = CanvasRenderingContext2D;

const px = (c: Ctx, x: number, y: number, couleur: string, w = 1, h = 1) => {
  c.fillStyle = couleur;
  c.fillRect(x, y, w, h);
};

// Ellipse pleine, pixel par pixel (pas d'anticrénelage pour garder un rendu net)
function ellipse(c: Ctx, cx: number, cy: number, rx: number, ry: number, couleur: string) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) px(c, x, y, couleur);
    }
  }
}

function eclaircir(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16);
  const canal = (v: number) => Math.max(0, Math.min(255, Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f))));
  const r = canal(n >> 16), g = canal((n >> 8) & 255), b = canal(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

function canvas(scene: Phaser.Scene, cle: string, w: number, h: number, dessin: (c: Ctx) => void) {
  const tex = scene.textures.createCanvas(cle, w, h)!;
  const c = tex.getContext();
  c.imageSmoothingEnabled = false;
  dessin(c);
  tex.refresh();
  return tex;
}

// ---------------------------------------------------------------- Tuiles

function regolithe(c: Ctx, ox: number, v: number) {
  const r = rng(100 + v);
  px(c, ox, 0, PAL.regolithe[v], T, T);
  for (let i = 0; i < 26; i++) px(c, ox + Math.floor(r() * T), Math.floor(r() * T), r() < 0.5 ? PAL.regolitheSombre : PAL.regolitheClair);
  if (v === 3) {
    // petit impact
    px(c, ox + 6, 6, PAL.regolitheSombre, 4, 3);
    px(c, ox + 6, 9, PAL.regolitheClair, 4, 1);
  }
}

function dalle(c: Ctx, ox: number, base: string, v: number) {
  px(c, ox, 0, base, T, T);
  px(c, ox, 0, eclaircir(base, 0.25), T, 1); // biseau clair en haut
  px(c, ox, 0, eclaircir(base, 0.15), 1, T);
  px(c, ox, T - 1, PAL.joint, T, 1); // joint sombre en bas
  px(c, ox + T - 1, 0, PAL.joint, 1, T);
  const rivet = eclaircir(base, -0.2);
  [[2, 2], [13, 2], [2, 13], [13, 13]].forEach(([x, y]) => px(c, ox + x, y, rivet));
  if (v === 1) px(c, ox + 5, 7, eclaircir(base, -0.08), 6, 2); // légère usure
}

function couloir(c: Ctx, ox: number) {
  px(c, ox, 0, PAL.couloir, T, T);
  for (let i = 1; i < T; i += 4) px(c, ox, i, PAL.couloirGrille, T, 1);
  for (let i = 3; i < T; i += 4) px(c, ox + i, 0, PAL.couloirGrille, 1, T);
  px(c, ox, 0, eclaircir(PAL.couloir, 0.2), T, 1);
}

function murHaut(c: Ctx, ox: number) {
  px(c, ox, 0, PAL.murHaut, T, T);
  px(c, ox, 0, eclaircir(PAL.murHaut, 0.4), T, 2);
  px(c, ox, T - 3, PAL.murHautOmbre, T, 3);
  px(c, ox + 3, 6, PAL.murHautOmbre, 2, 2);
  px(c, ox + 11, 6, PAL.murHautOmbre, 2, 2);
}

// Paroi de verre vue de face : c'est elle qui donne la fausse 3D.
function murFace(c: Ctx, ox: number) {
  for (let y = 0; y < T; y++) {
    const t = y / (T - 1);
    px(c, ox, y, t < 0.5 ? eclaircir(PAL.verre, 0.45 - t) : eclaircir(PAL.verre, -(t - 0.5) * 0.8), T, 1);
  }
  px(c, ox, 0, PAL.murHaut, T, 2); // rebord
  px(c, ox, T - 3, PAL.socle, T, 3); // socle métallique
  px(c, ox, 2, PAL.verreSombre, 1, T - 5); // montant
  for (let i = 0; i < 5; i++) px(c, ox + 4 + i, 3 + i, PAL.verreClair); // reflet
  px(c, ox + 10, 3, PAL.verreClair, 1, 3);
}

function porte(c: Ctx, ox: number) {
  px(c, ox, 0, PAL.porte, T, T);
  px(c, ox, 0, PAL.porteSombre, T, 2);
  px(c, ox, T - 2, PAL.porteSombre, T, 2);
  for (let i = 0; i < 3; i++) {
    // chevrons
    const y = 4 + i * 3;
    px(c, ox + 3, y, PAL.porteClair, 4, 1);
    px(c, ox + 9, y, PAL.porteClair, 4, 1);
  }
  px(c, ox + 7, 2, PAL.porteSombre, 2, T - 4);
  px(c, ox + 7, 7, PAL.jaune, 2, 2); // voyant
}

function gouffre(c: Ctx, ox: number) {
  const r = rng(7);
  px(c, ox, 0, PAL.gouffre, T, T);
  for (let i = 0; i < 6; i++) px(c, ox + Math.floor(r() * T), Math.floor(r() * T), '#1d1d26');
}

function falaise(c: Ctx, ox: number) {
  gouffre(c, ox);
  for (let y = 0; y < 7; y++) px(c, ox, y, eclaircir(PAL.falaise, -y * 0.11), T, 1);
  px(c, ox + 3, 2, '#62626a', 2, 3);
  px(c, ox + 10, 1, '#62626a', 3, 2);
}

// Dalle lumineuse colorée : borde l'intérieur de chaque dôme.
function accent(c: Ctx, ox: number, couleur: string) {
  dalle(c, ox, PAL.sol[0], 0);
  px(c, ox + 5, 5, eclaircir(couleur, -0.45), 6, 6);
  px(c, ox + 6, 6, couleur, 4, 4);
  px(c, ox + 7, 7, eclaircir(couleur, 0.6), 2, 2);
}

function tileset(scene: Phaser.Scene) {
  canvas(scene, 'tuiles', T * NB_TUILES, T, (c) => {
    for (let v = 0; v < 4; v++) regolithe(c, (TUILE.VIDE + v) * T, v);
    dalle(c, TUILE.SOL * T, PAL.sol[0], 0);
    dalle(c, (TUILE.SOL + 1) * T, PAL.sol[1], 1);
    dalle(c, TUILE.HUB * T, PAL.solHub[0], 0);
    dalle(c, (TUILE.HUB + 1) * T, PAL.solHub[1], 1);
    couloir(c, TUILE.COULOIR * T);
    murHaut(c, TUILE.MUR_HAUT * T);
    murFace(c, TUILE.MUR_FACE * T);
    porte(c, TUILE.PORTE * T);
    gouffre(c, TUILE.GOUFFRE * T);
    falaise(c, TUILE.FALAISE * T);
    ZONES_ACCENT.forEach((z, i) => accent(c, (TUILE.ACCENT + i) * T, ACCENT_ZONE[z]));
  });
}

// ---------------------------------------------------------------- Décors

function decors(scene: Phaser.Scene) {
  // Cratère (taille 2 à 4) : bourrelet clair en haut, creux sombre
  for (const taille of [2, 3, 4]) {
    const w = taille * 16, h = taille * 9;
    canvas(scene, `cratere${taille}`, w, h, (c) => {
      ellipse(c, w / 2, h / 2, w / 2 - 1, h / 2 - 1, PAL.regolitheClair);
      ellipse(c, w / 2, h / 2 + 1, w / 2 - 3, h / 2 - 3, PAL.regolitheSombre);
      ellipse(c, w / 2, h / 2 + 2, w / 2 - 5, h / 2 - 5, '#606066');
    });
  }

  canvas(scene, 'rocher', 12, 9, (c) => {
    ellipse(c, 6, 6, 5, 3, 'rgba(0,0,0,0.35)');
    ellipse(c, 6, 4, 5, 4, '#7d7d84');
    px(c, 3, 2, '#9a9aa2', 3, 1);
  });

  canvas(scene, 'drapeau', 14, 26, (c) => {
    ellipse(c, 3, 24, 3, 1.5, 'rgba(0,0,0,0.35)');
    px(c, 2, 1, '#d9dde3', 1, 23);
    px(c, 3, 1, PAL.magenta, 10, 7);
    px(c, 3, 1, eclaircir(PAL.magenta, 0.4), 10, 1);
    px(c, 6, 3, PAL.jaune, 3, 3);
  });

  // Socle d'hologramme au centre du hub
  canvas(scene, 'hologramme', 32, 40, (c) => {
    ellipse(c, 16, 35, 14, 4, 'rgba(0,0,0,0.35)');
    ellipse(c, 16, 32, 12, 4, PAL.socle);
    ellipse(c, 16, 30, 12, 4, '#7c8792');
    ellipse(c, 16, 30, 8, 2.5, PAL.cyan);
    for (let y = 8; y < 29; y++) px(c, 12, y, 'rgba(47,230,255,0.25)', 9, 1);
    ellipse(c, 16, 14, 8, 8, 'rgba(47,230,255,0.55)');
    ellipse(c, 13, 12, 3, 3, 'rgba(255,255,255,0.6)');
    ellipse(c, 19, 17, 2, 2, 'rgba(8,60,80,0.5)');
  });

  canvas(scene, 'jardiniere', 22, 26, (c) => {
    ellipse(c, 11, 23, 10, 2.5, 'rgba(0,0,0,0.35)');
    px(c, 3, 14, PAL.orange, 16, 9);
    px(c, 3, 14, eclaircir(PAL.orange, 0.35), 16, 2);
    px(c, 3, 21, eclaircir(PAL.orange, -0.35), 16, 2);
    ellipse(c, 7, 9, 5, 6, '#1fbf73');
    ellipse(c, 15, 8, 5, 7, PAL.vert);
    ellipse(c, 11, 5, 4, 5, '#2ad6a0');
    [[6, 6], [14, 4], [17, 10], [10, 9]].forEach(([x, y]) => px(c, x, y, PAL.magenta, 2, 2));
  });

  canvas(scene, 'banc', 30, 14, (c) => {
    ellipse(c, 15, 12, 14, 2, 'rgba(0,0,0,0.3)');
    px(c, 3, 8, PAL.socle, 2, 5);
    px(c, 25, 8, PAL.socle, 2, 5);
    px(c, 1, 3, PAL.orange, 28, 5);
    px(c, 1, 3, eclaircir(PAL.orange, 0.4), 28, 1);
    px(c, 1, 7, eclaircir(PAL.orange, -0.3), 28, 1);
  });

  canvas(scene, 'lampadaire', 10, 34, (c) => {
    ellipse(c, 5, 32, 4, 1.5, 'rgba(0,0,0,0.35)');
    px(c, 4, 6, '#9aa2ab', 2, 26);
    ellipse(c, 5, 4, 4, 4, 'rgba(255,224,58,0.35)');
    ellipse(c, 5, 4, 2.5, 2.5, PAL.jaune);
  });

  canvas(scene, 'borne', 20, 28, (c) => {
    ellipse(c, 10, 26, 9, 2, 'rgba(0,0,0,0.35)');
    px(c, 3, 4, PAL.violet, 14, 21);
    px(c, 3, 4, eclaircir(PAL.violet, 0.35), 14, 2);
    px(c, 5, 8, '#1b1033', 10, 8);
    px(c, 6, 9, PAL.cyan, 4, 1);
    px(c, 6, 11, PAL.magenta, 7, 1);
    px(c, 6, 13, PAL.jaune, 5, 1);
  });

  canvas(scene, 'ombre', 14, 6, (c) => ellipse(c, 7, 3, 7, 3, 'rgba(0,0,0,0.35)'));

  // Vitrine d'exposition, une par couleur d'accent de dôme
  for (const [zone, couleur] of Object.entries(ACCENT_ZONE)) {
    canvas(scene, `vitrine-${zone}`, 28, 30, (c) => {
      ellipse(c, 14, 27, 13, 3, 'rgba(0,0,0,0.35)');
      px(c, 3, 16, '#d5dbe2', 22, 11); // socle
      px(c, 3, 16, '#eef2f6', 22, 2);
      px(c, 3, 25, PAL.socle, 22, 2);
      px(c, 3, 19, couleur, 22, 3); // bandeau coloré
      px(c, 3, 19, eclaircir(couleur, 0.4), 22, 1);
      px(c, 5, 2, 'rgba(207,232,255,0.22)', 18, 14); // cloche de verre
      px(c, 5, 2, 'rgba(228,242,255,0.6)', 18, 1);
      px(c, 5, 2, 'rgba(228,242,255,0.45)', 1, 14);
      px(c, 22, 2, 'rgba(90,124,156,0.6)', 1, 14);
      px(c, 7, 4, 'rgba(255,255,255,0.5)', 1, 5);
    });
  }

  // Téléphone tactile de 2006 (écran éteint ou allumé en bleu)
  for (const allume of [false, true]) {
    canvas(scene, allume ? 'telephone-allume' : 'telephone', 8, 13, (c) => {
      px(c, 1, 0, '#2a2d33', 6, 13);
      px(c, 0, 1, '#2a2d33', 8, 11);
      px(c, 1, 1, '#c9ccd2', 6, 1); // tranche métallique
      px(c, 1, 2, allume ? PAL.bleuAnthica : '#11151c', 6, 8);
      if (allume) {
        px(c, 2, 3, '#dff4ff', 2, 1);
        px(c, 2, 5, '#dff4ff', 4, 1);
        px(c, 2, 7, '#dff4ff', 3, 1);
      }
      px(c, 3, 11, '#5b6068', 2, 1); // bouton
    });
  }

  // Bulle d'alerte « ! »
  canvas(scene, 'bulle', 11, 13, (c) => {
    px(c, 1, 0, '#ffffff', 9, 10);
    px(c, 0, 1, '#ffffff', 11, 8);
    px(c, 4, 10, '#ffffff', 3, 1);
    px(c, 5, 11, '#ffffff', 1, 1);
    px(c, 5, 2, PAL.magenta, 1, 4);
    px(c, 5, 7, PAL.magenta, 1, 1);
  });

  // Petite particule carrée pour les effets (ouverture de porte, etc.)
  canvas(scene, 'particule', 2, 2, (c) => px(c, 0, 0, '#ffffff', 2, 2));
}

// ---------------------------------------------------------------- Astronaute (joueur)

export const JOUEUR = { w: 16, h: 22 };
const DIRECTIONS = ['bas', 'haut', 'cote'] as const;

function astronaute(c: Ctx, ox: number, oy: number, dir: (typeof DIRECTIONS)[number], pas: number) {
  const blanc = '#f2f4f7', gris = '#b8bec7', sombre = '#7d8590';
  // jambes (animation de marche)
  const jg = pas === 1 ? -1 : 0, jd = pas === 2 ? -1 : 0;
  px(c, ox + 5, oy + 16 + jg, gris, 3, 5 - jg);
  px(c, ox + 9, oy + 16 + jd, gris, 3, 5 - jd);
  px(c, ox + 5, oy + 20, sombre, 3, 1);
  px(c, ox + 9, oy + 20, sombre, 3, 1);
  // corps
  px(c, ox + 4, oy + 9, blanc, 9, 8);
  px(c, ox + 4, oy + 15, gris, 9, 2);
  if (dir === 'haut') {
    px(c, ox + 5, oy + 9, '#9aa3ae', 7, 6); // sac à dos
    px(c, ox + 6, oy + 10, PAL.orange, 5, 1);
  } else if (dir === 'bas') {
    px(c, ox + 6, oy + 11, PAL.cyan, 5, 2); // panneau de poitrine
    px(c, ox + 6, oy + 13, PAL.magenta, 2, 1);
  } else {
    px(c, ox + 3, oy + 9, '#9aa3ae', 3, 6);
  }
  // bras
  px(c, ox + 3, oy + 10, gris, 1, 5);
  px(c, ox + 13, oy + 10, gris, 1, 5);
  // casque
  ellipse(c, ox + 8.5, oy + 5, 5.5, 5, blanc);
  ellipse(c, ox + 8.5, oy + 6, 5.5, 4, '#e3e7ec');
  if (dir === 'bas') {
    px(c, ox + 5, oy + 4, PAL.orange, 7, 4);
    px(c, ox + 6, oy + 4, '#ffc26b', 2, 1);
  } else if (dir === 'cote') {
    px(c, ox + 9, oy + 4, PAL.orange, 4, 4);
    px(c, ox + 10, oy + 4, '#ffc26b', 2, 1);
  }
  px(c, ox + 6, oy + 1, '#ffffff', 3, 1);
}

function joueur(scene: Phaser.Scene) {
  const { w, h } = JOUEUR;
  const tex = canvas(scene, 'joueur', w * 3, h * 3, (c) => {
    DIRECTIONS.forEach((d, ligne) => {
      for (let pas = 0; pas < 3; pas++) astronaute(c, pas * w, ligne * h, d, pas);
    });
  });
  DIRECTIONS.forEach((d, ligne) => {
    for (let pas = 0; pas < 3; pas++) tex.add(`${d}-${pas}`, 0, pas * w, ligne * h, w, h);
  });
}

export function genererTextures(scene: Phaser.Scene) {
  tileset(scene);
  decors(scene);
  joueur(scene);
}
