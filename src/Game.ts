// Le jeu : scène 3D, lumière, caméra fixe en 3/4, boucle principale, collisions et interactions.
// Le contenu propre à chaque dôme est dans src/domes/.

import * as THREE from 'three';
import { construireCarte, Nature, type Carte } from './world/MapBuilder';
import { construireMonde, SOL, DEPART_HUB, type Monde } from './world/WorldRenderer';
import { DOMES, HUB } from './world/mapData';
import { PAL } from './world/palette';
import { hex } from './engine/voxel';
import { clavier } from './engine/Input';
import { animer, attendre, lisse, majAnimations } from './engine/anim';
import { COURBURE, courberScene } from './engine/courbure';
import { Player, RAYON_JOUEUR } from './entities/Player';
import { Anthica } from './entities/Anthica';
import { MiniFusee, RAYON_FUSEE } from './entities/MiniFusee';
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
  private camera = new THREE.PerspectiveCamera(38, 1, 0.5, 900);
  private soleil = new THREE.DirectionalLight(0xfff6e8, 2.1);
  private horloge = new THREE.Clock();

  carte!: Carte;
  private monde!: Monde;
  joueur!: Player;
  anthica: Anthica | null = null;
  private fusee: MiniFusee | null = null;
  private teleporteur!: Teleporteur;
  private interactifs: Interactif[] = [];
  private particules: Particule[] = [];
  private actions = new Map<string, ((valeur: string) => Promise<void> | void)[]>();

  private cible = new THREE.Vector3(); // point regardé par la caméra
  private suivre = true;
  private secousse = 0;
  private cinematique = false;
  private attendreRelache = false; // évite qu'une touche qui ferme un dialogue en rouvre un autre
  private zoom = 2.6; // molette : 1 (près) à 2.6 (loin) ; on commence de loin
  private zoomCible = 2.6;
  private majParImage: ((dt: number, t: number) => void)[] = [];
  private images = 0;
  private prochaineBraise = 0;
  private fps = { images: 0, temps: 0, valeur: 0 };

  /** Crée le jeu en plusieurs étapes ; `progres` reçoit l'avancement réel (0 à 100). */
  static async creer(conteneur: HTMLElement, progres: (p: number) => void) {
    const jeu = new Game(conteneur);
    await jeu.charger(progres);
    return jeu;
  }

  private constructor(private conteneur: HTMLElement) {
    // ---- Rendu
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    conteneur.append(this.renderer.domElement);
    this.scene.background = new THREE.Color(PAL.fond);
    this.scene.fog = new THREE.Fog(PAL.fond, 30, 60);

    // ---- Lumière : ciel lunaire froid + soleil rasant qui projette des ombres
    this.scene.add(new THREE.HemisphereLight(0xb9c8ff, 0x2a2a33, 0.9));
    this.soleil.castShadow = true;
    this.soleil.shadow.mapSize.set(2048, 2048);
    Object.assign(this.soleil.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 70 });
    this.soleil.shadow.bias = -0.0004;
    this.soleil.shadow.normalBias = 0.03;
    this.scene.add(this.soleil, this.soleil.target);

  }

  private async charger(progres: (p: number) => void) {
    const souffle = () => new Promise((r) => setTimeout(r, 30)); // laisse le loader s'animer entre deux étapes
    progres(5);
    await souffle();

    // ---- Monde et joueur
    this.carte = construireCarte();
    progres(15);
    await souffle();
    this.monde = construireMonde(this.carte);
    progres(50);
    await souffle();
    this.scene.add(this.monde.racine, this.monde.ciel);

    const depart = this.positionDepart();
    this.joueur = new Player(depart.x, depart.z);
    this.scene.add(this.joueur.objet);
    this.cible.set(depart.x, SOL, depart.z);

    this.teleporteur = new Teleporteur(
      this.renderer.domElement, this.camera, this.carte,
      (x, z) => this.bloque(x, z, RAYON_JOUEUR),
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
    courberScene(this.scene);
    progres(75);
    await souffle();

    // ---- Taille de la fenêtre
    const redimensionner = () => {
      const { clientWidth: w, clientHeight: h } = this.conteneur;
      this.renderer.setSize(w, h);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      ui.caler(this.renderer.domElement);
    };
    addEventListener('resize', redimensionner);
    redimensionner();

    if (params.has('vue')) this.vueDEnsemble();
    // Compilation des shaders pendant le chargement (sinon la première image fige)
    this.renderer.compile(this.scene, this.camera);
    progres(95);
    await souffle();

    (window as unknown as { __jeu: Game }).__jeu = this; // pour les tests automatisés
    this.renderer.setAnimationLoop(() => this.boucle());
    progres(100);
  }

  /** Appelé quand le visiteur ferme l'écran de chargement. */
  demarrer() {
    if (!progression.a('intro')) this.arrivee();
  }

  get libre() {
    return !ui.enDialogue && !this.cinematique;
  }

  private get enVol() {
    return !!this.fusee?.pilotee;
  }

  /** Première arrivée : le joueur se matérialise sur le socle du hub. */
  private async arrivee() {
    this.cinematique = true;
    this.joueur.objet.scale.set(1, 0.01, 1);
    for (let i = 0; i < 5; i++) this.etincelles(this.joueur.x, SOL + 0.2 + i * 0.3, this.joueur.z, [hex(PAL.cyan), 0xffffff, hex(PAL.jaune)], 4, 0.6);
    await animer(0.9, (k) => this.joueur.objet.scale.set(1, lisse(k), 1));
    this.cinematique = false;
    await this.jouer('intro');
    progression.poser('intro');
  }

  // ---------------------------------------------------------------- Boucle

  private boucle() {
    const dt = Math.min(this.horloge.getDelta(), 0.05);
    const t = this.horloge.elapsedTime;
    majAnimations(dt);
    this.majParticules(dt);
    this.majParImage.forEach((f) => f(dt, t));

    // Hologramme du hub : la petite lune tourne et flotte au-dessus du socle d'arrivée
    this.monde.astreHolo.rotation.y += dt * 0.6;
    this.monde.astreHolo.position.y = 2.9 + Math.sin(t * 1.5) * 0.12;
    this.monde.terre.rotation.y += dt * 0.02;
    for (const r of this.monde.robots) {
      const a = r.phase + t * r.vitesse;
      r.objet.position.set(HUB.cx + Math.cos(a) * r.rayon, SOL, HUB.cy + Math.sin(a) * r.rayon);
      r.objet.rotation.y = -a + (r.vitesse > 0 ? 0 : Math.PI);
    }

    // Braises qui montent du fond du cratère
    if ((this.prochaineBraise -= dt) <= 0) {
      this.prochaineBraise = 0.12;
      const f = this.monde.fondCratere;
      this.etincelles(f.x + (Math.random() - 0.5) * 0.8, f.y + 0.8, f.z + (Math.random() - 0.5) * 0.8, [hex(PAL.orange), 0xff5a1f, hex(PAL.jaune)], 1, 0.8);
    }

    if (!this.libre) {
      this.joueur.immobile();
      ui.montrerInvite(null);
    } else if (this.enVol) {
      this.piloter(dt);
    } else {
      this.joueur.update(dt, clavier.direction(), (x, z) => this.bloque(x, z, RAYON_JOUEUR));
      if (this.attendreRelache && !clavier.enfoncee('KeyE', 'KeyF')) this.attendreRelache = false;
      this.interagir();
    }
    this.fusee?.update(dt);
    this.anthica?.update(dt, this.joueur);
    this.teleporteur.update(dt, this.libre && !this.enVol && progression.a('teleporteur'), this.joueur);

    this.majCamera(dt);
    this.majCoupoles(dt);
    if (++this.images % 20 === 0) courberScene(this.scene); // nouveaux objets (Anthica, effets…)
    this.compterFps(dt);
    this.renderer.render(this.scene, this.camera);
    clavier.finImage();
  }

  /** Interactions à pied : E sur les objets, F pour monter sur la mini-fusée. */
  private interagir() {
    const f = this.fusee;
    const presDeLaFusee = f && progression.a('fusee') && Math.hypot(this.joueur.x - f.x, this.joueur.z - f.z) < 1.7;
    if (presDeLaFusee) {
      ui.montrerInvite('Monter sur la mini-fusée', 'F');
      if (!this.attendreRelache && clavier.pressee('KeyF')) this.monter();
      return;
    }
    const proche = this.interactifProche();
    ui.montrerInvite(proche?.texte ?? null);
    if (proche && !this.attendreRelache && clavier.pressee('KeyE')) proche.agir();
  }

  // ---------------------------------------------------------------- Mini-fusée

  garerMiniFusee(x: number, z: number, angle: number) {
    this.fusee = new MiniFusee(x, z, angle);
    this.scene.add(this.fusee.objet);
  }

  /** Le joueur saute sur la selle, puis la fusée décolle dans un nuage de poussière. */
  private async monter() {
    const f = this.fusee!;
    this.cinematique = true;
    const depart = { x: this.joueur.x, z: this.joueur.z };
    await animer(0.35, (k) => {
      this.joueur.placerEn(depart.x + (f.x - depart.x) * k, depart.z + (f.z - depart.z) * k, f.angle);
      this.joueur.objet.position.y = SOL + Math.sin(k * Math.PI) * 0.6 + k * 0.3;
    });
    f.pilotee = true;
    this.joueur.asseoir(true);
    f.objet.add(this.joueur.objet);
    this.joueur.objet.position.set(0, 0.22, -0.1);
    this.joueur.objet.rotation.set(0, 0, 0);
    this.poussiere(f.x, f.z);
    this.secousse = 0.3;
    await animer(0.9, (k) => {
      f.altitude = lisse(k);
      f.flammeDecollage(1 - k * 0.5);
      if (Math.random() < 0.5) this.etincelles(f.x, SOL + 0.1, f.z, [0x9a9aa2, 0x7d7d84, hex(PAL.orange)], 2, 0.3);
    });
    this.cinematique = false;
    this.majCommandes();
    if (!progression.a('mini-fusee-vue')) {
      progression.poser('mini-fusee-vue');
      await this.jouer('mini-fusee');
    }
  }

  /** La fusée se pose, puis le joueur saute à terre à côté. */
  private async descendre() {
    const f = this.fusee!;
    if (this.surGouffre(f.x, f.z, RAYON_FUSEE)) return ui.afficherMessage('Descendre ici ? Au-dessus du cratère ? Non.');
    const cotes = [Math.PI / 2, -Math.PI / 2, Math.PI, 0].map((a) => ({ x: f.x + Math.sin(f.angle + a) * 0.9, z: f.z + Math.cos(f.angle + a) * 0.9 }));
    const place = cotes.find((p) => !this.bloque(p.x, p.z, RAYON_JOUEUR, true));
    if (!place) return ui.afficherMessage('Pas la place de se poser ici.');
    this.cinematique = true;
    f.vx = f.vz = 0;
    await animer(0.7, (k) => {
      f.altitude = 1 - lisse(k);
      f.flammeDecollage(0.6 * (1 - k));
    });
    this.poussiere(f.x, f.z);
    this.secousse = 0.15;
    f.pilotee = false;
    f.objet.remove(this.joueur.objet);
    this.scene.add(this.joueur.objet);
    this.joueur.asseoir(false);
    await animer(0.3, (k) => {
      this.joueur.placerEn(f.x + (place.x - f.x) * k, f.z + (place.z - f.z) * k, f.angle);
      this.joueur.objet.position.y = SOL + 0.3 * (1 - k) + Math.sin(k * Math.PI) * 0.4;
    });
    this.joueur.placerEn(place.x, place.z, f.angle);
    this.cinematique = false;
    this.attendreRelache = true;
    this.majCommandes();
  }

  /** Nuage de poussière lunaire au sol. */
  private poussiere(x: number, z: number) {
    for (let i = 0; i < 4; i++) this.etincelles(x, SOL + 0.05, z, [0xb5b5bc, 0x9a9aa2, 0xd9d9de], 6, 0.4);
  }

  private piloter(dt: number) {
    const f = this.fusee!;
    if (clavier.pressee('KeyF')) {
      this.descendre();
      return;
    }
    const poussee = f.piloter(dt, (x, z) => this.bloque(x, z, RAYON_FUSEE, false, true));
    this.joueur.x = f.x;
    this.joueur.z = f.z;
    ui.montrerInvite(null);
    if (poussee > 0 && Math.random() < 0.6) {
      const p = f.tuyere();
      this.etincelles(p.x, p.y, p.z, [hex(PAL.orange), hex(PAL.jaune), 0xffffff], 1, -0.5);
    }
  }

  // ---------------------------------------------------------------- Caméra, coupoles, ciel

  private majCamera(dt: number) {
    if (params.has('vue')) return;
    if (this.suivre) this.cible.lerp(new THREE.Vector3(this.joueur.x, SOL, this.joueur.z), 1 - Math.exp(-dt * 8));
    // Zoom : la caméra recule ; brouillard et zone d'ombres s'élargissent d'autant
    const avant = this.zoom;
    this.zoom += (this.zoomCible - this.zoom) * (1 - Math.exp(-dt * 8));
    if (Math.abs(avant - this.zoom) > 1e-4 || this.images < 2) {
      const fog = this.scene.fog as THREE.Fog;
      fog.near = 30 * this.zoom;
      fog.far = 60 * this.zoom;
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
    this.soleil.position.copy(this.cible).addScaledVector(new THREE.Vector3(-7, 24, 5), this.zoom);
    this.soleil.target.position.copy(this.cible);
    // La courbure de la Lune est centrée sur le point regardé ; le ciel suit la caméra
    COURBURE.uCentreCourbe.value.copy(this.cible);
    this.monde.ciel.position.copy(this.camera.position);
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
   * Vrai si un cercle de rayon `r` en (x, z) touche une case bloquante ou un décor.
   * `volant` : la mini-fusée survole le cratère. `sansFusee` : ignore la fusée garée (pour en descendre).
   */
  private bloque(x: number, z: number, r: number, sansFusee = false, volant = false) {
    for (let ty = Math.floor(z - r); ty <= Math.floor(z + r); ty++) {
      for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
        const n = this.carte.nature[ty]?.[tx];
        if (n === undefined || n === Nature.Vide || n === Nature.Mur || n === Nature.Porte) return true;
        if (n === Nature.Gouffre && !volant) return true;
      }
    }
    if (this.monde.obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < r + o.r)) return true;
    const f = this.fusee;
    return !!f && !f.pilotee && !sansFusee && Math.hypot(x - f.x, z - f.z) < r + 0.5;
  }

  surGouffre(x: number, z: number, r = RAYON_JOUEUR) {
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
    if (this.enVol) return ui.majCommandes(['ZQSD : piloter', 'Espace : turbo', 'F : descendre'], true);
    const extra = ['Molette : zoom'];
    if (progression.a('fusee')) extra.push('F : mini-fusée');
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
    this.attendreRelache = true;
  }

  private async executerAction(action: string) {
    const [type, ...reste] = action.split(':');
    const valeur = reste.join(':');
    if (type === 'porte') await this.ouvrirPorte(valeur, true);
    else if (type === 'flag') progression.poser(valeur);
    else if (type === 'objectif') progression.objectif = valeur;
    for (const f of this.actions.get(type) ?? []) await f(valeur); // actions ajoutées par les dômes
    if (type === 'flag') this.majCommandes();
  }

  /** Portes verrouillées et cratère : ils expliquent pourquoi on ne passe pas, ou s'ouvrent si on a ce qu'il faut. */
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
    const cr = this.carte.cratere;
    this.interactifs.push({ x: cr.x, z: cr.z, rayon: cr.r + 1.8, texte: 'Examiner le cratère', actif: () => !progression.a('fusee'), agir: () => this.jouer('gouffre-2026') });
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
      courberScene(mesh);
      this.scene.add(mesh);
      const etale = vy < 0 ? 0.6 : vy < 1 ? 0.8 : 3;
      this.particules.push({
        mesh,
        v: new THREE.Vector3((Math.random() - 0.5) * etale, vy + Math.random() * 2.5 * Math.sign(vy || 1) * (vy < 1 && vy > 0 ? 0.3 : 1), (Math.random() - 0.5) * etale),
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
    // Départ au centre du hub, sur le socle d'arrivée ; ?zone=2016 permet de démarrer dans un dôme
    const d = [HUB, ...DOMES].find((dd) => dd.id === params.get('zone')) ?? HUB;
    return { x: d.cx, z: d.cy + (d === HUB ? DEPART_HUB : 3) };
  }

  /** ?vue : toute la base vue de haut. */
  private vueDEnsemble() {
    this.scene.fog = null;
    COURBURE.uCourbure.value = 0;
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
