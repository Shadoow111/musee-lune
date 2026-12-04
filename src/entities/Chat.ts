// Défi « Bug dans la matrice » : un chat beaucoup trop réaliste pour ce monde en voxels.
// Il vit dehors, sur le régolithe, sans casque, dans le vide spatial. Et quand on clique dessus… il bêle.
//
// Rendu « réaliste » sans aucune image externe : volumes lisses, fourrure tigrée procédurale,
// poils en couches (technique des « coquilles » : la même forme répétée en couches légèrement plus grandes,
// percées de trous, donne l'illusion de poils), yeux brillants à pupille fendue, moustaches.
// Mouvements : marche au pas diagonal (comme un vrai chat), respiration, queue en onde, oreilles qui frémissent,
// clignements lents, toilette, sieste, et la tête qui suit le joueur.

import * as THREE from 'three';
import { Collier } from '../iot/Collier';

const COUCHES = 7; // couches de poils
const matCouches = new Map<string, THREE.MeshStandardMaterial>(); // partagés : un matériau par texture et par couche

/** Texture de fourrure tigrée brun-gris : rayures ondulées + milliers de petits poils. */
function textureFourrure(clair = false) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = clair ? '#d8cbb8' : '#93806a';
  x.fillRect(0, 0, 512, 512);
  if (!clair) {
    // Rayures du tigré : bandes sombres ondulées, plus larges sur le dos
    // Rayures discrètes et irrégulières (tête, pattes, queue) : pas de cernes réguliers
    for (let i = 0; i < 14; i++) {
      const y0 = i * 37 + Math.random() * 12, u0 = Math.random() * 512, l = 120 + Math.random() * 220;
      x.beginPath();
      x.moveTo(u0, y0);
      for (let u = u0; u <= u0 + l; u += 12) x.lineTo(u, y0 + Math.sin(u / 30 + i) * 6);
      x.lineWidth = 2 + Math.random() * 4;
      x.strokeStyle = `rgba(52, 40, 30, ${0.25 + Math.random() * 0.25})`;
      x.stroke();
    }
  }
  // Poils : courts traits clairs et sombres orientés
  for (let i = 0; i < 26000; i++) {
    const px = Math.random() * 512, py = Math.random() * 512, l = 3 + Math.random() * 5;
    const v = Math.random();
    x.strokeStyle = v < 0.5 ? `rgba(40, 30, 22, ${0.25 * Math.random()})` : `rgba(240, 225, 205, ${0.22 * Math.random()})`;
    x.lineWidth = 0.8;
    x.beginPath();
    x.moveTo(px, py);
    x.lineTo(px + l * 0.25, py + l);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/**
 * Pelage du torse, tigré « maquereau ». Le torse a ses pôles sur l'axe tête-queue : la largeur de la texture
 * fait le tour du corps (colonne à 75 %, ventre à 25 %), la hauteur va de la queue à la tête.
 * Raie dorsale sombre, rayures fines qui descendent sur les flancs et s'effacent vers le ventre clair.
 */
function texturePelageTorse() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d')!;
  const dos = [122, 104, 84], ventre = [222, 210, 192];
  const versVentre = (u: number) => (1 - Math.cos((u - 0.75) * Math.PI * 2)) / 2; // 0 sur le dos, 1 sous le ventre
  for (let px = 0; px < 512; px++) {
    const k = versVentre(px / 512) ** 1.6;
    x.fillStyle = `rgb(${dos.map((d, i) => Math.round(d + (ventre[i] - d) * k)).join(',')})`;
    x.fillRect(px, 0, 1, 512);
  }
  // Rayures : bandes ondulées qui font le tour du corps, plus marquées sur le dos
  for (let i = 0; i < 30; i++) {
    const y0 = 20 + i * 16 + Math.random() * 6, ep = 3 + Math.random() * 4;
    for (let px = 0; px < 512; px += 2) {
      const k = versVentre(px / 512);
      if (k > 0.75) continue;
      x.fillStyle = `rgba(45, 34, 25, ${(0.8 - k) * 0.9})`;
      const y = y0 + Math.sin(px / 23 + i * 1.7) * 5 + Math.sin(px / 7) * 1.2;
      x.fillRect(px, y, 2, ep * (1 - k));
    }
  }
  // Raie dorsale
  const g = x.createLinearGradient(354, 0, 414, 0);
  g.addColorStop(0, 'rgba(40,30,22,0)');
  g.addColorStop(0.5, 'rgba(40,30,22,0.85)');
  g.addColorStop(1, 'rgba(40,30,22,0)');
  x.fillStyle = g;
  x.fillRect(354, 0, 60, 512);
  for (let i = 0; i < 30000; i++) {
    const px = Math.random() * 512, py = Math.random() * 512, l = 3 + Math.random() * 5;
    x.strokeStyle = Math.random() < 0.5 ? `rgba(35, 26, 18, ${0.25 * Math.random()})` : `rgba(245, 232, 212, ${0.2 * Math.random()})`;
    x.lineWidth = 0.8;
    x.beginPath();
    x.moveTo(px, py);
    x.lineTo(px + l, py + l * 0.2);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * Torse d'un seul tenant : une sphère étirée sur l'axe tête-queue, avec le profil d'un chat
 * (épaules et hanches pleines, taille plus fine, ventre un peu tombant, cou qui remonte vers la tête).
 */
function geometrieTorse() {
  const g = new THREE.SphereGeometry(1, 56, 36);
  g.rotateX(Math.PI / 2);
  const p = g.attributes.position;
  const bosse = (s: number, c: number, l: number) => Math.exp(-(((s - c) / l) ** 2));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), s = p.getZ(i); // s : -1 à la queue, +1 à la tête
    const r = 0.118 * (1 + 0.1 * bosse(s, 0.45, 0.3) + 0.14 * bosse(s, -0.5, 0.3) - 0.04 * bosse(s, 0, 0.25));
    const ventre = y < 0 ? 1.1 + 0.06 * bosse(s, -0.1, 0.4) : 1;
    p.setXYZ(i, x * r, y * r * ventre * 1.08 + 0.05 * Math.max(0, s) ** 2.5, s * 0.31);
  }
  g.computeVertexNormals();
  return g;
}

/** Masque des poils : points blancs serrés (là où il y a un poil) sur fond noir (trou). */
function masquePoils() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = '#000';
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const v = Math.floor(80 + Math.random() * 175);
    x.fillStyle = `rgb(${v},${v},${v})`;
    x.fillRect(Math.random() * 256, Math.random() * 256, 1.3, 1.3);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 4);
  return t;
}

/** Iris vert-ambre avec pupille fendue verticale. */
function textureOeil() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, '#d9c24a');
  g.addColorStop(0.55, '#8fae3a');
  g.addColorStop(1, '#3d5a1c');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 90; i++) {
    const a = Math.random() * Math.PI * 2;
    x.strokeStyle = `rgba(60, 80, 20, ${Math.random() * 0.5})`;
    x.beginPath();
    x.moveTo(64 + Math.cos(a) * 14, 64 + Math.sin(a) * 14);
    x.lineTo(64 + Math.cos(a) * 62, 64 + Math.sin(a) * 62);
    x.stroke();
  }
  x.fillStyle = '#050505';
  x.beginPath();
  x.ellipse(64, 64, 9, 46, 0, 0, Math.PI * 2);
  x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

type Etat = 'marche' | 'arret' | 'toilette' | 'sieste';

export class Chat {
  objet = new THREE.Group();
  x: number;
  z: number;
  readonly astronaute = true; // pour CHÈVRE-TRACK… qui le prend pour une chèvre
  capteurs = new Collier('Minou', false, true);
  private corps = new THREE.Group();
  private tete = new THREE.Group();
  private pattes: { haut: THREE.Group; bas: THREE.Group; phase: number; avant: boolean }[] = [];
  private queue: THREE.Group[] = [];
  private oreilles: THREE.Object3D[] = [];
  private paupieres: THREE.Object3D[] = [];
  private torse!: THREE.Group;
  private etat: Etat = 'arret';
  private duree = 3;
  private cible = new THREE.Vector2();
  private angle = 0;
  private t = 0;
  private pas = 0;
  private surpris = 0; // après un clic : il se fige et regarde la caméra
  private prochainClignement = 2;
  private frisson = [0, 0];
  private regardCible = new THREE.Vector3();

  constructor(private origine: { x: number; z: number }, private bloque: (x: number, z: number) => boolean) {
    this.x = origine.x;
    this.z = origine.z;
    this.construire();
    this.objet.position.set(this.x, 0, this.z);
  }

  /** Une forme avec ses couches de poils. */
  private fourrure(geo: THREE.BufferGeometry, mat: THREE.MeshStandardMaterial, masque: THREE.Texture, longueur = 0.012) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(geo, mat);
    base.castShadow = true;
    g.add(base);
    for (let i = 1; i <= COUCHES; i++) {
      const k = i / COUCHES;
      const cle = `${mat.uuid}-${i}`;
      let m = matCouches.get(cle);
      if (!m) {
        m = new THREE.MeshStandardMaterial({
          map: mat.map, color: mat.color.clone().multiplyScalar(0.75 + 0.35 * k),
          alphaMap: masque, alphaTest: 0.25 + k * 0.6, roughness: 1, side: THREE.DoubleSide,
        });
        matCouches.set(cle, m);
      }
      const couche = new THREE.Mesh(geo, m);
      couche.userData.couche = 1 + (longueur / 0.1) * k; // agrandi juste un peu (rayon de base ≈ 0,1)
      couche.scale.setScalar(couche.userData.couche);
      g.add(couche);
    }
    return g;
  }

  private construire() {
    const fourrure = textureFourrure(), ventre = textureFourrure(true), masque = masquePoils();
    const mat = new THREE.MeshStandardMaterial({ map: fourrure, roughness: 0.95 });
    const matClair = new THREE.MeshStandardMaterial({ map: ventre, roughness: 0.95 });
    const sphere = new THREE.SphereGeometry(0.1, 32, 20);

    this.objet.add(this.corps);
    this.corps.scale.setScalar(1.5); // un gros matou, pour qu'on le remarque depuis le hub
    // Torse : poitrine, ventre, hanches
    this.torse = new THREE.Group();
    this.torse.position.set(0, 0.285, 0);
    this.corps.add(this.torse);
    const forme = (geo: THREE.BufferGeometry, m: THREE.MeshStandardMaterial, sx: number, sy: number, sz: number, px: number, py: number, pz: number, parent: THREE.Object3D) => {
      const f = this.fourrure(geo, m, masque);
      f.scale.set(sx, sy, sz);
      f.position.set(px, py, pz);
      parent.add(f);
      return f;
    };
    const matTorse = new THREE.MeshStandardMaterial({ map: texturePelageTorse(), roughness: 0.95 });
    this.torse.add(this.fourrure(geometrieTorse(), matTorse, masque, 0.011));

    // Tête
    this.tete.position.set(0, 0.12, 0.33);
    this.torse.add(this.tete);
    forme(sphere, mat, 1.05, 0.9, 0.95, 0, 0, 0, this.tete);
    forme(sphere, matClair, 0.55, 0.42, 0.5, 0, -0.035, 0.07, this.tete); // museau
    const nez = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), new THREE.MeshStandardMaterial({ color: 0xc98a86, roughness: 0.4 }));
    nez.position.set(0, -0.012, 0.118);
    nez.scale.set(1.3, 0.8, 0.8);
    this.tete.add(nez);
    // Oreilles : cône extérieur fourré, intérieur rose
    for (const s of [-1, 1]) {
      const o = new THREE.Group();
      o.position.set(s * 0.055, 0.065, -0.005);
      o.rotation.set(-0.15, 0, s * -0.32);
      o.scale.z = 0.45;
      const ext = this.fourrure(new THREE.ConeGeometry(0.04, 0.08, 16, 1, true), mat, masque, 0.004);
      ext.position.y = 0.035;
      const int = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.065, 16, 1, true, -Math.PI / 2, Math.PI), new THREE.MeshStandardMaterial({ color: 0xd9a39a, roughness: 0.8, side: THREE.DoubleSide }));
      int.position.set(0, 0.03, 0.006);
      o.add(ext, int);
      this.tete.add(o);
      this.oreilles.push(o);
    }
    // Yeux : globe brillant (vernis), paupière qui cligne
    const oeil = new THREE.MeshPhysicalMaterial({ map: textureOeil(), roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 });
    for (const s of [-1, 1]) {
      const g = new THREE.Mesh(new THREE.SphereGeometry(0.02, 24, 16), oeil);
      g.position.set(s * 0.04, 0.018, 0.078);
      g.rotation.y = s * 0.25;
      g.scale.set(1, 0.85, 0.6);
      this.tete.add(g);
      const p = this.fourrure(new THREE.SphereGeometry(0.023, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat, masque, 0.002);
      p.position.copy(g.position);
      p.rotation.x = 0.4;
      p.scale.y = 0.1;
      this.tete.add(p);
      this.paupieres.push(p);
    }
    // Moustaches
    const pts: number[] = [];
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++) {
        pts.push(s * 0.03, -0.03 + i * 0.006, 0.105);
        pts.push(s * (0.15 + Math.random() * 0.03), -0.04 + i * 0.014 + Math.random() * 0.01, 0.07 + Math.random() * 0.02);
      }
    const moustaches = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), new THREE.LineBasicMaterial({ color: 0xf4f0e8, transparent: true, opacity: 0.85 }));
    this.tete.add(moustaches);

    // Pattes : cuisse/épaule (haut) et jambe (bas) articulées, coussinet au bout
    const capsule = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 6, 16);
    const defs: [number, number, boolean, number][] = [
      [-0.062, 0.17, true, 0.25], [0.062, 0.17, true, 0.75], // avant gauche, avant droite
      [-0.07, -0.17, false, 0], [0.07, -0.17, false, 0.5], // arrière gauche, arrière droite
    ];
    for (const [px, pz, avant, phase] of defs) {
      const haut = new THREE.Group();
      haut.position.set(px, -0.03, pz);
      this.torse.add(haut);
      const cuisse = this.fourrure(capsule(0.03, 0.08), mat, masque, 0.006);
      cuisse.position.y = -0.06;
      cuisse.scale.set(avant ? 1 : 1.3, 1, avant ? 1.1 : 1.7); // cuisses arrière bien musclées
      haut.add(cuisse);
      const bas = new THREE.Group();
      bas.position.y = -0.12;
      haut.add(bas);
      const jambe = this.fourrure(capsule(0.019, 0.09), mat, masque, 0.005);
      jambe.position.y = -0.055;
      bas.add(jambe);
      const patte = forme(sphere, mat, 0.25, 0.14, 0.33, 0, -0.125, 0.012, bas);
      patte.userData.pied = true;
      this.pattes.push({ haut, bas, phase, avant });
    }

    // Queue : chaîne de segments, chacun enfant du précédent
    let parent: THREE.Object3D = this.torse;
    for (let i = 0; i < 11; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, i ? 0.034 : 0.03, i ? 0 : -0.29);
      if (!i) seg.rotation.x = -2.3;
      const f = this.fourrure(capsule(0.021 - i * 0.0009, 0.02), mat, masque, 0.007);
      f.position.y = 0.017;
      seg.add(f);
      parent.add(seg);
      this.queue.push(seg);
      parent = seg;
    }
  }

  /** Rayon et centre pour le clic (en coordonnées du monde, avant courbure). */
  get centre() {
    return new THREE.Vector3(this.x, 0.4, this.z);
  }

  /** Clic de la souris : le chat se fige et fixe la caméra. */
  surprendre() {
    this.surpris = 1.6;
    this.etat = 'arret';
    this.duree = 2.5;
  }

  update(dt: number, joueur: { x: number; z: number }, camera: THREE.Camera) {
    this.t += dt;
    const t = this.t;
    this.surpris = Math.max(0, this.surpris - dt);

    // Comportement : alterne marcher, s'arrêter, faire sa toilette, faire la sieste
    if ((this.duree -= dt) <= 0 && !this.surpris) {
      const r = Math.random();
      this.etat = r < 0.45 ? 'marche' : r < 0.7 ? 'arret' : r < 0.87 ? 'toilette' : 'sieste';
      this.duree = this.etat === 'sieste' ? 9 + Math.random() * 6 : 3 + Math.random() * 4;
      if (this.etat === 'marche') {
        const a = Math.random() * Math.PI * 2, d = 0.5 + Math.random() * 2.5;
        this.cible.set(this.origine.x + Math.cos(a) * d, this.origine.z + Math.sin(a) * d);
      }
    }

    // Déplacement : pas lent et souple, demi-tour progressif
    let vitesse = 0;
    if (this.etat === 'marche') {
      const dx = this.cible.x - this.x, dz = this.cible.y - this.z, d = Math.hypot(dx, dz);
      if (d < 0.08) this.etat = 'arret';
      else {
        const voulu = Math.atan2(dx, dz);
        let da = voulu - this.angle;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        this.angle += da * Math.min(1, dt * 3);
        if (Math.abs(da) < 1.2) {
          vitesse = 0.32;
          const nx = this.x + Math.sin(this.angle) * vitesse * dt, nz = this.z + Math.cos(this.angle) * vitesse * dt;
          if (this.bloque(nx, nz)) this.etat = 'arret';
          else {
            this.x = nx;
            this.z = nz;
          }
        }
      }
    }
    this.objet.position.set(this.x, 0, this.z);
    this.objet.rotation.y = this.angle;

    // Pattes : pas diagonal (arrière gauche, avant gauche, arrière droite, avant droite)
    if (vitesse > 0) this.pas += dt * vitesse * 7.5;
    const sieste = this.etat === 'sieste';
    const toilette = this.etat === 'toilette';
    const descente = sieste ? 0.15 : toilette ? 0.05 : 0;
    this.torse.position.y += ((0.285 - descente) - this.torse.position.y) * Math.min(1, dt * 3);
    this.pattes.forEach((p, i) => {
      const ph = (this.pas + p.phase) * Math.PI * 2;
      let haut = vitesse ? Math.sin(ph) * 0.45 : 0;
      let bas = vitesse ? Math.max(0, -Math.cos(ph)) * (p.avant ? -0.6 : 0.7) : 0;
      if (sieste) {
        haut = p.avant ? -1.35 : 1.25; // pattes repliées sous le corps (« en pain »)
        bas = p.avant ? 2.4 : -2.4;
      } else if (toilette && i === 1) {
        // Toilette : la patte avant droite remonte vers la bouche, avec de petits coups de langue
        haut = -1.6 + Math.sin(t * 9) * 0.08;
        bas = 1.9;
      } else if (toilette && !p.avant) {
        haut = 0.5;
        bas = -0.9;
      }
      p.haut.rotation.x += (haut - p.haut.rotation.x) * Math.min(1, dt * 8);
      p.bas.rotation.x += (bas - p.bas.rotation.x) * Math.min(1, dt * 8);
    });
    // Respiration (plus lente en sieste) et léger balancement de la marche
    const souffle = Math.sin(t * (sieste ? 1.6 : 2.6));
    this.torse.scale.set(1 + souffle * 0.015, 1 + souffle * 0.02, 1);
    this.torse.rotation.z = vitesse ? Math.sin(this.pas * Math.PI * 2) * 0.03 : 0;

    // Tête : suit le joueur s'il est proche, fixe la caméra si surpris, se baisse pour la toilette
    const tete = this.tete;
    let lacet = 0, tangage = 0;
    const versJoueur = Math.atan2(joueur.x - this.x, joueur.z - this.z) - this.angle;
    if (this.surpris) {
      this.objet.updateMatrixWorld();
      this.regardCible.copy(camera.position);
      const local = tete.parent!.worldToLocal(this.regardCible.clone());
      lacet = Math.atan2(local.x, local.z);
      tangage = -Math.atan2(local.y - tete.position.y, Math.hypot(local.x, local.z));
    } else if (toilette) {
      lacet = 0.35;
      tangage = 0.6 + Math.sin(t * 9) * 0.06;
    } else if (sieste) {
      tangage = 0.35;
    } else if (Math.hypot(joueur.x - this.x, joueur.z - this.z) < 9) {
      lacet = Math.atan2(Math.sin(versJoueur), Math.cos(versJoueur));
    } else {
      lacet = Math.sin(t * 0.4) * 0.5;
    }
    lacet = Math.max(-1.1, Math.min(1.1, lacet));
    tangage = Math.max(-0.7, Math.min(0.8, tangage));
    tete.rotation.y += (lacet - tete.rotation.y) * Math.min(1, dt * 4);
    tete.rotation.x += (tangage - tete.rotation.x) * Math.min(1, dt * 4);
    tete.position.y = 0.12 + (vitesse ? Math.sin(this.pas * Math.PI * 4) * 0.006 : 0);

    // Oreilles : frémissements aléatoires, couchées en arrière quand il est surpris
    this.oreilles.forEach((o, i) => {
      if (Math.random() < dt * 0.25) this.frisson[i] = 0.25;
      this.frisson[i] = Math.max(0, this.frisson[i] - dt);
      const s = i ? 1 : -1;
      const vise = this.surpris ? 0.9 : Math.sin(this.frisson[i] * 40) * this.frisson[i] * 1.5;
      o.rotation.z = s * -0.32 + s * vise * 0.4;
      o.rotation.x = -0.15 - (this.surpris ? 0.5 : 0);
    });

    // Clignement lent (le « je t'aime » des chats), yeux mi-clos en sieste
    if ((this.prochainClignement -= dt) <= 0) this.prochainClignement = 2.5 + Math.random() * 4;
    const ferme = sieste ? 1 : this.prochainClignement < 0.22 ? Math.sin((this.prochainClignement / 0.22) * Math.PI) : this.surpris ? 0 : 0.15;
    for (const p of this.paupieres) p.scale.y = 0.1 + ferme * 0.95;

    // Queue : onde qui se propage de la base vers le bout ; fouette quand il est surpris
    const ampl = this.surpris ? 0.5 : sieste ? 0.05 : vitesse ? 0.18 : 0.12;
    const freq = this.surpris ? 7 : sieste ? 0.8 : 1.6;
    this.queue.forEach((s, i) => {
      if (i) {
        s.rotation.z = Math.sin(t * freq - i * 0.45) * ampl;
        s.rotation.x = sieste ? 0.28 : vitesse ? 0.05 : 0.11 + (i > 7 ? 0.25 : 0);
      } else s.rotation.x = sieste ? -1.75 : -2.3;
    });

    // Capteurs : le collier « Minou » est porté par… le chat
    this.capteurs.update(dt, vitesse ? 1 : 0);
  }
}
