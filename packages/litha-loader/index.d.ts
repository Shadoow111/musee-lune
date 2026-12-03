export interface CouleursLitha {
  /** Corps de la machine. */
  machine?: string;
  /** Couleur d'accent (cuivre par défaut). */
  accent?: string;
  /** Fond de la fenêtre. */
  creme?: string;
  /** Café dans le verre. */
  cafe?: string;
  /** Crème du café. */
  mousse?: string;
}

export interface OptionsLitha {
  titre?: string;
  texteEnCours?: string;
  textePret?: string;
  texteFermer?: string;
  couleurs?: CouleursLitha;
  /** Fermeture automatique (ms) après terminer() ; 0 = attendre le clic. */
  fermetureAuto?: number;
  /** Échap ferme la fenêtre une fois le café prêt. */
  fermerAvecEchap?: boolean;
  /** Élément parent (document.body par défaut). */
  conteneur?: HTMLElement | null;
}

export declare class LithaLoader {
  constructor(options?: OptionsLitha);
  readonly ouvert: boolean;
  /** Ouvre la fenêtre en mode « durée indéterminée ». */
  ouvrir(titre?: string): this;
  /** Progression réelle de 0 à 100 (quitte le mode indéterminé ; 100 termine). */
  progression(pourcent: number): this;
  /** Le café est prêt : bouton de fermeture (ou fermeture automatique). */
  terminer(): this;
  /** Ferme la fenêtre et rend le focus. */
  fermer(): this;
  /** Événement « fermeture » : reçoit { pret }. */
  on(evenement: 'fermeture', f: (e: { pret: boolean }) => void): this;
  /** Ouvre pendant une promesse, puis termine. */
  pendant<T>(promesse: Promise<T>, titre?: string): Promise<T>;
}

export default LithaLoader;
