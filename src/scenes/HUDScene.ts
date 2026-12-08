import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config/GameConfig';
import { getLevel } from '../data/levels';
import { AssetManager } from '../systems/AssetManager';
import { EV, gameBus, type HintData, type HudState, type QuestionPanelData } from '../systems/GameEvents';
import { reducedMotion, services } from '../systems/Services';
import { drawHintVisual } from '../ui/HintVisual';
import { darkTxt, drawPanel, txt } from '../ui/text';

const PANEL_TOP = 90;
const OBJ_SIZE = 40;
const OBJ_PER_ROW = 10;

/**
 * Heads-up display running above GameScene: hearts, coins, key, challenge progress,
 * the current question panel and hint panel, plus the hold-R restart indicator.
 * Top-right corner is left clear for the DOM pause/fullscreen buttons.
 */
export class HUDScene extends Phaser.Scene {
  private hearts: Phaser.GameObjects.Image[] = [];
  private coinText!: Phaser.GameObjects.Text;
  private keyIcon!: Phaser.GameObjects.Image;
  private dots: Phaser.GameObjects.Image[] = [];
  private qPanel!: Phaser.GameObjects.Container;
  private qBg!: Phaser.GameObjects.Graphics;
  private qPrompt!: Phaser.GameObjects.Text;
  private qInstr!: Phaser.GameObjects.Text;
  private qProgress!: Phaser.GameObjects.Text;
  private qHint!: Phaser.GameObjects.Text;
  private qObjects!: Phaser.GameObjects.Container;
  private objectsKey = '';
  private hintPanel?: Phaser.GameObjects.Container;
  private restartRing!: Phaser.GameObjects.Graphics;
  private restartLabel!: Phaser.GameObjects.Text;
  private lastHud?: HudState;
  private currentQ: string | null = null;

  constructor() {
    super('HUD');
  }

  create(data: { levelId: number; levelName: string }): void {
    this.hearts = [];
    this.dots = [];
    this.hintPanel = undefined;
    this.currentQ = null;
    this.lastHud = undefined;

    // --- Status bar (top-left) ---------------------------------------------------------
    const bar = this.add.graphics();
    drawPanel(bar, 250, 50, 460, 74, { alpha: 0.92, radius: 37, border: 4 });
    const face = AssetManager.frame(this, 'tiles', 'hud_player_green');
    this.add.image(52, 50, face.key, face.frame).setScale(0.85);
    for (let i = 0; i < 3; i++) {
      const f = AssetManager.frame(this, 'tiles', 'hud_heart');
      this.hearts.push(this.add.image(110 + i * 50, 50, f.key, f.frame).setScale(0.75));
    }
    const coin = AssetManager.frame(this, 'tiles', 'hud_coin');
    this.add.image(285, 50, coin.key, coin.frame).setScale(0.75);
    this.coinText = darkTxt(this, 312, 52, '0', 32, { origin: [0, 0.5] });
    const key = AssetManager.frame(this, 'tiles', 'hud_key_yellow');
    this.keyIcon = this.add.image(440, 50, key.key, key.frame).setScale(0.7).setVisible(false);

    // --- Level name + challenge dots (top-centre) ----------------------------------------
    const def = getLevel(data.levelId);
    txt(this, GAME_WIDTH / 2 + 60, 30, data.levelName, 26);
    const count = def.segments.filter((s) => s.t === 'challenge').length;
    for (let i = 0; i < count; i++) {
      const x = GAME_WIDTH / 2 + 60 + (i - (count - 1) / 2) * 34;
      this.dots.push(this.add.image(x, 64, 'ui-star-outline').setDisplaySize(28, 28));
    }

    // --- Question panel -------------------------------------------------------------------
    // Anchored at its top edge (y = PANEL_TOP); it grows downwards for objects and hints.
    this.qBg = this.add.graphics();
    this.qPrompt = darkTxt(this, 0, 40, '', 44);
    this.qInstr = darkTxt(this, 0, 84, '', 24, { bold: false, wrap: 700 });
    this.qProgress = txt(this, 300, 40, '', 30, { color: COLORS.yellowCss });
    this.qObjects = this.add.container(0, 0);
    this.qHint = darkTxt(this, 0, 130, '', 24, { color: '#2a6fd6', wrap: 700 });
    this.qPanel = this.add.container(GAME_WIDTH / 2, PANEL_TOP, [this.qBg, this.qPrompt, this.qInstr, this.qProgress, this.qObjects, this.qHint]).setVisible(false);

    // --- Restart-hold indicator ------------------------------------------------------------
    this.restartRing = this.add.graphics();
    this.restartLabel = txt(this, GAME_WIDTH / 2, 600, 'Keep holding R to go back to the flag', 24).setVisible(false);

    // --- Level intro banner ----------------------------------------------------------------
    this.showBanner(def.name, def.tagline);

    const initial = this.registry.get('hud') as HudState | undefined;
    if (initial) this.updateHud(initial);

    gameBus.on(EV.hud, this.updateHud, this);
    gameBus.on(EV.question, this.showQuestion, this);
    gameBus.on(EV.questionClear, this.clearQuestion, this);
    gameBus.on(EV.hint, this.showHint, this);
    gameBus.on(EV.hintClear, this.clearHint, this);
    gameBus.on(EV.restartHold, this.drawRestart, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      gameBus.off(EV.hud, this.updateHud, this);
      gameBus.off(EV.question, this.showQuestion, this);
      gameBus.off(EV.questionClear, this.clearQuestion, this);
      gameBus.off(EV.hint, this.showHint, this);
      gameBus.off(EV.hintClear, this.clearHint, this);
      gameBus.off(EV.restartHold, this.drawRestart, this);
    });
  }

  private showBanner(title: string, tagline: string): void {
    const c = this.add.container(GAME_WIDTH / 2, 330);
    const g = this.add.graphics();
    drawPanel(g, 0, 0, 760, 150, { radius: 30 });
    c.add([g, darkTxt(this, 0, -26, title, 50), darkTxt(this, 0, 32, tagline, 26, { bold: false, wrap: 700 })]);
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, y: reducedMotion() ? 330 : { from: 300, to: 330 }, duration: 350, ease: 'Back.Out' });
    this.tweens.add({ targets: c, alpha: 0, delay: 2600, duration: 400, onComplete: () => c.destroy() });
  }

  private updateHud(s: HudState): void {
    const prev = this.lastHud;
    this.lastHud = s;
    this.hearts.forEach((h, i) => {
      const f = AssetManager.frame(this, 'tiles', i < s.hearts ? 'hud_heart' : 'hud_heart_empty');
      h.setTexture(f.key, f.frame);
      h.setVisible(i < s.maxHearts);
    });
    if (prev && s.hearts < prev.hearts && !reducedMotion()) {
      const h = this.hearts[s.hearts];
      if (h) this.tweens.add({ targets: h, scale: { from: 1.1, to: 0.75 }, duration: 300 });
    }
    this.coinText.setText(String(s.coins));
    if (prev && s.coins > prev.coins && !reducedMotion()) this.tweens.add({ targets: this.coinText, scale: { from: 1.25, to: 1 }, duration: 200 });
    this.keyIcon.setVisible(s.hasKey);
    this.dots.forEach((d, i) => {
      const done = i < s.challengesDone;
      d.setTexture(done ? 'ui-star' : 'ui-star-outline').setDisplaySize(28, 28);
      if (done && prev && i === s.challengesDone - 1 && prev.challengesDone < s.challengesDone && !reducedMotion()) {
        this.tweens.add({ targets: d, displayWidth: { from: 48, to: 28 }, displayHeight: { from: 48, to: 28 }, duration: 400, ease: 'Back.Out' });
      }
    });
  }

  private layoutQuestion(): void {
    const hasHint = this.qHint.text.length > 0;
    const hasProgress = this.qProgress.text.length > 0;
    const objRows = this.qObjects.length ? Math.ceil(this.qObjects.length / OBJ_PER_ROW) : 0;
    const objW = Math.min(this.qObjects.length, OBJ_PER_ROW) * (OBJ_SIZE + 6);
    const promptW = this.qPrompt.width;
    const badgeW = Math.max(116, this.qProgress.width + 36);
    const w = Math.max(520, Math.min(1000, Math.max(promptW + (hasProgress ? badgeW * 2 + 60 : 80), this.qInstr.width + 60, objW + 60, hasHint ? this.qHint.width + 60 : 0)));
    let y = 106;
    if (objRows) {
      this.qObjects.setPosition(-(objW - OBJ_SIZE - 6) / 2, y + OBJ_SIZE / 2 + 2);
      y += objRows * (OBJ_SIZE + 6) + 8;
    }
    if (hasHint) {
      this.qHint.setY(y + this.qHint.height / 2);
      y += this.qHint.height + 8;
    }
    const h = Math.max(108, y + 4);
    this.qBg.clear();
    drawPanel(this.qBg, 0, h / 2, w, h, { alpha: 0.95, radius: 26 });
    // Prompt sits left of centre when the progress badge is shown so they never overlap.
    this.qPrompt.setX(hasProgress ? -(badgeW / 2 + 10) : 0);
    this.qProgress.setPosition(w / 2 - 16 - badgeW / 2, 40);
    if (hasProgress) this.qBg.fillStyle(COLORS.navy, 1).fillRoundedRect(w / 2 - 16 - badgeW, 16, badgeW, 48, 18);
  }

  private setObjects(o: QuestionPanelData['objects']): void {
    const key = o ? `${o.frame}x${o.count}` : '';
    if (key === this.objectsKey) return;
    this.objectsKey = key;
    this.qObjects.removeAll(true);
    if (!o) return;
    const f = AssetManager.frame(this, 'tiles', o.frame);
    for (let i = 0; i < o.count; i++) {
      const img = this.add.image((i % OBJ_PER_ROW) * (OBJ_SIZE + 6), Math.floor(i / OBJ_PER_ROW) * (OBJ_SIZE + 6), f.key, f.frame).setDisplaySize(OBJ_SIZE, OBJ_SIZE);
      this.qObjects.add(img);
    }
  }

  private showQuestion(d: QuestionPanelData): void {
    const isNew = this.currentQ !== d.question.id;
    this.currentQ = d.question.id;
    this.qPrompt.setText(d.question.prompt);
    this.qInstr.setText(d.step ? `Question ${d.step.index} of ${d.step.total}. ${d.instruction}` : d.instruction);
    this.qProgress.setText(d.progress ?? '');
    this.setObjects(d.objects);
    if (isNew) this.qHint.setText('');
    this.layoutQuestion();
    if (!this.qPanel.visible || isNew) {
      // Cancel a pending fade-out from the previous challenge so it cannot hide this panel.
      this.tweens.killTweensOf(this.qPanel);
      this.qPanel.setVisible(true).setAlpha(1).setScale(1);
      if (!reducedMotion()) this.tweens.add({ targets: this.qPanel, scale: { from: 0.85, to: 1 }, alpha: { from: 0, to: 1 }, duration: 260, ease: 'Back.Out' });
      else this.qPanel.setAlpha(1).setScale(1);
    }
  }

  private clearQuestion(): void {
    this.currentQ = null;
    this.setObjects(undefined);
    this.qHint.setText('');
    this.clearHint();
    if (!this.qPanel.visible) return;
    this.tweens.killTweensOf(this.qPanel);
    this.tweens.add({ targets: this.qPanel, alpha: 0, duration: 200, onComplete: () => { if (!this.currentQ) this.qPanel.setVisible(false); } });
  }

  private showHint(d: HintData): void {
    this.qHint.setText(`Hint: ${d.text}`);
    this.layoutQuestion();
    if (d.level < 2) return;
    this.hintPanel?.destroy();
    // Bottom centre, over the ground: never hides answer blocks, switches or doors.
    // Shifted right of the on-screen move buttons when touch controls are visible.
    const w = 500, h = 176;
    const x = services.touch.visible ? 760 : GAME_WIDTH / 2, y = GAME_HEIGHT - h / 2 - 10;
    const c = this.add.container(x, y);
    const g = this.add.graphics();
    drawPanel(g, 0, 0, w, h, { radius: 24, fill: 0xfffbe6 });
    const title = darkTxt(this, -w / 2 + 22, -h / 2 + 24, 'Look!', 24, { origin: [0, 0.5] });
    const vis = drawHintVisual(this, d.question.visual, w - 60, h - 40, !reducedMotion());
    vis.setPosition(0, 10);
    const close = this.add.image(w / 2 - 22, -h / 2 + 22, 'icon-cross').setDisplaySize(28, 28).setTint(COLORS.navy);
    c.add([g, title, vis, close]);
    c.setSize(w, h).setInteractive(new Phaser.Geom.Rectangle(0, 0, w, h), Phaser.Geom.Rectangle.Contains);
    c.on('pointerup', () => this.clearHint());
    this.hintPanel = c;
    if (!reducedMotion()) this.tweens.add({ targets: c, y: { from: GAME_HEIGHT + h, to: y }, duration: 350, ease: 'Back.Out' });
  }

  private clearHint(): void {
    const p = this.hintPanel;
    this.hintPanel = undefined;
    if (!p) return;
    this.tweens.add({ targets: p, alpha: 0, duration: 200, onComplete: () => p.destroy() });
  }

  private drawRestart(seconds: number): void {
    const g = this.restartRing;
    g.clear();
    const show = seconds > 0.05;
    this.restartLabel.setVisible(show);
    if (!show) return;
    g.lineStyle(10, COLORS.navy, 0.5).strokeCircle(GAME_WIDTH / 2, 540, 34);
    g.lineStyle(10, COLORS.yellow, 1);
    g.beginPath();
    g.arc(GAME_WIDTH / 2, 540, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, seconds), false);
    g.strokePath();
  }
}
