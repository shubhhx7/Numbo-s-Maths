import Phaser from 'phaser';
import { COLORS, GAME_WIDTH } from '../config/GameConfig';
import { AssetManager } from '../systems/AssetManager';
import { MENU_MUSIC } from '../systems/AudioManager';
import { LEVEL_COUNT } from '../systems/ProgressManager';
import { announce, reducedMotion, services } from '../systems/Services';
import { createBackdrop, menuNumbo, type Backdrop } from '../ui/Backdrop';
import { Button, MenuNav } from '../ui/Button';
import { txt } from '../ui/text';

export function nextLevelToPlay(): number {
  const p = services.progress;
  for (let id = 1; id <= LEVEL_COUNT; id++) if (p.isUnlocked(id) && !p.level(id).completed) return id;
  return Math.min(LEVEL_COUNT, p.save.unlockedLevel);
}

/** Wire up music / sound toggle buttons shared by menus. */
export function audioToggles(scene: Phaser.Scene, x: number, y: number, gap = 100): Button[] {
  const p = services.progress;
  const music = new Button(scene, x, y, '', () => {
    const on = !services.progress.settings.music;
    services.progress.updateSettings({ music: on });
    services.audio.setMusicEnabled(on);
    music.setIcon(on ? 'icon-music' : 'icon-music_disabled');
    announce(on ? 'Music on' : 'Music off');
  }, { round: true, color: 'blue', icon: p.settings.music ? 'icon-music' : 'icon-music_disabled', ariaLabel: 'Music on or off' });
  const sfx = new Button(scene, x + gap, y, '', () => {
    const on = !services.progress.settings.sfx;
    services.progress.updateSettings({ sfx: on });
    services.audio.setSfxEnabled(on);
    sfx.setIcon(on ? 'icon-sound' : 'icon-sound_disabled');
    announce(on ? 'Sound effects on' : 'Sound effects off');
  }, { round: true, color: 'blue', icon: p.settings.sfx ? 'icon-sound' : 'icon-sound_disabled', ariaLabel: 'Sound effects on or off' });
  return [music, sfx];
}

export class MainMenuScene extends Phaser.Scene {
  private backdrop!: Backdrop;
  private busy = false;

  constructor() {
    super('MainMenu');
  }

  create(): void {
    this.busy = false;
    const p = services.progress;
    services.responsive.setMode('menu');
    services.touch.setVisible(false);
    this.backdrop = createBackdrop(this, 'forest');
    const cx = GAME_WIDTH / 2;

    // Title
    const t1 = txt(this, cx, 88, "Numbo's", 62, { shadow: true });
    const t2 = txt(this, cx, 160, 'Math Adventure', 88, { color: COLORS.yellowCss, shadow: true });
    if (!reducedMotion()) this.tweens.add({ targets: [t1, t2], y: '+=6', duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

    // Story stars restored so far
    const stars = p.storyStars();
    for (let i = 0; i < LEVEL_COUNT; i++) {
      const s = this.add.image(cx + (i - 2) * 54, 236, i < stars ? 'ui-star' : 'ui-star-outline').setDisplaySize(44, 44);
      if (i < stars && !reducedMotion()) this.tweens.add({ targets: s, angle: { from: -8, to: 8 }, duration: 900 + i * 120, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    }
    txt(this, cx, 276, stars === LEVEL_COUNT ? 'All number stars are home!' : `${stars} of ${LEVEL_COUNT} number stars found`, 22, { bold: false });

    // Numbo and a couple of spinning coins
    const numbo = menuNumbo(this, 230, this.backdrop.groundY + 4, 1.05);
    if (!reducedMotion()) this.tweens.add({ targets: numbo, y: '-=40', duration: 420, yoyo: true, repeat: -1, repeatDelay: 1400, ease: 'Quad.Out' });
    for (const [x, y] of [[1030, 520], [1090, 470], [1150, 520]] as const) {
      const f = AssetManager.frame(this, 'tiles', 'coin_gold');
      const coin = this.add.sprite(x, y, f.key, f.frame).setScale(0.8);
      if (this.anims.exists('coin-spin')) coin.play('coin-spin');
    }

    // Buttons
    const buttons: Button[] = [];
    const play = new Button(this, cx, 362, 'Play', () => this.onPlay(), { width: 400, height: 100, fontSize: 48, icon: 'icon-play', ariaLabel: 'Play' });
    buttons.push(play);
    if (!reducedMotion()) this.tweens.add({ targets: play, scale: 1.04, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    const row: [string, () => void, 'green' | 'blue', string][] = [];
    if (p.hasProgress()) row.push(['Continue', () => this.go('Game', { levelId: nextLevelToPlay() }, true), 'green', 'icon-arrow']);
    row.push(['Levels', () => this.go('WorldMap'), 'blue', 'icon-menu']);
    row.push(['How to play', () => this.go('HowToPlay'), 'blue', 'icon-star']);
    const bw = row.length === 3 ? 300 : 330;
    row.forEach(([label, fn, color, icon], i) => {
      const x = cx + (i - (row.length - 1) / 2) * (bw + 24);
      buttons.push(new Button(this, x, 480, label, fn, { width: bw, height: 84, color, icon, fontSize: 32 }));
    });

    // Settings row on the ground
    const toggles = audioToggles(this, 80, 650);
    const calm = new Button(this, 420, 650, `Calm motion: ${p.settings.reducedMotion ? 'On' : 'Off'}`, () => {
      const on = !services.progress.settings.reducedMotion;
      services.progress.updateSettings({ reducedMotion: on });
      calm.setText(`Calm motion: ${on ? 'On' : 'Off'}`);
      announce(on ? 'Calm motion on' : 'Calm motion off');
      this.scene.restart();
    }, { width: 300, height: 76, color: 'grey', fontSize: 26, ariaLabel: 'Calm motion: fewer moving effects' });
    buttons.push(...toggles, calm);
    new MenuNav(this, buttons, 1);

    if (p.recoveredFromCorruption) txt(this, cx, 560, 'Your saved game could not be read, so a fresh adventure has started.', 22, { bold: false });

    services.audio.playMusic(MENU_MUSIC);
    announce("Numbo's Math Adventure. Press Play to start.");
    this.cameras.main.fadeIn(300, 29, 43, 83);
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
    this.cameras.main.fadeOut(250, 29, 43, 83);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(scene, data));
  }

  override update(time: number): void {
    this.backdrop.update(time);
  }
}
