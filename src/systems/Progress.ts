// Progression du joueur (portes ouvertes, objets trouvés, objectif) et sauvegarde dans le navigateur.

const CLE = 'musee-lune-sauvegarde-v1';

interface Sauvegarde {
  flags: Record<string, boolean>;
  objectif: string;
}

const NEUVE: Sauvegarde = { flags: {}, objectif: 'Trouver l’origine du signal (dôme 2006, au nord-ouest du hub).' };

class Progress {
  private data: Sauvegarde;
  private abonnes = new Set<() => void>();

  constructor() {
    this.data = this.charger();
  }

  private charger(): Sauvegarde {
    try {
      if (new URLSearchParams(location.search).has('reset')) localStorage.removeItem(CLE);
      const brut = localStorage.getItem(CLE);
      return brut ? { ...structuredClone(NEUVE), ...JSON.parse(brut) } : structuredClone(NEUVE);
    } catch {
      return structuredClone(NEUVE);
    }
  }

  private sauver() {
    try {
      localStorage.setItem(CLE, JSON.stringify(this.data));
    } catch {
      /* navigation privée : la partie n'est pas sauvegardée */
    }
    this.abonnes.forEach((f) => f());
  }

  a(flag: string) {
    return !!this.data.flags[flag];
  }

  poser(flag: string) {
    this.data.flags[flag] = true;
    this.sauver();
  }

  get objectif() {
    return this.data.objectif;
  }

  set objectif(texte: string) {
    this.data.objectif = texte;
    this.sauver();
  }

  surChangement(f: () => void) {
    this.abonnes.add(f);
  }
}

export const progression = new Progress();
