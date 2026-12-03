// Scène principale : la base lunaire, le joueur, les collisions, la caméra et les interactions.

import Phaser from 'phaser';
import { construireCarte, Nature, type Carte } from '../world/MapBuilder';
import { DOMES, HUB, CRATERES, DRAPEAU } from '../world/mapData';
import { T, TUILE } from '../world/textures';
import { ACCENT_ZONE, PAL } from '../world/palette';
import { Player } from '../entities/Player';
import { ui } from '../ui/Interface';
import { dialogue } from '../systems/DialogueManager';
import { progression } from '../systems/Progress';

/** Un point du décor avec lequel le joueur peut interagir (touche E). */
interface Interactif {
  x: number;
  y: number;
  rayon: number;
  texte: string;
  actif: () => boolean;
  agir: () => Promise<void> | void;
}

const domeParId = (id: string) => [HUB, ...DOMES].find((d) => d.id === id)!;

export class GameScene extends Phaser.Scene {
  carte!: Carte;
  calque!: Phaser.Tilemaps.TilemapLayer;
  joueur!: Player;
  obstacles!: Phaser.Physics.Arcade.StaticGroup;
  private interactifs: Interactif[] = [];
  private toucheE!: Phaser.Input.Keyboard.Key;
  private attendreRelacheE = false; // évite qu'un E qui ferme un dialogue en rouvre un autre
  private cinematique = false;

  constructor() {
    super('Game');
  }

  create() {
    this.carte = construireCarte();
    this.creerTilemap();
    this.obstacles = this.physics.add.staticGroup();
    this.creerDecorsExterieurs();
    this.creerDecorsHub();
    this.creerVerreDesDomes();

    const depart = this.positionDepart();
    this.joueur = new Player(this, depart.x, depart.y);
    this.physics.add.collider(this.joueur, this.calque);
    this.physics.add.collider(this.joueur, this.obstacles);

    const largeurPx = this.carte.largeur * T, hauteurPx = this.carte.hauteur * T;
    this.physics.world.setBounds(0, 0, largeurPx, hauteurPx);
    this.cameras.main
      .setBounds(0, 0, largeurPx, hauteurPx)
      .startFollow(this.joueur, true, 0.12, 0.12)
      .setRoundPixels(true)
      .setBackgroundColor(PAL.fond);

    this.toucheE = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.E);
    this.creerTelephone();
    this.creerObstaclesParlants();
    this.restaurerProgression();

    // L'interface HTML suit la taille du canvas.
    const caler = () => ui.caler(this.game.canvas);
    this.scale.on('resize', caler);
    addEventListener('resize', caler);
    this.time.delayedCall(0, caler);

    const params = new URLSearchParams(location.search);
    if (params.has('debug')) this.afficherDebug();
    if (params.has('vue')) {
      // Vue d'ensemble de toute la base (tests)
      this.cameras.main.stopFollow().setBounds(0, 0, 0, 0, false).setZoom(270 / hauteurPx).centerOn(largeurPx / 2, hauteurPx / 2);
    }

    if (!progression.a('intro')) {
      this.time.delayedCall(400, () => this.jouer('intro').then(() => progression.poser('intro')));
    }
  }

  update() {
    if (ui.enDialogue || this.cinematique) {
      this.joueur.setVelocity(0, 0);
      this.joueur.anims.stop();
      ui.montrerInvite(null);
      return;
    }
    this.joueur.update();

    if (this.attendreRelacheE && this.toucheE.isUp) this.attendreRelacheE = false;
    const proche = this.interactifProche();
    ui.montrerInvite(proche?.texte ?? null);
    if (proche && !this.attendreRelacheE && Phaser.Input.Keyboard.JustDown(this.toucheE)) proche.agir();
  }

  // ---------------------------------------------------------------- Interactions

  private interactifProche() {
    let meilleur: Interactif | null = null;
    let dMin = Infinity;
    for (const it of this.interactifs) {
      if (!it.actif()) continue;
      const d = Phaser.Math.Distance.Between(this.joueur.x, this.joueur.y - 3, it.x, it.y);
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
  }

  private creerTelephone() {
    const d = domeParId('2006');
    const x = d.cx * T, y = d.cy * T + 10;
    this.decor('vitrine-2006', x, y, { w: 24, h: 8 });
    const tel = this.add.image(x, y - 17, 'telephone').setOrigin(0.5, 1).setDepth(y + 1);
    const bulle = this.add.image(x, y - 38, 'bulle').setDepth(90001);

    // Tant qu'on n'a pas répondu, le téléphone sonne : écran qui clignote et bulle « ! ».
    const sonnerie = this.time.addEvent({
      delay: 450,
      loop: true,
      callback: () => tel.setTexture(tel.texture.key === 'telephone' ? 'telephone-allume' : 'telephone'),
    });
    this.tweens.add({ targets: bulle, y: bulle.y - 3, duration: 400, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    const raccrocher = () => {
      sonnerie.remove();
      bulle.destroy();
      tel.setTexture('telephone-allume');
    };
    if (progression.a('telephone')) raccrocher();

    this.interactifs.push({
      x, y: y - 4, rayon: 26,
      get texte() {
        return progression.a('telephone') ? 'Écouter le téléphone' : 'Décrocher le téléphone';
      },
      actif: () => true,
      agir: async () => {
        if (progression.a('telephone')) return this.jouer('telephone-veille');
        raccrocher();
        await this.jouer('telephone');
      },
    });
  }

  /** Portes verrouillées et gouffre : ils expliquent pourquoi on ne passe pas. */
  private creerObstaclesParlants() {
    for (const [id, cases] of Object.entries(this.carte.portes)) {
      const c = this.centreDe(cases);
      this.interactifs.push({ ...c, rayon: 36, texte: 'Examiner la porte', actif: () => !progression.a(`porte-${id}`), agir: () => this.jouer(`porte-${id}`) });
    }
    const g = this.centreDe(this.carte.gouffre);
    this.interactifs.push({ ...g, rayon: 44, texte: 'Examiner le gouffre', actif: () => !progression.a('fusee'), agir: () => this.jouer('gouffre-2026') });
  }

  private centreDe(cases: [number, number][]) {
    const x = cases.reduce((s, [cx]) => s + cx, 0) / cases.length;
    const y = cases.reduce((s, [, cy]) => s + cy, 0) / cases.length;
    return { x: x * T + T / 2, y: y * T + T / 2 };
  }

  /** Ouvre une porte : la caméra montre la porte, les panneaux disparaissent un à un. */
  async ouvrirPorte(id: string, anime: boolean) {
    const cases = this.carte.portes[id];
    if (!cases) return;
    progression.poser(`porte-${id}`);
    const retirer = ([x, y]: [number, number]) => {
      this.calque.putTileAt(TUILE.COULOIR, x, y);
      this.carte.nature[y][x] = Nature.Couloir;
    };
    if (!anime) return cases.forEach(retirer);

    this.cinematique = true;
    const cam = this.cameras.main;
    const centre = this.centreDe(cases);
    const attendre = (ms: number) => new Promise<void>((ok) => this.time.delayedCall(ms, ok));
    cam.stopFollow();
    cam.pan(centre.x, centre.y, 700, 'Sine.easeInOut');
    await attendre(800);

    const etincelles = this.add.particles(0, 0, 'particule', {
      speed: { min: 20, max: 70 }, lifespan: 450, scale: { start: 1, end: 0 },
      tint: [Phaser.Display.Color.HexStringToColor(PAL.porteClair).color, 0xffffff, Phaser.Display.Color.HexStringToColor(PAL.jaune).color],
      emitting: false,
    }).setDepth(90002);
    const tri = [...cases].sort((a, b) => a[0] + a[1] - (b[0] + b[1]));
    for (const c of tri) {
      retirer(c);
      etincelles.explode(5, c[0] * T + T / 2, c[1] * T + T / 2);
      await attendre(60);
    }
    cam.shake(150, 0.004);
    await attendre(500);
    cam.pan(this.joueur.x, this.joueur.y, 600, 'Sine.easeInOut');
    await attendre(650);
    cam.startFollow(this.joueur, true, 0.12, 0.12);
    this.time.delayedCall(1000, () => etincelles.destroy());
    this.cinematique = false;
  }

  private restaurerProgression() {
    for (const id of Object.keys(this.carte.portes)) {
      if (progression.a(`porte-${id}`)) this.ouvrirPorte(id, false);
    }
  }

  // ---------------------------------------------------------------- Construction

  private creerTilemap() {
    const map = this.make.tilemap({ data: this.carte.tuiles, tileWidth: T, tileHeight: T });
    const jeu = map.addTilesetImage('tuiles', 'tuiles', T, T, 0, 0)!;
    this.calque = map.createLayer(0, jeu, 0, 0)!.setDepth(-10);
    // Le vide lunaire, les parois, les portes et le gouffre bloquent le passage.
    this.calque.setCollision([TUILE.VIDE, TUILE.VIDE + 1, TUILE.VIDE + 2, TUILE.VIDE + 3, TUILE.MUR_HAUT, TUILE.MUR_FACE, TUILE.PORTE, TUILE.GOUFFRE, TUILE.FALAISE]);
  }

  private posePx(tx: number, ty: number) {
    return { x: tx * T + T / 2, y: ty * T + T / 2 };
  }

  /** Ajoute un élément de décor trié en profondeur, avec un obstacle à sa base si demandé. */
  private decor(cle: string, x: number, y: number, base?: { w: number; h: number }) {
    const img = this.add.image(x, y, cle).setOrigin(0.5, 1).setDepth(y);
    if (base) {
      const zone = this.add.zone(x, y - base.h / 2, base.w, base.h);
      this.obstacles.add(zone);
    }
    return img;
  }

  private creerDecorsExterieurs() {
    for (const c of CRATERES) {
      const { x, y } = this.posePx(c.x, c.y);
      this.add.image(x, y, `cratere${c.taille}`).setDepth(-5);
    }
    // Quelques rochers sur le régolithe, loin des parois
    const alea = new Phaser.Math.RandomDataGenerator(['lune']);
    for (let i = 0; i < 90; i++) {
      const tx = alea.between(1, this.carte.largeur - 2), ty = alea.between(1, this.carte.hauteur - 2);
      if (this.carte.nature[ty][tx] !== Nature.Vide) continue;
      const { x, y } = this.posePx(tx, ty);
      this.add.image(x + alea.between(-5, 5), y, 'rocher').setDepth(-5);
    }
    const d = this.posePx(DRAPEAU.x, DRAPEAU.y);
    this.decor('drapeau', d.x, d.y);
  }

  private creerDecorsHub() {
    const c = this.posePx(HUB.cx, HUB.cy);
    this.decor('hologramme', c.x, c.y + 8, { w: 26, h: 8 });
    // Jardinières et bancs en cercle autour de l'hologramme
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      this.decor('jardiniere', c.x + Math.cos(a) * 92, c.y + Math.sin(a) * 92, { w: 18, h: 6 });
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      this.decor('banc', c.x + Math.cos(a) * 52, c.y + Math.sin(a) * 52 + 6, { w: 28, h: 5 });
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.decor('lampadaire', c.x + Math.cos(a) * 150, c.y + Math.sin(a) * 150, { w: 4, h: 3 });
    }
    this.decor('borne', c.x - 30, c.y - 70, { w: 14, h: 5 });
  }

  /** Coupole de verre au-dessus de chaque dôme, avec son année inscrite au sol. */
  private creerVerreDesDomes() {
    for (const d of [HUB, ...DOMES]) {
      const { x, y } = { x: d.cx * T, y: d.cy * T };
      const r = d.r * T;
      const verre = this.add.graphics().setDepth(90000);
      verre.fillStyle(0xcfe8ff, 0.05).fillCircle(x, y, r + T);
      verre.lineStyle(2, 0xe4f2ff, 0.28).beginPath().arc(x, y, r - 6, Math.PI * 1.1, Math.PI * 1.45).strokePath();
      verre.lineStyle(1, 0xe4f2ff, 0.18).beginPath().arc(x, y, r - 14, Math.PI * 1.15, Math.PI * 1.35).strokePath();
      if (d.id !== 'hub') {
        this.add
          .text(x, y - r + 20, d.id === 'final' ? '???' : d.id, { fontFamily: 'monospace', fontSize: '14px', fontStyle: 'bold', color: ACCENT_ZONE[d.id] })
          .setOrigin(0.5)
          .setAlpha(0.75)
          .setDepth(-4);
      }
    }
  }

  private positionDepart() {
    // ?zone=2016 permet de démarrer dans un dôme (tests)
    const id = new URLSearchParams(location.search).get('zone');
    const d = [HUB, ...DOMES].find((dd) => dd.id === id) ?? HUB;
    return { x: d.cx * T, y: (d.cy + (d === HUB ? 4 : 3)) * T };
  }

  private afficherDebug() {
    const g = this.add.graphics().setDepth(99999);
    this.calque.renderDebug(g, { tileColor: null, collidingTileColor: new Phaser.Display.Color(255, 0, 0, 60) });
    this.physics.world.createDebugGraphic();
  }
}
