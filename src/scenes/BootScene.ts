import Phaser from 'phaser';
import { genererTextures } from '../world/textures';

// Prépare les graphismes (tous générés par le code) puis lance la partie.
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    genererTextures(this);
    this.scene.start('Game');
  }
}
