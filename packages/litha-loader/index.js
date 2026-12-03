/**
 * litha-loader : indicateur de chargement « machine à café Litha Espresso ».
 * Fenêtre modale dans laquelle une machine remplit un verre de café, de 0 à 100 %
 * (progression réelle) ou en continu (durée indéterminée). Sans dépendance, sans framework.
 *
 *   import { LithaLoader } from 'litha-loader';
 *   const loader = new LithaLoader({ titre: 'Chargement…' });
 *   loader.ouvrir();             // durée indéterminée
 *   loader.progression(42);      // passe en progression réelle (0 à 100)
 *   loader.terminer();           // café prêt : bouton pour fermer
 *   loader.fermer();
 *
 * Licence MIT.
 */

const PAR_DEFAUT = {
  titre: 'Préparation de votre café…',
  texteEnCours: 'Extraction en cours',
  textePret: 'Votre café est prêt !',
  texteFermer: 'Déguster',
  couleurs: {
    machine: '#2b2523', // corps de la machine
    accent: '#c8782a', // cuivre
    creme: '#f3e3c3', // fond de la fenêtre
    cafe: '#4a2a17', // café
    mousse: '#d9a66b', // crème du café
  },
  fermetureAuto: 0, // ms après « terminer() » ; 0 = attendre le clic
  fermerAvecEchap: true, // seulement une fois le café prêt
  conteneur: null, // élément parent (document.body par défaut)
};

let styleInjecte = false;
let compteur = 0;

const CSS = `
.litha-fond{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:rgba(18,12,8,.62);backdrop-filter:blur(3px);animation:litha-apparition .25s ease-out}
.litha-fenetre{width:min(340px,92vw);padding:22px 22px 18px;border-radius:18px;background:var(--litha-creme);color:var(--litha-machine);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center;box-shadow:0 18px 60px rgba(0,0,0,.45);outline:none}
.litha-titre{margin:0 0 6px;font-size:1.05rem;font-weight:700}
.litha-marque{margin:0 0 10px;font-size:.72rem;letter-spacing:.22em;text-transform:uppercase;color:var(--litha-accent);font-weight:700}
.litha-svg{width:100%;max-width:230px;height:auto;display:block;margin:0 auto}
.litha-etat{margin:8px 0 0;min-height:1.4em;font-size:.92rem}
.litha-barre{height:6px;margin:10px auto 0;width:80%;border-radius:4px;background:rgba(0,0,0,.12);overflow:hidden}
.litha-barre>span{display:block;height:100%;width:0;background:var(--litha-accent);transition:width .3s}
.litha-indetermine .litha-barre>span{width:35%;animation:litha-va-vient 1.4s ease-in-out infinite}
.litha-bouton{margin-top:14px;padding:.65em 1.4em;border:0;border-radius:999px;background:var(--litha-accent);color:#fff;font:inherit;font-weight:700;cursor:pointer}
.litha-bouton:focus-visible{outline:3px solid var(--litha-machine);outline-offset:3px}
.litha-bouton[hidden]{display:none}
.litha-jet{stroke-dasharray:6 6;animation:litha-coule .45s linear infinite}
.litha-vapeur{opacity:0}
.litha-pret .litha-vapeur{animation:litha-vapeur 2.2s ease-in-out infinite}
.litha-pret .litha-vapeur:nth-of-type(2){animation-delay:.7s}
.litha-pret .litha-jet{opacity:0}
.litha-voyant{animation:litha-clignote 1s steps(2) infinite}
.litha-pret .litha-voyant{animation:none;fill:#4fd66b}
@keyframes litha-coule{to{stroke-dashoffset:-12}}
@keyframes litha-vapeur{0%{opacity:0;transform:translateY(6px)}40%{opacity:.8}100%{opacity:0;transform:translateY(-14px)}}
@keyframes litha-clignote{50%{opacity:.25}}
@keyframes litha-va-vient{0%{transform:translateX(-100%)}100%{transform:translateX(290%)}}
@keyframes litha-apparition{from{opacity:0}}
@media (prefers-reduced-motion:reduce){.litha-fond,.litha-jet,.litha-voyant,.litha-pret .litha-vapeur,.litha-indetermine .litha-barre>span{animation:none}.litha-pret .litha-vapeur{opacity:.6}.litha-barre>span{transition:none}}
`;

function injecterStyle() {
  if (styleInjecte || typeof document === 'undefined') return;
  const s = document.createElement('style');
  s.dataset.lithaLoader = '';
  s.textContent = CSS;
  document.head.append(s);
  styleInjecte = true;
}

/** Machine à café en SVG. Le verre se remplit en déplaçant le rectangle de café (clip). */
function svgMachine(id) {
  return `
<svg class="litha-svg" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
  <defs><clipPath id="litha-verre-${id}"><path d="M78 128 L122 128 L118 182 L82 182 Z"/></clipPath></defs>
  <rect x="38" y="14" width="124" height="44" rx="10" fill="var(--litha-machine)"/>
  <rect x="50" y="24" width="56" height="24" rx="4" fill="#1a1614"/>
  <text x="78" y="41" text-anchor="middle" font-size="11" font-weight="700" fill="var(--litha-accent)" font-family="system-ui,sans-serif">LITHA</text>
  <circle class="litha-voyant" cx="140" cy="36" r="6" fill="var(--litha-accent)"/>
  <rect x="44" y="58" width="22" height="126" rx="6" fill="var(--litha-machine)"/>
  <rect x="134" y="58" width="22" height="126" rx="6" fill="var(--litha-machine)"/>
  <rect x="80" y="58" width="40" height="16" rx="4" fill="#3a3330"/>
  <rect x="88" y="74" width="24" height="10" rx="3" fill="var(--litha-accent)"/>
  <line class="litha-jet" x1="100" y1="84" x2="100" y2="176" stroke="var(--litha-cafe)" stroke-width="4" stroke-linecap="round"/>
  <g clip-path="url(#litha-verre-${id})">
    <rect class="litha-liquide" x="76" y="182" width="48" height="56" fill="var(--litha-cafe)"/>
    <rect class="litha-mousse" x="76" y="182" width="48" height="5" fill="var(--litha-mousse)"/>
  </g>
  <path d="M78 128 L122 128 L118 182 L82 182 Z" fill="rgba(255,255,255,.18)" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M84 134 L86 174" stroke="rgba(255,255,255,.6)" stroke-width="2" stroke-linecap="round"/>
  <path class="litha-vapeur" d="M92 122 q-6 -8 0 -16 q6 -8 0 -16" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
  <path class="litha-vapeur" d="M108 122 q-6 -8 0 -16 q6 -8 0 -16" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
  <rect x="38" y="184" width="124" height="8" rx="4" fill="var(--litha-machine)"/>
</svg>`;
}

export class LithaLoader {
  /** @param {Partial<typeof PAR_DEFAUT>} options */
  constructor(options = {}) {
    this.options = { ...PAR_DEFAUT, ...options, couleurs: { ...PAR_DEFAUT.couleurs, ...(options.couleurs || {}) } };
    this.id = ++compteur;
    this.el = null;
    this.valeur = 0;
    this.indetermine = true;
    this.pret = false;
    this._auto = 0;
    this._rafIndet = 0;
    this._focusPrecedent = null;
    this._ecouteurs = { fermeture: [] };
    this._clavier = (e) => {
      if (e.key === 'Escape' && this.pret && this.options.fermerAvecEchap) this.fermer();
      if (e.key === 'Tab' && this.el) {
        // Le focus reste dans la fenêtre (piège à focus simple)
        e.preventDefault();
        (this.pret ? this.bouton : this.fenetre).focus();
      }
    };
  }

  get ouvert() {
    return !!this.el;
  }

  /** Ouvre la fenêtre. Sans progression fournie, le chargement est de durée indéterminée. */
  ouvrir(titre) {
    injecterStyle();
    if (this.el) return this;
    const o = this.options;
    this._focusPrecedent = document.activeElement;
    const fond = document.createElement('div');
    fond.className = 'litha-fond litha-indetermine';
    for (const [cle, val] of Object.entries(o.couleurs)) fond.style.setProperty(`--litha-${cle}`, val);
    fond.innerHTML = `
      <div class="litha-fenetre" role="dialog" aria-modal="true" aria-labelledby="litha-titre-${this.id}" tabindex="-1">
        <p class="litha-marque">Litha Espresso</p>
        <h2 class="litha-titre" id="litha-titre-${this.id}"></h2>
        ${svgMachine(this.id)}
        <div class="litha-barre" role="progressbar" aria-label="${o.texteEnCours}" aria-valuemin="0" aria-valuemax="100"><span></span></div>
        <p class="litha-etat" aria-live="polite"></p>
        <button type="button" class="litha-bouton" hidden></button>
      </div>`;
    this.el = fond;
    this.fenetre = fond.querySelector('.litha-fenetre');
    this.liquide = fond.querySelector('.litha-liquide');
    this.mousse = fond.querySelector('.litha-mousse');
    this.barre = fond.querySelector('.litha-barre');
    this.etat = fond.querySelector('.litha-etat');
    this.bouton = fond.querySelector('.litha-bouton');
    this.titre = fond.querySelector('.litha-titre');
    this.titre.textContent = titre || o.titre;
    this.bouton.textContent = o.texteFermer;
    this.bouton.addEventListener('click', () => this.fermer());
    (o.conteneur || document.body).append(fond);
    document.addEventListener('keydown', this._clavier);
    this.fenetre.focus();
    this.pret = false;
    this.valeur = 0;
    this.indetermine = true;
    this._majEtat();
    this._animerIndetermine();
    return this;
  }

  /** Progression réelle, de 0 à 100. Le premier appel quitte le mode indéterminé. */
  progression(pourcent) {
    if (!this.el || this.pret) return this;
    this.indetermine = false;
    this.el.classList.remove('litha-indetermine');
    this.valeur = Math.max(0, Math.min(100, Number(pourcent) || 0));
    this._remplir(this.valeur);
    this._majEtat();
    if (this.valeur >= 100) this.terminer();
    return this;
  }

  /** Le café est prêt : vapeur, message, bouton pour fermer (ou fermeture automatique). */
  terminer() {
    if (!this.el || this.pret) return this;
    this.pret = true;
    this.valeur = 100;
    cancelAnimationFrame(this._rafIndet);
    this.el.classList.remove('litha-indetermine');
    this.el.classList.add('litha-pret');
    this._remplir(100);
    this._majEtat();
    this.bouton.hidden = false;
    this.bouton.focus();
    if (this.options.fermetureAuto > 0) this._auto = setTimeout(() => this.fermer(), this.options.fermetureAuto);
    return this;
  }

  /** Ferme la fenêtre (à tout moment) et rend le focus à l'élément précédent. */
  fermer() {
    if (!this.el) return this;
    clearTimeout(this._auto);
    cancelAnimationFrame(this._rafIndet);
    document.removeEventListener('keydown', this._clavier);
    this.el.remove();
    this.el = null;
    if (this._focusPrecedent && this._focusPrecedent.focus) this._focusPrecedent.focus();
    const pret = this.pret;
    this._ecouteurs.fermeture.forEach((f) => f({ pret }));
    return this;
  }

  /** Écoute un événement : « fermeture » (reçoit { pret }). */
  on(evenement, f) {
    (this._ecouteurs[evenement] ||= []).push(f);
    return this;
  }

  /** Raccourci : ouvre le loader pendant une promesse, puis le termine. */
  async pendant(promesse, titre) {
    this.ouvrir(titre);
    try {
      return await promesse;
    } finally {
      this.terminer();
    }
  }

  _remplir(p) {
    const h = 54 * (p / 100); // hauteur du verre : 54 unités
    const y = 182 - h;
    this.liquide.setAttribute('y', String(y));
    this.mousse.setAttribute('y', String(y));
    this.mousse.setAttribute('opacity', p > 2 ? '1' : '0');
    this.barre.firstElementChild.style.width = this.indetermine ? '' : `${p}%`;
  }

  _majEtat() {
    const o = this.options;
    if (this.pret) {
      this.etat.textContent = o.textePret;
      this.barre.setAttribute('aria-valuenow', '100');
      this.barre.removeAttribute('aria-busy');
      return;
    }
    this.barre.setAttribute('aria-busy', 'true');
    if (this.indetermine) {
      this.barre.removeAttribute('aria-valuenow');
      this.etat.textContent = `${o.texteEnCours}…`;
    } else {
      this.barre.setAttribute('aria-valuenow', String(Math.round(this.valeur)));
      this.etat.textContent = `${o.texteEnCours} : ${Math.round(this.valeur)} %`;
    }
  }

  /** Durée indéterminée : le verre se remplit en s'approchant de 90 % sans jamais l'atteindre. */
  _animerIndetermine() {
    const debut = performance.now();
    const reduit = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tour = () => {
      if (!this.el || !this.indetermine || this.pret) return;
      const t = (performance.now() - debut) / 1000;
      this._remplir(reduit ? 50 : 90 * (1 - Math.exp(-t / 6)));
      if (!reduit) this._rafIndet = requestAnimationFrame(tour);
    };
    tour();
  }
}

export default LithaLoader;
