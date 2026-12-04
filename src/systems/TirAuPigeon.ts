// Défi « Bug dans la matrice » : le Konami code (↑ ↑ ↓ ↓ ← → ← → B A) donne une carabine pour 30 secondes.
// Les drones abattus réapparaissent… en pigeons, plus rapides. Tir au pigeon. À la fin du temps,
// l'arme disparaît et les pigeons redeviennent des drones, comme si de rien n'était.

import * as THREE from 'three';
import * as M from '../world/models';
import { chute, courberScene, sansCourbure } from '../engine/courbure';
import { tir, touche } from '../audio/sons';
import { ui } from '../ui/Interface';
import type { Player } from '../entities/Player';

// TEMPORAIRE (tests) : code raccourci. Code complet : ↑ ↑ ↓ ↓ ← → ← → B A
// const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'KeyB', 'KeyA'];
const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown'];
const DUREE = 30; // secondes d'arme
const REAPPARITION = 3; // secondes avant qu'un drone abattu revienne
const VITESSE_PIGEON = 2.6; // un pigeon tourne 2,6 fois plus vite qu'un drone

export interface DroneCible {
  objet: THREE.Object3D;
  pigeon: { groupe: THREE.Group; ailes: THREE.Group[] };
  x: number;
  z: number;
  r: number;
  h: number;
  v: number;
  a: number; // angle sur sa ronde
  phase: number;
  mort: number; // > 0 : abattu, temps restant avant de revenir
  estPigeon: boolean;
}

type Effet = (x: number, y: number, z: number, couleurs: number[], n: number, vy: number) => void;

export class TirAuPigeon {
  actif = false;
  private reste = 0;
  private touches = 0;
  private cadence = 0;
  private saisie: string[] = [];
  private arme = M.carabine();
  private hud = document.createElement('div');
  private trait: THREE.Line;
  private vieTrait = 0;
  private rayon = new THREE.Raycaster();
  private souris = new THREE.Vector2();

  constructor(
    scene: THREE.Scene,
    private camera: THREE.Camera,
    private canvas: HTMLCanvasElement,
    readonly drones: DroneCible[],
    private joueur: Player,
    private effet: Effet,
  ) {
    courberScene(this.arme);
    this.arme.scale.setScalar(0.9);
    this.arme.position.set(0.3, 0.6, 0.1);
    this.hud.className = 'tir-pigeon';
    this.hud.hidden = true;
    document.getElementById('interface')!.append(this.hud);
    this.trait = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), sansCourbure(new THREE.LineBasicMaterial({ color: 0xffe03a, transparent: true, toneMapped: false })));
    this.trait.visible = false;
    this.trait.frustumCulled = false;
    scene.add(this.trait);
    addEventListener('keydown', (e) => this.konami(e.code));
    canvas.addEventListener('pointerdown', (e) => this.actif && e.button === 0 && this.tirer(e));
  }

  /** Les drones avant le patch : chaque drone a son double pigeon, caché. */
  static ajouterPigeon(scene: THREE.Scene) {
    const p = M.pigeon();
    p.groupe.visible = false;
    courberScene(p.groupe);
    scene.add(p.groupe);
    return p;
  }

  private konami(code: string) {
    this.saisie.push(code);
    if (this.saisie.length > KONAMI.length) this.saisie.shift();
    if (this.saisie.join() === KONAMI.join()) {
      this.saisie = [];
      this.armer();
    }
  }

  armer() {
    if (this.actif) {
      this.reste = DUREE;
      return;
    }
    this.actif = true;
    this.reste = DUREE;
    this.touches = 0;
    this.joueur.modele.corps.add(this.arme);
    this.canvas.style.cursor = 'crosshair';
    this.hud.hidden = false;
    ui.afficherMessage('Erreur 0x1986 : carabine importée d’une autre réalité. Clic : tirer.');
  }

  private desarmer() {
    this.actif = false;
    this.arme.removeFromParent();
    this.canvas.style.cursor = '';
    this.hud.hidden = true;
    for (const d of this.drones) {
      if (d.estPigeon && !d.mort) this.effet(d.x, d.h, d.z, [0xffffff, 0x2fe6ff], 6, 0.6); // petit bug de rendu au retour
      d.estPigeon = false;
      d.mort = 0;
    }
    ui.afficherMessage(`Correctif appliqué : ${this.touches} « drone${this.touches > 1 ? 's' : ''} ». Il n'y a jamais eu de pigeons ici.`);
  }

  /** Position visible d'un drone (la courbure de la Lune le fait descendre à l'écran). */
  private positionVisible(d: DroneCible, cible: THREE.Vector3) {
    const o = d.estPigeon ? d.pigeon.groupe : d.objet;
    cible.copy(o.position);
    cible.y -= chute(cible.x, cible.z);
    return cible;
  }

  private tirer(e: PointerEvent) {
    if (this.cadence > 0) return;
    this.cadence = 0.28;
    tir();
    const r = this.canvas.getBoundingClientRect();
    this.souris.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.rayon.setFromCamera(this.souris, this.camera);
    const ray = this.rayon.ray;
    // Cible la plus proche du rayon (tolérance généreuse : on vise à la souris, en 3/4)
    let meilleur: DroneCible | null = null, distMin = Infinity;
    const p = new THREE.Vector3();
    for (const d of this.drones) {
      if (d.mort) continue;
      this.positionVisible(d, p);
      const ecart = ray.distanceToPoint(p);
      const loin = ray.origin.distanceTo(p);
      if (ecart < 0.9 && loin < distMin) {
        meilleur = d;
        distMin = loin;
      }
    }
    // Traînée du coup de feu, de la bouche du canon jusqu'à l'impact
    const depart = new THREE.Vector3(0, 0.1, 0.65);
    this.arme.localToWorld(depart);
    depart.y -= chute(depart.x, depart.z);
    const arrivee = meilleur ? this.positionVisible(meilleur, new THREE.Vector3()) : ray.at(40, new THREE.Vector3());
    (this.trait.geometry as THREE.BufferGeometry).setFromPoints([depart, arrivee]);
    this.trait.visible = true;
    this.vieTrait = 0.08;
    if (!meilleur) return;
    // Touché !
    const d = meilleur;
    touche(d.estPigeon);
    const o = d.estPigeon ? d.pigeon.groupe : d.objet;
    this.effet(o.position.x, o.position.y, o.position.z, d.estPigeon ? [0xffffff, 0xb9c0cb, 0x8e96a3] : [0xffe03a, 0xff8a2a, 0x59626c], 14, 0.5);
    d.mort = REAPPARITION;
    this.touches++;
  }

  /** Rondes des drones (ou des pigeons), réapparitions, ailes, chrono. */
  update(dt: number, t: number) {
    this.cadence = Math.max(0, this.cadence - dt);
    if (this.vieTrait > 0 && (this.vieTrait -= dt) <= 0) this.trait.visible = false;
    if (this.actif) {
      this.reste -= dt;
      this.hud.textContent = `🎯 TIR AU PIGEON · ${Math.ceil(Math.max(0, this.reste))} s · ${this.touches} touché${this.touches > 1 ? 's' : ''}`;
      if (this.reste <= 0) this.desarmer();
    }
    for (const d of this.drones) {
      if (d.mort > 0 && (d.mort -= dt) <= 0) {
        d.mort = 0;
        d.estPigeon = this.actif; // pendant le tir, le drone revient… en pigeon
        d.a += Math.PI; // il réapparaît de l'autre côté de sa ronde
      }
      const vitesse = d.estPigeon ? VITESSE_PIGEON : 1;
      d.a += dt * d.v * vitesse;
      d.objet.visible = !d.mort && !d.estPigeon;
      d.pigeon.groupe.visible = !d.mort && d.estPigeon;
      const o = d.estPigeon ? d.pigeon.groupe : d.objet;
      o.position.set(d.x + Math.cos(d.a) * d.r, d.h + Math.sin(t * (d.estPigeon ? 6 : 2) + d.phase) * (d.estPigeon ? 0.25 : 0.12), d.z + Math.sin(d.a) * d.r);
      if (d.estPigeon) {
        // Regarde dans le sens de la marche ; battements d'ailes rapides
        const s = Math.sign(d.v);
        o.rotation.y = Math.atan2(-Math.sin(d.a) * s, Math.cos(d.a) * s);
        const b = Math.sin(t * 22 + d.phase) * 0.9;
        d.pigeon.ailes[0].rotation.z = b;
        d.pigeon.ailes[1].rotation.z = -b;
      } else o.rotation.y = -d.a;
    }
  }
}
