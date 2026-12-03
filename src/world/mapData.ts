// Plan de la base lunaire, d'après le schéma : un hub central et des dômes reliés par des couloirs.
// Toutes les mesures sont en tuiles (1 tuile = 16 px).

export interface Dome {
  id: string; // 'hub', '2006'… ou 'final'
  titre: string;
  cx: number;
  cy: number;
  r: number;
  couloir: boolean; // relié au hub ?
  porte: boolean; // porte verrouillée à l'entrée ?
  gouffre?: boolean; // gouffre au milieu du couloir ?
}

export const CARTE = { largeur: 128, hauteur: 112 };

export const HUB: Dome = { id: 'hub', titre: 'Hub', cx: 70, cy: 55, r: 17, couloir: false, porte: false };

export const DOMES: Dome[] = [
  { id: '2006', titre: '2006 · Le téléphone', cx: 46, cy: 29, r: 8, couloir: true, porte: false },
  { id: '2016', titre: '2016 · La fusée réutilisable', cx: 87, cy: 24, r: 8, couloir: true, porte: true },
  { id: '2026', titre: '2026 · L’IA', cx: 106, cy: 66, r: 9, couloir: true, porte: false, gouffre: true },
  { id: '2036', titre: '2036 · La puce quantique', cx: 77, cy: 91, r: 9, couloir: true, porte: true },
  { id: '2046', titre: '2046 · Le téléporteur', cx: 41, cy: 78, r: 10, couloir: true, porte: true },
  // Visible dès le début, mais sans couloir : on ne l'atteint qu'en se téléportant.
  { id: 'final', titre: 'Le portail', cx: 22, cy: 48, r: 8, couloir: false, porte: false },
];

export const LARGEUR_COULOIR = 1.6; // demi-largeur : environ 3 tuiles de passage
export const CRATERE_METEORITE = { distance: 6, rayon: 3 }; // distance depuis le bord du hub (le long du couloir) et rayon moyen

// Décors extérieurs repris du schéma (cratères, drapeau)
export const CRATERES: { x: number; y: number; taille: number }[] = [
  { x: 14, y: 22, taille: 3 },
  { x: 116, y: 18, taille: 4 },
  { x: 112, y: 42, taille: 3 },
  { x: 104, y: 94, taille: 2 },
  { x: 10, y: 76, taille: 3 },
  { x: 58, y: 104, taille: 2 },
  { x: 30, y: 100, taille: 2 },
  { x: 120, y: 84, taille: 2 },
];
export const DRAPEAU = { x: 9, y: 96 };
