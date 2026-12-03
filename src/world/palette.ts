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

// Ambiance de chaque dôme : deux tons de dalles (en damier) et une lumière colorée.
// Le sol reste dans des tons sourds ; ce sont la lumière et les décors qui donnent la couleur.
export const AMBIANCE: Record<string, { sol: [number, number]; lumiere: number; intensite: number }> = {
  hub: { sol: [0x8f939b, 0x979ba2], lumiere: 0xfff1d6, intensite: 10 },
  '2006': { sol: [0xa39581, 0xae9f8a], lumiere: 0xffa65c, intensite: 45 }, // lino rétro, lumière chaude
  '2016': { sol: [0x4b4f57, 0x53575f], lumiere: 0x7fe8ff, intensite: 45 }, // aire de lancement
  '2026': { sol: [0x34303f, 0x3a3547], lumiere: 0xff4fb8, intensite: 55 }, // salle des serveurs
  '2036': { sol: [0xb5c4bc, 0xbecdc5], lumiere: 0x7dffb0, intensite: 40 }, // laboratoire
  '2046': { sol: [0x433a5a, 0x4b4164], lumiere: 0xb98cff, intensite: 55 }, // futur
  final: { sol: [0x575040, 0x5f5747], lumiere: 0xffe39a, intensite: 45 },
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
