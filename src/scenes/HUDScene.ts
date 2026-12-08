import Phaser from 'phaser';
import { COLORS } from '../config/GameConfig';
import { getLevel } from '../data/levels';
import { AssetManager } from '../systems/AssetManager';
import { EV, gameBus, type HintData, type HudState, type QuestionPanelData } from '../systems/GameEvents';
import { reducedMotion } from '../systems/Services';
import { drawHintVisual } from '../ui/HintVisual';
import { markUi, onResize, view } from '../ui/layout';
import { hasKids, INK, KG, parchment } from '../ui/kids';
import { darkTxt, txt } from '../ui/text';
import { SPACE, TYPE } from '../ui/theme';

/** Warm brown ink for text on parchment. */
const INK_TEXT = '#4a2a14';
const INK_SOFT = '#7a5230';
const HINT_INK = '#1d5fb8';

const OBJ_SIZE = 34;
const OBJ_PER_ROW = 10;
const PILL_H = 54;
/** Slim HUD cards: cream fill, thin wooden edge (no leafy parchment over the play field). */
const CARD_FILL = 0xfff6dc;
const CARD_EDGE = 0x8a5a2b;
const STATUS_INK: Record<string, string> = { info: INK_SOFT, good: '#1e8c3a', warn: '#c0392b' };

/** Draw a slim rounded card, top-centre anchored at (0, 0) unless `left` is set. */
function card(g: Phaser.GameObjects.Graphics, w: number, h: number, left = false): void {
  const x = left ? 0 : -w / 2, r = Math.min(16, h / 2);
  g.clear();
  g.fillStyle(0x2b1608, 0.22).fillRoundedRect(x + 2, 4, w, h, r);
  g.fillStyle(CARD_FILL, 0.96).fillRoundedRect(x, 0, w, h, r);
  g.lineStyle(3, CARD_EDGE, 1).strokeRoundedRect(x, 0, w, h, r);
}

/**
 * Heads-up display running above GameScene.
 *  - top-left: hearts, coins, key and challenge progress in one compact pill
 *  - top-centre: the current question (only while a challenge is active)
 *  - top-right: left clear for the DOM pause / full-screen buttons
 *  - bottom: picture hint, placed between the touch controls
 * Everything is positioned from the live screen size and safe area, and re-laid out on resize.
 */
export class HUDScene extends Phaser.Scene {
  private hearts: Phaser.GameObjects.Image[] = [];
  private coinText!: Phaser.GameObjects.Text;
  private keyIcon!: Phaser.GameObjects.Image;
  private progressText!: Phaser.GameObjects.Text;
  private pill!: Phaser.GameObjects.Container;
  private pillBg!: Phaser.GameObjects.Graphics;
  private pillW = 0;
  private pillBase = 0;
  private qPanel!: Phaser.GameObjects.Container;
  private qBg!: Phaser.GameObjects.Graphics;
  private qBadge!: Phaser.GameObjects.Graphics;
  private qVisual?: Phaser.GameObjects.Container;
  private visualTimer?: Phaser.Time.TimerEvent;
  private status: QuestionPanelData['status'];
  private instruction = '';
  private qPrompt!: Phaser.GameObjects.Text;
  private qInstr!: Phaser.GameObjects.Text;
  private qProgress!: Phaser.GameObjects.Text;
  private qObjects!: Phaser.GameObjects.Container;
  private qSize = { w: 0, h: 0 };
  private objectsKey = '';
  private hintText = '';
  private restartRing!: Phaser.GameObjects.Graphics;
  private restartLabel!: Phaser.GameObjects.Text;
  private lastHud?: HudState;
  private currentQ: string | null = null;

  constructor() {
    super('HUD');
  }

  create(data: { levelId: number; levelName: string; resized?: boolean }): void {
    this.hearts = [];
    this.qVisual = undefined;
    this.status = undefined;
    this.currentQ = null;
    this.lastHud = undefined;
    this.objectsKey = '';
    this.hintText = '';
    const v = view(this);

    // --- Status pill (top-left) ----------------------------------------------------------------
    this.pillBg = this.add.graphics();
    const items: Phaser.GameObjects.GameObject[] = [this.pillBg];
    let x = SPACE.md;
    for (let i = 0; i < 3; i++) {
      const f = AssetManager.frame(this, 'tiles', 'hud_heart');
      const h = this.add.image(x + 18, 0, f.key, f.frame).setScale(0.58);
      this.hearts.push(h);
      items.push(h);
      x += 40;
    }
    x += SPACE.sm;
    if (hasKids(this, 'coins')) items.push(this.add.image(x + 16, 0, KG, 'coins').setDisplaySize(32, 32));
    else { const coin = AssetManager.frame(this, 'tiles', 'hud_coin'); items.push(this.add.image(x + 18, 0, coin.key, coin.frame).setScale(0.66)); }
    this.coinText = darkTxt(this, x + 38, 2, '0', 26, { origin: [0, 0.5], color: INK_TEXT });
    items.push(this.coinText);
    x += 38 + 48;
    items.push(this.add.image(x + 12, 0, 'ui-star').setDisplaySize(26, 26));
    this.progressText = darkTxt(this, x + 30, 2, '0/0', 24, { origin: [0, 0.5], color: INK_TEXT });
    items.push(this.progressText);
    x += 30 + 52;
    const key = AssetManager.frame(this, 'tiles', 'hud_key_yellow');
    this.keyIcon = this.add.image(x + 14, 0, key.key, key.frame).setScale(0.52).setVisible(false);
    items.push(this.keyIcon);
    this.pillBase = x;
    this.pillW = x;
    this.pill = this.add.container(v.left, v.top + PILL_H / 2, items);
    // Small screens: keep the pill readable (at least ~ 26 CSS px tall).
    this.pill.setScale(Math.max(1, Math.min(1.5, (26 * v.ratio) / PILL_H)));
    markUi(this.pill, 'status pill', () => ({ x: this.pill.x, y: this.pill.y - (PILL_H / 2) * this.pill.scaleY, w: this.pillW * this.pill.scaleX, h: PILL_H * this.pill.scaleY }));
    this.drawPill(false);

    // --- Question panel (top-centre) --------------------------------------------------------------
    // Compact: sized from the rendered text, 30-45 % of the screen width, only while a challenge is active.
    this.qBg = this.add.graphics();
    this.qBadge = this.add.graphics();
    const fs = this.fonts();
    this.qPrompt = darkTxt(this, 0, 0, '', fs.prompt, { color: INK_TEXT });
    this.qInstr = darkTxt(this, 0, 0, '', fs.small, { bold: true, color: INK_SOFT });
    this.qProgress = txt(this, 0, 0, '', fs.small + 2, { color: INK.cream, strokeThickness: 0 });
    this.qObjects = this.add.container(0, 0);
    this.qPanel = this.add.container(v.cx, v.top, [this.qBg, this.qBadge, this.qPrompt, this.qInstr, this.qProgress, this.qObjects]).setVisible(false);
    markUi(this.qPanel, 'question panel', () => ({ x: this.qPanel.x - this.qSize.w / 2, y: this.qPanel.y, w: this.qSize.w, h: this.qSize.h }));

    // --- Restart-hold indicator --------------------------------------------------------------------
    this.restartRing = this.add.graphics();
    this.restartLabel = txt(this, v.cx, v.bottom - 30, 'Keep holding R', TYPE.small).setVisible(false);

    const def = getLevel(data.levelId);
    if (!data.resized) this.showBanner(def.name, def.tagline);

    const initial = this.registry.get('hud') as HudState | undefined;
    if (initial) this.updateHud(initial);
    const q = this.registry.get('question') as QuestionPanelData | null | undefined;
    if (q) this.showQuestion(q, false);
    const hint = this.registry.get('hint') as HintData | null | undefined;
    if (q && hint) this.showHint(hint);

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
    // Rotation / window resize / full screen: rebuild at the new size, keeping the question.
    onResize(this, () => this.scene.restart({ ...data, resized: true }));
    // Touch controls appear / disappear (hybrid devices): keep hints clear of them.
    this.time.delayedCall(50, () => this.layoutQuestion());
  }

  private drawPill(withKey: boolean): void {
    const w = this.pillBase + (withKey ? 28 + SPACE.sm : 0);
    card(this.pillBg, w, PILL_H, true);
    this.pillBg.setY(-PILL_H / 2);
    this.pillW = w;
  }

  private showBanner(title: string, tagline: string): void {
    const v = view(this);
    const w = Math.min(700, v.right - v.left), h = 140;
    const c = this.add.container(v.cx, v.cy - 20);
    c.add([
      parchment(this, 0, 0, w, h),
      txt(this, 0, -24, title, TYPE.heading + 6, { color: INK.red, stroke: INK.cream, strokeThickness: 6 }),
      darkTxt(this, 0, 32, tagline, TYPE.small, { bold: false, wrap: w - SPACE.xl, color: INK_SOFT }),
    ]);
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, y: reducedMotion() ? c.y : { from: c.y - 30, to: c.y }, duration: 350, ease: 'Back.Out' });
    this.tweens.add({ targets: c, alpha: 0, delay: 2400, duration: 400, onComplete: () => c.destroy() });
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
      if (h) this.tweens.add({ targets: h, scale: { from: 0.85, to: 0.58 }, duration: 300 });
    }
    this.coinText.setText(String(s.coins));
    if (prev && s.coins > prev.coins && !reducedMotion()) this.tweens.add({ targets: this.coinText, scale: { from: 1.3, to: 1 }, duration: 220, ease: 'Back.Out' });
    this.progressText.setText(`${s.challengesDone}/${s.challengesTotal}`);
    if (prev && s.challengesDone > prev.challengesDone && !reducedMotion()) this.tweens.add({ targets: this.progressText, scale: { from: 1.4, to: 1 }, duration: 400, ease: 'Back.Out' });
    if (s.hasKey !== this.keyIcon.visible) {
      this.keyIcon.setVisible(s.hasKey);
      this.drawPill(s.hasKey);
    }
  }

  /** Font sizes in game pixels: never smaller than ~16 / 13 CSS px on phones. */
  private fonts(): { prompt: number; small: number } {
    const r = view(this).ratio;
    return { prompt: Math.round(Math.max(28, Math.min(40, 17 * r))), small: Math.round(Math.max(20, Math.min(30, 13.5 * r))) };
  }

  /**
   * Width budget for the question card: centred in the top band between the status pill and the
   * corner buttons when it fits, otherwise in a row just below them.
   */
  private questionSlot(): { y: number; maxW: number; minW: number } {
    const v = view(this);
    const pillRight = v.left + this.pillW * this.pill.scaleX + SPACE.md;
    const cornerLeft = (v.corner ? v.corner.x : v.right + SPACE.md) - SPACE.md;
    const half = Math.min(v.cx - pillRight, cornerLeft - v.cx);
    const phone = v.ratio > 1.4;
    const cap = v.w * (phone ? 0.56 : 0.45);
    const minW = Math.min(cap, v.w * 0.3);
    if (half * 2 >= Math.min(cap, 520)) return { y: v.top, maxW: Math.min(cap, half * 2), minW: Math.min(minW, half * 2) };
    const below = Math.max(v.top + PILL_H * this.pill.scaleY, v.corner ? v.corner.y + v.corner.h : 0) + SPACE.sm;
    return { y: below, maxW: Math.min(v.w * 0.7, v.right - v.left), minW };
  }

  private layoutQuestion(): void {
    const slot = this.questionSlot();
    const padX = 18, padY = 10, gap = 4;
    const hasProgress = this.qProgress.text.length > 0;
    const badgeW = hasProgress ? Math.max(70, this.qProgress.width + 26) : 0;
    const badgeH = this.qProgress.height + 6;
    const inner = slot.maxW - padX * 2;
    // Prompt wraps beside the badge; status / hint line wraps under it.
    this.qPrompt.setWordWrapWidth(Math.max(120, inner - (hasProgress ? badgeW + SPACE.sm : 0)), true);
    this.qInstr.setWordWrapWidth(inner, true);
    const objRows = this.qObjects.length ? Math.ceil(this.qObjects.length / OBJ_PER_ROW) : 0;
    const objW = Math.min(this.qObjects.length, OBJ_PER_ROW) * (OBJ_SIZE + 4) - 4;
    const rowW = this.qPrompt.width + (hasProgress ? SPACE.sm + badgeW : 0);
    const showInstr = this.qInstr.text.length > 0;
    const visW = this.qVisual ? (this.qVisual.getData('w') as number) : 0;
    const visH = this.qVisual ? (this.qVisual.getData('h') as number) : 0;
    const content = Math.max(rowW, showInstr ? this.qInstr.width : 0, objW, visW);
    const w = Math.round(Math.min(slot.maxW, Math.max(slot.minW, content + padX * 2)));
    const rowH = Math.max(this.qPrompt.height, hasProgress ? badgeH : 0);
    let y = padY + rowH / 2;
    this.qPrompt.setPosition(-rowW / 2 + this.qPrompt.width / 2, y);
    this.qBadge.clear();
    if (hasProgress) {
      const bx = rowW / 2 - badgeW / 2;
      this.qProgress.setPosition(bx, y);
      const tone = this.status?.tone === 'good' ? 0x2e9e57 : this.status?.tone === 'warn' ? 0xd9822b : INK.redHex;
      this.qBadge.fillStyle(0x3b1d12, 0.35).fillRoundedRect(bx - badgeW / 2, y - badgeH / 2 + 3, badgeW, badgeH, badgeH / 2);
      this.qBadge.fillStyle(tone, 1).fillRoundedRect(bx - badgeW / 2, y - badgeH / 2, badgeW, badgeH, badgeH / 2);
    }
    y += rowH / 2 + gap;
    if (objRows) {
      this.qObjects.setPosition(-objW / 2 + OBJ_SIZE / 2, y + OBJ_SIZE / 2);
      y += objRows * (OBJ_SIZE + 4) + gap;
    }
    this.qInstr.setVisible(showInstr);
    if (showInstr) {
      this.qInstr.setPosition(0, y + this.qInstr.height / 2);
      y += this.qInstr.height + gap;
    }
    if (this.qVisual) {
      this.qVisual.setPosition(0, y + visH / 2);
      y += visH + gap;
    }
    const h = Math.round(y + padY - gap);
    card(this.qBg, w, h);
    this.qSize = { w, h };
    this.qPanel.setPosition(view(this).cx, slot.y);
  }

  private setObjects(o: QuestionPanelData['objects']): void {
    const key = o ? `${o.frame}x${o.count}` : '';
    if (key === this.objectsKey) return;
    this.objectsKey = key;
    this.qObjects.removeAll(true);
    if (!o) return;
    const f = AssetManager.frame(this, 'tiles', o.frame);
    for (let i = 0; i < o.count; i++) {
      const img = this.add.image((i % OBJ_PER_ROW) * (OBJ_SIZE + 4), Math.floor(i / OBJ_PER_ROW) * (OBJ_SIZE + 4), f.key, f.frame).setDisplaySize(OBJ_SIZE, OBJ_SIZE);
      this.qObjects.add(img);
    }
  }

  private showQuestion(d: QuestionPanelData, animate = true): void {
    const isNew = this.currentQ !== d.question.id;
    this.currentQ = d.question.id;
    this.qPrompt.setText(d.question.prompt);
    if (isNew) { this.hintText = ''; this.removeVisual(); }
    this.status = d.status;
    this.instruction = d.instruction;
    this.qProgress.setText(d.progress ?? (d.step ? `${d.step.index} of ${d.step.total}` : ''));
    this.setObjects(d.objects);
    this.refreshLine();
    this.layoutQuestion();
    if (!this.qPanel.visible || isNew) {
      // Cancel a pending fade-out from the previous challenge so it cannot hide this panel.
      this.tweens.killTweensOf(this.qPanel);
      this.qPanel.setVisible(true).setAlpha(1).setScale(1);
      if (animate && !reducedMotion()) this.tweens.add({ targets: this.qPanel, y: { from: this.qPanel.y - 16, to: this.qPanel.y }, alpha: { from: 0, to: 1 }, duration: 220, ease: 'Quad.Out' });
    }
  }

  /**
   * One short line under the question. Priority: a live status from the challenge (e.g. counting:
   * "Collect 2 more!" / "Put 1 coin back!" / "Perfect!"), then a hint after a wrong try, then how to answer.
   */
  private refreshLine(): void {
    if (this.status) this.qInstr.setText(this.status.text).setColor(STATUS_INK[this.status.tone] ?? INK_SOFT);
    else if (this.hintText) this.qInstr.setText(this.hintText).setColor(HINT_INK);
    else this.qInstr.setText(this.instruction).setColor(INK_SOFT);
  }

  private clearQuestion(): void {
    this.currentQ = null;
    this.setObjects(undefined);
    this.hintText = '';
    this.status = undefined;
    this.removeVisual();
    if (!this.qPanel.visible) return;
    this.tweens.killTweensOf(this.qPanel);
    this.tweens.add({ targets: this.qPanel, alpha: 0, duration: 200, onComplete: () => { if (!this.currentQ) this.qPanel.setVisible(false); } });
  }

  private showHint(d: HintData): void {
    this.hintText = d.text;
    // A level-2 hint adds a small picture (dots, number line...) inside the question card, for 9 s.
    if (d.level >= 2 && !this.status) {
      this.removeVisual();
      const fs = this.fonts();
      const vw = Math.min(this.questionSlot().maxW - 36, 460), vh = Math.round(fs.small * 3.2);
      const vis = drawHintVisual(this, d.question.visual, vw, vh, !reducedMotion());
      vis.setData('w', vw).setData('h', vh);
      this.qVisual = vis;
      this.qPanel.add(vis);
      this.visualTimer = this.time.delayedCall(9000, () => { this.removeVisual(); this.layoutQuestion(); });
    }
    this.refreshLine();
    this.layoutQuestion();
  }

  private removeVisual(): void {
    this.visualTimer?.remove();
    this.visualTimer = undefined;
    this.qVisual?.destroy();
    this.qVisual = undefined;
  }

  private clearHint(): void {
    this.hintText = '';
    this.removeVisual();
    if (!this.currentQ) return;
    this.refreshLine();
    this.layoutQuestion();
  }

  private drawRestart(seconds: number): void {
    const g = this.restartRing;
    g.clear();
    const show = seconds > 0.05;
    this.restartLabel.setVisible(show);
    if (!show) return;
    const v = view(this);
    const cy = this.restartLabel.y - 70;
    g.lineStyle(10, COLORS.navy, 0.35).strokeCircle(v.cx, cy, 34);
    g.lineStyle(10, COLORS.yellow, 1);
    g.beginPath();
    g.arc(v.cx, cy, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, seconds), false);
    g.strokePath();
  }
}
