// Panneau de conversation avec l'inspecteur T.U.R.I.N.G. Il mesure comment chaque réponse arrive
// (frappe ou collage, vitesse) et transmet ces indices à l'enquête. Échap pour quitter à tout moment.

import { Enquete, type MetaReponse } from '../detective/Enquete';
import { ui } from './Interface';

function portraitInspecteur() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const x = c.getContext('2d')!;
  const px = (a: number, b: number, w: number, h: number, col: string) => ((x.fillStyle = col), x.fillRect(a, b, w, h));
  px(0, 0, 32, 32, '#1d1a16');
  px(6, 4, 20, 3, '#4a3a2a'); px(9, 1, 14, 4, '#4a3a2a'); // chapeau
  px(9, 7, 14, 11, '#9aa3ae'); // tête
  px(11, 11, 10, 2, '#ff3040'); // visière
  px(13, 15, 6, 1, '#5d6670');
  px(6, 18, 20, 14, '#c4a97a'); px(15, 18, 2, 14, '#8a744d'); // imperméable
  px(22, 20, 6, 6, '#9aa2ab'); px(23, 21, 4, 4, '#cfe8ff'); // loupe
  return c.toDataURL();
}

export class Interrogatoire {
  private racine = document.createElement('div');
  private fil = document.createElement('div');
  private saisie = document.createElement('textarea');
  private enquete = new Enquete();
  private debutQuestion = 0;
  private premiereFrappe = 0;
  private colle = 0;
  private fin: () => void = () => {};
  private echap = (e: KeyboardEvent) => {
    if (e.key === 'Escape') this.quitter();
  };

  constructor() {
    this.racine.className = 'interro';
    this.racine.setAttribute('role', 'dialog');
    this.racine.setAttribute('aria-label', 'Interrogatoire de l’inspecteur T.U.R.I.N.G.');
    this.racine.innerHTML = `
      <header><img alt="" src="${portraitInspecteur()}"><div><strong>Inspecteur T.U.R.I.N.G.</strong><span>Brigade anti-robots · il te soupçonne d’être une IA</span></div>
      <button type="button" class="quitter">Quitter (Échap)</button></header>`;
    this.fil.className = 'fil';
    this.fil.setAttribute('aria-live', 'polite');
    const form = document.createElement('form');
    this.saisie.rows = 2;
    this.saisie.placeholder = 'Ta réponse… (Entrée pour envoyer)';
    this.saisie.setAttribute('aria-label', 'Ta réponse à l’inspecteur');
    const envoyer = document.createElement('button');
    envoyer.type = 'submit';
    envoyer.textContent = 'Répondre';
    form.append(this.saisie, envoyer);
    this.racine.append(this.fil, form);

    // Mesures : première frappe, part de texte colle
    this.saisie.addEventListener('keydown', (e) => {
      if (!this.premiereFrappe && e.key.length === 1) this.premiereFrappe = performance.now();
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        form.requestSubmit();
      }
      e.stopPropagation(); // le jeu ne reçoit pas les touches tapées
    });
    this.saisie.addEventListener('paste', (e) => {
      this.colle += (e.clipboardData?.getData('text') ?? '').length;
      if (!this.premiereFrappe) this.premiereFrappe = performance.now();
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.envoyer();
    });
    this.racine.querySelector('.quitter')!.addEventListener('click', () => this.quitter());
  }

  /** Ouvre l'interrogatoire ; la promesse se résout à la fermeture. */
  ouvrir() {
    ui.enDialogue = true;
    document.getElementById('interface')!.append(this.racine);
    this.ajouter('inspecteur', this.enquete.premiereQuestion());
    this.nouvelleQuestion();
    this.saisie.focus();
    addEventListener('keydown', this.echap);
    return new Promise<void>((ok) => (this.fin = ok));
  }

  private nouvelleQuestion() {
    this.debutQuestion = performance.now();
    this.premiereFrappe = 0;
    this.colle = 0;
  }

  private ajouter(qui: 'inspecteur' | 'toi' | 'verdict', texte: string, titre?: string) {
    const p = document.createElement('p');
    p.className = qui;
    if (titre) {
      const b = document.createElement('strong');
      b.textContent = titre;
      p.append(b, document.createElement('br'));
    }
    p.append(document.createTextNode(texte));
    this.fil.append(p);
    this.fil.scrollTop = this.fil.scrollHeight;
  }

  private envoyer() {
    const texte = this.saisie.value.trim();
    if (!texte || this.enquete.termine) return;
    const maintenant = performance.now();
    const meta: MetaReponse = {
      colle: this.colle > 0,
      partColle: Math.min(1, this.colle / Math.max(1, texte.length)),
      delaiAvantFrappe: ((this.premiereFrappe || maintenant) - this.debutQuestion) / 1000,
      dureeFrappe: (maintenant - (this.premiereFrappe || maintenant)) / 1000,
    };
    this.ajouter('toi', texte);
    this.saisie.value = '';
    const tour = this.enquete.repondre(texte, meta);
    setTimeout(() => {
      this.ajouter('inspecteur', tour.reaction);
      if (tour.question) {
        this.ajouter('inspecteur', tour.question);
        this.nouvelleQuestion();
      } else if (tour.verdict) {
        this.ajouter('verdict', tour.verdict.texte, tour.verdict.titre);
        this.saisie.disabled = true;
        this.saisie.placeholder = 'Interrogatoire terminé. Échap ou « Quitter » pour sortir.';
        (this.racine.querySelector('.quitter') as HTMLButtonElement).focus();
      }
    }, 450);
  }

  private quitter() {
    removeEventListener('keydown', this.echap);
    if (!this.enquete.termine) this.ajouter('inspecteur', Enquete.depart(this.fil.querySelectorAll('.toi').length));
    setTimeout(() => {
      this.racine.remove();
      ui.enDialogue = false;
      this.fin();
    }, this.enquete.termine ? 0 : 1200);
  }
}
