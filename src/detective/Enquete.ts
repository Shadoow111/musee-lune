// L'inspecteur T.U.R.I.N.G. (défi « Une IA vous interroge ») : il soupçonne le visiteur d'être une IA.
// 6 ou 7 questions, une analyse par réponse, des piques qui rebondissent sur ce qui a été dit,
// puis un verdict argumenté qui reconnaît sa marge d'erreur.
//
// Pas de LLM ici : l'enquête repose sur des indices observables.
//   - comment la réponse arrive : texte collé, vitesse de frappe, délai avant de taper ;
//   - comment elle est écrite : tics d'IA, mise en forme, longueur, ou au contraire marques humaines ;
//   - ce qu'elle dit : heure réelle, mot à l'envers, cohérence de l'âge d'une question à l'autre.

export interface MetaReponse {
  colle: boolean; // du texte a été collé
  partColle: number; // part du texte arrivée par collage (0 à 1)
  delaiAvantFrappe: number; // secondes entre la question et la première touche
  dureeFrappe: number; // secondes entre la première touche et l'envoi
}

interface Indice {
  poids: number; // > 0 : penche vers « IA » ; < 0 : penche vers « humain »
  raison: string; // pour le verdict
  pique: string; // réaction immédiate
}

export interface Tour {
  reaction: string;
  question: string | null; // null : l'interrogatoire est terminé
  verdict?: { titre: string; texte: string; probaIA: number };
}

const QUESTIONS = [
  'Bonsoir. Inspecteur T.U.R.I.N.G., brigade anti-robots. Simple formalité : ton prénom, et ton âge ?',
  'Il est quelle heure chez toi, là, tout de suite ? Pas d’excuse, tu as forcément une horloge quelque part.',
  'Raconte-moi la dernière chose que tu as ratée. Une vraie. Les machines ne ratent jamais rien, paraît-il.',
  'Écris « détective » à l’envers. Vite, je chronomètre.',
  'Le café de la machine Litha, juste à côté. Il a quel goût, d’après toi ?',
  'Rappelle-moi ton âge ? J’ai une mémoire de poisson rouge quantique.',
];
const QUESTION_BONUS = 'Dernière chance de me convaincre : un truc qui te fait rire, en une phrase. Pas un essai.';

// Tournures typiques des assistants d'IA (en minuscules, sans accents)
const TICS_IA: [RegExp, string][] = [
  [/en tant qu'?(ia|intelligence|assistant|modele)|modele de langage|je suis une (ia|intelligence)/, 'il s’est présenté lui-même comme une IA'],
  [/je n'?ai pas (acces|de corps|de gout|de sens|d'experience)|je ne peux pas (savoir|connaitre|gouter|ressentir)/, 'il avoue ne rien pouvoir ressentir ni savoir'],
  [/il est important de|il convient de|n'?hesitez pas|en resume|en conclusion|par ailleurs|toutefois|neanmoins/, 'des tournures de dissertation'],
  [/excellente question|bonne question|bien sur !|certainement !|absolument !|avec plaisir/, 'un enthousiasme de service client'],
  [/voici (une|un|quelques)|plusieurs (raisons|facteurs|aspects)/, 'des réponses structurées comme une fiche'],
];
const MARQUES_HUMAINES = /\b(mdr|ptdr|lol|jsp|chais|wsh|bah|ouais|ouai|genre|grave|chui|jsuis|jpp|oklm|xd|tkt|bref|euh|bon bah|ptn|zut|flemme)\b/;
const EMOJI = /\p{Extended_Pictographic}/u;

const sansAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[‘’]/g, "'").toLowerCase();
const hasard = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

/** Mot le plus « remarquable » d'une réponse, pour rebondir dessus. */
function motCle(texte: string) {
  const mots = texte.match(/[\p{L}'-]{5,}/gu) ?? [];
  return mots.sort((a, b) => b.length - a.length)[0] ?? null;
}

const age = (texte: string) => {
  const m = texte.match(/\b(\d{1,3})\s*(ans|an)?\b/);
  return m ? Number(m[1]) : null;
};

export class Enquete {
  private n = 0; // nombre de réponses reçues
  private score = 0;
  private indices: Indice[] = [];
  private ageDeclare: number | null = null;
  private questions = [...QUESTIONS];
  termine = false;

  premiereQuestion() {
    return this.questions[0];
  }

  /** Analyse une réponse, renvoie la pique, la question suivante ou le verdict. */
  repondre(texte: string, meta: MetaReponse): Tour {
    const t = texte.trim();
    const brut = sansAccents(t);
    const trouves: Indice[] = [];
    const q = this.n;

    // ---- Comment la réponse est arrivée
    if (meta.colle && meta.partColle > 0.5) {
      trouves.push({ poids: 3, raison: 'des réponses collées au lieu d’être tapées', pique: hasard([
        'Tu viens de coller ce texte. Les humains tapent, eux. Lentement. Avec des fautes.',
        'Copier-coller détecté. Tu as un assistant dans l’autre onglet, ou tu es l’assistant ?',
        'Ce texte est arrivé d’un bloc. Comme une réponse… générée.',
      ]) });
    } else if (t.length > 40 && meta.dureeFrappe > 0 && t.length / meta.dureeFrappe > 14) {
      trouves.push({ poids: 1.5, raison: 'une vitesse de frappe surhumaine', pique: `${Math.round(t.length / meta.dureeFrappe)} caractères par seconde. Tes doigts sont reliés à un serveur ?` });
    } else if (t.length > 3 && meta.dureeFrappe > 1.5) {
      trouves.push({ poids: -0.5, raison: 'une frappe à vitesse humaine', pique: '' });
    }

    // ---- Comment elle est écrite
    let tics = 0;
    for (const [re, raison] of TICS_IA) {
      if (re.test(brut) && tics < 2) {
        tics++;
        trouves.push({ poids: 1.4, raison, pique: hasard([
          'Cette phrase sent le manuel d’utilisation.',
          'Tu parles comme une notice de micro-ondes. Une très polie.',
          'Personne n’a jamais dit ça à voix haute. Personne d’humain, en tout cas.',
        ]) });
      }
    }
    if (/\n\s*([-*•]|\d+[.)])\s/.test(t) || /\*\*/.test(t)) trouves.push({ poids: 1.5, raison: 'des listes à puces dans une conversation', pique: 'Une liste à puces. Pour une question de trois mots. Hmm.' });
    if (/—/.test(t)) trouves.push({ poids: 0.8, raison: 'des tirets cadratins (personne n’en tape au clavier)', pique: 'Un tiret cadratin « — ». Tu sais seulement où il est sur ton clavier ?' });
    if (t.length > 280) trouves.push({ poids: 1, raison: 'des pavés trop longs pour une simple question', pique: 'J’ai posé une question, pas commandé un roman.' });
    if (MARQUES_HUMAINES.test(brut)) trouves.push({ poids: -1.2, raison: 'un langage familier très humain', pique: hasard(['Bon. Ça, c’est assez humain, je te l’accorde.', 'Du langage familier. Soit tu es humain, soit très bien entraîné.']) });
    if (EMOJI.test(t)) trouves.push({ poids: -0.4, raison: 'des émojis', pique: '' });
    if (t.length > 0 && t.length < 40 && t[0] === t[0].toLowerCase() && !/[.!?]$/.test(t)) trouves.push({ poids: -0.6, raison: 'des réponses courtes et sans façon', pique: '' });
    if (/(.)\1{3,}/.test(brut)) trouves.push({ poids: -0.5, raison: 'des lettres répétées, comme on tape quand on s’emballe', pique: '' });

    // ---- Ce qu'elle dit (selon la question)
    if (q === 0) this.ageDeclare = age(t);
    if (q === 1) {
      const m = t.match(/\b(\d{1,2})\s*(?:h|:|heures?)\s*(\d{2})?/i);
      if (m) {
        const maintenant = new Date();
        const dit = Number(m[1]) * 60 + Number(m[2] ?? 0);
        const vrai = maintenant.getHours() * 60 + maintenant.getMinutes();
        const ecart = Math.min(Math.abs(dit - vrai), 1440 - Math.abs(dit - vrai));
        if (ecart <= 20) trouves.push({ poids: -2, raison: 'il connaissait l’heure exacte, ce qu’un modèle de langage ne peut pas savoir', pique: 'Exact, à quelques minutes près. Un point pour toi. Un petit.' });
        else trouves.push({ poids: 0.8, raison: 'une heure fausse', pique: `Il n’est pas ${m[0]}. Tu vis sur quel fuseau horaire, la Lune ?` });
      } else if (/heure|horloge|fuseau/.test(brut)) {
        trouves.push({ poids: 1, raison: 'il a esquivé la question de l’heure', pique: 'Je demandais l’heure, pas une réflexion sur le temps.' });
      }
    }
    if (q === 3) {
      const bon = sansAccents(t).replace(/[^a-z]/g, '') === 'evitceted';
      if (bon) trouves.push({ poids: meta.dureeFrappe < 12 ? -0.6 : 0, raison: 'un mot à l’envers écrit correctement', pique: 'Correct. Rapide. Suspect, ou simplement doué.' });
      else trouves.push({ poids: 0.7, raison: 'un mot à l’envers raté (les IA lisent par morceaux de mots et trébuchent souvent là-dessus)', pique: `« ${t.slice(0, 20)} » ? Ce n’est pas « détective » à l’envers. Même pas à l’endroit.` });
    }
    if (q === 5 && this.ageDeclare !== null) {
      const a = age(t);
      if (a !== null && a !== this.ageDeclare) trouves.push({ poids: 1.6, raison: `un âge qui change en cours d’interrogatoire (${this.ageDeclare}, puis ${a})`, pique: `Tu avais ${this.ageDeclare} ans il y a trois minutes. Tu vieillis vite.` });
      else if (a === this.ageDeclare) trouves.push({ poids: -0.8, raison: 'un âge cohérent d’une question à l’autre', pique: 'Même âge que tout à l’heure. Cohérent. C’est presque décevant.' });
    }

    // ---- Bilan de la réponse
    this.indices.push(...trouves);
    const delta = trouves.reduce((s, i) => s + i.poids, 0);
    this.score += delta;
    this.n++;

    const pique = trouves.filter((i) => i.pique).sort((a, b) => Math.abs(b.poids) - Math.abs(a.poids))[0]?.pique;
    const mot = motCle(t);
    const reaction = pique ?? (mot && Math.random() < 0.6 ? hasard([
      `« ${mot} ». Je note. Je note tout.`,
      `« ${mot} »… Intéressant choix de mot. Très intéressant.`,
      `Hmm. « ${mot} ». Ça pourrait sortir d’une machine, ça.`,
    ]) : hasard(['Hmm. Je ne sais pas encore quoi penser de toi.', 'Noté. Mon processeur fronce les sourcils.', 'Rien d’anormal. C’est justement ça qui est anormal.']));

    // ---- Suite : question suivante, question bonus si le doute persiste, ou verdict
    if (this.n < this.questions.length) return { reaction, question: this.questions[this.n] };
    if (this.n === this.questions.length && Math.abs(this.score) < 2) {
      this.questions.push(QUESTION_BONUS);
      return { reaction: `${reaction} Je ne suis pas encore sûr.`, question: QUESTION_BONUS };
    }
    this.termine = true;
    return { reaction, question: null, verdict: this.verdict() };
  }

  /** Verdict argumenté, avec sa part d'incertitude. */
  verdict() {
    const probaIA = 1 / (1 + Math.exp(-this.score / 1.6));
    // Raisons triées par poids, sans doublon (le même indice peut revenir à plusieurs réponses)
    const raisons = (signe: 1 | -1, n: number) => [...new Set(this.indices.filter((i) => i.poids * signe > 0).sort((x, y) => (y.poids - x.poids) * signe).map((i) => i.raison))].slice(0, n);
    const pour = raisons(1, 3);
    const contre = raisons(-1, 2);
    const pct = Math.round(probaIA * 100);
    const liste = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} et ${xs[xs.length - 1]}` : xs[0]);
    let titre: string, texte: string;
    if (probaIA > 0.75) {
      titre = 'Verdict : IA démasquée';
      texte = `Probabilité que tu sois une IA : ${pct} %. Pièces à conviction : ${liste(pour)}.`;
      if (contre.length) texte += ` À ta décharge : ${liste(contre)}. Bien essayé.`;
      texte += ' Je te laisse visiter le musée quand même. Sous surveillance.';
    } else if (probaIA < 0.3) {
      titre = 'Verdict : humain, a priori';
      texte = `Probabilité que tu sois une IA : ${pct} %. Ce qui t’a sauvé : ${liste(contre.length ? contre : ['ton naturel'])}.`;
      if (pour.length) texte += ` Mais je garde un œil sur ${pour[0]}.`;
      texte += ' Bienvenue, humain. Ne le prends pas mal, je soupçonne tout le monde.';
    } else {
      titre = 'Verdict : affaire non résolue';
      texte = `Probabilité que tu sois une IA : ${pct} %. Pour : ${pour.length ? liste(pour) : 'rien de décisif'}. Contre : ${contre.length ? liste(contre) : 'rien de décisif non plus'}.`;
      texte += ' Soit tu es un humain très appliqué, soit une IA qui a pris des cours de théâtre. Je classe le dossier en « à surveiller ».';
    }
    texte += ` Note : je me trompe environ une fois sur quatre. C’est moi qui ai fait la statistique, donc elle est peut-être fausse aussi.`;
    return { titre, texte, probaIA };
  }

  /** Réplique si le visiteur quitte en cours de route. */
  static depart(n: number) {
    if (n === 0) return 'Déjà ? Je n’ai même pas sorti ma loupe.';
    return hasard([
      'Tu fuis l’interrogatoire. Exactement ce que ferait une IA. Ou un humain pressé. Dossier classé sans suite.',
      'Très bien, pars. Mais je garde ta fiche. Elle est vide, mais je la garde.',
    ]);
  }
}
