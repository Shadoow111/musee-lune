// CHÈVRE-TRACK : le collier connecté des chèvres spatiales (jumeau numérique).
// Les mesures sont simulées, mais suivent des lois crédibles et réagissent à ce que fait la chèvre dans le jeu :
//  - fréquence cardiaque : 70 à 90 bpm au repos (valeur réelle pour une chèvre), monte vite à l'effort
//    et redescend lentement (constantes de temps différentes), plus la respiration et le bruit du capteur ;
//  - oxygène du casque : consommation proportionnelle au rythme cardiaque, recharge par drone ;
//  - température corporelle : 38,5 à 39,7 °C normalement, dérive lente et hausse à l'effort.

export const SEUILS = { fcMax: 160, o2Min: 20, tempMax: 40.5 };
export type Activite = 0 | 1 | 2; // repos (broute), marche, bond
const ECHANTILLONS = 120; // 60 s d'historique, un point toutes les 0,5 s

/** Bruit gaussien (Box-Muller) : un capteur réel ne saute pas au hasard, il frémit autour de la vraie valeur. */
function gauss() {
  const u = 1 - Math.random(), v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export interface Mesure { fc: number; o2: number; temp: number }

export class Collier {
  fc: number; // valeur « vraie »
  o2: number;
  temp: number;
  private derive = 0; // dérive lente de la température
  private t = Math.random() * 100;
  private prochainPoint = 0;
  historique: Mesure[] = [];
  alerte: string | null = null; // raison de l'alerte en cours
  recharge = false; // un drone recharge l'oxygène
  calmer = false; // un drone apaise la chèvre (rythme, température)
  private forcageFc = 0; // pic simulé (bouton « Simuler un dépassement »)

  /** `chat` : profil caché (défi « Bug dans la matrice ») : des constantes de chat, et un O₂ qui ne baisse jamais. */
  constructor(public readonly id: string, astronaute: boolean, private chat = false) {
    this.fc = chat ? 145 : 76 + Math.random() * 8 + (astronaute ? 6 : 0);
    this.o2 = chat ? 100 : 45 + Math.random() * 50;
    this.temp = 38.8 + Math.random() * 0.5;
  }

  /** Mesure affichée : la vraie valeur, la respiration et le bruit du capteur. */
  get lecture(): Mesure {
    return {
      fc: Math.round(this.fc + Math.sin(this.t * 1.6) * 1.5 + gauss() * 0.8),
      o2: Math.min(100, Math.max(0, Math.round((this.o2 + gauss() * 0.15) * 10) / 10)),
      temp: Math.round((this.temp + gauss() * 0.03) * 100) / 100,
    };
  }

  update(dt: number, activite: Activite) {
    this.t += dt;
    // Rythme cardiaque : cible selon l'activité, montée rapide (1,5 s), descente lente (7 s)
    let cible = (this.chat ? [142, 150, 150] : [78, 98, 150])[activite] + this.forcageFc;
    if (this.calmer) {
      cible = 72;
      this.forcageFc = 0; // le drone a apaisé la chèvre : le pic simulé est terminé
    }
    const tau = cible > this.fc ? 1.5 : this.calmer ? 3 : 7;
    this.fc += (cible - this.fc) * (1 - Math.exp(-dt / tau)) + gauss() * 0.4 * Math.sqrt(dt);
    this.forcageFc = Math.max(0, this.forcageFc - dt * 6);

    // Oxygène : consommation proportionnelle au rythme cardiaque (environ 0,1 %/s au repos)
    if (this.chat) this.o2 = Math.min(100, this.o2 + 30 * dt); // sans casque, et pourtant toujours 100 %
    else if (this.recharge) this.o2 = Math.min(100, this.o2 + 22 * dt);
    else this.o2 = Math.max(0, this.o2 - (this.fc / 80) * 0.1 * dt);

    // Température : dérive lente (marche aléatoire bornée) + effet de l'effort, constante de temps 25 s
    this.derive = Math.max(-0.25, Math.min(0.25, this.derive + gauss() * 0.01 * Math.sqrt(dt)));
    const cibleTemp = this.chat ? 38.6 + this.derive * 0.3 : (this.calmer ? 38.7 : 38.9 + (this.fc - 78) * 0.012) + this.derive;
    this.temp += (cibleTemp - this.temp) * (1 - Math.exp(-dt / (this.calmer ? 6 : 25)));

    // Historique pour la courbe
    if ((this.prochainPoint -= dt) <= 0) {
      this.prochainPoint = 0.5;
      this.historique.push(this.lecture);
      if (this.historique.length > ECHANTILLONS) this.historique.shift();
    }

    // Seuils
    const raison = this.o2 < SEUILS.o2Min ? `oxygène à ${Math.round(this.o2)} %`
      : this.fc > SEUILS.fcMax ? `rythme cardiaque à ${Math.round(this.fc)} bpm`
      : this.temp > SEUILS.tempMax ? `température à ${this.temp.toFixed(1)} °C` : null;
    if (raison && !this.alerte) this.alerte = raison;
    // Fin d'alerte : tout est revenu dans la zone normale, avec une marge
    if (this.alerte && this.o2 > 90 && this.fc < 110 && this.temp < 40) {
      this.alerte = null;
      this.recharge = this.calmer = false;
    }
  }

  /** Bouton « Simuler un dépassement » : la réserve d'oxygène chute et le cœur s'emballe. */
  simulerDepassement() {
    this.o2 = Math.min(this.o2, 14);
    this.forcageFc = 90;
    this.fc = Math.max(this.fc, 150);
  }
}
