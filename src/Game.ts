// Le jeu : scène 3D, lumière, caméra fixe en 3/4, boucle principale, collisions et interactions.
// Le contenu propre à chaque dôme est dans src/domes/.

import * as THREE from 'three';
import { construireCarte, Nature, domeParId, type Carte } from './world/MapBuilder';
import { construireMonde, SOL, DEPART_HUB, type Monde } from './world/WorldRenderer';
import { Bataille } from './world/Bataille';
import { Missiles } from './world/Missiles';
import { DOMES, HUB } from './world/mapData';
import { PAL } from './world/palette';
import * as M from './world/models';
import { hex } from './engine/voxel';
import { clavier } from './engine/Input';
import { animer, attendre, lisse, majAnimations } from './engine/anim';
import { COURBURE, chute, courberScene, sansCourbure } from './engine/courbure';
import { Player, RAYON_JOUEUR } from './entities/Player';
import { Anthica } from './entities/Anthica';
import { MiniFusee, RAYON_FUSEE } from './entities/MiniFusee';
import { Pnj, type DefPnj } from './entities/Pnj';
import { Chevre } from './entities/Chevre';
import { Chat } from './entities/Chat';
import { TirAuPigeon, type DroneCible } from './systems/TirAuPigeon';
import { beler } from './audio/sons';
import type { Collier } from './iot/Collier';
import textesChevres from './data/chevres.json';
import { Teleporteur } from './systems/Teleport';
import { ui } from './ui/Interface';
import { rickroll } from './ui/Rickroll';
import { chevreTrack, type ChevreSuivie } from './ui/ChevreTrack';
import { portraitRobot, portraitChevre } from './ui/portraits';
import { dialogue, type Replique } from './systems/DialogueManager';
import { progression } from './systems/Progress';
import { installerDomes } from './domes';
import type { Interactif, Jeu } from './domes/Jeu';
import textesPnj from './data/pnj.json';

interface Particule { mesh: THREE.Mesh; v: THREE.Vector3; vie: number }
interface EtoileFilante { mesh: THREE.Mesh; v: THREE.Vector3; vie: number }
/** Ce que suit CHÈVRE-TRACK : une chèvre… ou n'importe quoi qui porte le collier. */
interface Suivable { x: number; z: number; astronaute: boolean; capteurs: Collier }

const DECALAGE_CAMERA = new THREE.Vector3(0, 11.5, 8.5);
const params = new URLSearchParams(location.search);

/** Dialogue joué en examinant une porte verrouillée, selon ce que le joueur possède. */
const DIALOGUE_PORTE: Record<string, () => { id: string; texte: string }> = {
  '2016': () => ({ id: 'porte-2016', texte: 'Examiner la porte' }),
  '2036': () => (progression.a('ia') ? { id: 'porte-2036-anthica', texte: 'Ouvrir avec Anthica' } : { id: 'porte-2036', texte: 'Examiner la porte' }),
  '2046': () => (progression.a('puce') ? { id: 'porte-2046-calcul', texte: 'Utiliser la puce quantique' } : { id: 'porte-2046', texte: 'Examiner la porte' }),
};

/** Étape de l'aventure, pour les indices des PNJ. */
function etape() {
  const a = (f: string) => progression.a(f);
  if (a('fin') || a('final-vu')) return 'fin';
  if (a('teleporteur')) return 'final';
  if (a('porte-2046')) return 'casque';
  if (a('puce')) return 'code';
  if (a('porte-2036')) return 'puce';
  if (a('ia')) return 'ia';
  if (a('fusee')) return 'cratere';
  if (a('telephone')) return 'fusee';
  return 'debut';
}

export class Game implements Jeu {
  private renderer = new THREE.WebGLRenderer({ antialias: true });
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 0.5, 900);
  private soleil = new THREE.DirectionalLight(0xfff6e8, 2.1);
  private ciel = new THREE.HemisphereLight(0xb9c8ff, 0x2a2a33, 0.9);
  private horloge = new THREE.Clock();

  carte!: Carte;
  private monde!: Monde;
  private bataille!: Bataille;
  private missiles!: Missiles;
  joueur!: Player;
  anthica: Anthica | null = null;
  private fusee: MiniFusee | null = null;
  private teleporteur!: Teleporteur;
  private pnjs: Pnj[] = [];
  private chevres: Chevre[] = [];
  private suivies: (ChevreSuivie & { chevre: Suivable })[] = []; // CHÈVRE-TRACK
  private chat?: Chat; // Bug dans la matrice
  private fuseeAppelee = false; // la fusée a été appelée avec F : on peut monter dessus
  private tir!: TirAuPigeon;
  private ecranPupitre?: { ecran: HTMLCanvasElement; texture: THREE.CanvasTexture };
  private secours = new Map<Suivable, { drone: THREE.Object3D; t: number; phase: 'arrivee' | 'soin' | 'depart'; depart: THREE.Vector3 }>();
  private drones: DroneCible[] = [];
  private filantes: EtoileFilante[] = [];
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
  private chute = false; // le joueur est tombé dans le cratère
  private prochaineFilante = 2;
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
    this.scene.add(this.ciel);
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

    // ---- La Lune, la Terre et le joueur
    this.carte = construireCarte();
    progres(15);
    await souffle();
    this.monde = construireMonde(this.carte);
    this.bataille = new Bataille((x, y, z, c, n, vy) => this.etincelles(x, y, z, c, n, vy));
    this.missiles = new Missiles();
    this.monde.ciel.add(this.missiles.groupe); // arrière-plan : il suit la caméra, comme les étoiles
    this.scene.add(this.monde.racine, this.monde.ciel, this.bataille.groupe);
    progres(50);
    await souffle();

    const depart = this.positionDepart();
    this.joueur = new Player(depart.x, depart.z);
    this.scene.add(this.joueur.objet);
    this.cible.set(depart.x, SOL, depart.z);

    this.teleporteur = new Teleporteur(
      this.renderer.domElement, this.camera, this.carte,
      (x, z) => this.bloque(x, z, RAYON_JOUEUR, true),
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
    this.creerPnj();
    this.creerChevres();
    this.creerChat();
    this.creerBorneChevreTrack();
    this.creerDrones();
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
    // GreenSkill : 60 images par seconde suffisent (au lieu de la fréquence de l'écran, jusqu'à 144 ou 240),
    // et rien n'est calculé ni dessiné quand l'onglet est caché.
    const intervalle = 1000 / 60;
    let derniere = 0;
    const boucle = (maintenant: number) => {
      if (maintenant - derniere < intervalle - 1 && !params.has('sanslimite')) return; // ?sanslimite : mesure sans plafond
      // On avance d'un intervalle fixe : 60 images/s en moyenne, quelle que soit la fréquence de l'écran
      derniere = maintenant - derniere > intervalle * 2 ? maintenant : derniere + intervalle;
      this.boucle();
    };
    this.renderer.setAnimationLoop(boucle);
    document.addEventListener('visibilitychange', () => {
      this.renderer.setAnimationLoop(document.hidden ? null : boucle);
      this.horloge.getDelta(); // pas de saut de temps au retour
    });
    progres(100);
  }

  /** Appelé quand le visiteur ferme l'écran de chargement. */
  demarrer() {
    if (!progression.a('intro')) this.arrivee();
  }

  get libre() {
    return !ui.enDialogue && !this.cinematique;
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

    // Décor animé : anneau de la statue, Terre dans le ciel, robots, drones, océan, braises, étoiles filantes
    this.monde.astreHolo.rotation.y += dt * 0.6;
    this.monde.astreHolo.position.y = 2.9 + Math.sin(t * 1.5) * 0.12;
    this.monde.terre.rotation.y += dt * 0.02;
    for (const r of this.monde.robots) {
      const a = r.phase + t * r.vitesse;
      r.objet.position.set(HUB.cx + Math.cos(a) * r.rayon, SOL, HUB.cy + Math.sin(a) * r.rayon);
      r.objet.rotation.y = -a + (r.vitesse > 0 ? 0 : Math.PI);
    }
    this.tir.update(dt, t);
    this.chat?.update(dt, this.joueur, this.camera);
    this.majCiel(dt);
    this.majSecours(dt);
    this.bataille.update(dt, t);
    this.missiles.update(dt);

    if (!this.libre) {
      this.joueur.immobile();
      ui.montrerInvite(null);
    } else if (this.enVol) {
      this.piloter(dt);
    } else {
      this.joueur.update(dt, clavier.direction(), (x, z) => this.bloque(x, z, RAYON_JOUEUR));
      if (!this.chute && this.dansLeVide()) this.tomber();
      if (this.attendreRelache && !clavier.enfoncee('KeyE', 'KeyF')) this.attendreRelache = false;
      this.interagir();
    }
    for (const p of this.pnjs) p.update(dt, this.joueur, (x, z) => this.bloque(x, z, 0.3, true));
    for (const c of this.chevres) c.update(dt, (x, z) => (c.astronaute ? this.bloqueDehors(x, z) : this.bloque(x, z, 0.3, true)));
    this.fusee?.update(dt);
    this.anthica?.update(dt, this.joueur);
    this.teleporteur.update(dt, this.libre && !this.enVol && progression.a('teleporteur'), this.joueur);

    this.majCamera(dt);
    this.majCoupoles(dt);
    this.images++;
    this.compterFps(dt);
    this.renderer.render(this.scene, this.camera);
    clavier.finImage();
  }

  /** Étoiles filantes : de fins traits lumineux au-dessus de l'horizon lunaire. */
  private majCiel(dt: number) {
    if ((this.prochaineFilante -= dt) <= 0) {
      this.prochaineFilante = 1.2 + Math.random() * 3;
      const lacet = (Math.random() - 0.5) * 1.1, tangage = -0.58 - Math.random() * 0.08;
      const dir = new THREE.Vector3(Math.sin(lacet) * Math.cos(tangage), Math.sin(tangage), -Math.cos(lacet) * Math.cos(tangage));
      const mesh = new THREE.Mesh(Game.geoFilante, sansCourbure(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, fog: false, toneMapped: false })));
      mesh.position.copy(dir.multiplyScalar(320));
      const sens = Math.random() < 0.5 ? -1 : 1;
      mesh.rotation.z = sens * 0.35;
      this.monde.ciel.add(mesh);
      this.filantes.push({ mesh, v: new THREE.Vector3(sens * 160, -55, 0), vie: 0.9 });
    }
    for (let i = this.filantes.length - 1; i >= 0; i--) {
      const f = this.filantes[i];
      f.mesh.position.addScaledVector(f.v, dt);
      f.vie -= dt;
      (f.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, f.vie * 2);
      if (f.vie <= 0) {
        f.mesh.removeFromParent();
        (f.mesh.material as THREE.Material).dispose();
        this.filantes.splice(i, 1);
      }
    }
  }

  // ---------------------------------------------------------------- Mini-fusée (dôme 2016)

  private get enVol() {
    return !!this.fusee?.pilotee;
  }

  /** Interactions à pied : E sur les objets, F pour monter sur la mini-fusée. */
  private interagir() {
    const f = this.fusee;
    const presDeLaFusee = f && (progression.a('fusee') || this.fuseeAppelee) && Math.hypot(this.joueur.x - f.x, this.joueur.z - f.z) < 1.7;
    if (presDeLaFusee) {
      ui.montrerInvite('Monter sur la mini-fusée', 'F');
      if (!this.attendreRelache && clavier.pressee('KeyF')) this.monter();
      return;
    }
    if (f && !this.attendreRelache && clavier.pressee('KeyF')) this.appelerFusee(f);
    const proche = this.interactifProche();
    ui.montrerInvite(proche?.texte ?? null);
    if (proche && !this.attendreRelache && clavier.pressee('KeyE')) proche.agir();
  }

  /** F loin de la fusée : elle apparaît à côté du joueur, sur la première place libre autour de lui. */
  private appelerFusee(f: MiniFusee) {
    const j = this.joueur;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const x = j.x + Math.cos(a) * 1.3, z = j.z + Math.sin(a) * 1.3;
      if (this.bloque(x, z, RAYON_FUSEE, true, true)) continue;
      f.x = x;
      f.z = z;
      f.vx = f.vz = 0;
      f.angle = Math.atan2(j.x - x, j.z - z) + Math.PI / 2;
      f.objet.position.set(x, SOL, z);
      this.fuseeAppelee = true;
      this.etincelles(x, SOL + 0.3, z, [hex(PAL.cyan), 0xffffff, hex(PAL.jaune)], 18, 0.8);
      return;
    }
    ui.afficherMessage('Pas la place de faire venir la fusée ici.');
  }

  garerMiniFusee(x: number, z: number, angle: number) {
    this.fusee = new MiniFusee(x, z, angle);
    this.scene.add(this.fusee.objet);
  }

  /**
   * Le joueur saute sur la selle, puis décollage de fou furieux : la fusée tremble, s'arrache du sol
   * en vrillant dans un nuage de poussière et de flammes, et fait parfois un backflip avant de se stabiliser.
   */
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
    // Vibrations au sol, flammes qui grossissent
    await animer(0.7, (k) => {
      f.flammeDecollage(0.4 + k);
      f.objet.position.x = f.x + (Math.random() - 0.5) * 0.06 * k;
      this.secousse = 0.4 * k;
      for (let i = 0; i < 2; i++) this.poussiere1(f.x, f.z);
    });
    // Arrachement en vrille, avec un backflip une fois sur deux
    if (Math.random() < 0.5) f.flip = 0.001;
    const angle0 = f.angle;
    const arcEnCiel = [0xff3b3b, 0xff8a1f, 0xffe03a, 0x45f07a, 0x2fe6ff, 0x9b5cff];
    await animer(1.1, (k) => {
      f.altitude = lisse(k);
      f.angle = angle0 + lisse(k) * Math.PI * 2;
      f.flammeDecollage(1.4 - k * 0.6);
      this.secousse = 0.4 * (1 - k);
      const p = f.tuyere();
      this.etincelles(p.x, p.y, p.z, f.flip > 0 ? arcEnCiel : [0x9a9aa2, hex(PAL.orange), hex(PAL.jaune)], 2, -0.5);
    });
    f.angle = angle0;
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
    const place = cotes.find((p) => !this.bloque(p.x, p.z, RAYON_JOUEUR, true, true));
    if (!place) return ui.afficherMessage('Pas la place de se poser ici.');
    this.cinematique = true;
    f.vx = f.vz = 0;
    await animer(0.7, (k) => {
      f.altitude = 1 - lisse(k);
      f.flammeDecollage(0.6 * (1 - k));
    });
    for (let i = 0; i < 6; i++) this.poussiere1(f.x, f.z);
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

  private piloter(dt: number) {
    const f = this.fusee!;
    if (clavier.pressee('KeyF')) {
      this.descendre();
      return;
    }
    const poussee = f.piloter(dt, (x, z) => this.bloque(x, z, RAYON_FUSEE));
    this.joueur.x = f.x;
    this.joueur.z = f.z;
    ui.montrerInvite(null);
    if ((poussee > 0 && Math.random() < 0.6) || f.flip > 0) {
      const p = f.tuyere();
      const c = f.flip > 0 ? [0xff3b3b, 0xffe03a, 0x45f07a, 0x2fe6ff, 0x9b5cff] : [hex(PAL.orange), hex(PAL.jaune), 0xffffff];
      this.etincelles(p.x, p.y, p.z, c, f.flip > 0 ? 3 : 1, -0.5);
    }
  }

  /** Un petit nuage de poussière lunaire autour de (x, z). */
  private poussiere1(x: number, z: number) {
    const a = Math.random() * Math.PI * 2, r = 0.4 + Math.random() * 0.8;
    this.etincelles(x + Math.cos(a) * r, SOL + 0.05, z + Math.sin(a) * r, [0xb5b5bc, 0x9a9aa2, 0xd9d9de], 2, 0.4);
  }

  // ---------------------------------------------------------------- PNJ et drones

  private creerPnj() {
    const h = HUB, d26 = domeParId('2026'), d46 = domeParId('2046');
    const defs: DefPnj[] = [
      { id: 'margot', nom: 'Margot, robot guide', x: h.cx - 7, z: h.cy + 1, rayon: 4, hologramme: false, couleurs: { tenue: hex(PAL.orange), peau: 0xf1c7a0, cheveux: 0x6b3a1e, chapeau: hex(PAL.orange) } },
      { id: 'sacha', nom: 'Sacha, petit robot', x: h.cx + 7, z: h.cy - 2, rayon: 4, hologramme: false, couleurs: { tenue: hex(PAL.vert), peau: 0xc98d63, cheveux: 0x1d1a16, pantalon: 0x2a5aa8 } },
      { id: 'okafor', nom: 'Pr Okafor, robot savant', x: h.cx + 1, z: h.cy - 10, rayon: 3, hologramme: false, couleurs: { tenue: 0xf2f4f7, peau: 0x7a4e2d, cheveux: 0xd9d9de } },
      { id: 'ines', nom: 'Inès, robot technicienne', x: d26.cx - 3, z: d26.cy - 1, rayon: 2.5, hologramme: false, couleurs: { tenue: hex(PAL.magenta), peau: 0xe8b48a, cheveux: 0x2a1a12 } },
      { id: 'touriste2046', nom: 'Robot touriste', x: d46.cx + 2.5, z: d46.cy + 2, rayon: 3, hologramme: false, couleurs: { tenue: hex(PAL.violet), peau: 0xf1c7a0, cheveux: 0xe6d9ff, pantalon: 0xf2f4f7 } },
    ];
    const t = textesPnj as { indicesLune: Record<string, string>; pnj: Record<string, string[]> };
    for (const def of defs) {
      const p = new Pnj(def);
      this.pnjs.push(p);
      this.scene.add(p.objet);
      const portrait = portraitRobot(def.couleurs.tenue);
      let tour = 0;
      this.interactifs.push({
        get x() {
          return p.x;
        },
        get z() {
          return p.z;
        },
        rayon: 1.7,
        texte: `Parler à ${def.nom.split(',')[0]}`,
        actif: () => true,
        agir: () => {
          // Une réplique personnelle (sur l'époque), puis un indice selon l'avancement
          const perso = t.pnj[def.id][tour++ % t.pnj[def.id].length];
          const indice = t.indicesLune[etape()];
          return this.jouerRepliques([
            { qui: def.nom, texte: perso, portrait },
            { qui: def.nom, texte: indice, portrait },
          ]);
        },
      });
    }
  }

  /**
   * Bug dans la matrice : un chat photoréaliste, dehors, sans casque, juste devant la paroi sud du hub.
   * Au clic, il bêle. CHÈVRE-TRACK le suit comme « Minou, chèvre astronaute ».
   */
  private creerChat() {
    // Premier point libre de régolithe juste au sud de la paroi du hub (visible à travers la vitre)
    let lieu = { x: HUB.cx, z: HUB.cy + HUB.r + 3 };
    for (const deg of [105, 75, 120, 60, 135, 45, 150, 30]) {
      const a = (deg * Math.PI) / 180;
      const p = { x: HUB.cx + Math.cos(a) * (HUB.r + 2.6), z: HUB.cy + Math.sin(a) * (HUB.r + 2.6) };
      if ([[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].every(([dx, dz]) => !this.bloqueDehors(p.x + dx, p.z + dz))) {
        lieu = p;
        break;
      }
    }
    const chat = new Chat(lieu, (x, z) => this.bloqueDehors(x, z) || Math.hypot(x - lieu.x, z - lieu.z) > 3.2);
    courberScene(chat.objet);
    this.scene.add(chat.objet);
    this.chat = chat;
    this.suivies.push({ chevre: chat, nom: 'Minou', espece: 'Chèvre astronaute', get x() { return chat.x; }, get z() { return chat.z; }, capteurs: chat.capteurs });
    // Clic sur le chat : il bêle (tant que la carabine n'est pas sortie)
    const rayon = new THREE.Raycaster(), souris = new THREE.Vector2(), c = new THREE.Vector3();
    this.renderer.domElement.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.tir.actif) return;
      const r = this.renderer.domElement.getBoundingClientRect();
      souris.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      rayon.setFromCamera(souris, this.camera);
      c.copy(chat.centre);
      c.y -= chute(c.x, c.z);
      if (rayon.ray.distanceToPoint(c) < 0.6) {
        beler();
        chat.surprendre();
        (window as unknown as { __bele: number }).__bele = ((window as unknown as { __bele?: number }).__bele ?? 0) + 1;
      }
    });
  }

  /** Pupitre CHÈVRE-TRACK dans le hub, près des chèvres : écran 3D en direct, et la console s'ouvre avec E. */
  private creerBorneChevreTrack() {
    chevreTrack.attacher();
    const x = HUB.cx + 8.5, z = HUB.cy + 9.2;
    const pupitre = M.consoleChevreTrack();
    pupitre.groupe.position.set(x, SOL, z);
    this.monde.racine.add(pupitre.groupe);
    this.ecranPupitre = pupitre;
    this.ajouterObstacle(x - 0.5, z, 0.55);
    this.ajouterObstacle(x + 0.5, z, 0.55);
    this.interactifs.push({ x, z: z + 1.1, rayon: 1.6, texte: 'Utiliser la console CHÈVRE-TRACK', actif: () => true, agir: () => chevreTrack.ouvrir() });
  }

  /**
   * CHÈVRE-TRACK : quand un collier passe en alerte, un drone de secours décolle du hub,
   * vient au-dessus de la chèvre, recharge son oxygène ou l'apaise, puis repart.
   */
  private majSecours(dt: number) {
    for (const s of this.suivies) {
      const c = s.chevre, cap = c.capteurs;
      let sec = this.secours.get(c);
      if (cap.alerte && !sec) {
        const drone = M.drone(hex(PAL.cyan));
        courberScene(drone);
        this.scene.add(drone);
        sec = { drone, t: 0, phase: 'arrivee', depart: new THREE.Vector3(HUB.cx, 7, HUB.cy) };
        this.secours.set(c, sec);
        chevreTrack.journal(`${s.nom} : ${cap.alerte} → drone de secours envoyé`);
      }
      if (!sec) continue;
      sec.t += dt;
      const au = Game.tmpA.set(c.x, (c.astronaute ? 0 : SOL) + 2.2, c.z);
      if (sec.phase === 'arrivee') {
        const k = Math.min(1, sec.t / 2.5);
        sec.drone.position.lerpVectors(sec.depart, au, lisse(k));
        if (k >= 1) {
          sec.phase = 'soin';
          sec.t = 0;
          if (cap.o2 < 60) cap.recharge = true;
          cap.calmer = true;
        }
      } else if (sec.phase === 'soin') {
        sec.drone.position.copy(au).add(Game.tmpB.set(Math.sin(sec.t * 3) * 0.1, Math.sin(sec.t * 5) * 0.05, 0));
        if (Math.random() < 0.5) this.etincelles(c.x, au.y - 0.6, c.z, [hex(PAL.cyan), 0xffffff], 1, -0.8);
        if (!cap.alerte) {
          sec.phase = 'depart';
          sec.t = 0;
          sec.depart.copy(sec.drone.position);
          chevreTrack.journal(`${s.nom} : constantes revenues à la normale, le drone repart`);
        }
      } else {
        sec.drone.position.copy(sec.depart).add(Game.tmpB.set(0, sec.t * sec.t * 6, 0));
        if (sec.t > 2) {
          sec.drone.removeFromParent();
          this.secours.delete(c);
        }
      }
      sec.drone.rotation.y += dt * 4;
    }
    chevreTrack.update(dt, this.suivies, this.ecranPupitre);
  }

  /** Chèvres et biquettes spatiales dans les dômes, chèvres astronautes dehors. */
  private creerChevres() {
    const d36 = domeParId('2036'), d46 = domeParId('2046');
    const troupeaux: [string, { x: number; z: number }, number, number, boolean, boolean?][] = [
      // Dehors, sur le régolithe : des chèvres astronautes en combinaison (près du drapeau, de l'atterrisseur, du radiotélescope)
      ['Chèvre astronaute', { x: 14, z: 97 }, 4, 3, true, true],
      ['Chèvre astronaute', { x: 118, z: 70 }, 4, 3, true, true],
      ['Chèvre astronaute', { x: 20, z: 8 }, 5, 2, true, true],
      // nom, lieu, rayon de promenade, nombre, spatiales ?
      ['Chèvre spatiale', { x: HUB.cx + 5, z: HUB.cy + 9 }, 3.5, 1, true],
      ['Biquette spatiale', { x: HUB.cx + 5, z: HUB.cy + 9 }, 3.5, 1, true],
      ['Chèvre spatiale', { x: d36.cx, z: d36.cy + 3 }, 4, 1, true],
      ['Biquette spatiale', { x: d36.cx, z: d36.cy + 3 }, 4, 2, true],
      ['Chèvre spatiale', { x: d46.cx - 2, z: d46.cy + 3 }, 3, 1, true],
    ];
    const t = textesChevres as { terre: string[]; lune: string[] };
    let graine = 1;
    const PRENOMS = ['Neil', 'Buzz', 'Youri', 'Valentina', 'Thomas', 'Claudie', 'Sally', 'Mae', 'Jean-Loup', 'Sophie', 'Alexander', 'Samantha', 'Chris', 'Peggy'];
    for (const [nom, lieu, rayon, nombre, spatiale, astronaute] of troupeaux) {
      for (let i = 0; i < nombre; i++) {
        const c = new Chevre(nom, lieu, rayon, nom.startsWith('Biquette'), spatiale, graine++, astronaute ?? false);
        this.chevres.push(c);
        this.scene.add(c.objet);
        const prenom = PRENOMS[(graine - 2) % PRENOMS.length];
        this.suivies.push({ chevre: c, nom: prenom, espece: nom, get x() { return c.x; }, get z() { return c.z; }, capteurs: c.capteurs });
        const portrait = portraitChevre(spatiale);
        this.interactifs.push({
          get x() {
            return c.x;
          },
          get z() {
            return c.z;
          },
          rayon: 1.3,
          texte: `Caresser ${PRENOMS[(graine - 2) % PRENOMS.length]} (${nom.toLowerCase()})`,
          actif: () => true,
          agir: () => {
            const lignes = spatiale ? t.lune : t.terre;
            this.etincelles(c.x, SOL + 1, c.z, [0xff3fa4, 0xffffff], 4, 1);
            return this.jouerRepliques([{ qui: nom, texte: lignes[Math.floor(Math.random() * lignes.length)], portrait }]);
          },
        });
      }
    }
  }

  /** Drones de surveillance qui patrouillent en hauteur : de la verticalité sans cacher le joueur. */
  private creerDrones() {
    const couleurs = [PAL.cyan, PAL.jaune, PAL.orange, PAL.cyan, PAL.magenta, PAL.vert, PAL.violet];
    const lieux = [HUB, HUB, ...DOMES.filter((d) => d.id !== 'final')];
    lieux.forEach((d, i) => {
      const objet = M.drone(hex(couleurs[i % couleurs.length]));
      this.scene.add(objet);
      const pigeon = TirAuPigeon.ajouterPigeon(this.scene);
      this.drones.push({ objet, pigeon, x: d.cx, z: d.cy, r: d.id === 'hub' ? (i ? 13 : 6.5) : d.r * 0.55, h: 3.3 + (i % 2) * 0.4, v: (i % 2 ? -1 : 1) * (0.25 + i * 0.03), a: i * 1.3, phase: i * 1.3, mort: 0, estPigeon: false });
    });
    this.tir = new TirAuPigeon(this.scene, this.camera, this.renderer.domElement, this.drones, this.joueur, (x, y, z, c, n, vy) => this.etincelles(x, y, z, c, n, vy));
  }

  // ---------------------------------------------------------------- Caméra, coupoles, ciel

  private static tmpA = new THREE.Vector3();
  private static tmpB = new THREE.Vector3();
  private static DECALAGE_SOLEIL = new THREE.Vector3(-7, 24, 5);

  private majCamera(dt: number) {
    if (params.has('vue')) return;
    if (this.suivre) this.cible.lerp(Game.tmpA.set(this.joueur.x, SOL, this.joueur.z), 1 - Math.exp(-dt * 8));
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
    this.camera.position.copy(this.cible).addScaledVector(DECALAGE_CAMERA, this.zoom).add(Game.tmpB.set((Math.random() - 0.5) * s, 0, (Math.random() - 0.5) * s));
    this.camera.lookAt(this.cible);
    this.soleil.position.copy(this.cible).addScaledVector(Game.DECALAGE_SOLEIL, this.zoom);
    this.soleil.target.position.copy(this.cible);
    // La courbure est centrée sur le point regardé (au sol) ; le ciel suit la caméra
    COURBURE.uCentreCourbe.value.set(this.cible.x, SOL, this.cible.z);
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

  /** Vrai si un cercle de rayon `r` en (x, z) touche une case bloquante, un décor ou la fusée. */
  private bloque(x: number, z: number, r: number, eviterCratere = false, sansFusee = false) {
    const f = this.fusee;
    if (f && !f.pilotee && !sansFusee && Math.hypot(x - f.x, z - f.z) < r + 0.5) return true;
    for (let ty = Math.floor(z - r); ty <= Math.floor(z + r); ty++) {
      for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
        const n = this.carte.nature[ty]?.[tx];
        if (n === undefined || n === Nature.Vide || n === Nature.Mur || n === Nature.Porte || (eviterCratere && n === Nature.Gouffre)) return true;
      }
    }
    return this.monde.obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < r + o.r);
  }

  /** Les chèvres astronautes restent dehors, sur le régolithe, loin du cratère. */
  private bloqueDehors(x: number, z: number) {
    for (let ty = Math.floor(z - 0.4); ty <= Math.floor(z + 0.4); ty++)
      for (let tx = Math.floor(x - 0.4); tx <= Math.floor(x + 0.4); tx++) if (this.carte.nature[ty]?.[tx] !== Nature.Vide) return true;
    const cr = this.carte.cratere;
    return Math.hypot(x - cr.x, z - cr.z) < cr.r * 2;
  }

  /** Le centre du joueur est au-dessus du noir du cratère (pas sur les marches du bord). */
  private dansLeVide() {
    const cr = this.carte.cratere;
    const dx = this.joueur.x - cr.x, dz = this.joueur.z - cr.z;
    return Math.hypot(dx, dz) < cr.rayonEn(Math.atan2(dz, dx)) * 0.72;
  }

  /** Chute dans l'abîme : on tombe en tournoyant… et le fond du trou réserve une surprise. */
  private async tomber() {
    this.chute = true;
    this.cinematique = true;
    this.suivre = false;
    const j = this.joueur, y0 = SOL;
    await animer(1.8, (k) => {
      j.objet.position.y = y0 - 14 * k * k;
      j.objet.rotation.set(k * 9, k * 6, k * 4);
    });
    (window as unknown as { __rickroll: boolean }).__rickroll = true;
    ui.enDialogue = true;
    await rickroll();
    ui.enDialogue = false;
    // Réapparition au bord du cratère, côté hub
    const cr = this.carte.cratere;
    this.etincelles(cr.x - cr.r - 1.6, SOL + 0.5, cr.z, [hex(PAL.cyan), 0xffffff], 12);
    j.objet.rotation.set(0, 0, 0);
    j.placerEn(cr.x - cr.r - 1.6, cr.z);
    this.suivre = true;
    this.cinematique = false;
    this.chute = false;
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
    courberScene(this.anthica.objet); // la courbure est appliquée une fois, à l'ajout
    this.scene.add(this.anthica.objet);
    return this.anthica;
  }

  majCommandes() {
    if (this.enVol) return ui.majCommandes(['ZQSD : piloter', 'Espace : turbo (backflip !)', 'F : descendre'], true);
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
    await this.jouerRepliques(dialogue(id));
  }

  /** Joue une suite de répliques construite à la volée (PNJ). */
  async jouerRepliques(repliques: Replique[]) {
    await ui.dialogue(repliques, (action) => this.executerAction(action));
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
    this.interactifs.push({ x: cr.x, z: cr.z, rayon: cr.r + 1.8, texte: 'Examiner le cratère', actif: () => !progression.a('ia'), agir: () => this.jouer('gouffre-2026') });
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
  private static geoFilante = new THREE.BoxGeometry(9, 0.35, 0.35);
  private static materiauxParticules = new Map<number, THREE.MeshBasicMaterial>();

  /** Un seul matériau par couleur, partagé par toutes les particules (GreenSkill). */
  private static materiauParticule(couleur: number) {
    let m = Game.materiauxParticules.get(couleur);
    if (!m) {
      m = new THREE.MeshBasicMaterial({ color: couleur, toneMapped: false });
      Game.materiauxParticules.set(couleur, m);
    }
    return m;
  }

  /** Petits cubes lumineux projetés (gravité lunaire : ils retombent lentement). `vy` : vitesse verticale de base. */
  etincelles(x: number, y: number, z: number, couleurs: number[], nombre = 6, vy = 1) {
    for (let i = 0; i < nombre; i++) {
      const mesh = new THREE.Mesh(Game.cubeParticule, Game.materiauParticule(couleurs[i % couleurs.length]));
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
        p.mesh.removeFromParent(); // le matériau est partagé : on ne le détruit pas
        this.particules.splice(i, 1);
      }
    }
  }

  // ---------------------------------------------------------------- Outils de test

  private positionDepart() {
    // Départ sur le socle d'arrivée du hub ; ?zone=2016 permet de démarrer dans un dôme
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
