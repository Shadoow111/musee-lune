// Accès aux dialogues, stockés en JSON dans src/data/dialogues (séparés du code).
// Une réplique peut porter une action, exécutée quand le joueur passe à la suite :
//   "porte:2016"            ouvre la porte du dôme 2016
//   "flag:telephone"        enregistre un événement de progression
//   "objectif:texte"        change l'objectif affiché
//   "materialiser"          Anthica prend forme (dôme 2026)
//   "empreinte"             Anthica ouvre la porte blindée du dôme 2036
//   "calcul:MOT-DE-PASSE"   la puce quantique calcule le code de la porte 2046
//   "cafe"                  la machine Litha prépare un café (loader du défi Litha Espresso)
//   "fin"                   lance l'écran de fin

import intro from '../data/dialogues/intro.json';
import dome2006 from '../data/dialogues/dome2006.json';
import dome2016 from '../data/dialogues/dome2016.json';
import dome2026 from '../data/dialogues/dome2026.json';
import dome2036 from '../data/dialogues/dome2036.json';
import dome2046 from '../data/dialogues/dome2046.json';
import portes from '../data/dialogues/portes.json';
import hub from '../data/dialogues/hub.json';
import final from '../data/dialogues/final.json';
import terre from '../data/dialogues/terre.json';

export type Locuteur = 'Anthica' | 'Système' | (string & {}); // ou le nom d'un PNJ

export interface Replique {
  qui: Locuteur;
  texte: string;
  action?: string;
  humeur?: 'neutre' | 'joie' | 'surprise'; // portrait d'Anthica (une fois matérialisée)
  portrait?: string; // image du portrait (PNJ)
}

const DIALOGUES: Record<string, Replique[]> = { ...intro, ...dome2006, ...dome2016, ...dome2026, ...dome2036, ...dome2046, ...portes, ...hub, ...final, ...terre } as Record<string, Replique[]>;

export function dialogue(id: string): Replique[] {
  const d = DIALOGUES[id];
  if (!d) throw new Error(`Dialogue introuvable : ${id}`);
  return d;
}
