// Interface HTML du jeu : objectif, aide des commandes, invite d'interaction et boîte de dialogue.

import './ui.css';
import type { Replique } from '../systems/DialogueManager';
import { progression } from '../systems/Progress';
import { PORTRAITS, type Portrait } from './portraits';

const VITESSE_TEXTE = 28; // ms par caractère

class Interface {
  private racine = document.createElement('div');
  private objectif = document.createElement('div');
  private invite = document.createElement('div');
  private boite = document.createElement('div');
  private nom = document.createElement('div');
  private texte = document.createElement('p');
  private portrait = document.createElement('img');
  private commandes = document.createElement('div');
  private message = document.createElement('div');
  private calculEl = document.createElement('div');
  enDialogue = false;

  constructor() {
    this.racine.id = 'interface';
    this.objectif.className = 'objectif';
    this.objectif.setAttribute('aria-live', 'polite');

    this.commandes.className = 'commandes';
    this.majCommandes([]);
    this.message.className = 'message';
    this.message.hidden = true;
    this.message.setAttribute('role', 'status');
    this.calculEl.className = 'calcul';
    this.calculEl.hidden = true;

    this.invite.className = 'invite';
    this.invite.hidden = true;

    this.boite.className = 'dialogue';
    this.boite.hidden = true;
    this.boite.setAttribute('role', 'dialog');
    this.boite.setAttribute('aria-live', 'polite');
    this.nom.className = 'nom';
    this.texte.style.margin = '0';
    this.portrait.className = 'portrait';
    this.portrait.alt = '';
    const suite = document.createElement('span');
    suite.className = 'suite';
    suite.textContent = '▼ E';
    this.boite.append(this.portrait, this.nom, this.texte, suite);

    this.racine.append(this.objectif, this.commandes, this.invite, this.message, this.calculEl, this.boite);
    document.body.append(this.racine);

    progression.surChangement(() => this.majObjectif());
    this.majObjectif();
  }

  /** Aligne l'interface sur le canvas, qui est agrandi et centré. */
  caler(canvas: HTMLCanvasElement) {
    const r = canvas.getBoundingClientRect();
    Object.assign(this.racine.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    this.racine.style.setProperty('--u', `${r.width / 100}px`);
  }

  private majObjectif() {
    this.objectif.innerHTML = `<b>Objectif</b> · ${progression.objectif}`;
  }

  /** Liste des commandes affichée en haut à droite (s'enrichit avec les équipements). */
  majCommandes(extra: string[], remplacer = false) {
    this.commandes.innerHTML = (remplacer ? extra : ['ZQSD / flèches : se déplacer', 'E : interagir', ...extra]).join('<br>');
  }

  /** Court message en bas de l'écran (refus de téléportation, etc.). */
  private minuterieMessage = 0;
  afficherMessage(texte: string) {
    this.message.textContent = texte;
    this.message.hidden = false;
    clearTimeout(this.minuterieMessage);
    this.minuterieMessage = window.setTimeout(() => (this.message.hidden = true), 1800);
  }

  /**
   * Écran de calcul quantique : des milliers de combinaisons défilent, puis le mot de passe apparaît.
   */
  calcul(motDePasse: string, duree = 2600) {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    this.calculEl.hidden = false;
    return new Promise<void>((fin) => {
      const debut = performance.now();
      const tour = () => {
        const k = Math.min(1, (performance.now() - debut) / duree);
        const n = Math.floor(10 ** (2 + k * 13));
        const essai = [...motDePasse].map((c, i) => (c === '-' || i / motDePasse.length < k * 0.9 - 0.2 ? c : alphabet[Math.floor(Math.random() * alphabet.length)])).join('');
        this.calculEl.innerHTML = `<p class="titre">Calcul quantique</p><p class="essai">${essai}</p><p>${n.toLocaleString('fr-FR')} combinaisons testées en superposition</p>`;
        if (k < 1) return requestAnimationFrame(tour);
        this.calculEl.innerHTML = `<p class="titre">Mot de passe trouvé</p><p class="essai trouve">${motDePasse}</p>`;
        setTimeout(() => {
          this.calculEl.hidden = true;
          fin();
        }, 1400);
      };
      tour();
    });
  }

  /** Écran de fin (retour en 2026). « Rejouer » efface la sauvegarde. */
  ecranFin() {
    this.enDialogue = true;
    const fin = document.createElement('div');
    fin.className = 'fin';
    fin.innerHTML = `<div>
      <h1>3 décembre 2026, 16 h 39</h1>
      <p>Tu rouvres les yeux. La vidéo du sujet de la Nuit de l’Info se termine. Personne n’a remarqué ton absence.</p>
      <p>Tu as vu ce que l’Humanité allait réussir. Il ne reste plus qu’à le faire.</p>
      <p><strong>Le futur n’est pas écrit. Il est en cours de chargement.</strong></p>
      <p class="credits">Musée sur la Lune · Nuit de l’Info 2026 · Graphismes voxel faits main, cube par cube · Licence MIT</p>
      <button type="button">Rejouer</button>
    </div>`;
    fin.querySelector('button')!.addEventListener('click', () => {
      try {
        localStorage.removeItem('musee-lune-sauvegarde-v1');
      } catch {
        /* rien à effacer */
      }
      location.reload();
    });
    this.racine.append(fin);
    (fin.querySelector('button') as HTMLButtonElement).focus();
  }

  montrerInvite(texte: string | null, touche = 'E') {
    this.invite.hidden = !texte || this.enDialogue;
    if (texte) this.invite.innerHTML = `<kbd>${touche}</kbd>${texte}`;
  }

  /**
   * Joue une suite de répliques. Chaque action est exécutée (et attendue)
   * quand le joueur passe la réplique qui la porte.
   */
  async dialogue(repliques: Replique[], surAction: (action: string) => Promise<void> | void) {
    this.enDialogue = true;
    this.invite.hidden = true;
    this.boite.hidden = false;
    for (const r of repliques) {
      this.boite.classList.toggle('anthica', r.qui === 'Anthica');
      this.nom.textContent = r.qui;
      const p: Portrait = r.qui === 'Système' ? 'systeme' : (r.humeur ?? (progression.a('ia') ? 'neutre' : 'signal'));
      this.portrait.src = PORTRAITS[p];
      await this.ecrire(r.texte);
      if (r.action) {
        // La boîte s'efface pendant l'action (ex. : la caméra montre la porte qui s'ouvre).
        this.boite.hidden = true;
        await surAction(r.action);
        this.boite.hidden = false;
      }
    }
    this.boite.hidden = true;
    this.enDialogue = false;
  }

  /** Effet machine à écrire ; une première pression affiche tout le texte, la suivante passe à la suite. */
  private ecrire(texte: string) {
    return new Promise<void>((fin) => {
      let i = 0;
      const lent = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.texte.textContent = lent ? '' : texte;
      if (!lent) i = texte.length;
      const minuterie = setInterval(() => {
        if (i >= texte.length) return clearInterval(minuterie);
        this.texte.textContent = texte.slice(0, ++i);
      }, VITESSE_TEXTE);

      const avancer = () => {
        if (i < texte.length) {
          i = texte.length;
          this.texte.textContent = texte;
          return;
        }
        clearInterval(minuterie);
        removeEventListener('keydown', clavier);
        this.boite.removeEventListener('click', avancer);
        fin();
      };
      const clavier = (e: KeyboardEvent) => {
        if (e.repeat || !['e', 'E', ' ', 'Enter'].includes(e.key)) return;
        e.preventDefault();
        avancer();
      };
      addEventListener('keydown', clavier);
      this.boite.addEventListener('click', avancer);
    });
  }
}

export const ui = new Interface();
