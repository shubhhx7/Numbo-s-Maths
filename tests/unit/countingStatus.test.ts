import { describe, expect, it } from 'vitest';
import { countingStatus } from '../../src/mechanics/countingStatus';

describe('countingStatus (single source of truth for counting challenges)', () => {
  it('starts with the full target', () => {
    expect(countingStatus(0, 5)).toMatchObject({ state: 'start', diff: 5, progress: '0 / 5', message: 'Collect 5 coins!' });
    expect(countingStatus(0, 1).message).toBe('Collect 1 coin!');
  });

  it('counts down while collecting', () => {
    expect(countingStatus(3, 5)).toMatchObject({ state: 'under', diff: 2, progress: '3 / 5', message: 'Collect 2 more!', tone: 'info' });
    expect(countingStatus(4, 5).message).toBe('Collect 1 more!');
  });

  it('says Perfect at exactly the target', () => {
    expect(countingStatus(5, 5)).toMatchObject({ state: 'exact', diff: 0, progress: '5 / 5', tone: 'good' });
    expect(countingStatus(5, 5).message).toMatch(/^Perfect!/);
  });

  it('asks to put coins back with correct singular / plural', () => {
    expect(countingStatus(6, 5)).toMatchObject({ state: 'over', diff: 1, progress: '6 / 5', message: 'Put 1 coin back!', tone: 'warn' });
    expect(countingStatus(7, 5)).toMatchObject({ diff: 2, progress: '7 / 5', message: 'Put 2 coins back!' });
  });

  it('counter and message always agree (regression: counter 7/5 while the hint said 6)', () => {
    for (let target = 1; target <= 10; target++) {
      for (let n = 0; n <= target + 4; n++) {
        const st = countingStatus(n, target);
        expect(st.progress).toBe(`${n} / ${target}`);
        const d = Math.abs(target - n);
        if (n > target) expect(st.message).toContain(`Put ${d} coin`);
        else if (n < target && n > 0) expect(st.message).toBe(`Collect ${d} more!`);
      }
    }
  });

  it('returning coins one by one walks back through the states', () => {
    const seq = [7, 6, 5].map((n) => countingStatus(n, 5).message);
    expect(seq).toEqual(['Put 2 coins back!', 'Put 1 coin back!', 'Perfect! Now go to the gate!']);
  });
});
