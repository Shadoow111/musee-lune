// Ce qui attend au fond du cratère : 10 secondes de piste de danse, en pixel art, avec un
// « GET RICKROLLED » qui clignote. La musique est une petite boucle chiptune originale façon années 80
// (la vraie chanson est protégée : la blague passe par le texte). Échap pour passer.

const DUREE = 10; // secondes
const L = 160, H = 90; // résolution du dessin, agrandi sans flou

type Ctx = CanvasRenderingContext2D;
const px = (c: Ctx, x: number, y: number, w: number, h: number, col: string) => ((c.fillStyle = col), c.fillRect(Math.round(x), Math.round(y), w, h));

/** Astronaute en pixel art. `pose` 0 à 3 : bras en l'air, à gauche, à droite, en bas. */
function astronaute(c: Ctx, x: number, y: number, pose: number) {
  const blanc = '#f2f4f7', gris = '#b8bec7';
  px(c, x + 3, y + 14, 3, 6, gris); px(c, x + 8, y + 14, 3, 6, gris); // jambes
  px(c, x + 2, y + 7, 10, 8, blanc); // corps
  px(c, x + 5, y + 9, 4, 2, '#2fe6ff');
  px(c, x + 3, y, 8, 7, blanc); // casque
  px(c, x + 4, y + 2, 6, 3, '#ff8a1f'); // visière
  const bras = [[[-2, 2], [12, 2]], [[-3, 6], [12, 2]], [[-2, 2], [13, 6]], [[-1, 8], [12, 8]]][pose];
  for (const [bx, by] of bras) px(c, x + bx, y + by, 2, 6, gris);
}

/** Chèvre astronaute qui sautille. */
function chevre(c: Ctx, x: number, y: number) {
  px(c, x, y + 4, 12, 6, '#f2f4f7'); // corps
  px(c, x + 1, y + 10, 2, 4, '#c9ced6'); px(c, x + 9, y + 10, 2, 4, '#c9ced6');
  px(c, x + 10, y - 1, 6, 6, '#f2f4f7'); // casque
  px(c, x + 12, y + 1, 4, 3, '#d4a84a'); // visière dorée
  px(c, x + 11, y - 3, 1, 3, '#b9a88a'); px(c, x + 14, y - 3, 1, 3, '#b9a88a'); // cornes
}

/** Petite boucle originale : basse et arpèges sur une grille do, sol, la mineur, fa (enchaînement d'accords très courant). */
function musique(ctx: AudioContext) {
  const tempo = 0.27; // durée d'une croche
  const accords = [[48, 52, 55], [43, 47, 50], [45, 48, 52], [41, 45, 48]];
  const freq = (n: number) => 440 * 2 ** ((n - 69) / 12);
  const note = (t: number, n: number, d: number, type: OscillatorType, vol: number) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq(n);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + d + 0.02);
  };
  const t0 = ctx.currentTime + 0.05;
  for (let i = 0; i < Math.floor(DUREE / tempo); i++) {
    const accord = accords[Math.floor(i / 8) % 4];
    const t = t0 + i * tempo;
    if (i % 2 === 0) note(t, accord[0] - 12, tempo * 1.8, 'triangle', 0.18); // basse
    note(t, accord[i % 3] + 12 + (i % 8 === 7 ? 12 : 0), tempo * 0.9, 'square', 0.04); // arpège
    if (i % 4 === 2) note(t, 84, 0.05, 'square', 0.015); // « charleston »
  }
}

export function rickroll(): Promise<void> {
  const fond = document.createElement('div');
  fond.className = 'rickroll';
  fond.setAttribute('role', 'dialog');
  fond.setAttribute('aria-label', 'Get rickrolled');
  const toile = document.createElement('canvas');
  toile.width = L;
  toile.height = H;
  const titre = document.createElement('p');
  titre.className = 'titre';
  titre.textContent = 'GET RICKROLLED';
  const sous = document.createElement('p');
  sous.className = 'sous';
  sous.textContent = 'Tu pensais vraiment que ce trou menait quelque part ?';
  const barre = document.createElement('div');
  barre.className = 'barre';
  const aide = document.createElement('p');
  aide.className = 'aide';
  aide.textContent = 'Échap : passer';
  fond.append(toile, titre, sous, barre, aide);
  document.getElementById('interface')!.append(fond);

  let audio: AudioContext | null = null;
  try {
    audio = new AudioContext();
    musique(audio);
  } catch {
    /* pas de son disponible : la danse continue en silence */
  }

  const c = toile.getContext('2d')!;
  const couleurs = ['#ff3fa4', '#ffe03a', '#2fe6ff', '#45f07a', '#9b5cff', '#ff8a1f'];
  const debut = performance.now();
  return new Promise((fin) => {
    let fini = false;
    const terminer = () => {
      if (fini) return;
      fini = true;
      removeEventListener('keydown', echap, true);
      audio?.close();
      fond.classList.add('sortie');
      setTimeout(() => {
        fond.remove();
        fin();
      }, 500);
    };
    const echap = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      terminer();
    };
    addEventListener('keydown', echap, true);

    const image = () => {
      if (fini) return;
      const t = (performance.now() - debut) / 1000;
      const temps = Math.floor(t / 0.27); // une pose par croche, en rythme avec la musique
      // Fond, spots de couleur qui balaient la scène
      px(c, 0, 0, L, H, '#07080f');
      for (let i = 0; i < 4; i++) {
        const a = Math.sin(t * 1.4 + i * 1.7) * 0.6;
        c.fillStyle = couleurs[(i + temps) % couleurs.length] + '33';
        c.beginPath();
        c.moveTo(20 + i * 40, 0);
        c.lineTo(20 + i * 40 + Math.sin(a) * 120 - 18, H);
        c.lineTo(20 + i * 40 + Math.sin(a) * 120 + 18, H);
        c.fill();
      }
      // Piste de danse en damier lumineux
      for (let x = 0; x < L; x += 10) for (let y = 62; y < H; y += 7) {
        const on = ((x / 10 + (y - 62) / 7 + temps) % 3) === 0;
        px(c, x, y, 9, 6, on ? couleurs[(x / 10 + temps) % couleurs.length] : '#1c2230');
      }
      // Boule à facettes
      px(c, 76, 0, 1, 6, '#9aa2ab');
      c.fillStyle = '#d9dde3';
      c.beginPath();
      c.arc(77, 10, 5, 0, Math.PI * 2);
      c.fill();
      px(c, 74 + (temps % 3) * 2, 8, 2, 2, '#ffffff');
      // Les danseurs
      const balancement = Math.sin(t * Math.PI / 0.54) * 6;
      astronaute(c, 52 + balancement, 40 - Math.abs(Math.sin(t * Math.PI / 0.54)) * 3, temps % 4);
      chevre(c, 92 - balancement, 46 - Math.abs(Math.sin(t * Math.PI / 0.27)) * 5);
      // Texte et barre de temps
      titre.style.color = couleurs[temps % couleurs.length];
      barre.style.setProperty('--avance', `${Math.min(100, (t / DUREE) * 100)}%`);
      if (t >= DUREE) return terminer();
      requestAnimationFrame(image);
    };
    image();
  });
}
