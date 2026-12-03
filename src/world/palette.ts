// Palette du jeu : une base lunaire grise, ponctuée de décors très colorés.

export const PAL = {
  fond: '#07080f',

  // Sol lunaire (extérieur des dômes)
  regolithe: ['#6c6c72', '#737379', '#68686e', '#77777d'],
  regolitheClair: '#8a8a91',
  regolitheSombre: '#55555b',

  // Intérieur des dômes et couloirs
  sol: ['#a7abb2', '#afb3ba'],
  solHub: ['#b9bdc4', '#c1c5cb'],
  joint: '#8f949c',
  couloir: '#8b8f97',
  couloirGrille: '#6d7178',

  // Parois de verre
  murHaut: '#cad3de',
  murHautOmbre: '#8a97a6',
  verreClair: '#e4f2ff',
  verre: '#9cc2e0',
  verreSombre: '#5b7c9c',
  socle: '#59626c',

  // Porte verrouillée, gouffre
  porte: '#e63e6d',
  porteSombre: '#9e2148',
  porteClair: '#ff9bbb',
  gouffre: '#0c0c11',
  falaise: '#4e4e56',

  // Accents vifs
  cyan: '#2fe6ff',
  magenta: '#ff3fa4',
  orange: '#ff8a1f',
  vert: '#45f07a',
  jaune: '#ffe03a',
  violet: '#9b5cff',
  bleuAnthica: '#6fd3ff',
};

// Couleur d'accent de chaque zone (lumières au sol, panneaux).
export const ACCENT_ZONE: Record<string, string> = {
  hub: PAL.jaune,
  '2006': PAL.orange,
  '2016': PAL.cyan,
  '2026': PAL.magenta,
  '2036': PAL.vert,
  '2046': PAL.violet,
  final: '#fff2b0',
};
