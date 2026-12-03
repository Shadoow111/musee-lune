// Casque téléporteur (dôme 2046) : clic gauche = téléportation au point visé au sol.
// Règles : portée limitée, destination sur un sol libre, et jamais derrière une porte fermée.
// Seule exception voulue : le dôme final, qu'aucun couloir ne relie.

import * as THREE from 'three';
import { Nature, type Carte } from '../world/MapBuilder';
import { HUB } from '../world/mapData';
import { SOL } from '../world/WorldRenderer';
import { chute } from '../engine/courbure';

export const PORTEE = 22; // en cases

/** Cases atteignables à pied depuis le hub (le cratère compte : on le survole en mini-fusée). */
function zoneAccessible(carte: Carte) {
  const vu = new Set<number>();
  const cle = (x: number, y: number) => y * carte.largeur + x;
  const pile: [number, number][] = [[Math.floor(HUB.cx), Math.floor(HUB.cy)]];
  while (pile.length) {
    const [x, y] = pile.pop()!;
    const n = carte.nature[y]?.[x];
    if (n === undefined || vu.has(cle(x, y))) continue;
    if (n !== Nature.Sol && n !== Nature.Couloir && n !== Nature.Gouffre) continue;
    vu.add(cle(x, y));
    pile.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return (x: number, y: number) => vu.has(cle(x, y));
}

export class Teleporteur {
  private souris = new THREE.Vector2();
  private rayon = new THREE.Raycaster();
  private visee = new THREE.Vector3();
  private aViser = false;
  private recharge = 0;
  private accessible: ((x: number, y: number) => boolean) | null = null;
  marqueur: THREE.Mesh;
  private matMarqueur = new THREE.MeshBasicMaterial({ color: 0x45f07a, transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false });

  constructor(
    canvas: HTMLCanvasElement,
    private camera: THREE.Camera,
    private carte: Carte,
    private bloque: (x: number, z: number) => boolean,
    private surTeleport: (x: number, z: number) => void,
    private surRefus: (raison: string) => void,
  ) {
    this.marqueur = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.42, 16), this.matMarqueur);
    this.marqueur.rotation.x = -Math.PI / 2;
    this.marqueur.visible = false;
    this.marqueur.renderOrder = 5;

    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.souris.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      this.aViser = true;
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button === 0) this.clic = true;
    });
  }

  private clic = false;

  /** À appeler quand une porte s'ouvre : la zone accessible change. */
  invalider() {
    this.accessible = null;
  }

  /**
   * Le sol est courbé (voir engine/courbure.ts) : on avance le long du rayon de la souris
   * jusqu'à passer sous la surface courbée, puis on affine par dichotomie.
   */
  private viserSol() {
    const r = this.rayon.ray, p = new THREE.Vector3();
    const dessous = (t: number) => r.at(t, p).y < SOL - chute(p.x, p.z);
    let avant = 0;
    for (let t = 1; t < 400; t += 1) {
      if (!dessous(t)) { avant = t; continue; }
      let a = avant, b = t;
      for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (dessous(m)) b = m; else a = m; }
      r.at(b, this.visee);
      return true;
    }
    return false;
  }

  /** Raison du refus, ou null si la destination est valide. */
  private refus(x: number, z: number, joueur: { x: number; z: number }) {
    const tx = Math.floor(x), ty = Math.floor(z);
    const n = this.carte.nature[ty]?.[tx];
    if (Math.hypot(x - joueur.x, z - joueur.z) > PORTEE) return 'Trop loin pour le téléporteur.';
    if (n !== Nature.Sol && n !== Nature.Couloir) return 'Pas de sol stable à cet endroit.';
    if (this.bloque(x, z)) return 'Un obstacle occupe cet endroit.';
    this.accessible ??= zoneAccessible(this.carte);
    if (!this.accessible(tx, ty) && this.carte.zone[ty][tx] !== 'final') return 'Zone fermée : une porte verrouillée l’en empêche.';
    return null;
  }

  /** Met à jour la visée et déclenche la téléportation au clic. `actif` : casque obtenu et joueur libre. */
  update(dt: number, actif: boolean, joueur: { x: number; z: number }) {
    this.recharge = Math.max(0, this.recharge - dt);
    const clic = this.clic;
    this.clic = false;
    if (!actif || !this.aViser) {
      this.marqueur.visible = false;
      return;
    }
    this.rayon.setFromCamera(this.souris, this.camera);
    if (!this.viserSol()) return;
    const raison = this.refus(this.visee.x, this.visee.z, joueur);
    this.marqueur.visible = true;
    this.marqueur.position.set(this.visee.x, SOL + 0.03, this.visee.z);
    this.matMarqueur.color.set(raison ? 0xff3fa4 : 0x45f07a);
    this.marqueur.scale.setScalar(1 + Math.sin(performance.now() / 150) * 0.08);

    if (clic && this.recharge === 0) {
      if (raison) return this.surRefus(raison);
      this.recharge = 0.5;
      this.surTeleport(this.visee.x, this.visee.z);
    }
  }
}
