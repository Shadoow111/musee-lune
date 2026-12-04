#!/usr/bin/env node
// GreenSkill — scanner de motifs gourmands. Aucune dépendance.
// Usage : node scan.mjs <dossier ou fichier> [--json]
//
// Il ne remplace pas la lecture du code : il signale des candidats (fichier:ligne) pour que l'IA
// lise seulement ces endroits au lieu de fichiers entiers. Deux repérages approximatifs aident à
// juger la gravité : « dans une boucle » et « dans une fonction appelée à chaque image ».

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname, relative } from 'node:path';

const racine = process.argv[2] ?? '.';
const enJson = process.argv.includes('--json');
const IGNORER = new Set(['node_modules', '.git', 'dist', 'build', 'bin', 'obj', '__pycache__', '.venv', 'venv', 'coverage']);
const EXTENSIONS = { '.js': 'js', '.mjs': 'js', '.cjs': 'js', '.ts': 'js', '.tsx': 'js', '.jsx': 'js', '.py': 'py', '.cs': 'cs', '.java': 'java', '.sql': 'sql' };

// id, langages, motif, poids (1 à 3), titre, conseil
const REGLES = [
  ['RENDU-CONTINU', ['js'], /\b(requestAnimationFrame|setAnimationLoop)\s*\(/, 3, 'Boucle de rendu continue', 'Limiter la cadence et la mettre en pause quand l’onglet est caché (visibilitychange).'],
  ['GPU-ALLOC', ['js'], /new\s+THREE\.\w*(Material|Geometry)\s*\(/, 2, 'Création de matériau ou de géométrie GPU', 'Si appelée souvent : partager (cache) ou utiliser InstancedMesh / Points.'],
  ['ALLOC-VECTEUR', ['js'], /new\s+(THREE\.)?(Vector2|Vector3|Vector4|Color|Quaternion|Matrix4|Euler)\s*\(|\.clone\(\)/, 1, 'Allocation d’objet mathématique', 'Dans une boucle d’animation : réutiliser des objets temporaires.'],
  ['PARCOURS-SCENE', ['js'], /\.traverse\s*\(/, 2, 'Parcours complet d’arbre de scène', 'À faire une fois à l’ajout des objets, pas périodiquement.'],
  ['CLE-CHAINE', ['js'], /\.(get|has|set)\(\s*`[^`]*\$\{[^`]*\},[^`]*`/, 2, 'Clé de Map construite par chaîne', 'Clé numérique ou tableau typé : pas de chaîne créée à chaque accès.'],
  ['RECHERCHE-LINEAIRE', ['js'], /\.(includes|indexOf|find|findIndex|some)\s*\(/, 1, 'Recherche linéaire', 'Dans une boucle sur une grande collection : Set / Map.'],
  ['COPIE-JSON', ['js'], /JSON\.parse\(\s*JSON\.stringify/, 2, 'Copie profonde par JSON', 'structuredClone, ou éviter la copie.'],
  ['SONDAGE', ['js', 'py', 'cs', 'java'], /\bsetInterval\s*\(|Thread\.sleep\(|Task\.Delay\(|time\.sleep\(/, 1, 'Sondage / attente', 'Préférer un événement à un sondage régulier.'],
  ['DOM-BOUCLE', ['js'], /document\.(querySelector|getElementById|getElementsBy)/, 1, 'Recherche dans le DOM', 'Dans une boucle d’animation : garder la référence.'],
  ['RESEAU-BOUCLE', ['js', 'py', 'cs', 'java'], /\bawait\s+fetch\(|requests\.(get|post)\(|HttpClient\(|\.GetAsync\(|\.execute\(|\.query\(/, 2, 'Appel réseau ou base', 'Dans une boucle : grouper les appels, réutiliser la connexion.'],
  ['CONCAT-CHAINE', ['js', 'py', 'cs', 'java'], /\b\w+\s*\+=\s*(["'`]|\w+\s*\+\s*["'`])|\b(\w+)\s*=\s*\2\s*\+\s*["']/, 1, 'Concaténation de chaîne', 'Dans une boucle : join / StringBuilder / io.StringIO.'],
  ['LECTURE-SYNC', ['js'], /readFileSync\(/, 1, 'Lecture de fichier synchrone', 'Dans un serveur : lire une fois, ou en asynchrone.'],
  ['PY-IN-LISTE', ['py'], /\bif\s+\w+\s+(not\s+)?in\s+\w+\s*:/, 1, 'Test d’appartenance', 'Dans une boucle sur une liste : convertir en set.'],
  ['PY-ITERROWS', ['py'], /\.iterrows\(\)|\.apply\(/, 2, 'pandas ligne à ligne', 'Vectoriser.'],
  ['PY-RE-BOUCLE', ['py'], /re\.(compile|match|search|sub|findall)\(/, 1, 'Expression régulière', 'Dans une boucle : compiler une fois hors de la boucle.'],
  ['CS-COUNT', ['cs'], /\.Count\(\)\s*(>|!=)\s*0/, 1, 'Count() > 0', 'Any().'],
  ['SQL-STAR', ['sql', 'py', 'cs', 'java', 'js'], /SELECT\s+\*/i, 1, 'SELECT *', 'Ne sélectionner que les colonnes utiles.'],
  ['LOG', ['js', 'py'], /\bconsole\.log\(|\bprint\(/, 1, 'Journal / affichage', 'Dans un chemin chaud ou en production : retirer ou mettre un niveau.'],
];

const DEBUT_BOUCLE = /\b(for|while)\s*\(|\.(forEach|map|filter|reduce)\s*\(|^\s*for\s+\w+.*\bin\b.*:\s*$|^\s*while\s+.*:\s*$|\bforeach\s*\(/;
// Fonctions typiquement appelées à chaque image (jeux, animations)
const DEBUT_IMAGE = /\b(update|boucle|animate|tick|render|maj\w*|onFrame|loop)\s*\([^)]*\)\s*(:\s*\w+\s*)?\{/;

function fichiers(chemin) {
  const s = statSync(chemin);
  if (s.isFile()) return EXTENSIONS[extname(chemin)] ? [chemin] : [];
  return readdirSync(chemin).flatMap((n) => (IGNORER.has(n) || n.startsWith('.') ? [] : fichiers(join(chemin, n))));
}

const indentation = (l) => l.match(/^\s*/)[0].length;

const resultats = [];
let lignesLues = 0;
for (const f of fichiers(racine)) {
  const langage = EXTENSIONS[extname(f)];
  const lignes = readFileSync(f, 'utf8').split(/\r?\n/);
  lignesLues += lignes.length;
  const zones = []; // { type, indent, fin }
  lignes.forEach((ligne, i) => {
    // Une zone (boucle ou fonction « par image ») s'étend tant que l'indentation reste plus profonde
    while (zones.length && ligne.trim() && indentation(ligne) <= zones[zones.length - 1].indent && i > zones[zones.length - 1].debut) zones.pop();
    if (DEBUT_IMAGE.test(ligne)) zones.push({ type: 'image', indent: indentation(ligne), debut: i });
    else if (DEBUT_BOUCLE.test(ligne)) zones.push({ type: 'boucle', indent: indentation(ligne), debut: i });
    const commentaire = /^\s*(\/\/|#|\*|\/\*)/.test(ligne);
    if (commentaire) return;
    for (const [id, langs, motif, poids, titre, conseil] of REGLES) {
      if (!langs.includes(langage) || !motif.test(ligne)) continue;
      const dansBoucle = zones.some((z) => z.type === 'boucle');
      const parImage = zones.some((z) => z.type === 'image');
      // Gravité : poids de base, majoré si dans une boucle ou dans du code exécuté à chaque image
      const gravite = poids + (dansBoucle ? 1 : 0) + (parImage ? 2 : 0);
      resultats.push({ fichier: relative(process.cwd(), f), ligne: i + 1, id, titre, conseil, gravite, contexte: [dansBoucle && 'boucle', parImage && 'par image'].filter(Boolean), code: ligne.trim().slice(0, 140) });
    }
  });
}

resultats.sort((a, b) => b.gravite - a.gravite);
if (enJson) {
  console.log(JSON.stringify({ lignesLues, signalements: resultats }, null, 2));
} else {
  console.log(`GreenSkill · ${lignesLues} lignes analysées · ${resultats.length} signalements (à vérifier en lisant le code)\n`);
  for (const r of resultats.filter((r) => r.gravite >= 3).slice(0, 60)) {
    console.log(`[${r.gravite}] ${r.id.padEnd(18)} ${r.fichier}:${r.ligne}${r.contexte.length ? ` (${r.contexte.join(', ')})` : ''}`);
    console.log(`     ${r.code}`);
    console.log(`     → ${r.conseil}`);
  }
  const faibles = resultats.filter((r) => r.gravite < 3).length;
  if (faibles) console.log(`\n… et ${faibles} signalements de faible gravité (option --json pour tout voir).`);
}
