import { AnswerBlock } from '../entities/AnswerBlock';
import { services } from '../systems/Services';
import { AnswerBlockChallenge } from './AnswerBlockChallenge';
import { INSTRUCTIONS } from './Challenge';

/** Ordering: bump the blocks from smallest to largest (or largest to smallest). */
export class OrderChallenge extends AnswerBlockChallenge {
  private progress = 0;

  override instruction(): string {
    return `${INSTRUCTIONS.order} (${this.question.prompt.toLowerCase()})`;
  }

  protected override panelExtras() {
    const ordered = this.question.orderedAnswer ?? [];
    const sep = this.question.kind === 'orderAsc' ? '  <  ' : '  >  ';
    return { progress: ordered.map((n, i) => (i < this.progress ? String(n) : '__')).join(sep) };
  }

  protected override onHit(block: AnswerBlock): void {
    if (this.solved || this.isBusy() || block.blockState !== 'idle') return;
    this.busy(350);
    block.bump();
    const ordered = this.question.orderedAnswer ?? [];
    if (block.value === ordered[this.progress]) {
      this.progress += 1;
      block.setState('used');
      block.setBadge(String(this.progress));
      services.audio.play('sfx-gem', { rate: 1 + this.progress * 0.1 });
      this.host.celebrate(block.x, block.y, false);
      this.refreshPanel();
      if (this.progress >= ordered.length) {
        this.correct(block.x, block.y - 40, 'Perfect order!');
        this.solve();
      }
    } else {
      block.wobble();
      const want = this.question.kind === 'orderAsc' ? 'smallest' : 'largest';
      const hint = this.progress === 0 ? `Find the ${want} number first.` : `Which ${want === 'smallest' ? 'small' : 'big'} number is left? Look for the ${want} one.`;
      this.wrong(block.x, block.y - 40, this.hintLevel >= 1 ? undefined : hint);
    }
  }

  override autopilotTarget() {
    if (this.solved) return null;
    const want = (this.question.orderedAnswer ?? [])[this.progress];
    const b = this.blocks.find((x) => x.value === want && x.blockState === 'idle');
    return b ? { x: b.x, action: 'jump' as const } : null;
  }
}
