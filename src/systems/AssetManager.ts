import Phaser from 'phaser';
import { ASSET_MANIFEST } from '../data/asset-manifest/manifest';

type AtlasName = keyof typeof ASSET_MANIFEST.atlases;

const failed = new Set<string>();

/**
 * Loads everything listed in the generated manifest, builds animations and
 * creates procedural textures. Any missing texture/frame gets a generated fallback
 * so the game never crashes because of an absent asset.
 */
export const AssetManager = {
  preload(scene: Phaser.Scene): void {
    scene.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => {
      failed.add(file.key);
      console.warn(`[assets] failed to load ${file.key} (${file.url}) - using fallback`);
    });
    for (const [key, a] of Object.entries(ASSET_MANIFEST.atlases)) if (!scene.textures.exists(key)) scene.load.atlasXML(key, a.png, a.xml);
    for (const [key, img] of Object.entries(ASSET_MANIFEST.images)) if (!scene.textures.exists(key)) scene.load.image(key, img.path);
    for (const [key, a] of Object.entries(ASSET_MANIFEST.audio)) {
      const fb = (a as { fallback?: string }).fallback;
      const urls = fb ? [a.path, fb] : [a.path];
      scene.load.audio(key, urls);
    }
  },

  failedKeys(): string[] {
    return [...failed];
  },

  createAnimations(scene: Phaser.Scene): void {
    for (const [key, a] of Object.entries(ASSET_MANIFEST.animations)) {
      if (scene.anims.exists(key) || !scene.textures.exists(a.atlas)) continue;
      const tex = scene.textures.get(a.atlas);
      const frames = (a.frames as readonly string[]).filter((f) => tex.has(f)).map((f) => ({ key: a.atlas, frame: f }));
      if (!frames.length) continue;
      scene.anims.create({ key, frames, frameRate: a.frameRate, repeat: a.repeat });
    }
  },

  createGeneratedTextures(scene: Phaser.Scene): void {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    const make = (key: string, w: number, h: number, draw: () => void) => {
      if (scene.textures.exists(key)) return;
      g.clear();
      draw();
      g.generateTexture(key, w, h);
    };
    make('px', 4, 4, () => { g.fillStyle(0xffffff); g.fillRect(0, 0, 4, 4); });
    make('dot', 16, 16, () => { g.fillStyle(0xffffff); g.fillCircle(8, 8, 8); });
    make('soft', 32, 32, () => {
      for (let r = 16; r > 0; r -= 2) { g.fillStyle(0xffffff, 0.08 + (16 - r) * 0.05); g.fillCircle(16, 16, r); }
    });
    make('spark', 24, 24, () => {
      g.fillStyle(0xffffff);
      g.fillPoints([
        new Phaser.Geom.Point(12, 0), new Phaser.Geom.Point(15, 9), new Phaser.Geom.Point(24, 12), new Phaser.Geom.Point(15, 15),
        new Phaser.Geom.Point(12, 24), new Phaser.Geom.Point(9, 15), new Phaser.Geom.Point(0, 12), new Phaser.Geom.Point(9, 9),
      ], true);
    });
    make('ring', 64, 64, () => { g.lineStyle(6, 0xffffff); g.strokeCircle(32, 32, 28); });
    // Cave backdrop: layered purple rock silhouettes with stalactites (no external asset needed).
    make('cave-bg', 1024, 768, () => {
      // Gradient via bands: fillGradientStyle is WebGL-only and renders black in generateTexture.
      const top = Phaser.Display.Color.ValueToColor(0x2b2140);
      const bottom = Phaser.Display.Color.ValueToColor(0x4a3360);
      for (let i = 0; i < 48; i++) {
        const c = Phaser.Display.Color.Interpolate.ColorWithColor(top, bottom, 47, i);
        g.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b), 1);
        g.fillRect(0, i * 16, 1024, 16);
      }
      const rng = new Phaser.Math.RandomDataGenerator(['cave']);
      g.fillStyle(0x3a2b52, 1);
      for (let x = 0; x < 1024; x += 64) {
        const h = rng.between(40, 150);
        g.fillTriangle(x, 0, x + 64, 0, x + 32 + rng.between(-10, 10), h);
      }
      g.fillStyle(0x56407a, 1);
      for (let x = -40; x < 1064; x += 110) {
        const h = rng.between(180, 320);
        g.fillEllipse(x + 55, 768, 180, h * 2);
      }
      g.fillStyle(0xffd27a, 0.5);
      for (let i = 0; i < 40; i++) g.fillCircle(rng.between(0, 1024), rng.between(40, 600), rng.between(1, 3));
    });
    g.destroy();
  },

  /** Resolve an atlas frame, generating a visible placeholder if it is missing. */
  frame(scene: Phaser.Scene, atlas: AtlasName | string, frame: string): { key: string; frame?: string } {
    if (scene.textures.exists(atlas) && scene.textures.get(atlas).has(frame)) return { key: atlas, frame };
    const key = `fb-${frame}`;
    if (!scene.textures.exists(key)) {
      const g = scene.make.graphics({ x: 0, y: 0 }, false);
      let hash = 0;
      for (const ch of frame) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
      const color = Phaser.Display.Color.HSVToRGB((hash % 360) / 360, 0.45, 0.95) as Phaser.Display.Color;
      g.fillStyle(color.color, 1);
      g.fillRoundedRect(2, 2, 60, 60, 12);
      g.lineStyle(4, 0x1d2b53, 1);
      g.strokeRoundedRect(2, 2, 60, 60, 12);
      g.generateTexture(key, 64, 64);
      g.destroy();
    }
    return { key };
  },

  image(scene: Phaser.Scene, key: string): string {
    if (scene.textures.exists(key)) return key;
    return AssetManager.frame(scene, '__missing__', key).key;
  },
};
