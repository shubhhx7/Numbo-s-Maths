import Phaser from 'phaser';
import { PHYSICS, STORAGE_TEST_FLAG } from './config/GameConfig';
import { BootScene } from './scenes/BootScene';
import { FinalScene } from './scenes/FinalScene';
import { GameScene } from './scenes/GameScene';
import { HowToPlayScene } from './scenes/HowToPlayScene';
import { HUDScene } from './scenes/HUDScene';
import { IntroScene } from './scenes/IntroScene';
import { LoadingScene } from './scenes/LoadingScene';
import { MainMenuScene } from './scenes/MainMenuScene';
import { PauseScene } from './scenes/PauseScene';
import { ResultsScene } from './scenes/ResultsScene';
import { WorldMapScene } from './scenes/WorldMapScene';
import { AudioManager } from './systems/AudioManager';
import { ProgressManager } from './systems/ProgressManager';
import { ResponsiveManager } from './systems/ResponsiveManager';
import { services } from './systems/Services';
import { TouchControls } from './ui/TouchControls';
import { computeGameSize } from './systems/viewport';
import { auditLayout } from './ui/layout';


const params = new URLSearchParams(window.location.search);
services.testMode = params.has('test') || (() => { try { return localStorage.getItem(STORAGE_TEST_FLAG) === '1'; } catch { return false; } })();

const prefersReduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
services.progress = new ProgressManager(undefined, prefersReduced);

// Responsive game size: fills the whole screen (no letterboxing), see systems/viewport.ts.
const host = document.getElementById('game');
const initial = computeGameSize(host?.clientWidth || window.innerWidth, host?.clientHeight || window.innerHeight);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: initial.width,
  height: initial.height,
  backgroundColor: '#70cfff',
  pixelArt: false,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: initial.width,
    height: initial.height,
  },
  physics: {
    default: 'arcade',
    arcade: { gravity: { x: 0, y: PHYSICS.gravity }, debug: params.has('debug'), tileBias: 32 },
  },
  input: { activePointers: 4, keyboard: true, touch: true },
  audio: { disableWebAudio: false },
  fps: { target: 60, smoothStep: true },
  render: { antialias: true, powerPreference: 'high-performance' },
  banner: false,
  scene: [BootScene, LoadingScene, MainMenuScene, IntroScene, WorldMapScene, HowToPlayScene, GameScene, HUDScene, PauseScene, ResultsScene, FinalScene],
});

services.audio = new AudioManager(game, services.progress.settings.music, services.progress.settings.sfx);
services.touch = new TouchControls();
services.responsive = new ResponsiveManager(game);

// Keyboard focus for menus without clicking first.
game.events.once(Phaser.Core.Events.READY, () => game.canvas.setAttribute('tabindex', '0'));

if (services.testMode) {
  (window as unknown as { __game: Phaser.Game; __services: typeof services }).__game = game;
  (window as unknown as { __services: typeof services }).__services = services;
  (window as unknown as { __layoutAudit: () => string[] }).__layoutAudit = () => auditLayout(game);
}
