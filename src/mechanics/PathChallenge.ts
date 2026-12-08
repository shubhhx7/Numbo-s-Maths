import { TILE } from '../config/GameConfig';
import { Door } from '../entities/Door';
import { MathEngine } from '../systems/MathEngine';
import { Challenge, INSTRUCTIONS } from './Challenge';
import type { QuestionSpec } from '../types/math';
import { AssetManager } from '../systems/AssetManager';
import { DEPTH } from '../config/GameConfig';

/**
 * Choose the path: an upper and a lower door, each labelled with an answer.
 * The right door leads through the wall; the wrong one is simply locked
 * ("try the other way") - never a trap.
 */
export class PathChallenge extends Challenge {
  doors: Door[] = [];
  private cooldown = 0;
  private entering = false;

  create(): void {
    const spec = (this.layout.def as { question: QuestionSpec }).question;
    this.newQuestion({ ...spec, optionCount: 2 });
    (this.layout.doors ?? []).forEach((d, i) => this.doors.push(new Door(this.scene, i, d.c, d.r)));
    this.doors.forEach((d, i) => d.setValue(this.question.options[i] ?? ''));
    // Exit door decoration on the far side of the wall.
    const ex = this.layout.exit!;
    const b = AssetManager.frame(this.scene, 'tiles', 'door_open');
    const t = AssetManager.frame(this.scene, 'tiles', 'door_open_top');
    this.scene.add.image(ex.c * TILE + TILE / 2, ex.r * TILE + TILE / 2, b.key, b.frame).setDepth(DEPTH.decorBack);
    this.scene.add.image(ex.c * TILE + TILE / 2, (ex.r - 1) * TILE + TILE / 2, t.key, t.frame).setDepth(DEPTH.decorBack);
  }

  instruction(): string {
    return INSTRUCTIONS.paths;
  }

  override update(time: number, dt: number): void {
    super.update(time, dt);
    if (this.solved || this.entering || !this.active || time < this.cooldown) return;
    const p = this.host.player;
    if (!p.grounded) return;
    const door = this.doors.find((d) => this.host.overlaps(d.zone));
    if (door) this.choose(door, time);
  }

  private choose(door: Door, time: number): void {
    this.cooldown = time + 1200;
    const p = this.host.player;
    if (MathEngine.check(this.question, door.value)) {
      door.openDoor();
      this.correct(door.x, door.bottomY - 160);
      this.entering = true;
      p.frozen = true;
      const ex = this.layout.exit!;
      this.scene.time.delayedCall(500, () => {
        this.host.teleportPlayer(ex.c * TILE + TILE / 2, (ex.r + 1) * TILE, () => {
          p.frozen = false;
          this.entering = false;
          this.solve();
        });
      });
    } else {
      door.rattle();
      p.body.setVelocityX(-260);
      this.wrong(door.x, door.bottomY - 160, this.hintLevel >= 1 ? undefined : `That door is locked. ${this.question.hints[0]} Then try the other door!`);
    }
  }

  autopilotTarget() {
    if (this.solved || this.entering) return null;
    const d = this.doors.find((x) => MathEngine.check(this.question, x.value));
    return d ? { x: d.x, y: d.bottomY, action: 'walk' as const } : null;
  }
}
