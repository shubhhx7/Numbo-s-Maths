import { TILE } from '../config/GameConfig';
import { AnswerBlock } from '../entities/AnswerBlock';
import { MathEngine } from '../systems/MathEngine';
import { Challenge, INSTRUCTIONS } from './Challenge';
import type { QuestionSpec } from '../types/math';
import type { QuestionPanelData } from '../systems/GameEvents';

/**
 * Answer blocks: e.g. "12 + 5 = ?" with blocks 15, 17, 19. Jump into the correct block.
 * Also used for counting objects, number recognition, comparisons and skip counting.
 */
export class AnswerBlockChallenge extends Challenge {
  blocks: AnswerBlock[] = [];

  /** The first question's spec (the guardian overrides this). */
  protected initialSpec(): QuestionSpec {
    return (this.layout.def as { question: QuestionSpec }).question;
  }

  create(): void {
    this.newQuestion(this.initialSpec());
    this.layout.slots.forEach((s, i) => {
      const b = new AnswerBlock(this.scene, s.c * TILE + TILE / 2, s.r * TILE + TILE / 2, i);
      this.blocks.push(b);
      this.host.registerBlock(b, (blk) => this.onHit(blk));
    });
    this.applyQuestion();
    this.makeGate();
  }

  instruction(): string {
    return INSTRUCTIONS.blocks;
  }

  protected applyQuestion(): void {
    this.blocks.forEach((b, i) => b.setValue(this.question.options[i] ?? ''));
    this.refreshPanel();
  }

  /** For "How many gems?" questions the real gems are shown inside the question panel. */
  protected override panelExtras(): Partial<QuestionPanelData> {
    if (this.question.kind !== 'countObjects') return {};
    const gems = ['gem_blue', 'gem_green', 'gem_red', 'gem_yellow'];
    const n = this.question.answer as number;
    return { objects: { frame: gems[(n + this.layout.index) % gems.length], count: n } };
  }

  protected onHit(block: AnswerBlock): void {
    if (this.solved || this.isBusy() || block.blockState !== 'idle') return;
    this.busy(450);
    block.bump();
    if (MathEngine.check(this.question, block.value)) {
      block.setState('correct');
      this.blocks.filter((b) => b !== block).forEach((b) => b.setState('locked'));
      this.correct(block.x, block.y - 40);
      this.onCorrect(block);
    } else {
      block.wobble();
      this.wrong(block.x, block.y - 40);
    }
  }

  protected onCorrect(_block: AnswerBlock): void {
    this.solve();
  }

  autopilotTarget() {
    if (this.solved) return null;
    const b = this.blocks.find((x) => MathEngine.check(this.question, x.value));
    return b ? { x: b.x, action: 'jump' as const } : null;
  }
}
