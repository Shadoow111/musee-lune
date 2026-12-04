// Chèvres et biquettes : elles broutent, se promènent et sautillent.
// Sur la Lune, les chèvres spatiales font de très grands bonds (gravité lunaire).

import * as THREE from 'three';
import { chevre, collier, bulleTexte, type ModeleChevre } from '../world/models';
import { Collier, type Activite } from '../iot/Collier';
import { SOL } from '../world/WorldRenderer';

export class Chevre {
  modele: ModeleChevre;
  x: number;
  z: number;
  private cible = { x: 0, z: 0 };
  private pause = Math.random() * 3;
  private angle = Math.random() * 6;
  private saut = 0; // phase du bond en cours (0 = au sol)
  private t = Math.random() * 10;
  // CHÈVRE-TRACK : capteurs simulés, collier visible et bulle d'alerte
  capteurs: Collier;
  private led: THREE.MeshBasicMaterial;
  private bulle: THREE.Sprite;

  constructor(public nom: string, private origine: { x: number; z: number }, private rayon: number, public petite: boolean, public spatiale: boolean, graine: number, public astronaute = false) {
    this.modele = chevre(petite, spatiale, graine, astronaute);
    this.capteurs = new Collier(nom, astronaute);
    const c = collier();
    c.groupe.position.set(0, 0.72, 0.42);
    this.modele.corps.add(c.groupe);
    this.led = c.ledMat;
    this.bulle = bulleTexte('BÊÊÊ !');
    this.bulle.position.set(0, 2.4, 0);
    this.bulle.visible = false;
    this.modele.racine.add(this.bulle);
    this.x = origine.x + (Math.random() - 0.5) * rayon;
    this.z = origine.z + (Math.random() - 0.5) * rayon;
    this.nouvelleCible();
  }

  get objet() {
    return this.modele.racine;
  }

  private nouvelleCible() {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * this.rayon;
    this.cible = { x: this.origine.x + Math.cos(a) * r, z: this.origine.z + Math.sin(a) * r };
  }

  update(dt: number, bloque: (x: number, z: number) => boolean) {
    this.t += dt;
    const hauteurSaut = this.astronaute ? 2.2 : this.spatiale ? 1.6 : 0.35;
    const vitesse = (this.petite ? 1.5 : 1.1) * (this.spatiale ? 1.3 : 1);
    let bouge = false;
    if (this.capteurs.alerte) this.pause = Math.max(this.pause, 0.5); // en détresse, elle ne bouge plus
    if (this.pause > 0) {
      this.pause -= dt;
      // Elle broute (ou fait semblant, à travers son casque)
      this.modele.tete.rotation.x = 0.5 + Math.sin(this.t * 6) * 0.15;
    } else {
      this.modele.tete.rotation.x = 0;
      const dx = this.cible.x - this.x, dz = this.cible.z - this.z, d = Math.hypot(dx, dz);
      if (d < 0.25) {
        this.pause = 1 + Math.random() * 4;
        this.nouvelleCible();
      } else {
        const nx = this.x + (dx / d) * vitesse * dt, nz = this.z + (dz / d) * vitesse * dt;
        if (bloque(nx, nz)) this.nouvelleCible();
        else {
          this.x = nx;
          this.z = nz;
          bouge = true;
          let da = Math.atan2(dx, dz) - this.angle;
          da = Math.atan2(Math.sin(da), Math.cos(da));
          this.angle += da * Math.min(1, dt * 6);
        }
      }
    }
    // Bonds : de temps en temps (et souvent, pour les biquettes)
    if (this.saut > 0) this.saut += dt / (this.spatiale ? 1.1 : 0.45);
    else if (Math.random() < dt * (this.petite ? 0.6 : 0.25)) this.saut = 0.001;
    if (this.saut >= 1) this.saut = 0;
    const y = this.saut > 0 ? Math.sin(this.saut * Math.PI) * hauteurSaut : 0;

    // Capteurs : l'activité réelle de la chèvre pilote la simulation
    const activite: Activite = this.saut > 0 ? 2 : bouge ? 1 : 0;
    this.capteurs.update(dt, activite);
    const alerte = !!this.capteurs.alerte;
    this.led.color.set(alerte ? (Math.floor(this.t * 6) % 2 ? 0xff3030 : 0x330000) : Math.floor(this.t * 0.5) % 4 === 0 ? 0x45f07a : 0x0f3a1c);
    this.bulle.visible = alerte;
    if (alerte) this.bulle.position.y = 2.4 + Math.sin(this.t * 5) * 0.1;

    const s = bouge ? Math.sin(this.t * 12) : 0;
    this.modele.pattes.forEach((p, i) => (p.rotation.x = (this.saut > 0 ? -0.6 : s * 0.5) * (i % 2 ? 1 : -1)));
    this.objet.position.set(this.x, (this.astronaute ? 0 : SOL) + y, this.z); // dehors, le régolithe est à y = 0
    this.objet.rotation.set(this.saut > 0 && this.spatiale ? Math.sin(this.saut * Math.PI) * -0.4 : 0, this.angle, 0);
  }
}
