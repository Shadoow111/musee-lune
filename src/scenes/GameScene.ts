// Scène principale : la base lunaire, le joueur, les collisions et la caméra.

import Phaser from 'phaser';
import { construireCarte, Nature, type Carte } from '../world/MapBuilder';
import { DOMES, HUB, CRATERES, DRAPEAU } from '../world/mapData';
import { T, TUILE } from '../world/textures';
import { ACCENT_ZONE, PAL } from '../world/palette';
import { Player } from '../entities/Player';

export class GameScene extends Phaser.Scene {
  carte!: Carte;
  calque!: Phaser.Tilemaps.TilemapLayer;
  joueur!: Player;
  obstacles!: Phaser.Physics.Arcade.StaticGroup;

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

    this.add
      .text(6, 6, 'ZQSD / flèches : se déplacer', { fontFamily: 'monospace', fontSize: '10px', color: '#ffffff', backgroundColor: '#00000088', padding: { x: 4, y: 2 } })
      .setScrollFactor(0)
      .setDepth(100000);

    const params = new URLSearchParams(location.search);
    if (params.has('debug')) this.afficherDebug();
    if (params.has('vue')) {
      // Vue d'ensemble de toute la base (tests)
      this.cameras.main.stopFollow().setBounds(0, 0, 0, 0, false).setZoom(270 / hauteurPx).centerOn(largeurPx / 2, hauteurPx / 2);
    }
  }

  update() {
    this.joueur.update();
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
    return { x: d.cx * T, y: (d.cy + (d === HUB ? 4 : 0)) * T };
  }

  private afficherDebug() {
    const g = this.add.graphics().setDepth(99999);
    this.calque.renderDebug(g, { tileColor: null, collidingTileColor: new Phaser.Display.Color(255, 0, 0, 60) });
    this.physics.world.createDebugGraphic();
  }
}
