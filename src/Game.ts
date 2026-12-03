// Le jeu : scène 3D, lumière, caméra fixe en 3/4, boucle principale, collisions et interactions.
// Le contenu propre à chaque dôme est dans src/domes/.

import * as THREE from 'three';
import { construireCarte, Nature, type Carte } from './world/MapBuilder';
import { construireMonde, SOL, type Monde } from './world/WorldRenderer';
import { DOMES, HUB } from './world/mapData';
import { PAL } from './world/palette';
import { hex } from './engine/voxel';
import { clavier } from './engine/Input';
import { animer, attendre, lisse, majAnimations } from './engine/anim';
import { Player, RAYON_JOUEUR } from './entities/Player';
import { Anthica } from './entities/Anthica';
import { Teleporteur } from './systems/Teleport';
import { ui } from './ui/Interface';
import { dialogue } from './systems/DialogueManager';
import { progression } from './systems/Progress';
import { installerDomes } from './domes';
import type { Interactif, Jeu } from './domes/Jeu';

interface Particule { mesh: THREE.Mesh; v: THREE.Vector3; vie: number }

const DECALAGE_CAMERA = new THREE.Vector3(0, 11.5, 8.5);
const params = new URLSearchParams(location.search);

/** Dialogue joué en examinant une porte verrouillée, selon ce que le joueur possède. */
const DIALOGUE_PORTE: Record<string, () => { id: string; texte: string }> = {
  '2016': () => ({ id: 'porte-2016', texte: 'Examiner la porte' }),
  '2036': () => (progression.a('ia') ? { id: 'porte-2036-anthica', texte: 'Ouvrir avec Anthica' } : { id: 'porte-2036', texte: 'Examiner la porte' }),
  '2046': () => (progression.a('puce') ? { id: 'porte-2046-calcul', texte: 'Utiliser la puce quantique' } : { id: 'porte-2046', texte: 'Examiner la porte' }),
};

export class Game implements Jeu {
  private renderer = new THREE.WebGLRenderer({ antialias: true });
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 0.5, 400);
  private soleil = new THREE.DirectionalLight(0xfff6e8, 2.1);
  private horloge = new THREE.Clock();

  carte: Carte;
  private monde: Monde;
  joueur: Player;
  anthica: Anthica | null = null;
  private teleporteur: Teleporteur;
  private interactifs: Interactif[] = [];
  private particules: Particule[] = [];
  private actions = new Map<string, ((valeur: string) => Promise<void> | void)[]>();

  private cible = new THREE.Vector3(); // point regardé par la caméra
  private suivre = true;
  private secousse = 0;
  private cinematique = false;
  private attendreRelacheE = false; // évite qu'un E qui ferme un dialogue en rouvre un autre
  private zoom = 1; // molette : 1 (près) à 2.6 (loin), pour viser loin avec le téléporteur
  private zoomCible = 1;
  private majParImage: ((dt: number, t: number) => void)[] = [];
  private fps = { images: 0, temps: 0, valeur: 0 };

  constructor(conteneur: HTMLElement) {
    // ---- Rendu
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    conteneur.append(this.renderer.domElement);
    this.scene.background = new THREE.Color(PAL.fond);
    this.scene.fog = new THREE.Fog(PAL.fond, 24, 46);

    // ---- Lumière : ciel lunaire froid + soleil rasant qui projette des ombres
    this.scene.add(new THREE.HemisphereLight(0xb9c8ff, 0x2a2a33, 0.9));
    this.soleil.castShadow = true;
    this.soleil.shadow.mapSize.set(2048, 2048);
    Object.assign(this.soleil.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 70 });
    this.soleil.shadow.bias = -0.0004;
    this.soleil.shadow.normalBias = 0.03;
    this.scene.add(this.soleil, this.soleil.target);

    // ---- Monde et joueur
    this.carte = construireCarte();
    this.monde = construireMonde(this.carte);
    this.scene.add(this.monde.racine);

    const depart = this.positionDepart();
    this.joueur = new Player(depart.x, depart.z);
    this.scene.add(this.joueur.objet);
    this.cible.set(depart.x, SOL, depart.z);

    this.teleporteur = new Teleporteur(
      this.renderer.domElement, this.camera, this.carte,
      (x, z) => this.bloque(x, z, true),
      (x, z) => this.teleporter(x, z),
      (raison) => ui.afficherMessage(raison),
    );
    this.scene.add(this.teleporteur.marqueur);

    this.renderer.domElement.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoomCible = THREE.MathUtils.clamp(this.zoomCible * (e.deltaY > 0 ? 1.12 : 1 / 1.12), 1, 2.6);
    }, { passive: false });

    this.creerObstaclesParlants();
    installerDomes(this);
    this.restaurerPortes();
    this.majCommandes();

    // ---- Taille de la fenêtre
    const redimensionner = () => {
      const { clientWidth: w, clientHeight: h } = conteneur;
      this.renderer.setSize(w, h);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      ui.caler(this.renderer.domElement);
    };
    addEventListener('resize', redimensionner);
    redimensionner();

    if (params.has('vue')) this.vueDEnsemble();
    if (!progression.a('intro')) setTimeout(() => this.jouer('intro').then(() => progression.poser('intro')), 400);

    (window as unknown as { __jeu: Game }).__jeu = this; // pour les tests automatisés
    this.renderer.setAnimationLoop(() => this.boucle());
  }

  get libre() {
    return !ui.enDialogue && !this.cinematique;
  }

  // ---------------------------------------------------------------- Boucle

  private boucle() {
    const dt = Math.min(this.horloge.getDelta(), 0.05);
    const t = this.horloge.elapsedTime;
    majAnimations(dt);
    this.majParticules(dt);
    this.majParImage.forEach((f) => f(dt, t));

    // Hologramme du hub : la petite lune tourne et flotte
    this.monde.astreHolo.rotation.y += dt * 0.6;
    this.monde.astreHolo.position.y = 1.0 + Math.sin(t * 1.5) * 0.08;

    if (!this.libre) {
      this.joueur.immobile();
      ui.montrerInvite(null);
    } else {
      this.joueur.update(dt, clavier.direction(), (x, z) => this.bloque(x, z));
      if (this.attendreRelacheE && !clavier.enfoncee('KeyE')) this.attendreRelacheE = false;
      const proche = this.interactifProche();
      ui.montrerInvite(proche?.texte ?? null);
      if (proche && !this.attendreRelacheE && clavier.pressee('KeyE')) proche.agir();
    }
    this.anthica?.update(dt, this.joueur);
    this.teleporteur.update(dt, this.libre && progression.a('teleporteur'), this.joueur);

    this.majCamera(dt);
    this.majCoupoles(dt);
    this.compterFps(dt);
    this.renderer.render(this.scene, this.camera);
    clavier.finImage();
  }

  private majCamera(dt: number) {
    if (params.has('vue')) return;
    if (this.suivre) this.cible.lerp(new THREE.Vector3(this.joueur.x, SOL, this.joueur.z), 1 - Math.exp(-dt * 8));
    // Zoom : on recule la caméra, et le brouillard et la zone d'ombres s'élargissent d'autant
    const avant = this.zoom;
    this.zoom += (this.zoomCible - this.zoom) * (1 - Math.exp(-dt * 8));
    if (Math.abs(avant - this.zoom) > 1e-4) {
      const fog = this.scene.fog as THREE.Fog;
      fog.near = 24 * this.zoom;
      fog.far = 46 * this.zoom;
      const o = this.soleil.shadow.camera;
      o.left = o.bottom = -20 * this.zoom;
      o.right = o.top = 20 * this.zoom;
      o.far = 70 * this.zoom;
      o.updateProjectionMatrix();
    }
    this.secousse = Math.max(0, this.secousse - dt);
    const s = this.secousse * 0.6;
    this.camera.position.copy(this.cible).addScaledVector(DECALAGE_CAMERA, this.zoom).add(new THREE.Vector3((Math.random() - 0.5) * s, 0, (Math.random() - 0.5) * s));
    this.camera.lookAt(this.cible);
    // Le soleil (et sa zone d'ombres) suit la caméra
    this.soleil.position.copy(this.cible).addScaledVector(new THREE.Vector3(-7, 24, 5), this.zoom);
    this.soleil.target.position.copy(this.cible);
  }

  /** La coupole du dôme où se trouve le joueur s'efface pour ne pas gêner la vue. */
  private majCoupoles(dt: number) {
    const zone = this.carte.zone[Math.floor(this.joueur.z)]?.[Math.floor(this.joueur.x)] ?? '';
    const k = 1 - Math.exp(-dt * 6);
    for (const c of this.monde.coupoles) {
      const dedans = zone === c.id;
      c.verre.opacity += ((dedans ? 0.015 : 0.07) - c.verre.opacity) * k;
      c.aretes.opacity += ((dedans ? 0.04 : 0.22) - c.aretes.opacity) * k;
    }
  }

  private compterFps(dt: number) {
    this.fps.images++;
    this.fps.temps += dt;
    if (this.fps.temps >= 1) {
      this.fps.valeur = Math.round(this.fps.images / this.fps.temps);
      this.fps.images = this.fps.temps = 0;
      (window as unknown as { __fps: number }).__fps = this.fps.valeur;
      if (params.has('fps')) document.title = `${this.fps.valeur} FPS`;
    }
  }

  // ---------------------------------------------------------------- Collisions

  /**
   * Vrai si un cercle de rayon RAYON_JOUEUR en (x, z) touche une case bloquante ou un décor.
   * Le gouffre ne bloque pas quand le propulseur est allumé (sauf pour la téléportation : `strict`).
   */
  private bloque(x: number, z: number, strict = false) {
    const r = RAYON_JOUEUR;
    const gouffreLibre = this.joueur.propulseurActif && !strict;
    for (let ty = Math.floor(z - r); ty <= Math.floor(z + r); ty++) {
      for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
        const n = this.carte.nature[ty]?.[tx];
        if (n === undefined || n === Nature.Vide || n === Nature.Mur || n === Nature.Porte) return true;
        if (n === Nature.Gouffre && !gouffreLibre) return true;
      }
    }
    return this.monde.obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < r + o.r);
  }

  surGouffre(x: number, z: number) {
    const r = RAYON_JOUEUR;
    for (let ty = Math.floor(z - r); ty <= Math.floor(z + r); ty++)
      for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) if (this.carte.nature[ty]?.[tx] === Nature.Gouffre) return true;
    return false;
  }

  // ---------------------------------------------------------------- API pour les dômes

  get racine() {
    return this.monde.racine;
  }

  ajouterInteractif(it: Interactif) {
    this.interactifs.push(it);
  }

  ajouterObstacle(x: number, z: number, r: number) {
    this.monde.obstacles.push({ x, z, r });
  }

  chaqueImage(f: (dt: number, t: number) => void) {
    this.majParImage.push(f);
  }

  action(nom: string, f: (valeur: string) => Promise<void> | void) {
    this.actions.set(nom, [...(this.actions.get(nom) ?? []), f]);
  }

  creerAnthica(x: number, z: number) {
    this.anthica ??= new Anthica(x, z);
    this.scene.add(this.anthica.objet);
    return this.anthica;
  }

  majCommandes() {
    const extra = ['Molette : zoom'];
    if (progression.a('fusee')) extra.push('F : propulseur');
    if (progression.a('teleporteur')) extra.push('Clic : se téléporter');
    ui.majCommandes(extra);
  }

  centreDe(cases: [number, number][]) {
    const x = cases.reduce((s, [cx]) => s + cx, 0) / cases.length;
    const z = cases.reduce((s, [, cz]) => s + cz, 0) / cases.length;
    return { x: x + 0.5, z: z + 0.5 };
  }

  // ---------------------------------------------------------------- Interactions et dialogues

  private interactifProche() {
    let meilleur: Interactif | null = null;
    let dMin = Infinity;
    for (const it of this.interactifs) {
      if (!it.actif()) continue;
      const d = Math.hypot(this.joueur.x - it.x, this.joueur.z - it.z);
      if (d < it.rayon && d < dMin) {
        meilleur = it;
        dMin = d;
      }
    }
    return meilleur;
  }

  /** Joue un dialogue (fichiers JSON) et exécute ses actions. */
  async jouer(id: string) {
    await ui.dialogue(dialogue(id), (action) => this.executerAction(action));
    this.attendreRelacheE = true;
  }

  private async executerAction(action: string) {
    const [type, ...reste] = action.split(':');
    const valeur = reste.join(':');
    if (type === 'porte') await this.ouvrirPorte(valeur, true);
    else if (type === 'flag') progression.poser(valeur);
    else if (type === 'objectif') progression.objectif = valeur;
    for (const f of this.actions.get(type) ?? []) await f(valeur); // actions ajoutées par les dômes
  }

  /** Portes verrouillées et gouffre : ils expliquent pourquoi on ne passe pas, ou s'ouvrent si on a ce qu'il faut. */
  private creerObstaclesParlants() {
    for (const [id, cases] of Object.entries(this.carte.portes)) {
      const c = this.centreDe(cases);
      this.interactifs.push({
        ...c, rayon: 2.3,
        get texte() {
          return DIALOGUE_PORTE[id]().texte;
        },
        actif: () => !progression.a(`porte-${id}`),
        agir: () => this.jouer(DIALOGUE_PORTE[id]().id),
      });
    }
    const g = this.centreDe(this.carte.gouffre);
    this.interactifs.push({ ...g, rayon: 2.8, texte: 'Examiner le gouffre', actif: () => !progression.a('fusee'), agir: () => this.jouer('gouffre-2026') });
  }

  /** Ouvre une porte : la caméra la montre, elle s'enfonce dans le sol dans une gerbe d'étincelles. */
  async ouvrirPorte(id: string, anime: boolean) {
    const cases = this.carte.portes[id];
    const porte = this.monde.portes[id];
    if (!cases || !porte?.parent) return;
    progression.poser(`porte-${id}`);
    const liberer = () => {
      cases.forEach(([x, y]) => (this.carte.nature[y][x] = Nature.Couloir));
      porte.removeFromParent();
      this.teleporteur.invalider();
    };
    if (!anime) return liberer();

    const c = this.centreDe(cases);
    await this.regarder(c.x, c.z);
    for (const [x, y] of cases) this.etincelles(x + 0.5, 1, y + 0.5, [hex(PAL.porteClair), 0xffffff, hex(PAL.jaune)]);
    this.secousse = 0.35;
    await animer(1.0, (k) => (porte.position.y = -1.5 * lisse(k)));
    liberer();
    await attendre(0.4);
    await this.revenir();
  }

  /** Cinématique : la caméra glisse vers un point. */
  private async regarder(x: number, z: number) {
    this.cinematique = true;
    this.suivre = false;
    const depart = this.cible.clone(), arrivee = new THREE.Vector3(x, SOL, z);
    await animer(0.8, (k) => this.cible.lerpVectors(depart, arrivee, lisse(k)));
    await attendre(0.2);
  }

  /** Fin de cinématique : la caméra revient au joueur. */
  private async revenir() {
    const depart = this.cible.clone();
    await animer(0.6, (k) => this.cible.lerpVectors(depart, new THREE.Vector3(this.joueur.x, SOL, this.joueur.z), lisse(k)));
    this.suivre = true;
    this.cinematique = false;
  }

  private restaurerPortes() {
    for (const id of Object.keys(this.carte.portes)) {
      if (progression.a(`porte-${id}`)) this.ouvrirPorte(id, false);
    }
  }

  private teleporter(x: number, z: number) {
    const violet = [hex(PAL.violet), hex(PAL.magenta), 0xffffff];
    this.etincelles(this.joueur.x, SOL + 0.6, this.joueur.z, violet, 14);
    this.joueur.placerEn(x, z);
    this.anthica?.placerEn(x + 1, z + 1);
    this.etincelles(x, SOL + 0.6, z, violet, 14);
    this.secousse = 0.12;
  }

  // ---------------------------------------------------------------- Effets

  private static cubeParticule = new THREE.BoxGeometry(0.08, 0.08, 0.08);

  /** Petits cubes lumineux projetés (gravité lunaire : ils retombent lentement). `vy` : vitesse verticale de base. */
  etincelles(x: number, y: number, z: number, couleurs: number[], nombre = 6, vy = 1) {
    for (let i = 0; i < nombre; i++) {
      const mesh = new THREE.Mesh(Game.cubeParticule, new THREE.MeshBasicMaterial({ color: couleurs[i % couleurs.length], toneMapped: false }));
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      const etale = vy < 0 ? 0.6 : 3;
      this.particules.push({
        mesh,
        v: new THREE.Vector3((Math.random() - 0.5) * etale, vy + Math.random() * 2.5 * Math.sign(vy || 1), (Math.random() - 0.5) * etale),
        vie: vy < 0 ? 0.35 : 0.9 + Math.random() * 0.4,
      });
    }
  }

  private majParticules(dt: number) {
    for (let i = this.particules.length - 1; i >= 0; i--) {
      const p = this.particules[i];
      p.v.y -= 2.5 * dt;
      p.mesh.position.addScaledVector(p.v, dt);
      p.mesh.rotation.x += dt * 6;
      p.vie -= dt;
      if (p.vie <= 0) {
        p.mesh.removeFromParent();
        (p.mesh.material as THREE.Material).dispose();
        this.particules.splice(i, 1);
      }
    }
  }

  // ---------------------------------------------------------------- Outils de test

  private positionDepart() {
    // ?zone=2016 permet de démarrer dans un dôme
    const d = [HUB, ...DOMES].find((dd) => dd.id === params.get('zone')) ?? HUB;
    return { x: d.cx, z: d.cy + (d === HUB ? 4 : 3) };
  }

  /** ?vue : toute la base vue de haut. */
  private vueDEnsemble() {
    this.scene.fog = null;
    const c = new THREE.Vector3(this.carte.largeur / 2, 0, this.carte.hauteur / 2);
    this.camera.position.set(c.x, 125, c.z + 55);
    this.camera.lookAt(c);
    this.soleil.shadow.camera.left = this.soleil.shadow.camera.bottom = -80;
    this.soleil.shadow.camera.right = this.soleil.shadow.camera.top = 80;
    this.soleil.shadow.camera.updateProjectionMatrix();
    this.soleil.position.set(c.x - 30, 60, c.z + 20);
    this.soleil.target.position.copy(c);
  }
}
