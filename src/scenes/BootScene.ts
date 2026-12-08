import Phaser from 'phaser';
import { ASSET_MANIFEST } from '../data/asset-manifest/manifest';

/** Loads the tiny set of assets needed to draw the loading screen (the fox Numbo + a star). */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    const c = ASSET_MANIFEST.atlases.sunny;
    this.load.atlasXML('sunny', c.png, c.xml);
    this.load.image('ui-star', ASSET_MANIFEST.images['ui-star'].path);
  }

  create(): void {
    this.scene.start('Loading');
  }
}
