import Phaser from 'phaser';
import { DEPTH, TILE } from '../config/GameConfig';
import { AnswerBlock } from '../entities/AnswerBlock';
import { Collectible } from '../entities/Collectible';
import { services } from '../systems/Services';
import { Challenge, INSTRUCTIONS } from './Challenge';
import type { QuestionSpec } from '../types/math';
import { txt } from '../ui/text';
import { countingStatus } from './countingStatus';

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
    this.putBack.label.setColor('#ffffff').setStroke('#243354', 5);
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
    return INSTRUCTIONS.counting;
  }

  /** Current status: counter, message and colour all come from countingStatus(count, target). */
  get status() {
    return countingStatus(this.count, this.target);
  }

  protected override panelExtras() {
    const st = this.status;
    return { progress: st.progress, status: { text: st.message, tone: st.tone } };
  }

  /** Called immediately after every collect / put-back: counter, panel and hint stay in step. */
  private updateCounter(): void {
    const st = this.status;
    this.counterText.setText(st.progress);
    this.counterText.setColor(st.state === 'exact' ? '#7dffa0' : st.state === 'over' ? '#ffb36b' : '#ffffff');
    // Any older hint text (e.g. from a gate check) would now be stale: the status line replaces it.
    this.host.clearHint();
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
    if (this.status.state === 'exact') this.host.feedback('info', 'Perfect!', this.host.player.x, this.host.player.y - 120);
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
    const st = this.status;
    if (st.state === 'exact') {
      this.correct(gx, this.host.player.y - 100, `Exactly ${this.target}! Great counting!`);
      this.solve();
      return;
    }
    // Not yet: the card's status line already says what to do ("Collect 2 more!" / "Put 1 coin back!").
    this.wrong(gx - 40, this.host.player.y - 100, st.message);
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
