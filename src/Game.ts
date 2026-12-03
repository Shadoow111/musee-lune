// Le jeu : scène 3D, lumière, caméra fixe en 3/4, boucle principale, collisions et interactions.
// Le contenu propre à chaque dôme est dans src/domes/.

import * as THREE from 'three';
import { construireCarte, Nature, domeParId, type Carte } from './world/MapBuilder';
import { construireMonde, SOL, DEPART_HUB, type Monde } from './world/WorldRenderer';
import { construireTerre, TERRE, type ZoneTerre } from './world/Terre';
import { DOMES, HUB } from './world/mapData';
import { PAL } from './world/palette';
import * as M from './world/models';
import { hex } from './engine/voxel';
import { clavier } from './engine/Input';
import { animer, attendre, lisse, majAnimations } from './engine/anim';
import { COURBURE, courberScene, sansCourbure } from './engine/courbure';
import { Player, RAYON_JOUEUR } from './entities/Player';
import { Anthica } from './entities/Anthica';
import { Lanceur, type Plateforme } from './entities/Lanceur';
import { Pnj, type DefPnj } from './entities/Pnj';
import { Chevre } from './entities/Chevre';
import textesChevres from './data/chevres.json';
import { Teleporteur } from './systems/Teleport';
import { ui } from './ui/Interface';
import { portraitPnj, portraitChevre } from './ui/portraits';
import { dialogue, type Replique } from './systems/DialogueManager';
import { progression } from './systems/Progress';
import { installerDomes } from './domes';
import type { Interactif, Jeu } from './domes/Jeu';
import textesPnj from './data/pnj.json';

interface Particule { mesh: THREE.Mesh; v: THREE.Vector3; vie: number }
interface EtoileFilante { mesh: THREE.Mesh; v: THREE.Vector3; vie: number }
interface Drone { objet: THREE.Object3D; x: number; z: number; r: number; h: number; v: number; phase: number }

const DECALAGE_CAMERA = new THREE.Vector3(0, 11.5, 8.5);
const params = new URLSearchParams(location.search);
const CLE_PAD = 'musee-lune-pad';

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
  private terre!: ZoneTerre;
  joueur!: Player;
  anthica: Anthica | null = null;
  private lanceur!: Lanceur;
  private pads!: Record<string, Plateforme>;
  private teleporteur!: Teleporteur;
  private pnjs: Pnj[] = [];
  private chevres: Chevre[] = [];
  private drones: Drone[] = [];
  private filantes: EtoileFilante[] = [];
  private interactifs: Interactif[] = [];
  private particules: Particule[] = [];
  private actions = new Map<string, ((valeur: string) => Promise<void> | void)[]>();

  private cible = new THREE.Vector3(); // point regardé par la caméra
  private suivre = true;
  private secousse = 0;
  private cinematique = false;
  private surTerre = false;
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
    this.terre = construireTerre();
    this.scene.add(this.monde.racine, this.monde.ciel, this.terre.racine);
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
    this.creerFusee();
    this.creerPnj();
    this.creerChevres();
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
    for (const d of this.drones) {
      const a = d.phase + t * d.v;
      d.objet.position.set(d.x + Math.cos(a) * d.r, d.h + Math.sin(t * 2 + d.phase) * 0.12, d.z + Math.sin(a) * d.r);
      d.objet.rotation.y = -a;
    }
    this.terre.ocean.position.y = SOL - 0.35 + Math.sin(t * 0.8) * 0.04;
    if (!this.surTerre) this.majCiel(dt);

    if (!this.libre) {
      this.joueur.immobile();
      ui.montrerInvite(null);
    } else {
      this.joueur.update(dt, clavier.direction(), (x, z) => this.bloque(x, z, RAYON_JOUEUR));
      if (!this.chute && this.dansLeVide()) this.tomber();
      if (this.attendreRelache && !clavier.enfoncee('KeyE')) this.attendreRelache = false;
      const proche = this.interactifProche();
      ui.montrerInvite(proche?.texte ?? null);
      if (proche && !this.attendreRelache && clavier.pressee('KeyE')) proche.agir();
    }
    for (const p of this.pnjs) p.update(dt, this.joueur, (x, z) => this.bloque(x, z, 0.3, true));
    for (const c of this.chevres) c.update(dt, (x, z) => this.bloque(x, z, 0.3, true));
    this.lanceur.update(t);
    this.anthica?.update(dt, this.joueur);
    this.teleporteur.update(dt, this.libre && !this.surTerre && progression.a('teleporteur'), this.joueur);

    this.majCamera(dt);
    this.majCoupoles(dt);
    if (++this.images % 20 === 0) courberScene(this.scene); // nouveaux objets (Anthica, effets…)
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
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(9, 0.35, 0.35), sansCourbure(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, fog: false, toneMapped: false })));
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
        f.mesh.geometry.dispose();
        this.filantes.splice(i, 1);
      }
    }
  }

  // ---------------------------------------------------------------- La grande fusée et ses voyages

  private creerFusee() {
    const d16 = domeParId('2016'), d26 = domeParId('2026');
    this.pads = {
      '2016': { id: '2016', nom: 'Lune · dôme 2016', x: d16.cx, z: d16.cy - 1, surTerre: false },
      '2026': { id: '2026', nom: 'Lune · dôme 2026', x: d26.cx, z: d26.cy + 4.5, surTerre: false },
      terre: { id: 'terre', nom: 'Terre · Cap Canaveral', x: TERRE.x, z: TERRE.z, surTerre: true },
    };
    let padSauve = '2016';
    try {
      padSauve = localStorage.getItem(CLE_PAD) ?? '2016';
    } catch {
      /* pas de sauvegarde */
    }
    this.lanceur = new Lanceur(this.pads[padSauve] ?? this.pads['2016']);
    this.scene.add(this.lanceur.objet);
    const L = this.lanceur;
    this.interactifs.push({
      get x() {
        return L.pad.x;
      },
      get z() {
        return L.pad.z + 0.4;
      },
      rayon: 2.9,
      get texte() {
        return progression.a('fusee') ? 'Monter dans la fusée' : 'Examiner la fusée';
      },
      actif: () => true,
      agir: async () => {
        if (!progression.a('fusee')) return this.jouer('fusee');
        const destinations = Object.values(this.pads).filter((p) => p.id !== L.pad.id);
        const choix = await ui.choix('Destination ?', destinations.map((p) => ({ id: p.id, texte: p.nom })));
        this.attendreRelache = true;
        if (choix) await this.voyager(this.pads[choix]);
      },
    });
  }

  /** Décollage, voyage, atterrissage : le joueur est dans la fusée. */
  private async voyager(dest: Plateforme) {
    const L = this.lanceur, j = this.joueur;
    this.cinematique = true;
    // Le joueur monte à bord
    const depart = { x: j.x, z: j.z };
    await animer(0.6, (k) => {
      j.placerEn(depart.x + (L.pad.x - depart.x) * k, depart.z + (L.pad.z + 0.3 - depart.z) * k);
      j.objet.scale.setScalar(1 - k * 0.9);
    });
    j.objet.visible = false;
    const zoomAvant = this.zoomCible;
    this.zoomCible = 2.6;
    this.suivre = false;

    // Décollage de fou furieux : la fusée vibre, s'arrache du sol, part en vrille,
    // fait parfois un ou deux backflips, et file dans le ciel avec des flammes arc-en-ciel.
    const p0 = L.pad;
    await animer(0.9, (k) => {
      L.poussee = 0.3 + k * 0.7;
      L.pivot.rotation.set((Math.random() - 0.5) * 0.05 * k, 0, (Math.random() - 0.5) * 0.05 * k);
      this.secousse = 0.5 * k;
      for (let i = 0; i < 3; i++) this.fumee(p0.x, p0.z);
    });
    const flips = Math.random() < 0.6 ? 1 + Math.floor(Math.random() * 2) : 0;
    await this.acrobaties(p0, 3.6, flips, (k) => 55 * k * k * (3 - 2 * k) * k);
    L.arcEnCiel = false;

    // Voyage : écran de transition, pendant lequel on change de monde
    await ui.transition(dest.surTerre ? 'Cap sur la Terre. 384 400 km. Attachez vos ceintures.' : `Retour vers la Lune : ${dest.nom.split('· ')[1]}.`, () => {
      L.poser(dest);
      L.altitude = 50;
      this.environnement(dest.surTerre);
      j.placerEn(dest.x, dest.z + 0.3);
      this.cible.set(dest.x, SOL + 50 * 0.35, dest.z);
      if (this.anthica) {
        // Anthica ne peut pas quitter la base : elle attend au pied de la fusée, sur la Lune
        this.anthica.objet.visible = !dest.surTerre;
        this.anthica.placerEn(dest.x + 1.5, dest.z + 2.5);
      }
      this.majCommandes();
    });

    // Atterrissage (avec, une fois sur trois, un backflip de célébration avant de se poser)
    const flipArrivee = Math.random() < 0.35 ? 1 : 0;
    await this.acrobaties(dest, 3.4, flipArrivee, (k) => 50 * Math.pow(1 - k, 3), true);
    L.arcEnCiel = false;
    L.pivot.rotation.set(0, 0, 0);
    L.altitude = 0;
    L.poussee = 0;
    this.secousse = 0.25;
    for (let i = 0; i < 4; i++) this.fumee(dest.x, dest.z);
    try {
      localStorage.setItem(CLE_PAD, dest.id);
    } catch {
      /* pas de sauvegarde */
    }

    // Le joueur ressort au pied de la fusée
    j.objet.visible = true;
    await animer(0.6, (k) => {
      j.placerEn(dest.x, dest.z + 0.3 + k * 2.4);
      j.objet.scale.setScalar(0.1 + k * 0.9);
    });
    j.objet.scale.setScalar(1);
    this.zoomCible = zoomAvant;
    this.suivre = true;
    this.cinematique = false;
    this.attendreRelache = true;
    if (dest.surTerre && !progression.a('terre-vue')) {
      progression.poser('terre-vue');
      await this.jouer('terre-arrivee');
    }
  }

  /**
   * Vol acrobatique : `hauteur(k)` donne l'altitude (k de 0 à 1). La fusée vrille, et fait `flips`
   * backflips complets au milieu du vol. `arrivee` : on se pose (fumée à la fin, pas au début).
   */
  private acrobaties(pad: Plateforme, duree: number, flips: number, hauteur: (k: number) => number, arrivee = false) {
    const L = this.lanceur;
    const vrille = (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 2) * Math.PI;
    let prochaine = 0;
    return animer(duree, (k) => {
      L.altitude = hauteur(k);
      L.poussee = arrivee ? 0.5 + 0.5 * (1 - k * 0.5) : 1;
      // Backflips entre 25 % et 65 % du vol (rotation autour de l'axe x du pivot)
      const fk = THREE.MathUtils.clamp(arrivee ? (k - 0.05) / 0.35 : (k - 0.25) / 0.4, 0, 1); // à l'arrivée : en haut, loin du sol
      const flip = flips * Math.PI * 2 * lisse(fk);
      L.arcEnCiel = fk > 0 && fk < 1 && flips > 0;
      const tremble = (1 - k) * 0.04;
      L.pivot.rotation.set(-flip + (Math.random() - 0.5) * tremble, (arrivee ? 1 - k : k) * vrille, (Math.random() - 0.5) * tremble);
      this.secousse = arrivee ? 0.2 * k : 0.45 * (1 - k);
      this.cible.set(pad.x, SOL + L.altitude * 0.35, pad.z);
      // Traînée de flammes et d'étincelles (arc-en-ciel pendant les figures)
      if ((prochaine -= 1) <= 0) {
        prochaine = 2;
        const p = L.tuyere();
        const couleurs = L.arcEnCiel ? [0xff3b3b, 0xffe03a, 0x45f07a, 0x2fe6ff, 0x9b5cff] : [hex(PAL.orange), hex(PAL.jaune), 0xffffff];
        this.etincelles(p.x, p.y, p.z, couleurs, 3, -1);
      }
      if ((arrivee ? k > 0.75 : k < 0.35) && Math.random() < 0.9) this.fumee(pad.x, pad.z);
    });
  }

  /** Lune ou Terre : ciel, brouillard et lumière. */
  private environnement(terre: boolean) {
    this.surTerre = terre;
    const fond = new THREE.Color(terre ? 0x8fc7ff : PAL.fond);
    this.scene.background = fond;
    (this.scene.fog as THREE.Fog).color.copy(fond);
    this.monde.ciel.visible = !terre;
    this.ciel.color.set(terre ? 0xcfe6ff : 0xb9c8ff);
    this.ciel.groundColor.set(terre ? 0x6a8a4a : 0x2a2a33);
    this.ciel.intensity = terre ? 1.4 : 0.9;
    this.soleil.color.set(terre ? 0xfff2d6 : 0xfff6e8);
    this.soleil.intensity = terre ? 2.6 : 2.1;
    COURBURE.uCourbure.value = terre ? 0.006 : 0.012;
  }

  /** Nuage de fumée et de poussière au pied de la fusée. */
  private fumee(x: number, z: number) {
    const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 1.5;
    this.etincelles(x + Math.cos(a) * r, SOL + 0.2, z + Math.sin(a) * r, [0xd9d9de, 0xb5b5bc, 0xf2f4f7], 2, 0.6);
  }

  // ---------------------------------------------------------------- PNJ et drones

  private creerPnj() {
    const h = HUB, d26 = domeParId('2026'), d46 = domeParId('2046');
    const defs: DefPnj[] = [
      { id: 'margot', nom: 'Margot, guide', x: h.cx - 7, z: h.cy + 1, rayon: 4, hologramme: true, couleurs: { tenue: hex(PAL.orange), peau: 0xf1c7a0, cheveux: 0x6b3a1e, chapeau: hex(PAL.orange) } },
      { id: 'sacha', nom: 'Sacha, 9 ans', x: h.cx + 7, z: h.cy - 2, rayon: 4, hologramme: true, couleurs: { tenue: hex(PAL.vert), peau: 0xc98d63, cheveux: 0x1d1a16, pantalon: 0x2a5aa8 } },
      { id: 'okafor', nom: 'Pr Okafor', x: h.cx + 1, z: h.cy - 10, rayon: 3, hologramme: true, couleurs: { tenue: 0xf2f4f7, peau: 0x7a4e2d, cheveux: 0xd9d9de } },
      { id: 'ines', nom: 'Inès, technicienne', x: d26.cx - 3, z: d26.cy - 1, rayon: 2.5, hologramme: true, couleurs: { tenue: hex(PAL.magenta), peau: 0xe8b48a, cheveux: 0x2a1a12 } },
      { id: 'touriste2046', nom: 'Touriste de 2046', x: d46.cx + 2.5, z: d46.cy + 2, rayon: 3, hologramme: true, couleurs: { tenue: hex(PAL.violet), peau: 0xf1c7a0, cheveux: 0xe6d9ff, pantalon: 0xf2f4f7 } },
      { id: 'dolores', nom: 'Dolores, technicienne du pas de tir', x: TERRE.x + 3, z: TERRE.z + 6, rayon: 4, hologramme: false, couleurs: { tenue: 0xff8a1f, peau: 0xb07850, cheveux: 0x1d1a16, chapeau: 0xf2f4f7 } },
      { id: 'malik', nom: 'Malik, journaliste', x: TERRE.x - 6, z: TERRE.z + 7, rayon: 4, hologramme: false, couleurs: { tenue: 0x2a5aa8, peau: 0xd9a77a, cheveux: 0x2a1a12, pantalon: 0x2a2d33 } },
      { id: 'touristeTerre', nom: 'Un touriste', x: TERRE.x + 11, z: TERRE.z + 9, rayon: 4, hologramme: false, couleurs: { tenue: 0xff3fa4, peau: 0xf1c7a0, cheveux: 0xc9a050, pantalon: 0xe8d6a8, chapeau: 0xffe03a } },
    ];
    const t = textesPnj as { indicesLune: Record<string, string>; indiceTerre: string; pnj: Record<string, string[]> };
    for (const def of defs) {
      const p = new Pnj(def);
      this.pnjs.push(p);
      this.scene.add(p.objet);
      const portrait = portraitPnj(def.couleurs, def.hologramme);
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
          const indice = def.hologramme ? t.indicesLune[etape()] : t.indiceTerre;
          return this.jouerRepliques([
            { qui: def.nom, texte: perso, portrait },
            { qui: def.nom, texte: indice, portrait },
          ]);
        },
      });
    }
  }

  /** Chèvres et biquettes sur Terre, chèvres et biquettes spatiales sur la Lune. */
  private creerChevres() {
    const d36 = domeParId('2036'), d46 = domeParId('2046');
    const troupeaux: [string, { x: number; z: number }, number, number, boolean][] = [
      // nom, lieu, rayon de promenade, nombre, spatiales ?
      ['Chèvre', { x: TERRE.x - 12, z: TERRE.z - 8 }, 7, 3, false],
      ['Biquette', { x: TERRE.x - 12, z: TERRE.z - 8 }, 7, 3, false],
      ['Chèvre spatiale', { x: HUB.cx + 5, z: HUB.cy + 9 }, 3.5, 1, true],
      ['Biquette spatiale', { x: HUB.cx + 5, z: HUB.cy + 9 }, 3.5, 1, true],
      ['Chèvre spatiale', { x: d36.cx, z: d36.cy + 3 }, 4, 1, true],
      ['Biquette spatiale', { x: d36.cx, z: d36.cy + 3 }, 4, 2, true],
      ['Chèvre spatiale', { x: d46.cx - 2, z: d46.cy + 3 }, 3, 1, true],
    ];
    const t = textesChevres as { terre: string[]; lune: string[] };
    let graine = 1;
    for (const [nom, lieu, rayon, nombre, spatiale] of troupeaux) {
      for (let i = 0; i < nombre; i++) {
        const c = new Chevre(nom, lieu, rayon, nom.startsWith('Biquette'), spatiale, graine++);
        this.chevres.push(c);
        this.scene.add(c.objet);
        const portrait = portraitChevre(spatiale);
        this.interactifs.push({
          get x() {
            return c.x;
          },
          get z() {
            return c.z;
          },
          rayon: 1.3,
          texte: `Caresser la ${nom.toLowerCase()}`,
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
      this.drones.push({ objet, x: d.cx, z: d.cy, r: d.id === 'hub' ? (i ? 13 : 6.5) : d.r * 0.55, h: 3.3 + (i % 2) * 0.4, v: (i % 2 ? -1 : 1) * (0.25 + i * 0.03), phase: i * 1.3 });
    });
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
  private bloque(x: number, z: number, r: number, eviterCratere = false) {
    if (Math.hypot(x - this.lanceur.pad.x, z - this.lanceur.pad.z) < r + 1.3) return true;
    if (x > TERRE.x - 200) {
      // Sur Terre : une zone rectangulaire autour du pas de tir
      if (Math.abs(x - TERRE.x) > TERRE.demi - r || Math.abs(z - TERRE.z) > TERRE.demi - r) return true;
      if (this.terre.rectangles.some((b) => x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1)) return true;
      return this.terre.obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < r + o.r);
    }
    for (let ty = Math.floor(z - r); ty <= Math.floor(z + r); ty++) {
      for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
        const n = this.carte.nature[ty]?.[tx];
        if (n === undefined || n === Nature.Vide || n === Nature.Mur || n === Nature.Porte || (eviterCratere && n === Nature.Gouffre)) return true;
      }
    }
    return this.monde.obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < r + o.r);
  }

  /** Le centre du joueur est au-dessus du noir du cratère (pas sur les marches du bord). */
  private dansLeVide() {
    const cr = this.carte.cratere;
    const dx = this.joueur.x - cr.x, dz = this.joueur.z - cr.z;
    return Math.hypot(dx, dz) < cr.rayonEn(Math.atan2(dz, dx)) * 0.72;
  }

  /** Chute dans l'abîme : on tombe en tournoyant… et on atterrit sur une vidéo bien connue. */
  private async tomber() {
    this.chute = true;
    this.cinematique = true;
    this.suivre = false;
    const j = this.joueur, y0 = SOL;
    await animer(1.8, (k) => {
      j.objet.position.y = y0 - 14 * k * k;
      j.objet.rotation.set(k * 9, k * 6, k * 4);
    });
    await ui.transition('Tu tombes. Longtemps. Très longtemps. Au fond, une mélodie familière…', () => {
      (window as unknown as { __rickroll: boolean }).__rickroll = true;
      if (!params.has('auto')) location.href = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
    });
    // (en test, ?auto : on remonte au bord du cratère au lieu de quitter la page)
    const cr = this.carte.cratere;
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
    this.scene.add(this.anthica.objet);
    return this.anthica;
  }

  majCommandes() {
    const extra = ['Molette : zoom'];
    if (progression.a('teleporteur') && !this.surTerre) extra.push('Clic : se téléporter');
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
