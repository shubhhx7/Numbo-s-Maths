/**
 * The single source of truth for an exact-counting challenge ("Collect exactly N coins").
 * The HUD counter, the status line, the in-world counter colour and the gate check all derive
 * from this one function of (collected, target), so they can never disagree.
 */
export type CountingState = 'start' | 'under' | 'exact' | 'over';

export interface CountingStatus {
  state: CountingState;
  /** Coins still to collect (under) or to put back (over); 0 when exact. */
  diff: number;
  /** Counter text, e.g. "3 / 5". */
  progress: string;
  /** Short, state-aware message for the question card. */
  message: string;
  tone: 'info' | 'good' | 'warn';
}

const coins = (n: number) => `${n} coin${n === 1 ? '' : 's'}`;

export function countingStatus(collected: number, target: number): CountingStatus {
  const count = Math.max(0, Math.floor(collected));
  const progress = `${count} / ${target}`;
  if (count === target) return { state: 'exact', diff: 0, progress, message: 'Perfect! Now go to the gate!', tone: 'good' };
  if (count > target) {
    const d = count - target;
    return { state: 'over', diff: d, progress, message: `Put ${coins(d)} back!`, tone: 'warn' };
  }
  const d = target - count;
  if (count === 0) return { state: 'start', diff: d, progress, message: `Collect ${coins(target)}!`, tone: 'info' };
  return { state: 'under', diff: d, progress, message: `Collect ${d} more!`, tone: 'info' };
}
