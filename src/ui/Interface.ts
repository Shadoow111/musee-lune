// Interface HTML du jeu : objectif, aide des commandes, invite d'interaction et boîte de dialogue.

import './ui.css';
import type { Replique } from '../systems/DialogueManager';
import { progression } from '../systems/Progress';
import { PORTRAITS, type Portrait } from './portraits';
import { chargerOeuvre, lienPartage } from '../systems/Oeuvre';

/** Générique de fin : tous les métiers, une seule équipe. */
const GENERIQUE: [string, string?][] = [
  ['Réalisation'],
  ['Scénario'],
  ['Développement'],
  ['Game design'],
  ['Direction artistique', 'un cube à la fois'],
  ['Modélisation voxel', 'environ deux millions de cubes, tous comptés'],
  ['Modélisation du chat', 'désolé'],
  ['Écriture des dialogues', 'sans ChatGPT, promis'],
  ['Voix des robots', 'tous les rôles'],
  ['Dresseur de chèvres'],
  ['Vétérinaire de garde CHÈVRE-TRACK', '24 h/24, aucune pause'],
  ['Pilote d’essai de la mini-fusée', 'backflips non contractuels'],
  ['Cascades'],
  ['Chorégraphie du rickroll'],
  ['Musique et bêlements', 'synthétisés, aucun animal enregistré'],
  ['Inspecteur T.U.R.I.N.G.', 'oui, une IA qui démasque les IA'],
  ['Barista Litha Espresso'],
  ['Éco-conception', '60 images par seconde, pas une de plus'],
  ['Conseiller historique des tanks', 'très approximatif'],
  ['Dépigeonnage'],
  ['Création des bugs'],
  ['Correction des bugs'],
  ['Bugs volontaires', 'cherchez bien'],
  ['Tests qualité', 'dans un navigateur sans écran'],
  ['Juriste', 'licence MIT, relue une fois'],
  ['Traiteur de la nuit', 'aucun repas servi'],
  ['Café', 'virtuel'],
  ['Remerciements', 'Claude Code remercie chaleureusement Claude Code'],
];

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

  /** Petite fenêtre de choix (destinations de la fusée). Renvoie l'id choisi, ou null (Échap). */
  choix(titre: string, options: { id: string; texte: string }[]) {
    this.enDialogue = true;
    const boite = document.createElement('div');
    boite.className = 'choix';
    boite.setAttribute('role', 'dialog');
    boite.setAttribute('aria-label', titre);
    boite.innerHTML = `<p>${titre}</p>`;
    return new Promise<string | null>((fin) => {
      const finir = (id: string | null) => {
        removeEventListener('keydown', clavier, true);
        boite.remove();
        this.enDialogue = false;
        fin(id);
      };
      const boutons = options.map((o) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = o.texte;
        b.addEventListener('click', () => finir(o.id));
        return b;
      });
      const annuler = document.createElement('button');
      annuler.type = 'button';
      annuler.className = 'annuler';
      annuler.textContent = 'Rester ici (Échap)';
      annuler.addEventListener('click', () => finir(null));
      boite.append(...boutons, annuler);
      // Flèches pour se déplacer dans la liste, Entrée ou E pour valider, Échap pour annuler
      let i = 0;
      const tous = [...boutons, annuler];
      const clavier = (e: KeyboardEvent) => {
        if (e.key === 'Escape') finir(null);
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.code === 'KeyS' || e.code === 'KeyW') {
          i = (i + (e.key === 'ArrowDown' || e.code === 'KeyS' ? 1 : tous.length - 1)) % tous.length;
          tous[i].focus();
        } else if (e.code === 'KeyE' || e.key === 'Enter') tous[i].click();
        else return;
        e.preventDefault();
        e.stopPropagation();
      };
      addEventListener('keydown', clavier, true);
      this.racine.append(boite);
      boutons[0]?.focus();
    });
  }

  /** Écran de voyage : fondu au noir, étoiles qui défilent, `milieu()` appelé dans le noir, puis retour. */
  transition(texte: string, milieu: () => void) {
    const voile = document.createElement('div');
    voile.className = 'voyage';
    voile.innerHTML = `<p>${texte}</p>`;
    this.racine.append(voile);
    return new Promise<void>((fin) => {
      requestAnimationFrame(() => voile.classList.add('visible'));
      setTimeout(() => {
        milieu();
        setTimeout(() => {
          voile.classList.remove('visible');
          setTimeout(() => {
            voile.remove();
            fin();
          }, 650);
        }, 1600);
      }, 700);
    });
  }

  /** Écran de fin (retour en 2026). « Rejouer » efface la sauvegarde. */
  ecranFin() {
    this.enDialogue = true;
    const fin = document.createElement('div');
    fin.className = 'fin';
    const lignes = GENERIQUE.map(([metier, note]) => `<li><span>${metier}</span><strong>Claude Code</strong>${note ? `<small>${note}</small>` : ''}</li>`).join('');
    fin.innerHTML = `<div class="intro">
      <h1>3 décembre 2026, 16 h 39</h1>
      <p>Tu rouvres les yeux. La vidéo du sujet de la Nuit de l’Info se termine. Personne n’a remarqué ton absence.</p>
      <p>Tu as vu ce que l’Humanité allait réussir. Il ne reste plus qu’à le faire.</p>
      <p><strong>Le futur n’est pas écrit. Il est en cours de chargement.</strong></p>
    </div>
    <div class="generique" hidden>
      <div class="defile">
        <h2>Musée sur la Lune</h2>
        <p class="sous-titre">Nuit de l’Info 2026</p>
        <ul>${lignes}</ul>
        <p class="mot-fin">Aucune chèvre n’a été maltraitée pendant le développement.<br>Pour le chat, l’enquête est en cours.</p>
        <p class="mot-fin">Licence MIT · Toute ressemblance avec une IA existante serait purement volontaire.</p>
      </div>
    </div>
    <div class="boutons-fin"><button type="button" class="rejouer">Rejouer</button></div>`;
    // Ta réussite de 2046 : rappel et lien de partage
    const oeuvre = chargerOeuvre();
    if (oeuvre) {
      const p = document.createElement('p');
      p.className = 'ta-reussite';
      p.textContent = `Ta réussite de 2046 : « ${oeuvre.nom} ». Elle t’attend au musée.`;
      fin.querySelector('.intro')!.append(p);
      const partager = document.createElement('button');
      partager.type = 'button';
      partager.textContent = 'Partager ma réussite';
      partager.addEventListener('click', async () => {
        const lien = lienPartage(oeuvre);
        try {
          await navigator.clipboard.writeText(lien);
          partager.textContent = 'Lien copié !';
        } catch {
          prompt('Copie ce lien pour partager ta réussite :', lien);
        }
      });
      fin.querySelector('.boutons-fin')!.prepend(partager);
    }
    fin.querySelector('.rejouer')!.addEventListener('click', () => {
      try {
        localStorage.removeItem('musee-lune-sauvegarde-v1');
        localStorage.removeItem('musee-lune-pad');
      } catch {
        /* rien à effacer */
      }
      location.reload();
    });
    this.racine.append(fin);
    (fin.querySelector('.rejouer') as HTMLButtonElement).focus();
    // Après le texte de fin, place au générique
    setTimeout(() => {
      fin.querySelector<HTMLElement>('.intro')!.hidden = true;
      fin.querySelector<HTMLElement>('.generique')!.hidden = false;
    }, 9000);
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
      if (r.portrait) this.portrait.src = r.portrait;
      else {
        const p: Portrait = r.qui === 'Système' ? 'systeme' : (r.humeur ?? (progression.a('ia') ? 'neutre' : 'signal'));
        this.portrait.src = PORTRAITS[p];
      }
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
