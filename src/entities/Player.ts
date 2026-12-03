// L'astronaute contrôlé par le joueur : déplacement ZQSD / flèches, animations et ombre.

import Phaser from 'phaser';

const VITESSE = 80; // px/s

type Direction = 'bas' | 'haut' | 'gauche' | 'droite';

export class Player extends Phaser.Physics.Arcade.Sprite {
  private touches: Record<'haut' | 'bas' | 'gauche' | 'droite', Phaser.Input.Keyboard.Key[]>;
  private ombre: Phaser.GameObjects.Image;
  direction: Direction = 'bas';
  vitesseBonus = 1; // modifié par l'équipement de la fusée (étape 4)

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'joueur', 'bas-0');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setOrigin(0.5, 1);

    // Hitbox réduite aux pieds : en vue 3/4, seul le bas du personnage touche le décor.
    const corps = this.body as Phaser.Physics.Arcade.Body;
    corps.setSize(10, 6).setOffset(3, 16);

    this.ombre = scene.add.image(x, y, 'ombre').setOrigin(0.5, 0.6);

    const K = Phaser.Input.Keyboard.KeyCodes;
    const clavier = scene.input.keyboard!;
    const touche = (code: number) => clavier.addKey(code);
    this.touches = {
      haut: [touche(K.Z), touche(K.UP), touche(K.W)],
      bas: [touche(K.S), touche(K.DOWN)],
      gauche: [touche(K.Q), touche(K.LEFT), touche(K.A)],
      droite: [touche(K.D), touche(K.RIGHT)],
    };

    Player.creerAnimations(scene);
  }

  static creerAnimations(scene: Phaser.Scene) {
    if (scene.anims.exists('marche-bas')) return;
    for (const d of ['bas', 'haut', 'cote']) {
      scene.anims.create({
        key: `marche-${d}`,
        frames: [1, 0, 2, 0].map((pas) => ({ key: 'joueur', frame: `${d}-${pas}` })),
        frameRate: 8,
        repeat: -1,
      });
    }
  }

  private appuie(dir: keyof Player['touches']) {
    return this.touches[dir].some((k) => k.isDown);
  }

  update() {
    let vx = 0, vy = 0;
    if (this.appuie('gauche')) vx -= 1;
    if (this.appuie('droite')) vx += 1;
    if (this.appuie('haut')) vy -= 1;
    if (this.appuie('bas')) vy += 1;

    const v = new Phaser.Math.Vector2(vx, vy).normalize().scale(VITESSE * this.vitesseBonus);
    this.setVelocity(v.x, v.y);

    if (vx || vy) {
      // La direction affichée suit l'axe dominant
      if (Math.abs(vx) > Math.abs(vy)) this.direction = vx < 0 ? 'gauche' : 'droite';
      else this.direction = vy < 0 ? 'haut' : 'bas';
      const anim = this.direction === 'gauche' || this.direction === 'droite' ? 'cote' : this.direction;
      this.setFlipX(this.direction === 'gauche');
      this.anims.play(`marche-${anim}`, true);
    } else {
      this.anims.stop();
      const anim = this.direction === 'gauche' || this.direction === 'droite' ? 'cote' : this.direction;
      this.setFrame(`${anim}-0`);
    }

    // Tri en profondeur : plus on est bas à l'écran, plus on passe devant.
    this.setDepth(this.y);
    this.ombre.setPosition(this.x, this.y).setDepth(this.y - 1);
  }
}
