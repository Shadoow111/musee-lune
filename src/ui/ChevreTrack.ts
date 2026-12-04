// Tableau de bord CHÈVRE-TRACK (défi « Ctrl+Alt+Lab ») : le jumeau numérique des colliers connectés.
// Touche T ou borne du hub. Mise à jour en direct (4 fois par seconde), sans bloquer le jeu.

import { SEUILS, type Mesure } from '../iot/Collier';
import { CARTE, DOMES, HUB } from '../world/mapData';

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
    <dt>Installé</dt><dd>Au cou de chaque chèvre et biquette de la base Séléné, relié aux bornes du musée</dd>
    <dt>Pourquoi</dt><dd>Les chèvres sont les derniers êtres vivants de la station : tous les habitants sont des robots. Leur oxygène ne pardonne pas. Le collier prévient avant qu’il soit trop tard et envoie un drone de secours, tout seul.</dd>
    <dt>Repères</dt><dd>Chèvre au repos : 70 à 90 bpm, 38,5 à 39,7 °C. Seuils d’alerte : plus de ${SEUILS.fcMax} bpm, moins de ${SEUILS.o2Min} % d’O₂, plus de ${SEUILS.tempMax} °C.</dd>
  </dl>`;

class TableauChevreTrack {
  private racine = document.createElement('section');
  private liste = document.createElement('ul');
  private jauges = document.createElement('div');
  private courbe = document.createElement('canvas');
  private carte = document.createElement('canvas');
  private journalEl = document.createElement('ol');
  private bandeau = document.createElement('p');
  private selection = 0;
  private chevres: ChevreSuivie[] = [];
  private prochaine = 0;
  ouvert = false;

  constructor() {
    this.racine.className = 'chevretrack';
    this.racine.setAttribute('aria-label', 'Tableau de bord CHÈVRE-TRACK');
    this.racine.hidden = true;
    const entete = document.createElement('header');
    entete.innerHTML = `<h2>🐐 CHÈVRE-TRACK <span class="direct">● en direct</span></h2>`;
    const boutons = document.createElement('div');
    const simuler = document.createElement('button');
    simuler.type = 'button';
    simuler.className = 'danger';
    simuler.textContent = 'Simuler un dépassement';
    simuler.addEventListener('click', () => this.chevres[this.selection]?.capteurs.simulerDepassement());
    const fermer = document.createElement('button');
    fermer.type = 'button';
    fermer.textContent = 'Fermer (T)';
    fermer.addEventListener('click', () => this.basculer(false));
    boutons.append(simuler, fermer);
    entete.append(boutons);
    const details = document.createElement('details');
    details.innerHTML = `<summary>Fiche de l’objet</summary>${FICHE}`;
    this.bandeau.className = 'bandeau';
    this.bandeau.setAttribute('role', 'alert');
    this.courbe.width = 520;
    this.courbe.height = 170;
    this.carte.width = 260;
    this.carte.height = 230;
    const grille = document.createElement('div');
    grille.className = 'grille';
    const gauche = document.createElement('div');
    gauche.append(this.liste);
    const centre = document.createElement('div');
    centre.append(this.jauges, this.courbe);
    const droite = document.createElement('div');
    const titreJournal = document.createElement('h3');
    titreJournal.textContent = 'Journal';
    droite.append(this.carte, titreJournal, this.journalEl);
    grille.append(gauche, centre, droite);
    this.racine.append(entete, details, this.bandeau, grille);
  }

  attacher() {
    document.getElementById('interface')!.append(this.racine);
  }

  basculer(ouvrir = !this.ouvert) {
    this.ouvert = ouvrir;
    this.racine.hidden = !ouvrir;
    if (ouvrir) this.dessiner();
  }

  journal(message: string) {
    const li = document.createElement('li');
    const h = new Date().toLocaleTimeString('fr-FR');
    li.textContent = `${h} · ${message}`;
    this.journalEl.prepend(li);
    while (this.journalEl.children.length > 30) this.journalEl.lastChild!.remove();
  }

  /** Appelé à chaque image ; le tableau ne se redessine que 4 fois par seconde. */
  update(dt: number, chevres: ChevreSuivie[]) {
    this.chevres = chevres;
    if (!this.ouvert || (this.prochaine -= dt) > 0) return;
    this.prochaine = 0.25;
    this.dessiner();
  }

  private dessiner() {
    const ch = this.chevres;
    if (!ch.length) return;
    // Liste des chèvres et leur état
    this.liste.innerHTML = '';
    ch.forEach((c, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `${i === this.selection ? 'choisie' : ''} ${c.capteurs.alerte ? 'en-alerte' : ''}`;
      b.innerHTML = `<span class="pastille"></span>${c.nom}<small>${c.espece}</small>`;
      b.addEventListener('click', () => {
        this.selection = i;
        this.dessiner();
      });
      li.append(b);
      this.liste.append(li);
    });
    const c = ch[this.selection];
    const m = c.capteurs.lecture;
    // Bandeau d'alerte
    const alertes = ch.filter((x) => x.capteurs.alerte);
    this.bandeau.hidden = !alertes.length;
    this.bandeau.textContent = alertes.map((x) => `⚠ ${x.nom} : ${x.capteurs.alerte}${x.capteurs.recharge || x.capteurs.calmer ? ' · drone de secours sur place' : ' · drone de secours en route'}`).join('   ');
    // Jauges
    const jauge = (titre: string, valeur: string, pct: number, alerte: boolean) =>
      `<div class="jauge ${alerte ? 'alerte' : ''}"><span>${titre}</span><strong>${valeur}</strong><i style="--p:${Math.max(0, Math.min(100, pct))}%"></i></div>`;
    this.jauges.innerHTML =
      jauge('Rythme cardiaque', `${m.fc} bpm`, (m.fc / 200) * 100, m.fc > SEUILS.fcMax) +
      jauge('Oxygène du casque', `${m.o2.toFixed(1)} %`, m.o2, m.o2 < SEUILS.o2Min) +
      jauge('Température', `${m.temp.toFixed(2)} °C`, ((m.temp - 37) / 5) * 100, m.temp > SEUILS.tempMax);
    this.dessinerCourbe(c);
    this.dessinerCarte(ch);
  }

  /** Courbes des 60 dernières secondes : rythme cardiaque et oxygène, avec leurs seuils. */
  private dessinerCourbe(c: ChevreSuivie) {
    const x = this.courbe.getContext('2d')!;
    const L = this.courbe.width, H = this.courbe.height, marge = 28;
    x.clearRect(0, 0, L, H);
    x.fillStyle = '#0d1220';
    x.fillRect(0, 0, L, H);
    const h = c.capteurs.historique;
    const px = (i: number) => marge + (i / 119) * (L - marge - 8);
    const trace = (val: (m: Mesure) => number, max: number, couleur: string, seuil: number) => {
      const py = (v: number) => H - 18 - (v / max) * (H - 30);
      x.setLineDash([4, 4]);
      x.strokeStyle = couleur + '88';
      x.beginPath();
      x.moveTo(marge, py(seuil));
      x.lineTo(L - 8, py(seuil));
      x.stroke();
      x.setLineDash([]);
      x.strokeStyle = couleur;
      x.lineWidth = 2;
      x.beginPath();
      h.forEach((m, i) => (i ? x.lineTo(px(i + 120 - h.length), py(val(m))) : x.moveTo(px(120 - h.length), py(val(m)))));
      x.stroke();
    };
    trace((m) => m.fc, 200, '#ff5a6e', SEUILS.fcMax);
    trace((m) => m.o2, 100, '#2fe6ff', SEUILS.o2Min);
    x.fillStyle = '#b9c3e6';
    x.font = '11px monospace';
    x.fillText('−60 s', marge, H - 4);
    x.fillText('maintenant', L - 78, H - 4);
    x.fillStyle = '#ff5a6e';
    x.fillText('bpm', 4, 14);
    x.fillStyle = '#2fe6ff';
    x.fillText('O₂ %', 4, 28);
  }

  /** Carte de la base : dômes et position de chaque chèvre (rouge si en alerte). */
  private dessinerCarte(ch: ChevreSuivie[]) {
    const x = this.carte.getContext('2d')!;
    const L = this.carte.width, H = this.carte.height;
    const e = Math.min(L / CARTE.largeur, H / CARTE.hauteur);
    x.fillStyle = '#0d1220';
    x.fillRect(0, 0, L, H);
    x.strokeStyle = '#59626c';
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
}

export const chevreTrack = new TableauChevreTrack();
