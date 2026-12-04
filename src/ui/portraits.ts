// Portraits pixel art de la boîte de dialogue, dessinés dans le code (32 × 32, agrandis sans flou).

type Ctx = CanvasRenderingContext2D;
const px = (c: Ctx, x: number, y: number, w: number, h: number, couleur: string) => {
  c.fillStyle = couleur;
  c.fillRect(x, y, w, h);
};

function canvas(dessin: (c: Ctx) => void) {
  const el = document.createElement('canvas');
  el.width = el.height = 32;
  const c = el.getContext('2d')!;
  dessin(c);
  return el.toDataURL();
}

/** Fond d'hologramme : bleu nuit avec lignes de balayage. */
function fondHolo(c: Ctx) {
  px(c, 0, 0, 32, 32, '#0b1a33');
  for (let y = 0; y < 32; y += 2) px(c, 0, y, 32, 1, '#102545');
}

/** Visage d'Anthica, en trois humeurs. */
function anthica(humeur: 'neutre' | 'joie' | 'surprise') {
  return canvas((c) => {
    fondHolo(c);
    const peau = '#9fe3ff', cheveux = '#2c8fd0', fonce = '#0b3a66';
    px(c, 13, 2, 6, 4, cheveux); // chignon
    px(c, 8, 6, 16, 6, cheveux); // cheveux
    px(c, 7, 9, 3, 13, cheveux);
    px(c, 22, 9, 3, 13, cheveux);
    px(c, 10, 9, 12, 14, peau); // visage
    px(c, 10, 9, 12, 2, cheveux); // frange
    px(c, 11, 23, 10, 2, '#7fcff0'); // menton
    px(c, 13, 25, 6, 3, '#7fcff0'); // cou
    px(c, 8, 28, 16, 4, '#4db8ee'); // épaules
    if (humeur === 'joie') {
      px(c, 12, 14, 3, 1, fonce); px(c, 11, 15, 1, 1, fonce); px(c, 15, 15, 1, 1, fonce);
      px(c, 18, 14, 3, 1, fonce); px(c, 17, 15, 1, 1, fonce); px(c, 21, 15, 1, 1, fonce);
      px(c, 13, 19, 6, 1, fonce); px(c, 12, 18, 1, 1, fonce); px(c, 19, 18, 1, 1, fonce);
      px(c, 11, 17, 2, 1, '#ff9ccf'); px(c, 19, 17, 2, 1, '#ff9ccf'); // joues
    } else if (humeur === 'surprise') {
      px(c, 12, 13, 3, 3, fonce); px(c, 18, 13, 3, 3, fonce);
      px(c, 13, 14, 1, 1, '#ffffff'); px(c, 19, 14, 1, 1, '#ffffff');
      px(c, 15, 19, 2, 2, fonce);
    } else {
      px(c, 12, 14, 2, 2, fonce); px(c, 18, 14, 2, 2, fonce);
      px(c, 12, 14, 1, 1, '#ffffff'); px(c, 18, 14, 1, 1, '#ffffff');
      px(c, 14, 19, 4, 1, fonce);
    }
    // reflet holographique
    for (let y = 4; y < 32; y += 6) px(c, 0, y, 32, 1, 'rgba(255,255,255,0.08)');
  });
}

/** Avant sa mise à jour, Anthica n'est qu'un signal : des ondes autour d'un point. */
function signal() {
  return canvas((c) => {
    fondHolo(c);
    const b = '#6fd3ff';
    px(c, 15, 15, 2, 2, '#ffffff');
    for (const r of [5, 9, 13]) {
      for (let a = 0; a < 40; a++) {
        const t = (a / 40) * Math.PI * 2;
        if (Math.abs(Math.cos(t)) < 0.35) continue; // ondes à gauche et à droite seulement
        px(c, Math.round(16 + Math.cos(t) * r), Math.round(16 + Math.sin(t) * r * 0.8), 1, 1, r === 13 ? '#2c8fd0' : b);
      }
    }
  });
}

/** Le terminal du musée. */
function systeme() {
  return canvas((c) => {
    px(c, 0, 0, 32, 32, '#1b1f2a');
    px(c, 3, 4, 26, 20, '#59626c');
    px(c, 5, 6, 22, 16, '#0c1410');
    px(c, 7, 12, 2, 2, '#ffe03a'); px(c, 9, 13, 1, 1, '#ffe03a'); px(c, 7, 14, 2, 2, '#ffe03a'); // >
    px(c, 12, 16, 5, 2, '#ffe03a'); // _
    px(c, 12, 26, 8, 2, '#59626c');
    px(c, 8, 28, 16, 2, '#7d8590');
  });
}

export const PORTRAITS = {
  systeme: systeme(),
  signal: signal(),
  neutre: anthica('neutre'),
  joie: anthica('joie'),
  surprise: anthica('surprise'),
};
export type Portrait = keyof typeof PORTRAITS;

const cachePnj = new Map<string, string>();
const css = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** Portrait d'un PNJ à partir de ses couleurs (bleuté s'il s'agit d'un hologramme). */
export function portraitPnj(c: { tenue: number; peau: number; cheveux: number; chapeau?: number }, hologramme: boolean) {
  const cle = JSON.stringify(c) + hologramme;
  if (!cachePnj.has(cle)) {
    cachePnj.set(cle, canvas((x) => {
      if (hologramme) fondHolo(x);
      else px(x, 0, 0, 32, 32, '#8fc7ff');
      px(x, 9, 5, 14, 5, css(c.chapeau ?? c.cheveux));
      px(x, 8, 8, 16, 4, css(c.cheveux));
      px(x, 10, 10, 12, 13, css(c.peau));
      px(x, 13, 15, 2, 2, '#1b1b22');
      px(x, 18, 15, 2, 2, '#1b1b22');
      px(x, 14, 20, 5, 1, '#6b3a2a');
      px(x, 13, 23, 6, 3, css(c.peau));
      px(x, 7, 26, 18, 6, css(c.tenue));
      if (hologramme) for (let y = 1; y < 32; y += 3) px(x, 0, y, 32, 1, 'rgba(111,211,255,0.18)');
    }));
  }
  return cachePnj.get(cle)!;
}

/** Portrait de chèvre (avec casque de verre pour la version spatiale). */
export function portraitChevre(spatiale: boolean) {
  const cle = `chevre-${spatiale}`;
  if (!cachePnj.has(cle)) {
    cachePnj.set(cle, canvas((x) => {
      if (spatiale) fondHolo(x);
      else px(x, 0, 0, 32, 32, '#8fc7ff');
      px(x, 9, 4, 2, 6, '#b9a88a'); px(x, 21, 4, 2, 6, '#b9a88a'); // cornes
      px(x, 5, 11, 5, 3, '#e8e2d4'); px(x, 22, 11, 5, 3, '#e8e2d4'); // oreilles
      px(x, 10, 9, 12, 14, '#f2efe6'); // tête
      px(x, 12, 14, 2, 2, '#1d1a16'); px(x, 18, 14, 2, 2, '#1d1a16'); // yeux
      px(x, 13, 19, 6, 4, '#d9a0a0'); // museau
      px(x, 15, 23, 2, 5, '#cfc6b4'); // barbichette
      if (spatiale) {
        x.strokeStyle = 'rgba(207,232,255,0.9)';
        x.lineWidth = 2;
        x.beginPath();
        x.arc(16, 16, 13, 0, Math.PI * 2);
        x.stroke();
        px(x, 9, 7, 3, 2, 'rgba(255,255,255,0.8)');
      }
    }));
  }
  return cachePnj.get(cle)!;
}

/** Portrait de robot : tête de métal, écran-visage, yeux lumineux, antenne à la couleur du robot. */
export function portraitRobot(couleur: number) {
  const cle = `robot-${couleur}`;
  if (!cachePnj.has(cle)) {
    cachePnj.set(cle, canvas((x) => {
      fondHolo(x);
      px(x, 15, 2, 2, 5, '#5d6670'); px(x, 14, 1, 4, 2, css(couleur)); // antenne
      px(x, 8, 7, 16, 15, '#c9ced6'); px(x, 8, 7, 16, 3, css(couleur)); // tête
      px(x, 10, 11, 12, 8, '#1b2733'); // écran
      px(x, 12, 13, 3, 3, '#6fd3ff'); px(x, 18, 13, 3, 3, '#6fd3ff'); // yeux
      px(x, 13, 17, 6, 1, '#6fd3ff'); // bouche
      px(x, 13, 22, 6, 3, '#5d6670'); px(x, 7, 25, 18, 7, '#c9ced6'); px(x, 14, 27, 4, 3, css(couleur));
    }));
  }
  return cachePnj.get(cle)!;
}
