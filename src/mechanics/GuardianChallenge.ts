import { AnswerBlock } from '../entities/AnswerBlock';
import { Guardian } from '../entities/Props';
import { MathEngine } from '../systems/MathEngine';
import { services } from '../systems/Services';
import { AnswerBlockChallenge } from './AnswerBlockChallenge';
import { INSTRUCTIONS } from './Challenge';
import type { QuestionSpec } from '../types/math';

/** Final friendly guardian: three maths questions instead of a boss fight. */
export class GuardianChallenge extends AnswerBlockChallenge {
  private guardian!: Guardian;
  private specs: QuestionSpec[] = [];
  step = 0;

  protected override initialSpec(): QuestionSpec {
    this.specs = (this.layout.def as { questions: QuestionSpec[] }).questions;
    return this.specs[0];
  }

  override create(): void {
    super.create();
    const g = this.layout.guardian!;
    this.guardian = new Guardian(this.scene, g.c, g.r);
    this.guardian.say('Hello Numbo! Answer my 3 questions to pass!');
  }

  override instruction(): string {
    return INSTRUCTIONS.guardian;
  }

  protected override panelExtras() {
    return { step: { index: this.step + 1, total: this.specs.length } };
  }

  override enter(): void {
    super.enter();
    if (!this.solved) this.guardian.say(`Question ${this.step + 1}: ${this.question.prompt}`);
  }

  protected override onHit(block: AnswerBlock): void {
    if (this.solved || this.isBusy() || block.blockState !== 'idle') return;
    this.busy(500);
    block.bump();
    if (MathEngine.check(this.question, block.value)) {
      block.setState('correct');
      this.correct(block.x, block.y - 40);
      this.guardian.happy();
      this.step += 1;
      if (this.step >= this.specs.length) {
        this.guardian.say('Wonderful! The star is yours!');
        this.scene.time.delayedCall(600, () => { this.guardian.stepAside(); this.solve(); });
        return;
      }
      this.guardian.say(['Well done!', 'Brilliant!'][this.step - 1] ?? 'Great!');
      this.scene.time.delayedCall(1100, () => {
        this.newQuestion(this.specs[this.step]);
        this.applyQuestion();
        services.audio.play('sfx-magic');
        this.guardian.say(`Question ${this.step + 1}: ${this.question.prompt}`);
        this.refreshPanel();
      });
    } else {
      block.wobble();
      this.guardian.say('Hmm, not quite. Try again!');
      this.wrong(block.x, block.y - 40);
    }
  }
}
