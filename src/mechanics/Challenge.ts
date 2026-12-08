import Phaser from 'phaser';
import { TILE } from '../config/GameConfig';
import type { ThemeConfig } from '../config/themes';
import type { AnswerBlock } from '../entities/AnswerBlock';
import { Gate } from '../entities/Gate';
import type { Player } from '../entities/Player';
import type { QuestionPanelData } from '../systems/GameEvents';
import type { MathEngine } from '../systems/MathEngine';
import { PRAISE, RETRY } from '../systems/RewardManager';
import { services } from '../systems/Services';
import type { ChallengeLayout } from '../types/level';
import type { Question, QuestionSpec } from '../types/math';

/** What a challenge needs from the GameScene. */
export interface ChallengeHost {
  world: Phaser.Scene;
  player: Player;
  engine: MathEngine;
  useFixed: boolean;
  theme: ThemeConfig;
  registerBlock(block: AnswerBlock, onHit: (b: AnswerBlock) => void): void;
  addGate(gate: Gate): void;
  addOneWay(zone: Phaser.GameObjects.Zone): void;
  feedback(kind: 'correct' | 'incorrect' | 'info', text: string, x?: number, y?: number): void;
  celebrate(x: number, y: number, big?: boolean): void;
  recordQuestion(q: Question, attempts: number): void;
  onChallengeSolved(ch: Challenge): void;
  showQuestion(data: QuestionPanelData | null): void;
  showHint(q: Question, level: 1 | 2, text: string): void;
  clearHint(): void;
  teleportPlayer(x: number, y: number, onDone?: () => void): void;
  setRespawn(x: number, y: number): void;
  overlaps(a: Phaser.GameObjects.Zone | Phaser.GameObjects.GameObject): boolean;
}

export const INSTRUCTIONS = {
  blocks: 'Jump into the block with the right answer!',
  switches: 'Jump ONTO the switch with the right answer!',
  paths: 'Walk into the door with the right answer!',
  bridge: 'Jump into the block that fixes the bridge!',
  order: 'Jump into the blocks in order!',
  guardian: 'Answer the guardian by jumping into a block!',
  counting: 'Collect exactly the right number of silver coins, then go to the gate!',
};

export abstract class Challenge {
  readonly host: ChallengeHost;
  readonly layout: ChallengeLayout;
  solved = false;
  active = false;
  question!: Question;
  attempts = 0;
  hintLevel = 0;
  gate?: Gate;
  protected busyUntil = 0;

  constructor(host: ChallengeHost, layout: ChallengeLayout) {
    this.host = host;
    this.layout = layout;
  }

  get id(): string {
    return this.layout.id;
  }

  get x0(): number {
    return this.layout.c0 * TILE;
  }

  get x1(): number {
    return (this.layout.c1 + 1) * TILE;
  }

  get scene(): Phaser.Scene {
    return this.host.world;
  }

  abstract create(): void;
  abstract instruction(): string;

  protected panelExtras(): Partial<QuestionPanelData> {
    return {};
  }

  protected makeGate(): void {
    const g = this.layout.gate;
    if (!g) return;
    this.gate = new Gate(this.scene, g.c, g.topR, g.bottomR);
    this.host.addGate(this.gate);
  }

  protected newQuestion(spec: QuestionSpec): Question {
    this.question = this.host.engine.generate(spec, { useFixed: this.host.useFixed });
    this.attempts = 0;
    this.hintLevel = 0;
    return this.question;
  }

  /** Called every frame by the GameScene. */
  update(_time: number, _dt: number): void {
    const px = this.host.player.x;
    const inside = px >= this.x0 && px <= this.x1;
    if (inside && !this.active) this.enter();
    else if (!inside && this.active) this.leave();
  }

  enter(): void {
    this.active = true;
    const r = this.layout.respawn;
    this.host.setRespawn(r.c * TILE + TILE / 2, (r.r + 1) * TILE);
    if (!this.solved) this.refreshPanel();
  }

  leave(): void {
    this.active = false;
    if (!this.solved) {
      this.host.showQuestion(null);
      this.host.clearHint();
    }
  }

  refreshPanel(): void {
    if (this.solved || !this.active) return;
    this.host.showQuestion({ question: this.question, instruction: this.instruction(), ...this.panelExtras() });
  }

  protected isBusy(): boolean {
    return this.scene.time.now < this.busyUntil;
  }

  protected busy(ms: number): void {
    this.busyUntil = this.scene.time.now + ms;
  }

  /** A wrong answer: never costs health, gives progressively more help. */
  protected wrong(x: number, y: number, customHint?: string): void {
    this.attempts += 1;
    this.hintLevel = Math.min(2, this.hintLevel + 1);
    services.audio.play('sfx-try-again');
    this.host.feedback('incorrect', Phaser.Utils.Array.GetRandom(RETRY) as string, x, y);
    const level = this.hintLevel as 1 | 2;
    const text = customHint ?? this.question.hints[level - 1];
    this.scene.time.delayedCall(350, () => {
      if (!this.solved) {
        services.audio.play('sfx-hint');
        this.host.showHint(this.question, level, text);
      }
    });
  }

  /** A correct answer for the current question. */
  protected correct(x: number, y: number, praise?: string): void {
    this.host.recordQuestion(this.question, this.attempts + 1);
    services.audio.play('sfx-correct');
    this.host.feedback('correct', praise ?? (Phaser.Utils.Array.GetRandom(PRAISE) as string), x, y);
    this.host.celebrate(x, y);
    this.host.clearHint();
  }

  protected solve(): void {
    if (this.solved) return;
    this.solved = true;
    this.host.showQuestion(null);
    this.host.clearHint();
    services.audio.play('jingle-challenge');
    const finish = () => this.host.onChallengeSolved(this);
    if (this.gate) {
      services.audio.play('sfx-gate');
      this.gate.unlock(finish);
    } else finish();
  }

  /** Test/autopilot hook: where should Numbo stand / what should it do to answer correctly? */
  /** `y` (optional) is the floor height to stand on; defaults to the challenge ground. */
  abstract autopilotTarget(): { x: number; y?: number; action: 'jump' | 'land' | 'walk' | 'none' } | null;
}
