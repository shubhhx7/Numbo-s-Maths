import Phaser from 'phaser';
import { COLORS } from '../config/GameConfig';
import { AssetManager } from '../systems/AssetManager';
import { MENU_MUSIC } from '../systems/AudioManager';
import { LEVEL_COUNT } from '../systems/ProgressManager';
import { announce, reducedMotion, services } from '../systems/Services';
import { createBackdrop, menuNumbo, type Backdrop } from '../ui/Backdrop';
import { Button, MenuNav } from '../ui/Button';
import { bh, markUi, restartOnResize, view } from '../ui/layout';
import { txt } from '../ui/text';
import { BTN, SPACE, TYPE } from '../ui/theme';

export function nextLevelToPlay(): number {
  const p = services.progress;
  for (let id = 1; id <= LEVEL_COUNT; id++) if (p.isUnlocked(id) && !p.level(id).completed) return id;
  return Math.min(LEVEL_COUNT, p.save.unlockedLevel);
}

/** Wire up music / sound toggle buttons shared by menus. */
export function audioToggles(scene: Phaser.Scene, x: number, y: number, gap = 100, size: number = BTN.icon): Button[] {
  const p = services.progress;
  const music = new Button(scene, x, y, '', () => {
    const on = !services.progress.settings.music;
    services.progress.updateSettings({ music: on });
    services.audio.setMusicEnabled(on);
    music.setIcon(on ? 'icon-music' : 'icon-music_disabled');
    announce(on ? 'Music on' : 'Music off');
  }, { round: true, width: size, height: size, color: 'blue', icon: p.settings.music ? 'icon-music' : 'icon-music_disabled', ariaLabel: 'Music on or off' });
  const sfx = new Button(scene, x + gap, y, '', () => {
    const on = !services.progress.settings.sfx;
    services.progress.updateSettings({ sfx: on });
    services.audio.setSfxEnabled(on);
    sfx.setIcon(on ? 'icon-sound' : 'icon-sound_disabled');
    announce(on ? 'Sound effects on' : 'Sound effects off');
  }, { round: true, width: size, height: size, color: 'blue', icon: p.settings.sfx ? 'icon-sound' : 'icon-sound_disabled', ariaLabel: 'Sound effects on or off' });
  // Keep a clear gap even when buttons grew to the minimum touch size.
  const step = Math.max(gap, music.bw + SPACE.sm);
  music.x = x + music.bw / 2 - size / 2;
  sfx.x = music.x + step;
  return [music, sfx];
}

export class MainMenuScene extends Phaser.Scene {
  private backdrop!: Backdrop;
  private busy = false;

  constructor() {
    super('MainMenu');
  }

  create(data: { resized?: boolean } = {}): void {
    this.busy = false;
    const p = services.progress;
    services.responsive.setMode('menu');
    services.touch.setVisible(false);
    this.backdrop = createBackdrop(this, 'forest', { decor: false });
    restartOnResize(this, () => ({}));
    const v = view(this);
    const cx = v.cx;
    const motion = !reducedMotion();
    // Scale the whole menu down a little on short screens so everything keeps its spacing.
    const k = Math.min(1, (v.h - 40) / 700);

    // Title
    let y = v.top + 30 * k;
    const t1 = txt(this, cx, y, "Numbo's", Math.round(TYPE.title * k), { shadow: true });
    y += 76 * k;
    const t2 = txt(this, cx, y, 'Math Adventure', Math.round(TYPE.display * 1.05 * k), { color: COLORS.yellowCss, shadow: true });
    markUi(t2, 'title');
    if (motion) this.tweens.add({ targets: [t1, t2], y: '+=6', duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

    // Number stars found so far (pictures, no words)
    y += 88 * k;
    const stars = p.storyStars();
    for (let i = 0; i < LEVEL_COUNT; i++) {
      const s = this.add.image(cx + (i - 2) * 58 * k, y, i < stars ? 'ui-star' : 'ui-star-outline').setDisplaySize(46 * k, 46 * k);
      if (i < stars && motion) this.tweens.add({ targets: s, angle: { from: -8, to: 8 }, duration: 900 + i * 120, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    }

    // Buttons
    const buttons: Button[] = [];
    y += 34 * k + SPACE.lg + (bh(this, BTN.hero.h) * k) / 2;
    const play = new Button(this, cx, y, 'Play', () => this.onPlay(), { minWidth: BTN.hero.w * k, height: bh(this, BTN.hero.h) * k, fontSize: BTN.hero.font * k, icon: 'icon-play', ariaLabel: 'Play' });
    buttons.push(play);
    if (motion) this.tweens.add({ targets: play, scale: 1.04, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    const row: [string, () => void, 'green' | 'blue', string][] = [];
    if (p.hasProgress()) row.push(['Continue', () => this.go('Game', { levelId: nextLevelToPlay() }, true), 'green', 'icon-arrow']);
    row.push(['Levels', () => this.go('WorldMap'), 'blue', 'icon-menu']);
    row.push(['How to play', () => this.go('HowToPlay'), 'blue', 'icon-star']);
    y += (bh(this, BTN.hero.h) * k) / 2 + SPACE.md + (bh(this, BTN.lg.h) * k) / 2;
    const rowButtons = row.map(([label, fn, color, icon]) => new Button(this, 0, y, label, fn, { height: bh(this, BTN.lg.h) * k, fontSize: 32 * k, color, icon, minWidth: 220 * k }));
    const gap = SPACE.md;
    const total = rowButtons.reduce((a, b) => a + b.bw, 0) + gap * (rowButtons.length - 1);
    let x = cx - total / 2;
    for (const b of rowButtons) { b.x = x + b.bw / 2; x += b.bw + gap; }
    buttons.push(...rowButtons);

    if (p.recoveredFromCorruption) txt(this, cx, y + bh(this, BTN.lg.h) * k / 2 + SPACE.lg, 'A fresh adventure has started.', TYPE.caption, { bold: false });

    // Settings on the ground, bottom-left (grown-up options, kept small)
    const by = v.bottom - (bh(this, BTN.icon) * 0.85) / 2;
    const toggles = audioToggles(this, v.left + (bh(this, BTN.icon) * 0.85) / 2, by, bh(this, BTN.icon) * 0.85 + SPACE.sm, bh(this, BTN.icon) * 0.85);
    const calmX = toggles[1].x + toggles[1].bw / 2 + SPACE.sm;
    const calm = new Button(this, 0, by, 'Calm mode', () => {
      const on = !services.progress.settings.reducedMotion;
      services.progress.updateSettings({ reducedMotion: on });
      announce(on ? 'Calm mode on' : 'Calm mode off');
      this.scene.restart({ resized: true });
    }, { height: bh(this, BTN.icon) * 0.85, color: 'grey', fontSize: 24, icon: p.settings.reducedMotion ? 'icon-checkmark' : 'icon-cross', ariaLabel: `Calm mode, fewer moving effects: ${p.settings.reducedMotion ? 'on' : 'off'}` });
    calm.x = calmX + calm.bw / 2;
    buttons.push(...toggles, calm);
    new MenuNav(this, buttons, 1);

    // Numbo and some spinning coins, bottom-right on the grass
    const nx = v.right - 110;
    const numbo = menuNumbo(this, nx, this.backdrop.groundY + 4, 1.05);
    if (motion) this.tweens.add({ targets: numbo, y: '-=40', duration: 420, yoyo: true, repeat: -1, repeatDelay: 1400, ease: 'Quad.Out' });
    for (const [dx, dy] of [[-150, -70], [-210, -120], [-270, -70]] as const) {
      const f = AssetManager.frame(this, 'sunny', 'coin_0');
      const coin = this.add.sprite(nx + dx, this.backdrop.groundY + dy, f.key, f.frame).setScale(4);
      if (motion && this.anims.exists('px-coin-spin')) coin.play({ key: 'px-coin-spin', startFrame: Math.floor(-dx / 60) % 4 });
    }

    services.audio.playMusic(MENU_MUSIC);
    if (!data.resized) {
      announce("Numbo's Math Adventure. Press Play to start.");
      this.cameras.main.fadeIn(300, 36, 51, 84);
    }
  }

  private onPlay(): void {
    const p = services.progress;
    void services.responsive.enterFullscreenLandscape();
    if (!p.save.introSeen) this.go('Intro', {}, true);
    else if (!p.hasProgress()) this.go('Game', { levelId: 1 }, true);
    else this.go('WorldMap', {}, true);
  }

  private go(scene: string, data: object = {}, fullscreen = false): void {
    if (this.busy) return;
    this.busy = true;
    if (fullscreen) void services.responsive.enterFullscreenLandscape();
    this.cameras.main.fadeOut(250, 36, 51, 84);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(scene, data));
  }

  override update(time: number): void {
    this.backdrop.update(time);
  }
}
