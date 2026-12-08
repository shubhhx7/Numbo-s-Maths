import Phaser from 'phaser';
import type { Question } from '../types/math';

/** Event names shared between GameScene, HUDScene and the mechanics. */
export const EV = {
  hud: 'hud-update',
  question: 'question-show',
  questionClear: 'question-clear',
  questionProgress: 'question-progress',
  feedback: 'feedback',
  hint: 'hint',
  hintClear: 'hint-clear',
  toast: 'toast',
  challengeSolved: 'challenge-solved',
  pauseRequest: 'pause-request',
  levelComplete: 'level-complete',
  restartHold: 'restart-hold',
} as const;

export interface HudState {
  hearts: number;
  maxHearts: number;
  coins: number;
  totalCoins: number;
  challengesDone: number;
  challengesTotal: number;
  levelName: string;
  hasKey: boolean;
}

export interface QuestionPanelData {
  question: Question;
  instruction: string;
  /** Optional progress line, e.g. "5 / 8" for counting. */
  progress?: string;
  /** Optional live status line that replaces the instruction, e.g. "Collect 2 more!". */
  status?: { text: string; tone: 'info' | 'good' | 'warn' };
  /** 1-based question number within a multi-question challenge (guardian). */
  step?: { index: number; total: number };
  /** Objects to count, drawn inside the panel (e.g. "How many gems?"). */
  objects?: { frame: string; count: number };
}

export interface FeedbackData {
  kind: 'correct' | 'incorrect' | 'info';
  text: string;
  x?: number;
  y?: number;
}

export interface HintData {
  question: Question;
  level: 1 | 2;
  text: string;
}

/** Shared emitter so scenes can talk without holding references to each other. */
export const gameBus = new Phaser.Events.EventEmitter();
