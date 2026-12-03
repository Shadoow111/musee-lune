// Petites animations pilotées par la boucle de jeu (pas de dépendance externe).

type Anim = { t: number; duree: number; maj: (k: number) => void; fin: () => void };
const actives: Anim[] = [];

export const lisse = (k: number) => k * k * (3 - 2 * k);

/** Anime de 0 à 1 pendant `duree` secondes ; la promesse se résout à la fin. */
export function animer(duree: number, maj: (k: number) => void) {
  return new Promise<void>((fin) => actives.push({ t: 0, duree, maj, fin }));
}

export const attendre = (duree: number) => animer(duree, () => {});

/** Fait avancer toutes les animations (appelé à chaque image). */
export function majAnimations(dt: number) {
  for (let i = actives.length - 1; i >= 0; i--) {
    const a = actives[i];
    a.t += dt;
    const k = Math.min(1, a.t / a.duree);
    a.maj(k);
    if (k >= 1) {
      actives.splice(i, 1);
      a.fin();
    }
  }
}
