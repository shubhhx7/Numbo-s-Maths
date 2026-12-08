import type { QuestionSpec } from './math';

export type ThemeId = 'forest' | 'valley' | 'cave' | 'kingdom' | 'castle';
export type WalkerType = 'slime' | 'snail' | 'ladybug' | 'mouse' | 'worm';
export type FlyerType = 'bee' | 'fly';
export type EnemyType = WalkerType | FlyerType;

export type ChallengeDef =
  | { kind: 'counting'; question: QuestionSpec; extra?: number }
  | { kind: 'blocks'; question: QuestionSpec }
  | { kind: 'switches'; question: QuestionSpec }
  | { kind: 'paths'; question: QuestionSpec }
  | { kind: 'bridge'; question: QuestionSpec }
  | { kind: 'order'; question: QuestionSpec }
  | { kind: 'guardian'; questions: QuestionSpec[] };

export type ChallengeKind = ChallengeDef['kind'];

export type Segment =
  | { t: 'start'; sign?: string }
  | { t: 'flat'; len: number; coins?: number; enemy?: EnemyType; heart?: boolean; sign?: string }
  | { t: 'gap'; width: number; coins?: boolean }
  | { t: 'step'; dh: number }
  | { t: 'stairs'; steps: number; dir: 'up' | 'down'; coins?: boolean }
  | { t: 'platforms'; count: number; coins?: boolean; enemy?: FlyerType }
  | { t: 'moving'; width?: number; axis?: 'x' | 'y'; rise?: number }
  | { t: 'pillars'; count: number; coins?: boolean }
  | { t: 'spring'; coins?: number }
  | { t: 'bonus' }
  | { t: 'checkpoint' }
  | { t: 'challenge'; c: ChallengeDef }
  | { t: 'goal' };

export interface LevelDef {
  id: number;
  slug: string;
  name: string;
  theme: ThemeId;
  tagline: string;
  intro: string;
  topics: string[];
  segments: Segment[];
}

// ----- Built layout -----

export interface Cell {
  c: number;
  r: number;
}

export type LayoutEntity =
  | { type: 'coin'; id: string; c: number; r: number }
  | { type: 'heart'; id: string; c: number; r: number }
  | { type: 'gem'; id: string; c: number; r: number }
  | { type: 'key'; id: string; c: number; r: number }
  | { type: 'lock'; id: string; c: number; r: number; gems: number }
  | { type: 'enemy'; id: string; enemy: EnemyType; c: number; r: number; minC: number; maxC: number }
  | { type: 'checkpoint'; id: string; c: number; r: number }
  | { type: 'spring'; id: string; c: number; r: number }
  | { type: 'sign'; id: string; c: number; r: number; text: string }
  | { type: 'decor'; key: string; c: number; r: number; scale?: number; back?: boolean }
  | { type: 'moving'; id: string; axis: 'x' | 'y'; c: number; r: number; width: number; fromC: number; toC: number; fromR: number; toR: number }
  | { type: 'star'; id: string; c: number; r: number };

export interface ChallengeLayout {
  id: string;
  index: number;
  def: ChallengeDef;
  /** Columns that make up the arena (inclusive). Entering shows the question. */
  c0: number;
  c1: number;
  ground: number;
  respawn: Cell;
  /** Full-height gate column, if the challenge uses one. */
  gate?: { c: number; topR: number; bottomR: number };
  /** Answer blocks / switches / ordering blocks. */
  slots: Cell[];
  /** Counting: challenge coin cells, put-back block, check zone column. */
  countCoins?: Cell[];
  putBack?: Cell;
  /** Paths: doors (bottom cell) and where the player exits. */
  doors?: Cell[];
  exit?: Cell;
  /** Bridge: plank cells (left cell of each 2-wide plank) and the gap columns. */
  planks?: Cell[];
  gapC0?: number;
  gapC1?: number;
  /** Guardian position (bottom-centre cell). */
  guardian?: Cell;
  signCell?: Cell;
}

export interface LevelLayout {
  def: LevelDef;
  cols: number;
  rows: number;
  /** tiles[r][c]: '.', '#' solid, '=' one-way platform, 'w' water surface, 'W' water. */
  tiles: string[][];
  playerStart: Cell;
  goal: Cell;
  entities: LayoutEntity[];
  challenges: ChallengeLayout[];
  checkpoints: Cell[];
}
