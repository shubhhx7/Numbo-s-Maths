import Phaser from 'phaser';
import { DEPTH, PHYSICS, PIXEL, PLAYER, TILE } from '../config/GameConfig';
import { THEMES, type ThemeConfig } from '../config/themes';
import { getLevel } from '../data/levels';
import { AnswerBlock } from '../entities/AnswerBlock';
import { Checkpoint } from '../entities/Checkpoint';
import { Collectible } from '../entities/Collectible';
import { Enemy } from '../entities/Enemy';
import type { Gate } from '../entities/Gate';
import { MovingPlatform } from '../entities/MovingPlatform';
import { Player } from '../entities/Player';
import { Sign, Spring, TreasureLock } from '../entities/Props';
import { AnswerBlockChallenge } from '../mechanics/AnswerBlockChallenge';
import { BridgeChallenge } from '../mechanics/BridgeChallenge';
import type { Challenge, ChallengeHost } from '../mechanics/Challenge';
import { CountingChallenge } from '../mechanics/CountingChallenge';
import { GateChallenge } from '../mechanics/GateChallenge';
import { GuardianChallenge } from '../mechanics/GuardianChallenge';
import { OrderChallenge } from '../mechanics/OrderChallenge';
import { PathChallenge } from '../mechanics/PathChallenge';
import { AssetManager } from '../systems/AssetManager';
import { EV, gameBus, type HudState, type QuestionPanelData } from '../systems/GameEvents';
import { InputManager } from '../systems/InputManager';
import { buildLevel } from '../systems/LevelBuilder';
import { MathEngine } from '../systems/MathEngine';
import { computeStars } from '../systems/RewardManager';
import { announce, reducedMotion, services } from '../systems/Services';
import type { ChallengeLayout, LevelDef, LevelLayout } from '../types/level';
import type { Question } from '../types/math';
import { onResize } from '../ui/layout';
import { txt } from '../ui/text';

export interface GameSceneData {
  levelId: number;
}

export interface ResultsData {
  levelId: number;
  coins: number;
  totalCoins: number;
  questions: number;
  firstTry: number;
  hints: number;
  stars: number;
  starReasons: { earned: boolean; text: string }[];
  message: string;
  unlockedNew: boolean;
  challenges: number;
  timeSec: number;
  topics: string[];
}

/** How far below the lowest walking surface in view the camera may look (about 1.6 tiles of ground). */
const BELOW_GROUND = Math.round(TILE * 1.6);

export class GameScene extends Phaser.Scene implements ChallengeHost {
  levelId = 1;
  def!: LevelDef;
  layout!: LevelLayout;
  theme!: ThemeConfig;
  engine!: MathEngine;
  useFixed = false;
  player!: Player;
  inputs!: InputManager;
  challenges: Challenge[] = [];
  private solids!: Phaser.Physics.Arcade.StaticGroup;
  private oneWays!: Phaser.Physics.Arcade.StaticGroup;
  private blockGroup!: Phaser.Physics.Arcade.StaticGroup;
  private blockHandlers = new Map<AnswerBlock, (b: AnswerBlock) => void>();
  private pendingHits: AnswerBlock[] = [];
  private lastBlockHit = 0;
  private enemies: Enemy[] = [];
  private platforms: MovingPlatform[] = [];
  private signs: Sign[] = [];
  private checkpoints: Checkpoint[] = [];
  private farLayer?: Phaser.GameObjects.TileSprite;
  private respawn = { x: 0, y: 0 };
  hearts = PLAYER.maxHearts;
  coins = 0;
  totalCoins = 0;
  hasKey = false;
  questions = 0;
  firstTry = 0;
  hintsShown = 0;
  private topics = new Set<string>();
  private complete = false;
  private menuOpen = false;
  private orientationBlocked = false;
  private startTime = 0;
  private unsubscribeBlocked?: () => void;
  private respawning = false;

  constructor() {
    super('Game');
  }

  init(data: GameSceneData): void {
    this.levelId = data.levelId ?? 1;
    this.challenges = [];
    this.enemies = [];
    this.platforms = [];
    this.signs = [];
    this.checkpoints = [];
    this.waterZones = [];
    this.coinItems = [];
    this.blockHandlers = new Map();
    this.pendingHits = [];
    this.hearts = PLAYER.maxHearts;
    this.coins = 0;
    this.totalCoins = 0;
    this.hasKey = false;
    this.questions = 0;
    this.firstTry = 0;
    this.hintsShown = 0;
    this.topics = new Set();
    this.complete = false;
    this.menuOpen = false;
    this.orientationBlocked = false;
    this.respawning = false;
    this.surfaceY = [];
    this.camBottom = 0;
    this.feedbackTexts = [];
  }

  get world(): Phaser.Scene {
    return this;
  }

  create(): void {
    const progress = services.progress;
    this.registry.set('question', null);
    this.registry.set('hint', null);
    this.def = getLevel(this.levelId);
    this.layout = buildLevel(this.def);
    this.theme = THEMES[this.def.theme];
    progress.recordLevelStart(this.levelId);
    this.useFixed = progress.level(this.levelId).plays <= 1;
    this.engine = new MathEngine(services.testMode ? 1000 + this.levelId : Date.now());
    this.startTime = this.time.now;

    const worldW = this.layout.cols * TILE;
    const worldH = this.layout.rows * TILE;
    this.physics.world.setBounds(0, 0, worldW, worldH, true, true, true, false);
    this.physics.world.gravity.y = PHYSICS.gravity;
    this.cameras.main.setBackgroundColor(this.theme.sky);

    this.createBackground();
    this.solids = this.physics.add.staticGroup();
    this.oneWays = this.physics.add.staticGroup();
    this.blockGroup = this.physics.add.staticGroup();
    this.renderTiles();
    this.decorateGround();

    const start = this.layout.playerStart;
    this.player = new Player(this, start.c * TILE + TILE / 2, (start.r + 1) * TILE);
    this.respawn = { x: this.player.x, y: this.player.y };
    this.inputs = new InputManager(this);

    this.createEntities();
    this.createChallenges();
    this.setupColliders();

    const cam = this.cameras.main;
    cam.startFollow(this.player, true, 0.12, 0.12, 0, 60);
    cam.setDeadzone(180, 120);
    cam.setRoundPixels(true);
    cam.fadeIn(400, 36, 51, 84);

    // HUD runs as a parallel scene above the game.
    this.scene.launch('HUD', { levelId: this.levelId, levelName: this.def.name });
    this.scene.bringToTop('HUD');
    this.emitHud();

    // Responsive / pause wiring.
    services.responsive.setMode('game');
    services.touch.setVisible(services.responsive.primaryCoarse || services.touch.touchUsed);
    services.responsive.onPauseClick(() => this.openPauseMenu());
    this.unsubscribeBlocked = services.responsive.onBlockedChange((b) => this.setOrientationBlocked(b));
    if (services.responsive.blocked) this.setOrientationBlocked(true);
    const onHidden = () => { if (!this.complete) this.openPauseMenu(); };
    this.game.events.on(Phaser.Core.Events.HIDDEN, onHidden);
    this.game.events.on(Phaser.Core.Events.BLUR, onHidden);
    gameBus.on(EV.pauseRequest, this.openPauseMenu, this);

    services.audio.playMusic({ ...this.theme.music, seed: this.levelId * 17 });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.HIDDEN, onHidden);
      this.game.events.off(Phaser.Core.Events.BLUR, onHidden);
      gameBus.off(EV.pauseRequest, this.openPauseMenu, this);
      this.unsubscribeBlocked?.();
      this.inputs.destroy();
      services.touch.setVisible(false);
      services.responsive.setMode('menu');
      this.pendingHits = [];
    });
    // Rotation / resize / full screen: keep playing, just refit the camera and background.
    onResize(this, () => this.layoutView());
    this.registerTestHooks();
    announce(`${this.def.name}. ${this.def.intro}`);
  }

  // ---------------------------------------------------------------------------
  // World construction
  // ---------------------------------------------------------------------------

  private sky?: Phaser.GameObjects.Graphics;

  private midLayer?: Phaser.GameObjects.TileSprite;

  /**
   * SunnyLand parallax: the pixel sky-and-sea layer far away, the jungle hills in the middle
   * (not on the seaside level, where the open sea is the point). The cave keeps its dark backdrop.
   * Whole-number scales only, so the pixel art never smears.
   */
  private createBackground(): void {
    const W = this.scale.width;
    this.sky = this.add.graphics().setScrollFactor(0).setDepth(DEPTH.sky);
    const pixelSky = !this.theme.dark && this.textures.exists('sl-back');
    const farKey = pixelSky ? 'sl-back' : AssetManager.image(this, this.theme.far);
    const texH = (this.textures.get(farKey).getSourceImage() as { height: number }).height || 1024;
    this.farLayer = this.add.tileSprite(0, 0, W, texH, farKey).setOrigin(0, 1).setScrollFactor(0).setDepth(DEPTH.far);
    if (pixelSky && this.theme.id !== 'valley' && this.textures.exists('sl-middle')) {
      this.midLayer = this.add.tileSprite(0, 0, W, 368, 'sl-middle').setOrigin(0, 0).setScrollFactor(0).setDepth(DEPTH.mid);
    }
    this.layoutView();
  }

  /** Flowers, mushrooms and crystals on open ground, away from anything the player interacts with. */
  private decorateGround(): void {
    const busy = new Set<number>();
    const mark = (c: number, pad = 1) => { for (let d = -pad; d <= pad; d++) busy.add(c + d); };
    for (const e of this.layout.entities) mark(e.c, e.type === 'decor' ? 0 : 1);
    for (const ch of this.layout.challenges) for (let c = ch.c0 - 1; c <= ch.c1 + 1; c++) busy.add(c);
    for (const cp of this.layout.checkpoints) mark(cp.c);
    mark(this.layout.playerStart.c, 2);
    mark(this.layout.goal.c, 2);
    // SunnyLand grass tufts and mushrooms on open ground (none in front of anything interactive).
    if (!this.textures.exists('sunny')) return;
    const t = this.layout.tiles;
    for (let c = 0; c < this.layout.cols; c++) {
      if (busy.has(c)) continue;
      for (let r = 1; r < this.layout.rows; r++) {
        if (t[r][c] !== '#' || t[r - 1][c] !== '.') continue;
        const h = ((c * 2654435761) ^ (r * 40503)) >>> 0;
        const roll = h % 100;
        if (this.theme.dark) {
          if (roll < 22) this.add.image(c * TILE + TILE / 2, r * TILE + 2, 'sunny', 'prop_shrooms').setOrigin(0.5, 1).setScale(PIXEL.actor).setDepth(DEPTH.decorBack);
        } else if (roll < 34) {
          this.add.image(c * TILE, (r - 1) * TILE + 6, 'sunny', `t_tuft_${h % 2}`).setOrigin(0, 0).setDepth(DEPTH.decorBack);
        } else if (roll < 40) {
          this.add.image(c * TILE + TILE / 2, r * TILE + 2, 'sunny', 'prop_shrooms').setOrigin(0.5, 1).setScale(PIXEL.actor).setDepth(DEPTH.decorBack);
        }
        break;
      }
    }
  }

  /**
   * Fit the camera and background to the current screen. Wider screens see more of the level;
   * taller screens see more sky above it (the camera's lower limit follows the ground in view).
   */
  private layoutView(): void {
    const W = this.scale.width, H = this.scale.height;
    const cam = this.cameras.main;
    cam.setSize(W, H);
    this.fitCameraBounds(true);
    this.sky?.clear();
    const pixelSky = this.farLayer?.texture.key === 'sl-back';
    // Above the pixel sky layer the screen continues in its exact top colour (no gradient seams).
    const skyTop = pixelSky ? 0x47f3ff : this.theme.sky;
    this.sky?.fillGradientStyle(skyTop, skyTop, pixelSky ? skyTop : this.theme.skyBottom, pixelSky ? skyTop : this.theme.skyBottom, 1);
    this.sky?.fillRect(0, 0, W, H);
    if (this.farLayer && pixelSky) {
      // 240 px art: 3x at 720 p, 5x at 1080 p; bottom (sea) anchored to the bottom of the screen.
      const s = Math.max(2, Math.ceil(H / 240));
      // 239 rows from texel 1: avoids the repeat sampler's seam along the top edge.
      this.farLayer.setScale(s).setSize(Math.ceil(W / s) + 2, 239).setOrigin(0, 1).setPosition(0, H);
      this.farLayer.tilePositionY = 1;
    } else if (this.farLayer) {
      const s = H / this.farLayer.height;
      this.farLayer.setOrigin(0, 0).setScale(s).setSize(W / s + 2, this.farLayer.height).setPosition(0, 0);
    }
    if (this.midLayer) {
      // Jungle hills: crest a little above the middle of the play area.
      const s = Math.max(2, Math.ceil(H / 240) - 1);
      // Start one texel in: the repeating sampler would otherwise show the bottom row as a seam on top.
      this.midLayer.setScale(s).setSize(Math.ceil(W / s) + 2, 366).setPosition(0, Math.round(H * 0.42 - 89 * s));
      this.midLayer.tilePositionY = 1;
    }
    this.updateParallax(cam.scrollX);
  }

  /** Lowest walking surface per column, in world pixels (water: its surface plus a margin); null over pits. */
  private surfaceY: (number | null)[] = [];
  private camBottom = 0;

  /**
   * Show less underground: the camera's lower limit follows the lowest ground currently in view
   * (plus about 1.6 tiles), so the screen is mostly play space and sky. Spare height goes upwards,
   * where the HUD band sits over open sky.
   */
  private fitCameraBounds(snap = false): void {
    const cam = this.cameras.main;
    const W = this.scale.width, H = this.scale.height;
    const worldW = this.layout.cols * TILE, worldH = this.layout.rows * TILE;
    if (!this.surfaceY.length) {
      const t = this.layout.tiles;
      for (let c = 0; c < this.layout.cols; c++) {
        let y: number | null = null;
        for (let r = this.layout.rows - 1; r >= 0; r--) {
          const ch = t[r][c];
          if (ch === '#' || ch === 'w' || ch === 'W') y = r * TILE;
          else if (y !== null) break;
        }
        // Water only needs its surface strip on screen, not a full ground margin.
        const water = y !== null && (t[y / TILE]?.[c] === 'w' || t[y / TILE]?.[c] === 'W');
        this.surfaceY.push(y === null ? null : water ? y - BELOW_GROUND + 40 : y);
      }
    }
    // Ground near Numbo (about six tiles either side) decides; far-away dips do not pull the view down.
    const pc = Math.floor((this.player ? this.player.x : cam.scrollX + W / 2) / TILE);
    const x0 = Math.max(0, pc - 6), x1 = Math.min(this.layout.cols - 1, pc + 6);
    let lowest = 0;
    for (let c = x0; c <= x1; c++) lowest = Math.max(lowest, this.surfaceY[c] ?? 0);
    if (!lowest) lowest = worldH - TILE * 2;
    const target = Math.min(worldH, lowest + BELOW_GROUND);
    this.camBottom = snap || !this.camBottom ? target : this.camBottom + (target - this.camBottom) * 0.06;
    const bottom = Math.round(this.camBottom);
    const top = Math.min(0, bottom - H);
    cam.setBounds(0, top, worldW, bottom - top);
  }

  private updateParallax(scrollX: number): void {
    if (this.farLayer) this.farLayer.tilePositionX = Math.round((scrollX * 0.08) / this.farLayer.scaleX);
    if (this.midLayer) this.midLayer.tilePositionX = Math.round((scrollX * 0.25) / this.midLayer.scaleX);
  }

  private renderTiles(): void {
    const t = this.layout.tiles;
    const rows = this.layout.rows;
    const cols = this.layout.cols;
    const terrain = this.theme.terrain;
    const at = (c: number, r: number) => (r < 0 || r >= rows ? (r >= rows ? '#' : '.') : c < 0 || c >= cols ? '#' : t[r][c]);
    const solid = (c: number, r: number) => at(c, r) === '#';
    // SunnyLand terrain: 16 px tiles pre-scaled 4x to the 64 px grid, drawn with blitters (one draw call).
    const sunny = this.textures.exists('sunny') && this.textures.get('sunny').has('t_grass_0');
    const blitter = sunny ? this.add.blitter(0, 0, 'sunny').setDepth(DEPTH.tiles) : null;
    const water = this.add.blitter(0, 0, 'px-water').setDepth(DEPTH.tiles + 3).setAlpha(0.92);
    const waterTop = this.add.blitter(0, 0, 'px-water-top').setDepth(DEPTH.tiles + 3).setAlpha(0.92);
    const cave = this.theme.dark;
    const hash = (c: number, r: number) => ((c * 73856093) ^ (r * 19349663)) >>> 0;
    const place = (c: number, r: number, frame: string) => {
      if (blitter) blitter.create(c * TILE, r * TILE, frame);
      else {
        const f = AssetManager.frame(this, 'tiles', `terrain_${terrain}_block_center`);
        this.add.image(c * TILE + TILE / 2, r * TILE + TILE / 2, f.key, f.frame).setDepth(DEPTH.tiles);
      }
    };
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const ch = t[r][c];
        const h = hash(c, r);
        if (ch === '#') {
          const up = solid(c, r - 1), down = solid(c, r + 1), left = solid(c - 1, r), right = solid(c + 1, r);
          let f: string;
          if (!up && !down) {
            // Floating ledge: grassy platform with a rounded underside.
            f = !left && right ? 't_plat_l' : left && !right ? 't_plat_r' : 't_plat_m';
          } else if (!up) {
            // Walking surface: grass (rocky top in the cave).
            f = cave ? `t_fill_${2 + (h % 3)}` : `t_grass_${h % 3}`;
          } else if (!left || !right) {
            f = !left ? 't_fill_0' : 't_fill_1';
          } else {
            const v = h % 11;
            f = v === 0 ? 't_fill_rock' : v === 1 ? 't_fill_pebble' : 't_fill';
          }
          place(c, r, f);
        } else if (ch === '=') {
          const l = at(c - 1, r) === '=', rr = at(c + 1, r) === '=';
          place(c, r, !l && rr ? 't_log_l' : l && !rr ? 't_log_r' : 't_log_m');
        } else if (ch === 'w') {
          waterTop.create(c * TILE, r * TILE);
        } else if (ch === 'W') {
          water.create(c * TILE, r * TILE);
        }
      }
    }
    // Merge solid cells into rectangles for physics (row runs, then vertical merge).
    const rects: { c0: number; c1: number; r0: number; r1: number }[] = [];
    const open = new Map<string, { c0: number; c1: number; r0: number; r1: number }>();
    for (let r = 0; r < rows; r++) {
      const runs: [number, number][] = [];
      let c = 0;
      while (c < cols) {
        if (t[r][c] === '#') { const s = c; while (c < cols && t[r][c] === '#') c++; runs.push([s, c - 1]); } else c++;
      }
      const next = new Map<string, { c0: number; c1: number; r0: number; r1: number }>();
      for (const [a, b] of runs) {
        const k = `${a}-${b}`;
        const prev = open.get(k);
        if (prev && prev.r1 === r - 1) { prev.r1 = r; next.set(k, prev); open.delete(k); }
        else next.set(k, { c0: a, c1: b, r0: r, r1: r });
      }
      for (const v of open.values()) rects.push(v);
      open.clear();
      for (const [k, v] of next) open.set(k, v);
    }
    for (const v of open.values()) rects.push(v);
    for (const rc of rects) {
      const w = (rc.c1 - rc.c0 + 1) * TILE;
      const h = (rc.r1 - rc.r0 + 1) * TILE;
      const z = this.add.zone(rc.c0 * TILE + w / 2, rc.r0 * TILE + h / 2, w, h);
      this.solids.add(z);
    }
    // One-way platforms.
    for (let r = 0; r < rows; r++) {
      let c = 0;
      while (c < cols) {
        if (t[r][c] !== '=') { c++; continue; }
        const s = c;
        while (c < cols && t[r][c] === '=') c++;
        const w = (c - s) * TILE;
        const z = this.add.zone(s * TILE + w / 2, r * TILE + 14, w, 28);
        this.oneWays.add(z);
        const body = z.body as Phaser.Physics.Arcade.StaticBody;
        body.checkCollision.down = false;
        body.checkCollision.left = false;
        body.checkCollision.right = false;
      }
    }
    // Water hazard zones.
    for (let c = 0; c < cols; c++) {
      if (t[10]?.[c] !== 'w') continue;
      const s = c;
      while (c < cols && t[10][c] === 'w') c++;
      const w = (c - s) * TILE;
      const z = this.add.zone(s * TILE + w / 2, 10 * TILE + 40, w, 40);
      this.physics.add.existing(z, true);
      z.setData('water', true);
      this.waterZones.push(z);
    }
  }

  private waterZones: Phaser.GameObjects.Zone[] = [];

  private coinItems: Collectible[] = [];

  private createEntities(): void {
    const p = this.player;
    for (const e of this.layout.entities) {
      const x = e.c * TILE + TILE / 2;
      const y = e.r * TILE + TILE / 2;
      switch (e.type) {
        case 'coin': {
          const coin = new Collectible(this, 'coin', e.id, x, y);
          this.coinItems.push(coin);
          this.totalCoins += 1;
          this.physics.add.overlap(p, coin, () => this.collectCoin(coin, 1));
          break;
        }
        case 'heart': {
          const h = new Collectible(this, 'heart', e.id, x, y);
          this.physics.add.overlap(p, h, () => {
            if (!h.collect()) return;
            this.hearts = Math.min(PLAYER.maxHearts, this.hearts + 1);
            services.audio.play('sfx-magic');
            this.feedback('info', '+1 heart', h.x, h.y - 30);
            this.emitHud();
          });
          break;
        }
        case 'key': {
          const k = new Collectible(this, 'key', e.id, x, y);
          this.physics.add.overlap(p, k, () => {
            if (!k.collect()) return;
            this.hasKey = true;
            services.audio.play('sfx-gem');
            this.feedback('info', 'You found a key! Find the treasure lock.', k.x, k.y - 40);
            this.emitHud();
          });
          break;
        }
        case 'lock': {
          const lock = new TreasureLock(this, e.id, e.c, e.r, e.gems);
          this.totalCoins += e.gems * 5;
          this.physics.add.collider(p, lock, () => {
            if (lock.opened) return;
            if (!this.hasKey) {
              if (!lock.getData('told')) { lock.setData('told', true); this.feedback('info', 'Locked! Find the key.', lock.x, lock.y - 60); }
              return;
            }
            lock.open();
            this.hasKey = false;
            services.audio.play('sfx-gate');
            this.feedback('correct', 'Treasure!', lock.x, lock.y - 60);
            for (let i = 0; i < lock.gems; i++) {
              const gem = new Collectible(this, 'gem', `${e.id}-gem${i}`, lock.x + (i - 1) * 56, lock.y - 70);
              this.physics.add.overlap(p, gem, () => this.collectCoin(gem, 5));
            }
            this.emitHud();
          });
          break;
        }
        case 'enemy': {
          const en = new Enemy(this, e.enemy, x, (e.r + 1) * TILE, e.minC, e.maxC);
          this.enemies.push(en);
          break;
        }
        case 'checkpoint': {
          const cp = new Checkpoint(this, e.id, e.c, e.r);
          this.checkpoints.push(cp);
          this.physics.add.overlap(p, cp.zone, () => {
            if (!cp.activate()) return;
            this.setRespawn(cp.respawnX, cp.respawnY);
            this.hearts = PLAYER.maxHearts;
            services.audio.play('jingle-checkpoint');
            this.feedback('info', 'Checkpoint!', cp.x, cp.y - 150);
            this.celebrate(cp.x, cp.y - 90, false);
            this.emitHud();
          });
          break;
        }
        case 'spring': {
          const s = new Spring(this, e.c, e.r);
          this.physics.add.overlap(p, s.zone, () => {
            if (p.body.velocity.y < -50) return;
            if (!s.trigger(this.time.now)) return;
            p.bounce(PHYSICS.springVelocity);
            services.audio.play('sfx-spring');
          });
          break;
        }
        case 'sign':
          this.signs.push(new Sign(this, e.c, e.r, this.touchify(e.text)));
          break;
        case 'decor':
          this.addDecor(e.key, e.c, e.r, e.scale ?? 1, e.back ?? true);
          break;
        case 'moving': {
          const mp = new MovingPlatform(this, this.theme.terrain, e.axis, e.fromC, e.toC, e.fromR, e.toR);
          this.platforms.push(mp);
          break;
        }
        case 'star': {
          // Half a tile lower than the cell centre so Numbo can reach it just by walking.
          const sy = y + TILE / 2;
          const star = new Collectible(this, 'star', e.id, x, sy);
          const glow = this.add.image(x, sy, 'soft').setScale(5).setTint(0xfff3a0).setAlpha(0.6).setDepth(DEPTH.items);
          if (!reducedMotion()) this.tweens.add({ targets: glow, scale: 6, alpha: 0.35, duration: 900, yoyo: true, repeat: -1 });
          const num = txt(this, x, sy + 4, String(this.levelId), 30).setDepth(DEPTH.items + 3);
          if (!reducedMotion()) this.tweens.add({ targets: num, y: sy - 8, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
          this.physics.add.overlap(p, star, () => { if (star.collect()) { glow.destroy(); num.destroy(); this.levelComplete(star.x, star.y); } });
          break;
        }
      }
    }
  }

  /** Tutorial texts mention the right controls for the device. */
  private touchify(text: string): string {
    const touch = services.responsive.isTouch && (services.responsive.primaryCoarse || services.touch.touchUsed);
    if (touch) return text;
    return text.replace('Walk with the arrows.', 'Walk with the arrow keys.').replace('Tap jump!', 'Jump with SPACE!');
  }

  private addDecor(key: string, c: number, r: number, scale: number, back: boolean): void {
    const x = c * TILE + TILE / 2;
    const y = r * TILE;
    if (key.startsWith('sl:')) {
      // SunnyLand prop / tile at whole-number pixel scale; big props stand behind the action.
      const frame = key.slice(3);
      if (!this.textures.exists('sunny') || !this.textures.get('sunny').has(frame)) return;
      const tile = frame.startsWith('t_');
      const img = this.add.image(tile ? x - TILE / 2 : x, tile ? y - TILE + 6 : y + 3, 'sunny', frame)
        .setOrigin(tile ? 0 : 0.5, tile ? 0 : 1).setScale(tile ? 1 : PIXEL.actor).setDepth(DEPTH.decorBack);
      if (img.displayHeight > TILE * 2.5) img.setDepth(DEPTH.decorBack - 1);
        void back;
      return;
    }
    if (key.startsWith('tile:')) {
      const frame = key.slice(5);
      if (frame === 'torch') {
        const f = AssetManager.frame(this, 'tiles', 'torch_on_a');
        const s = this.add.sprite(x, y, f.key, f.frame).setOrigin(0.5, 1).setDepth(DEPTH.decorBack);
        if (this.anims.exists('torch-burn')) s.play('torch-burn');
        if (this.theme.dark) this.add.image(x, y - 50, 'soft').setScale(4).setTint(0xffb347).setAlpha(0.35).setDepth(DEPTH.decorBack - 1);
        return;
      }
      const f = AssetManager.frame(this, 'tiles', frame);
      this.add.image(x, y, f.key, f.frame).setOrigin(0.5, 1).setScale(scale).setDepth(back ? DEPTH.decorBack : DEPTH.decorFront);
      return;
    }
    if (!this.textures.exists(key)) return;
    this.add.image(x, y + 4, key).setOrigin(0.5, 1).setScale(scale).setDepth(DEPTH.decorBack).setAlpha(this.theme.dark ? 0.6 : 1);
  }

  private createChallenges(): void {
    for (const l of this.layout.challenges) {
      const ch = this.makeChallenge(l);
      ch.create();
      this.challenges.push(ch);
    }
  }

  private makeChallenge(l: ChallengeLayout): Challenge {
    switch (l.def.kind) {
      case 'counting': return new CountingChallenge(this, l);
      case 'blocks': return new AnswerBlockChallenge(this, l);
      case 'switches': return new GateChallenge(this, l);
      case 'paths': return new PathChallenge(this, l);
      case 'bridge': return new BridgeChallenge(this, l);
      case 'order': return new OrderChallenge(this, l);
      case 'guardian': return new GuardianChallenge(this, l);
    }
  }

  private setupColliders(): void {
    const p = this.player;
    this.physics.add.collider(p, this.solids);
    this.physics.add.collider(p, this.oneWays);
    this.physics.add.collider(p, this.platforms);
    this.physics.add.collider(p, this.blockGroup, (_pl, blk) => {
      const block = blk as AnswerBlock;
      if ((p.body.blocked.up || p.body.touching.up) && p.body.top >= block.body.bottom - 10) this.pendingHits.push(block);
    });
    const walkers = this.enemies.filter((e) => !e.flyer);
    this.physics.add.collider(walkers, this.solids);
    this.physics.add.collider(walkers, this.oneWays);
    this.physics.add.overlap(p, this.enemies, (_pl, en) => this.touchEnemy(en as Enemy));
  }

  // ---------------------------------------------------------------------------
  // ChallengeHost implementation
  // ---------------------------------------------------------------------------

  registerBlock(block: AnswerBlock, onHit: (b: AnswerBlock) => void): void {
    this.blockGroup.add(block);
    this.blockHandlers.set(block, onHit);
  }

  addGate(gate: Gate): void {
    this.physics.add.collider(this.player, gate.zone);
    this.physics.add.collider(this.enemies.filter((e) => !e.flyer), gate.zone);
  }

  addOneWay(zone: Phaser.GameObjects.Zone): void {
    this.physics.add.collider(this.player, zone);
  }

  private feedbackTexts: Phaser.GameObjects.Text[] = [];

  feedback(kind: 'correct' | 'incorrect' | 'info', text: string, x?: number, y?: number): void {
    const px = x ?? this.player.x;
    const py = y ?? this.player.y - 120;
    const color = kind === 'correct' ? '#7dffa0' : kind === 'incorrect' ? '#ffd84d' : '#ffffff';
    // A new message replaces any still-visible one nearby, so popups never pile up on top of each other.
    for (const old of this.feedbackTexts) {
      if (old.active && Math.abs(old.x - px) < 260 && Math.abs(old.y - py) < 80) { this.tweens.killTweensOf(old); old.destroy(); }
    }
    this.feedbackTexts = this.feedbackTexts.filter((o) => o.active);
    const t = txt(this, px, py, text, kind === 'info' ? 28 : 38, { color }).setDepth(DEPTH.worldUi + 5);
    this.feedbackTexts.push(t);
    this.tweens.add({ targets: t, y: py - 60, alpha: { from: 1, to: 0 }, delay: kind === 'info' ? 600 : 900, duration: 700, onComplete: () => t.destroy() });
    if (!reducedMotion()) this.tweens.add({ targets: t, scale: { from: 0.6, to: 1 }, duration: 220, ease: 'Back.Out' });
    if (kind !== 'info') announce(text);
  }

  celebrate(x: number, y: number, big = true): void {
    const count = reducedMotion() ? 6 : big ? 24 : 10;
    const e = this.add.particles(x, y, 'spark', {
      speed: { min: 120, max: big ? 380 : 220 }, angle: { min: 0, max: 360 }, lifespan: 700, scale: { start: 0.9, end: 0 },
      tint: [0xffc83d, 0x25c878, 0x367bf5, 0xff9345, this.theme.particle], gravityY: 300, emitting: false, rotate: { min: 0, max: 360 },
    }).setDepth(DEPTH.fx);
    e.explode(count);
    this.time.delayedCall(900, () => e.destroy());
  }

  recordQuestion(q: Question, attempts: number): void {
    const first = attempts <= 1;
    this.questions += 1;
    if (first) this.firstTry += 1;
    this.topics.add(q.topic);
    services.progress.recordQuestion(this.levelId, { topic: q.topic, attempts, firstTry: first });
  }

  onChallengeSolved(ch: Challenge): void {
    services.progress.recordObjective(this.levelId, ch.id);
    this.emitHud();
    gameBus.emit(EV.challengeSolved, ch.id);
  }

  showQuestion(data: QuestionPanelData | null): void {
    // Kept in the registry so the HUD can rebuild itself after a screen resize.
    this.registry.set('question', data);
    if (!data || this.registry.get('hint')?.question?.id !== data.question.id) this.registry.set('hint', null);
    if (data) {
      gameBus.emit(EV.question, data);
      announce(`${data.question.spoken} ${data.instruction}`);
    } else gameBus.emit(EV.questionClear);
  }

  showHint(q: Question, level: 1 | 2, text: string): void {
    this.hintsShown += 1;
    this.registry.set('hint', { question: q, level, text });
    gameBus.emit(EV.hint, { question: q, level, text });
    announce(text);
  }

  clearHint(): void {
    this.registry.set('hint', null);
    gameBus.emit(EV.hintClear);
  }

  teleportPlayer(x: number, y: number, onDone?: () => void): void {
    const cam = this.cameras.main;
    cam.fadeOut(220, 255, 255, 255);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.player.respawnAt(x, y);
      this.setRespawn(x, y);
      cam.fadeIn(260, 255, 255, 255);
      onDone?.();
    });
  }

  setRespawn(x: number, y: number): void {
    this.respawn = { x, y };
  }

  overlaps(obj: Phaser.GameObjects.Zone | Phaser.GameObjects.GameObject): boolean {
    const body = (obj as Phaser.GameObjects.Zone).body as Phaser.Physics.Arcade.Body | Phaser.Physics.Arcade.StaticBody | null;
    if (!body) return false;
    const pb = this.player.body;
    return pb.right > body.left && pb.left < body.right && pb.bottom > body.top && pb.top < body.bottom;
  }

  // ---------------------------------------------------------------------------
  // Gameplay events
  // ---------------------------------------------------------------------------

  private collectCoin(item: Collectible, value: number): void {
    if (!item.collect()) return;
    this.coins += value;
    services.audio.play(value > 1 ? 'sfx-gem' : 'sfx-coin');
    if (value > 1) this.feedback('info', `+${value}`, item.x, item.y - 20);
    this.emitHud();
  }

  private touchEnemy(enemy: Enemy): void {
    if (enemy.defeated || this.respawning) return;
    const p = this.player;
    const falling = p.body.velocity.y > 40;
    if (falling && p.body.bottom <= enemy.body.top + 22) {
      enemy.hopAway();
      p.bounce();
      services.audio.play('sfx-pop');
      this.celebrate(enemy.x, enemy.y - 30, false);
      return;
    }
    if (p.isInvulnerable()) return;
    this.hearts -= 1;
    p.knockback(enemy.x);
    services.audio.play('sfx-hurt');
    p.squash(1.2, 0.8);
    this.emitHud();
    if (this.hearts <= 0) {
      this.feedback('info', "Let's try again from the flag!", p.x, p.y - 120);
      this.time.delayedCall(500, () => this.respawnPlayer(true));
    } else {
      this.feedback('info', 'Oops! Careful!', p.x, p.y - 110);
    }
  }

  /** Back to the last checkpoint. Nothing collected or solved is ever lost. */
  respawnPlayer(refillHearts: boolean): void {
    if (this.respawning) return;
    this.respawning = true;
    const cam = this.cameras.main;
    cam.fadeOut(250, 36, 51, 84);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.player.respawnAt(this.respawn.x, this.respawn.y - 2);
      if (refillHearts || this.hearts <= 0) this.hearts = PLAYER.maxHearts;
      this.emitHud();
      cam.fadeIn(300, 36, 51, 84);
      this.respawning = false;
    });
  }

  private levelComplete(x: number, y: number): void {
    if (this.complete) return;
    this.complete = true;
    const p = this.player;
    p.frozen = true;
    services.audio.duck(true);
    services.audio.play('jingle-star');
    this.celebrate(x, y, true);
    this.time.delayedCall(350, () => this.celebrate(x - 80, y - 40, true));
    this.time.delayedCall(700, () => { services.audio.play('jingle-complete'); this.celebrate(x + 80, y - 40, true); });
    if (this.anims.exists('numbo-cheer')) p.play('numbo-cheer');
    this.feedback('correct', `You found number star ${this.levelId}!`, x, y - 90);
    gameBus.emit(EV.questionClear);
    gameBus.emit(EV.hintClear);
    const perf = computeStars({ coins: this.coins, totalCoins: this.totalCoins, questions: this.questions, firstTry: this.firstTry, hintsUsed: this.hintsShown });
    const res = services.progress.recordLevelComplete(this.levelId, this.coins, this.totalCoins, perf.stars);
    const data: ResultsData = {
      levelId: this.levelId, coins: this.coins, totalCoins: this.totalCoins, questions: this.questions, firstTry: this.firstTry,
      hints: this.hintsShown, stars: perf.stars, starReasons: perf.reasons, message: perf.message, unlockedNew: res.unlockedNew,
      challenges: this.challenges.length, timeSec: Math.round((this.time.now - this.startTime) / 1000), topics: [...this.topics],
    };
    this.time.delayedCall(services.testMode ? 600 : 2600, () => {
      this.cameras.main.fadeOut(400, 255, 255, 255);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        services.audio.duck(false);
        this.scene.stop('HUD');
        this.scene.start('Results', data);
      });
    });
  }

  emitHud(): void {
    const state: HudState = {
      hearts: this.hearts, maxHearts: PLAYER.maxHearts, coins: this.coins, totalCoins: this.totalCoins,
      challengesDone: this.challenges.filter((c) => c.solved).length, challengesTotal: this.challenges.length,
      levelName: this.def.name, hasKey: this.hasKey,
    };
    this.registry.set('hud', state);
    gameBus.emit(EV.hud, state);
  }

  // ---------------------------------------------------------------------------
  // Pause handling
  // ---------------------------------------------------------------------------

  openPauseMenu(): void {
    if (this.menuOpen || this.complete || !this.scene.isActive('Game') && !this.orientationBlocked) return;
    this.menuOpen = true;
    this.inputs.reset();
    if (!this.scene.isPaused()) this.scene.pause();
    this.scene.launch('Pause', { levelId: this.levelId });
    this.scene.bringToTop('Pause');
  }

  /** Called by PauseScene. Never resumes over the rotate screen. */
  resumeFromMenu(): void {
    this.menuOpen = false;
    this.inputs.reset();
    if (!this.orientationBlocked) this.scene.resume();
  }

  private setOrientationBlocked(blocked: boolean): void {
    this.orientationBlocked = blocked;
    if (blocked) {
      this.inputs?.reset();
      if (!this.scene.isPaused()) this.scene.pause();
    } else if (!this.menuOpen && this.scene.isPaused()) {
      this.scene.resume();
    }
  }

  restartFromCheckpoint(): void {
    this.respawnPlayer(false);
  }

  // ---------------------------------------------------------------------------
  // Update loop
  // ---------------------------------------------------------------------------

  override update(time: number, delta: number): void {
    const dt = Math.min(delta, 50);
    const p = this.player;
    if (this.inputs.consumePause()) { this.openPauseMenu(); return; }
    if (this.inputs.consumeFullscreen()) void services.responsive.toggleFullscreen();
    if (this.inputs.updateRestart(dt)) { this.feedback('info', 'Back to the flag!', p.x, p.y - 120); this.restartFromCheckpoint(); }
    gameBus.emit(EV.restartHold, Math.max(0, this.inputs.restartHeldMs) / 1000);

    p.update(this.inputs, dt);
    for (const mp of this.platforms) mp.update(time);
    for (const en of this.enemies) if (en.active) en.update(dt);
    let nearestSign: Sign | undefined;
    for (const s of this.signs) if (!nearestSign || Math.abs(s.x - p.x) < Math.abs(nearestSign.x - p.x)) nearestSign = s;
    for (const s of this.signs) s.update(p.x, s === nearestSign);
    for (const ch of this.challenges) ch.update(time, dt);

    // Resolve block hits: only the block closest to Numbo's head counts (no double activation).
    if (this.pendingHits.length) {
      if (time - this.lastBlockHit > 300) {
        const block = this.pendingHits.reduce((best, b) => (Math.abs(b.x - p.x) < Math.abs(best.x - p.x) ? b : best));
        this.lastBlockHit = time;
        services.audio.play('sfx-bump');
        this.blockHandlers.get(block)?.(block);
      }
      this.pendingHits = [];
    }

    // Water and falling out of the world: gentle return to the last safe point.
    if (!this.respawning && !this.complete) {
      const inWater = this.waterZones.some((z) => this.overlaps(z));
      if (inWater || p.y > this.layout.rows * TILE + 80) {
        services.audio.play('sfx-soft');
        if (inWater) this.splash(p.x, 10 * TILE);
        this.feedback('info', 'Splash! Try again!', p.x, 9 * TILE - 40);
        this.respawnPlayer(false);
      }
    }

    // Parallax.
    const cam = this.cameras.main;
    this.fitCameraBounds();
    this.updateParallax(cam.scrollX);

  }

  private splash(x: number, y: number): void {
    const e = this.add.particles(x, y, 'dot', { speed: { min: 80, max: 220 }, angle: { min: 220, max: 320 }, lifespan: 500, scale: { start: 0.8, end: 0 }, tint: 0x9fe0ff, gravityY: 600, emitting: false }).setDepth(DEPTH.fx);
    e.explode(14);
    this.time.delayedCall(700, () => e.destroy());
  }

  // ---------------------------------------------------------------------------
  // Test / QA hooks (window.__numbo) - used by Playwright to verify every level is completable
  // through the real physics and collision code.
  // ---------------------------------------------------------------------------

  private registerTestHooks(): void {
    if (!services.testMode) return;
    const w = window as unknown as { __numboGame?: GameScene };
    w.__numboGame = this;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { if (w.__numboGame === this) delete w.__numboGame; });
  }

  testState() {
    const p = this.player;
    return {
      levelId: this.levelId, complete: this.complete, coins: this.coins, totalCoins: this.totalCoins, hearts: this.hearts,
      player: { x: Math.round(p.x), y: Math.round(p.y), grounded: p.grounded },
      paused: this.scene.isPaused(), menuOpen: this.menuOpen,
      challenges: this.challenges.map((c) => ({ id: c.id, kind: c.layout.def.kind, solved: c.solved, active: c.active, x0: c.x0, x1: c.x1, prompt: c.question?.prompt, answer: c.question?.answer })),
      goal: { x: this.layout.goal.c * TILE + TILE / 2, y: this.layout.goal.r * TILE + TILE / 2 },
    };
  }

  /**
   * One autopilot step towards solving the next unsolved challenge using real physics:
   * teleports Numbo next to the right block/switch/door/coin and performs the action.
   */
  testAutoStep(): string {
    const p = this.player;
    if (this.complete) return 'complete';
    if (this.respawning || p.frozen) return 'busy';
    this.inputs.virtual = { left: false, right: false, jump: false };
    const ch = this.challenges.find((c) => !c.solved);
    if (!ch) {
      const g = this.layout.goal;
      p.respawnAt(g.c * TILE + TILE / 2 - 120, (g.r + 2) * TILE - 2);
      this.inputs.virtual.right = true;
      return 'goal';
    }
    const target = ch.autopilotTarget();
    if (!target) return 'waiting';
    const ground = (ch.layout.ground) * TILE;
    switch (target.action) {
      case 'jump':
        p.respawnAt(target.x, ground - 2);
        p.invulnerableUntil = 0;
        this.time.delayedCall(80, () => { this.inputs.pressVirtualJump(); this.inputs.virtual.jump = true; });
        this.time.delayedCall(500, () => { this.inputs.virtual.jump = false; });
        return `jump@${Math.round(target.x)}`;
      case 'land':
        p.respawnAt(target.x, ground - 200);
        return `land@${Math.round(target.x)}`;
      case 'walk': {
        // Teleport directly onto items above ground; otherwise walk into the target.
        const coinAbove = ch instanceof CountingChallenge ? ch.coins.find((c) => !c.collected && Math.abs(c.x - target.x) < 1) : undefined;
        if (coinAbove) { p.respawnAt(coinAbove.x, coinAbove.y + 30); return 'coin'; }
        // Start just left of the target and keep walking right until the next autopilot step.
        p.respawnAt(target.x - 70, (target.y ?? ground) - 2);
        this.inputs.virtual.right = true;
        return `walk@${Math.round(target.x)}`;
      }
      default:
        return 'none';
    }
  }
}
