// Console CHÈVRE-TRACK (défi « Ctrl+Alt+Lab ») : le jumeau numérique des colliers connectés des chèvres.
// On l'ouvre en utilisant le pupitre du hub (E). Les courbes et les mesures occupent l'essentiel de l'écran.
// La simulation de dépassement n'existe que dans la console : gros bouton rouge, ou touche X (active
// seulement quand la console est ouverte). Échap pour quitter.

import { SEUILS, type Mesure } from '../iot/Collier';
import { CARTE, DOMES, HUB } from '../world/mapData';
import { ui } from './Interface';

export interface ChevreSuivie {
  nom: string;
  espece: string;
  x: number;
  z: number;
  capteurs: { lecture: Mesure; historique: Mesure[]; alerte: string | null; recharge: boolean; calmer: boolean; simulerDepassement: () => void };
}

const FICHE = `
  <dl class="fiche">
    <dt>Objet</dt><dd><strong>CHÈVRE-TRACK v2.4</strong> · collier connecté pour chèvres spatiales</dd>
    <dt>Mesures</dt><dd>Fréquence cardiaque (capteur optique au cou), réserve d’oxygène du casque (pression de la bouteille), température corporelle (thermistance), position (balise radio de la base), bonds (accéléromètre)</dd>
    <dt>Installé</dt><dd>Au cou de chaque chèvre et biquette de la base Séléné ; ce pupitre du hub les supervise toutes</dd>
    <dt>Pourquoi</dt><dd>Les chèvres sont les derniers êtres vivants de la station : tous les habitants sont des robots. Leur oxygène ne pardonne pas. Le collier prévient avant qu’il soit trop tard et envoie un drone de secours, tout seul.</dd>
    <dt>Repères</dt><dd>Chèvre au repos : 70 à 90 bpm, 38,5 à 39,7 °C. Seuils d’alerte : plus de ${SEUILS.fcMax} bpm, moins de ${SEUILS.o2Min} % d’O₂, plus de ${SEUILS.tempMax} °C.</dd>
  </dl>`;

/** Une grande courbe de 60 s : valeur actuelle en gros, seuil en pointillés, zone d'alerte teintée. */
interface Serie {
  titre: string;
  unite: string;
  min: number;
  max: number;
  seuil: number;
  alerteAuDessus: boolean;
  couleur: string;
  valeur: (m: Mesure) => number;
  decimales: number;
}

const SERIES: Serie[] = [
  { titre: 'Rythme cardiaque', unite: 'bpm', min: 40, max: 200, seuil: SEUILS.fcMax, alerteAuDessus: true, couleur: '#ff5a6e', valeur: (m) => m.fc, decimales: 0 },
  { titre: 'Oxygène du casque', unite: '%', min: 0, max: 100, seuil: SEUILS.o2Min, alerteAuDessus: false, couleur: '#2fe6ff', valeur: (m) => m.o2, decimales: 1 },
  { titre: 'Température corporelle', unite: '°C', min: 37.5, max: 41.5, seuil: SEUILS.tempMax, alerteAuDessus: true, couleur: '#ffb04a', valeur: (m) => m.temp, decimales: 2 },
];

class ConsoleChevreTrack {
  private racine = document.createElement('section');
  private liste = document.createElement('ul');
  private courbes: { serie: Serie; canvas: HTMLCanvasElement; valeur: HTMLElement; bloc: HTMLElement }[] = [];
  private carte = document.createElement('canvas');
  private journalEl = document.createElement('ol');
  private bandeau = document.createElement('p');
  private titreChevre = document.createElement('p');
  private selection = 0;
  private chevres: ChevreSuivie[] = [];
  private prochaine = 0;
  private prochainEcran = 0;
  ouvert = false;

  constructor() {
    this.racine.className = 'chevretrack';
    this.racine.setAttribute('role', 'dialog');
    this.racine.setAttribute('aria-label', 'Console CHÈVRE-TRACK');
    this.racine.hidden = true;

    const entete = document.createElement('header');
    entete.innerHTML = `<h2>🐐 CHÈVRE-TRACK <span class="direct">● en direct</span></h2>`;
    const quitter = document.createElement('button');
    quitter.type = 'button';
    quitter.textContent = 'Quitter la console (Échap)';
    quitter.addEventListener('click', () => this.fermer());
    entete.append(quitter);

    this.bandeau.className = 'bandeau';
    this.bandeau.setAttribute('role', 'alert');
    this.titreChevre.className = 'titre-chevre';

    // Écran principal : trois grandes courbes
    const ecran = document.createElement('div');
    ecran.className = 'ecran';
    ecran.append(this.titreChevre);
    for (const serie of SERIES) {
      const bloc = document.createElement('div');
      bloc.className = 'courbe';
      const tete = document.createElement('div');
      tete.className = 'tete';
      const valeur = document.createElement('strong');
      tete.innerHTML = `<span>${serie.titre}</span>`;
      tete.append(valeur);
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 120;
      const trace = document.createElement('div');
      trace.className = 'trace';
      trace.append(canvas);
      bloc.append(tete, trace);
      ecran.append(bloc);
      this.courbes.push({ serie, canvas, valeur, bloc });
    }

    // Colonne latérale : chèvres, carte, journal
    const cote = document.createElement('aside');
    const t1 = document.createElement('h3');
    t1.textContent = 'Chèvres suivies';
    this.carte.width = 260;
    this.carte.height = 230;
    const t2 = document.createElement('h3');
    t2.textContent = 'Journal';
    cote.append(t1, this.liste, this.carte, t2, this.journalEl);

    // Pupitre : le gros bouton rouge, seul moyen de simuler un dépassement
    const pupitre = document.createElement('div');
    pupitre.className = 'pupitre';
    const bouton = document.createElement('button');
    bouton.type = 'button';
    bouton.className = 'gros-bouton';
    bouton.innerHTML = '<span>SIMULER UN DÉPASSEMENT</span><kbd>X</kbd>';
    bouton.addEventListener('click', () => this.simuler());
    const details = document.createElement('details');
    details.innerHTML = `<summary>Fiche de l’objet</summary>${FICHE}`;
    pupitre.append(details, bouton);

    const corps = document.createElement('div');
    corps.className = 'corps';
    corps.append(ecran, cote);
    this.racine.append(entete, this.bandeau, corps, pupitre);
  }

  attacher() {
    document.getElementById('interface')!.append(this.racine);
  }

  // Touches réservées à la console : X simule un dépassement, Échap ferme
  private clavier = (e: KeyboardEvent) => {
    if (e.code === 'KeyX') this.simuler();
    else if (e.key === 'Escape') this.fermer();
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      this.selection = (this.selection + (e.key === 'ArrowDown' ? 1 : this.chevres.length - 1)) % this.chevres.length;
      this.dessiner();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };

  ouvrir() {
    if (this.ouvert) return;
    this.ouvert = true;
    ui.enDialogue = true; // le joueur reste devant le pupitre
    this.racine.hidden = false;
    addEventListener('keydown', this.clavier, true);
    this.dessiner();
    (this.racine.querySelector('.gros-bouton') as HTMLButtonElement).focus();
  }

  fermer() {
    if (!this.ouvert) return;
    this.ouvert = false;
    ui.enDialogue = false;
    this.racine.hidden = true;
    removeEventListener('keydown', this.clavier, true);
  }

  private simuler() {
    const c = this.chevres[this.selection];
    if (!c) return;
    c.capteurs.simulerDepassement();
    this.journal(`${c.nom} : dépassement simulé depuis la console`);
    this.dessiner();
  }

  journal(message: string) {
    const li = document.createElement('li');
    li.textContent = `${new Date().toLocaleTimeString('fr-FR')} · ${message}`;
    this.journalEl.prepend(li);
    while (this.journalEl.children.length > 30) this.journalEl.lastChild!.remove();
  }

  /** Appelé à chaque image : console redessinée 4 fois par seconde, écran 3D du pupitre 2 fois par seconde. */
  update(dt: number, chevres: ChevreSuivie[], ecran3D?: { ecran: HTMLCanvasElement; texture: { needsUpdate: boolean } }) {
    this.chevres = chevres;
    if (ecran3D && (this.prochainEcran -= dt) <= 0) {
      this.prochainEcran = 0.25; // assez souvent pour que l'alerte clignote
      this.dessinerEcran3D(ecran3D.ecran);
      ecran3D.texture.needsUpdate = true;
    }
    if (!this.ouvert || (this.prochaine -= dt) > 0) return;
    this.prochaine = 0.25;
    this.dessiner();
  }

  private dessiner() {
    const ch = this.chevres;
    if (!ch.length) return;
    // Liste des chèvres
    this.liste.innerHTML = '';
    ch.forEach((c, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `${i === this.selection ? 'choisie' : ''} ${c.capteurs.alerte ? 'en-alerte' : ''}`;
      b.innerHTML = `<span class="pastille"></span>${c.nom} <small>${Math.round(c.capteurs.lecture.fc)} bpm · ${Math.round(c.capteurs.lecture.o2)} %</small>`;
      b.addEventListener('click', () => {
        this.selection = i;
        this.dessiner();
      });
      li.append(b);
      this.liste.append(li);
    });
    // Bandeau d'alerte
    const alertes = ch.filter((x) => x.capteurs.alerte);
    this.bandeau.hidden = !alertes.length;
    this.bandeau.textContent = alertes.map((x) => `⚠ ${x.nom} : ${x.capteurs.alerte}${x.capteurs.recharge || x.capteurs.calmer ? ' · drone de secours sur place' : ' · drone de secours en route'}`).join('   ');
    // Les trois courbes de la chèvre sélectionnée
    const c = ch[this.selection];
    this.titreChevre.innerHTML = `<strong>${c.nom}</strong> · ${c.espece} · position ${c.x.toFixed(0)} ; ${c.z.toFixed(0)}${c.capteurs.alerte ? ' · <em>EN ALERTE</em>' : ' · constantes normales'}`;
    const m = c.capteurs.lecture;
    for (const k of this.courbes) {
      const v = k.serie.valeur(m);
      const enAlerte = k.serie.alerteAuDessus ? v > k.serie.seuil : v < k.serie.seuil;
      k.valeur.textContent = `${v.toFixed(k.serie.decimales)} ${k.serie.unite}`;
      k.bloc.classList.toggle('alerte', enAlerte);
      this.dessinerSerie(k.canvas, k.serie, c.capteurs.historique);
    }
    this.dessinerCarte(ch);
  }

  /** Courbe de 60 s avec grille, seuil en pointillés et zone d'alerte teintée. */
  private dessinerSerie(cv: HTMLCanvasElement, s: Serie, h: Mesure[]) {
    // Le canvas prend sa taille réelle d'affichage : pas de texte ni de courbe étirés
    const r = devicePixelRatio || 1, lw = Math.max(1, Math.round(cv.clientWidth * r)), lh = Math.max(1, Math.round(cv.clientHeight * r));
    if (cv.width !== lw || cv.height !== lh) {
      cv.width = lw;
      cv.height = lh;
    }
    const x = cv.getContext('2d')!;
    x.setTransform(r, 0, 0, r, 0, 0);
    const L = cv.width / r, H = cv.height / r, mg = 44, haut = 8, bas = 18;
    const py = (v: number) => haut + (1 - (v - s.min) / (s.max - s.min)) * (H - haut - bas);
    const px = (i: number) => mg + (i / 119) * (L - mg - 8);
    x.fillStyle = '#07110c';
    x.fillRect(0, 0, L, H);
    // Zone d'alerte
    x.fillStyle = 'rgba(255,48,48,0.12)';
    if (s.alerteAuDessus) x.fillRect(mg, haut, L - mg - 8, py(s.seuil) - haut);
    else x.fillRect(mg, py(s.seuil), L - mg - 8, H - bas - py(s.seuil));
    // Grille et graduations
    x.strokeStyle = '#1c2e22';
    x.fillStyle = '#7d8590';
    x.font = '11px monospace';
    const pas = H < 110 ? 2 : 4; // moins de graduations quand la courbe est petite
    for (let k = 0; k <= pas; k++) {
      const v = s.min + ((s.max - s.min) * k) / pas;
      x.beginPath();
      x.moveTo(mg, py(v));
      x.lineTo(L - 8, py(v));
      x.stroke();
      x.fillText(v.toFixed(s.max - s.min < 10 ? 1 : 0), 4, py(v) + 4);
    }
    for (let sec = 0; sec <= 60; sec += 10) {
      const xx = mg + (sec / 60) * (L - mg - 8);
      x.beginPath();
      x.moveTo(xx, haut);
      x.lineTo(xx, H - bas);
      x.stroke();
      x.fillText(sec === 60 ? 'maintenant' : `−${60 - sec} s`, Math.min(xx - 10, L - 70), H - 4);
    }
    // Seuil
    x.setLineDash([6, 5]);
    x.strokeStyle = '#ff3030';
    x.beginPath();
    x.moveTo(mg, py(s.seuil));
    x.lineTo(L - 8, py(s.seuil));
    x.stroke();
    x.setLineDash([]);
    // Courbe
    x.strokeStyle = s.couleur;
    x.lineWidth = 2.5;
    x.beginPath();
    h.forEach((m, i) => {
      const xx = px(i + 120 - h.length), yy = py(Math.max(s.min, Math.min(s.max, s.valeur(m))));
      if (i) x.lineTo(xx, yy);
      else x.moveTo(xx, yy);
    });
    x.stroke();
    x.lineWidth = 1;
  }

  /** Carte de la base : dômes et position de chaque chèvre (rouge si en alerte). */
  private dessinerCarte(ch: ChevreSuivie[]) {
    const x = this.carte.getContext('2d')!;
    const L = this.carte.width, H = this.carte.height;
    const e = Math.min(L / CARTE.largeur, H / CARTE.hauteur);
    x.fillStyle = '#07110c';
    x.fillRect(0, 0, L, H);
    x.strokeStyle = '#2f4a38';
    for (const d of [HUB, ...DOMES]) {
      x.beginPath();
      x.arc(d.cx * e, d.cy * e, d.r * e, 0, Math.PI * 2);
      x.stroke();
    }
    ch.forEach((c, i) => {
      x.fillStyle = c.capteurs.alerte ? '#ff3030' : i === this.selection ? '#ffe03a' : '#45f07a';
      x.beginPath();
      x.arc(c.x * e, c.z * e, i === this.selection ? 4 : 2.5, 0, Math.PI * 2);
      x.fill();
    });
  }

  /**
   * Écran du pupitre, visible dans le monde 3D. C'est lui qui donne l'alerte : il passe au rouge
   * (et clignote), avec le nom de la chèvre, la raison et l'état du drone de secours.
   */
  private dessinerEcran3D(cv: HTMLCanvasElement) {
    const x = cv.getContext('2d')!;
    const L = cv.width, H = cv.height;
    const ch = this.chevres;
    const alertes = ch.filter((c) => c.capteurs.alerte);
    const clignote = Math.floor(performance.now() / 500) % 2 === 0;
    x.fillStyle = alertes.length ? (clignote ? '#b01020' : '#6a0812') : '#07110c';
    x.fillRect(0, 0, L, H);
    if (!ch.length) return;
    x.font = 'bold 15px monospace';
    if (alertes.length) {
      x.fillStyle = '#ffffff';
      x.fillText(`⚠ ALERTE CHÈVRE-TRACK (${alertes.length})`, 8, 18);
      x.font = '12px monospace';
      alertes.slice(0, 3).forEach((c, i) => {
        const y = 40 + i * 30;
        x.fillStyle = '#ffffff';
        x.fillText(`${c.nom} : ${c.capteurs.alerte}`, 8, y);
        x.fillStyle = '#ffd0d6';
        x.fillText(c.capteurs.recharge || c.capteurs.calmer ? '  → drone de secours sur place' : '  → drone de secours en route', 8, y + 14);
      });
      return;
    }
    x.fillStyle = '#45f07a';
    x.fillText('CHÈVRE-TRACK · OK', 8, 18);
    x.fillStyle = '#b9c3e6';
    x.font = '11px monospace';
    x.fillText(`${ch.length} colliers en ligne`, 8, 34);
    const c = ch[this.selection];
    const h = c.capteurs.historique;
    x.fillText(`${c.nom} : ${Math.round(c.capteurs.lecture.fc)} bpm · O2 ${Math.round(c.capteurs.lecture.o2)} %`, 8, 50);
    const trace = (couleur: string, v: (m: Mesure) => number) => {
      x.strokeStyle = couleur;
      x.lineWidth = 2;
      x.beginPath();
      h.forEach((m, i) => {
        const xx = 8 + (i / 119) * (L - 16), yy = H - 8 - v(m) * (H - 66);
        if (i) x.lineTo(xx, yy);
        else x.moveTo(xx, yy);
      });
      x.stroke();
    };
    trace('#ff5a6e', (m) => (m.fc - 40) / 160);
    trace('#2fe6ff', (m) => m.o2 / 100);
  }
}

export const chevreTrack = new ConsoleChevreTrack();
