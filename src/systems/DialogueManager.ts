// Accès aux dialogues, stockés en JSON dans src/data/dialogues (séparés du code).
// Une réplique peut porter une action, exécutée quand le joueur passe à la suite :
//   "porte:2016"            ouvre la porte du dôme 2016
//   "flag:telephone"        enregistre un événement de progression
//   "objectif:texte"        change l'objectif affiché

import intro from '../data/dialogues/intro.json';
import dome2006 from '../data/dialogues/dome2006.json';
import portes from '../data/dialogues/portes.json';

export type Locuteur = 'Anthica' | 'Système';

export interface Replique {
  qui: Locuteur;
  texte: string;
  action?: string;
}

const DIALOGUES: Record<string, Replique[]> = { ...intro, ...dome2006, ...portes } as Record<string, Replique[]>;

export function dialogue(id: string): Replique[] {
  const d = DIALOGUES[id];
  if (!d) throw new Error(`Dialogue introuvable : ${id}`);
  return d;
}
