import { NumberSwitch } from '../entities/NumberSwitch';
import { MathEngine } from '../systems/MathEngine';
import { services } from '../systems/Services';
import { Challenge, INSTRUCTIONS } from './Challenge';
import type { QuestionSpec } from '../types/math';

/**
 * Maths gate with numbered floor switches, e.g. "18 - 6 = ?".
 * A switch only counts when Numbo LANDS on it from a jump, so walking past never
 * triggers a choice by accident.
 */
export class GateChallenge extends Challenge {
  switches: NumberSwitch[] = [];

  create(): void {
    const spec = (this.layout.def as { question: QuestionSpec }).question;
    this.newQuestion(spec);
    this.layout.slots.forEach((s, i) => this.switches.push(new NumberSwitch(this.scene, i, s.c, s.r)));
    this.switches.forEach((sw, i) => sw.setValue(this.question.options[i] ?? ''));
    this.makeGate();
  }

  instruction(): string {
    return INSTRUCTIONS.switches;
  }

  override update(time: number, dt: number): void {
    super.update(time, dt);
    if (this.solved || !this.active) return;
    const p = this.host.player;
    // Only a real landing (after a jump) presses a switch.
    if (!p.justLanded || p.lastAirTime < 120) return;
    const on = this.switches.find((sw) => this.host.overlaps(sw.zone));
    if (on) this.choose(on);
  }

  private choose(sw: NumberSwitch): void {
    if (this.isBusy()) return;
    this.busy(600);
    sw.press();
    services.audio.play('sfx-switch');
    if (MathEngine.check(this.question, sw.value)) {
      sw.celebrate();
      this.correct(sw.x, sw.y - 180);
      this.solve();
    } else {
      sw.wobble();
      this.wrong(sw.x, sw.y - 180);
      this.scene.time.delayedCall(900, () => { if (!this.solved) sw.release(); });
    }
  }

  autopilotTarget() {
    if (this.solved) return null;
    const sw = this.switches.find((s) => MathEngine.check(this.question, s.value));
    return sw ? { x: sw.x, action: 'land' as const } : null;
  }
}
