import Phaser from 'phaser';
import { DEPTH, TILE } from '../config/GameConfig';
import { AnswerBlock } from '../entities/AnswerBlock';
import { Collectible } from '../entities/Collectible';
import { services } from '../systems/Services';
import { Challenge } from './Challenge';
import type { QuestionSpec } from '../types/math';
import { txt } from '../ui/text';

/**
 * Exact counting: collect exactly N silver challenge coins (separate from gold reward coins),
 * then walk to the gate. Too many? Bump the "-1" block to put one back.
 * The gate checks the count each time Numbo arrives.
 */
export class CountingChallenge extends Challenge {
  coins: Collectible[] = [];
  private stack: Collectible[] = [];
  private putBack!: AnswerBlock;
  private checkZone!: Phaser.GameObjects.Zone;
  private inCheckZone = false;
  private counterText!: Phaser.GameObjects.Text;
  target = 0;
  count = 0;

  create(): void {
    const spec = (this.layout.def as { question: QuestionSpec }).question;
    this.newQuestion(spec);
    this.target = this.question.answer as number;
    for (const [i, cell] of (this.layout.countCoins ?? []).entries()) {
      const coin = new Collectible(this.scene, 'countCoin', `${this.id}-cc${i}`, cell.c * TILE + TILE / 2, cell.r * TILE + TILE / 2);
      this.coins.push(coin);
      this.scene.physics.add.overlap(this.host.player, coin, () => this.collect(coin));
    }
    const pb = this.layout.putBack!;
    this.putBack = new AnswerBlock(this.scene, pb.c * TILE + TILE / 2, pb.r * TILE + TILE / 2, 0, 'block_blue');
    this.putBack.setValue('−1');
    this.putBack.label.setColor('#ffffff').setStroke('#1d2b53', 5);
    this.host.registerBlock(this.putBack, () => this.onPutBack());
    this.makeGate();
    this.gate?.setLabel(String(this.target));
    const gx = this.layout.gate!.c * TILE;
    this.checkZone = this.scene.add.zone(gx - TILE / 2, (this.layout.ground - 1) * TILE, TILE, TILE * 2);
    this.scene.physics.add.existing(this.checkZone, true);
    // Big in-world counter above the gate.
    this.counterText = txt(this.scene, gx - TILE * 1.5, (this.layout.ground - 4.4) * TILE, '', 34).setDepth(DEPTH.worldUi);
    this.updateCounter();
  }

  instruction(): string {
    return `Collect exactly ${this.target} silver coins, then go to the gate!`;
  }

  protected override panelExtras() {
    return { progress: `${this.count} / ${this.target}` };
  }

  private updateCounter(): void {
    this.counterText.setText(`${this.count} / ${this.target}`);
    this.counterText.setColor(this.count === this.target ? '#7dffa0' : this.count > this.target ? '#ffb36b' : '#ffffff');
    this.refreshPanel();
  }

  private collect(coin: Collectible): void {
    if (this.solved) return;
    if (!coin.collect()) return;
    this.count += 1;
    this.stack.push(coin);
    services.audio.play('sfx-gem', { rate: 1 + Math.min(this.count, 12) * 0.04 });
    this.host.feedback('info', String(this.count), coin.x, coin.y - 30);
    this.updateCounter();
    if (this.count === this.target) this.host.feedback('info', `That's ${this.target}! Go to the gate!`, this.host.player.x, this.host.player.y - 120);
    else if (this.count === this.target + 1) this.host.showHint(this.question, 1, `Oops, that's ${this.count}. Too many! Bump the −1 block to put one back.`);
  }

  private onPutBack(): void {
    if (this.solved || this.isBusy()) return;
    this.busy(300);
    this.putBack.bump();
    const coin = this.stack.pop();
    if (!coin) {
      services.audio.play('sfx-bump');
      this.host.feedback('info', 'No coins to put back', this.putBack.x, this.putBack.y - 40);
      return;
    }
    this.count -= 1;
    services.audio.play('sfx-soft');
    coin.restore(this.putBack.x, this.putBack.y - 40);
    this.host.feedback('info', `${this.count}`, this.putBack.x, this.putBack.y - 50);
    this.updateCounter();
    if (this.count === this.target) this.host.clearHint();
  }

  override update(time: number, dt: number): void {
    super.update(time, dt);
    if (this.solved) return;
    const inside = this.host.overlaps(this.checkZone);
    if (inside && !this.inCheckZone) this.check();
    this.inCheckZone = inside;
  }

  private check(): void {
    const gx = this.gate?.x ?? this.host.player.x;
    if (this.count === this.target) {
      this.correct(gx, this.host.player.y - 100, `Exactly ${this.target}! Great counting!`);
      this.solve();
      return;
    }
    const diff = this.target - this.count;
    const hint = diff > 0
      ? `You have ${this.count}. We need ${this.target}. Find ${diff} more!`
      : `You have ${this.count}. That's ${-diff} too many! Bump the −1 block ${-diff === 1 ? 'once' : `${-diff} times`}.`;
    this.wrong(gx - 40, this.host.player.y - 100, this.hintLevel >= 1 ? `Let's count together! ${hint}` : hint);
  }

  autopilotTarget() {
    if (this.solved) return null;
    if (this.count > this.target) return { x: this.putBack.x, action: 'jump' as const };
    const next = this.coins.find((c) => !c.collected);
    // 'walk' onto a coin: the test autopilot teleports onto it (reachability is proven by LevelValidator).
    if (this.count < this.target && next) return { x: next.x, action: 'walk' as const };
    return { x: this.checkZone.x, action: 'walk' as const };
  }
}
