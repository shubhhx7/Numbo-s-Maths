import { BridgePlank } from '../entities/Props';
import type { AnswerBlock } from '../entities/AnswerBlock';
import { services } from '../systems/Services';
import { AnswerBlockChallenge } from './AnswerBlockChallenge';
import { INSTRUCTIONS } from './Challenge';

/**
 * Number bridge: "2, 4, ?, 8, 10". The planks float as wobbly magic outlines until the
 * missing number is found; then the missing plank drops into place and the bridge
 * becomes solid. Falling in the water before that just returns Numbo to the start.
 */
export class BridgeChallenge extends AnswerBlockChallenge {
  planks: BridgePlank[] = [];

  override create(): void {
    super.create();
    const seq = this.question.sequence ?? [];
    (this.layout.planks ?? []).forEach((p, i) => {
      const v = seq[i];
      const plank = new BridgePlank(this.scene, p.c, p.r, v === null || v === undefined ? '?' : String(v), v === null);
      this.planks.push(plank);
      this.host.addOneWay(plank.zone);
    });
  }

  override instruction(): string {
    return INSTRUCTIONS.bridge;
  }

  protected override onCorrect(_block: AnswerBlock): void {
    const missing = this.planks.find((p) => p.missing);
    missing?.fill(String(this.question.answer), 200);
    services.audio.play('sfx-bridge');
    this.planks.forEach((p, i) => p.solidify(750 + i * 110));
    this.scene.time.delayedCall(750 + this.planks.length * 110, () => this.solve());
  }
}
