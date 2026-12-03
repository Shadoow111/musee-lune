// Interface HTML du jeu : objectif, aide des commandes, invite d'interaction et boîte de dialogue.

import './ui.css';
import type { Replique } from '../systems/DialogueManager';
import { progression } from '../systems/Progress';

const VITESSE_TEXTE = 28; // ms par caractère

class Interface {
  private racine = document.createElement('div');
  private objectif = document.createElement('div');
  private invite = document.createElement('div');
  private boite = document.createElement('div');
  private nom = document.createElement('div');
  private texte = document.createElement('p');
  enDialogue = false;

  constructor() {
    this.racine.id = 'interface';
    this.objectif.className = 'objectif';
    this.objectif.setAttribute('aria-live', 'polite');

    const commandes = document.createElement('div');
    commandes.className = 'commandes';
    commandes.innerHTML = 'ZQSD / flèches : se déplacer<br>E : interagir';

    this.invite.className = 'invite';
    this.invite.hidden = true;

    this.boite.className = 'dialogue';
    this.boite.hidden = true;
    this.boite.setAttribute('role', 'dialog');
    this.boite.setAttribute('aria-live', 'polite');
    this.nom.className = 'nom';
    this.texte.style.margin = '0';
    const suite = document.createElement('span');
    suite.className = 'suite';
    suite.textContent = '▼ E';
    this.boite.append(this.nom, this.texte, suite);

    this.racine.append(this.objectif, commandes, this.invite, this.boite);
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

  montrerInvite(texte: string | null) {
    this.invite.hidden = !texte || this.enDialogue;
    if (texte) this.invite.innerHTML = `<kbd>E</kbd>${texte}`;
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
