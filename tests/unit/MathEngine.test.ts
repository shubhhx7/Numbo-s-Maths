import { describe, expect, it } from 'vitest';
import { MathEngine, numberToWords, SHAPE_SIDES, MINUS } from '../../src/systems/MathEngine';
import type { Question, QuestionKind, QuestionSpec } from '../../src/types/math';

const ALL_SPECS: QuestionSpec[] = [
  { kind: 'countObjects', min: 3, max: 12 },
  { kind: 'countExact', min: 4, max: 10 },
  { kind: 'recognizeNumber', min: 0, max: 20 },
  { kind: 'recognizeNumber', min: 20, max: 100 },
  { kind: 'add', min: 1, max: 10 },
  { kind: 'add', min: 1, max: 18, singleDigit: true },
  { kind: 'add', min: 2, max: 20 },
  { kind: 'subtract', min: 2, max: 10 },
  { kind: 'subtract', min: 5, max: 20 },
  { kind: 'missingAddend', min: 3, max: 20 },
  { kind: 'missingSubtrahend', min: 3, max: 20 },
  { kind: 'compareGreater', min: 0, max: 100 },
  { kind: 'compareLess', min: 0, max: 50 },
  { kind: 'compareSymbol', min: 10, max: 99, optionCount: 2 },
  { kind: 'smallest', min: 0, max: 100 },
  { kind: 'largest', min: 10, max: 60, optionCount: 4 },
  { kind: 'orderAsc', min: 0, max: 50 },
  { kind: 'orderDesc', min: 10, max: 100, optionCount: 4 },
  { kind: 'sequence', step: 1, min: 0, max: 100 },
  { kind: 'sequence', step: 2, min: 0, max: 30 },
  { kind: 'sequence', step: 5, min: 0, max: 60 },
  { kind: 'sequence', step: 10, min: 0, max: 100 },
  { kind: 'sequence', step: 1, min: 5, max: 20, descending: true },
  { kind: 'numberAfter', min: 1, max: 99 },
  { kind: 'numberBefore', min: 1, max: 99 },
  { kind: 'numberBetween', min: 1, max: 99 },
  { kind: 'placeValueTens', min: 11, max: 99 },
  { kind: 'placeValueOnes', min: 11, max: 99 },
  { kind: 'shapeSides' },
];

const PER_SPEC = 400;

function numericOptions(q: Question): number[] {
  return q.options.filter((o): o is number => typeof o === 'number');
}

describe('MathEngine - generated questions', () => {
  for (const spec of ALL_SPECS) {
    it(`${spec.kind} ${JSON.stringify({ min: spec.min, max: spec.max, step: spec.step })} - ${PER_SPEC} seeded questions are valid`, () => {
      for (let seed = 1; seed <= PER_SPEC; seed++) {
        const engine = new MathEngine(seed * 7919 + spec.kind.length);
        const q = engine.generate(spec);
        expect(MathEngine.validate(q), `${q.kind} ${q.prompt} ${JSON.stringify(q.options)}`).toEqual([]);
        expect(q.hints).toHaveLength(2);
        expect(q.hints[0].length).toBeGreaterThan(5);
        expect(q.prompt.length).toBeGreaterThan(0);

        // Answer correctness per kind.
        const [a, b] = q.operands ?? [];
        switch (q.kind as QuestionKind) {
          case 'add':
            expect(q.answer).toBe(a + b);
            expect(q.answer as number).toBeLessThanOrEqual(spec.max!);
            if (spec.singleDigit) { expect(a).toBeLessThanOrEqual(9); expect(b).toBeLessThanOrEqual(9); }
            break;
          case 'subtract':
            expect(q.answer).toBe(a - b);
            expect(q.answer as number).toBeGreaterThanOrEqual(0);
            expect(b).toBeGreaterThanOrEqual(1);
            expect(a).toBeLessThanOrEqual(spec.max!);
            break;
          case 'missingAddend':
            expect(a + (q.answer as number)).toBe(b);
            expect(q.answer as number).toBeGreaterThanOrEqual(1);
            break;
          case 'missingSubtrahend':
            expect(a - (q.answer as number)).toBe(b);
            expect(q.answer as number).toBeGreaterThanOrEqual(1);
            break;
          case 'compareGreater':
            expect(a).not.toBe(b);
            expect(q.answer).toBe(Math.max(a, b));
            break;
          case 'compareLess':
            expect(a).not.toBe(b);
            expect(q.answer).toBe(Math.min(a, b));
            break;
          case 'compareSymbol':
            expect(a).not.toBe(b);
            expect(q.answer).toBe(a < b ? '<' : '>');
            expect(q.options.slice().sort()).toEqual(['<', '>']);
            break;
          case 'smallest':
            expect(q.answer).toBe(Math.min(...numericOptions(q)));
            break;
          case 'largest':
            expect(q.answer).toBe(Math.max(...numericOptions(q)));
            break;
          case 'orderAsc':
          case 'orderDesc': {
            const nums = numericOptions(q);
            expect(new Set(nums).size).toBe(nums.length);
            const sorted = nums.slice().sort((x, y) => (q.kind === 'orderAsc' ? x - y : y - x));
            expect(q.orderedAnswer).toEqual(sorted);
            expect(MathEngine.check(q, sorted.join(','))).toBe(true);
            break;
          }
          case 'sequence': {
            const seq = q.sequence!;
            expect(seq.filter((v) => v === null)).toHaveLength(1);
            const full = q.operands!;
            const step = full[1] - full[0];
            expect(Math.abs(step)).toBe(spec.step);
            for (let i = 1; i < full.length; i++) expect(full[i] - full[i - 1]).toBe(step);
            expect(full[seq.indexOf(null)]).toBe(q.answer);
            full.forEach((v) => { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(100); });
            if (spec.step! > 1) full.forEach((v) => expect(v % spec.step!).toBe(0));
            break;
          }
          case 'numberAfter': expect(q.answer).toBe(a + 1); break;
          case 'numberBefore': expect(q.answer).toBe(a - 1); break;
          case 'numberBetween': expect(q.answer).toBe(a); break;
          case 'placeValueTens': expect(q.answer).toBe(Math.floor(a / 10)); break;
          case 'placeValueOnes': expect(q.answer).toBe(a % 10); break;
          case 'shapeSides': expect(q.answer).toBe(SHAPE_SIDES[q.shape!]); break;
          case 'countObjects': expect(q.answer).toBe(a); break;
          case 'recognizeNumber': expect(q.answer).toBe(a); expect(q.prompt).toContain(numberToWords(a)); break;
          case 'countExact': expect(q.options).toEqual([]); break;
        }

        // Range constraints.
        for (const o of numericOptions(q)) {
          expect(o).toBeGreaterThanOrEqual(0);
          expect(o).toBeLessThanOrEqual(100);
        }
        if (q.kind !== 'countExact' && q.kind !== 'compareSymbol' && !q.kind.startsWith('order')) {
          expect(q.options.length).toBe(Math.min(spec.optionCount ?? 3, q.kind.startsWith('compare') ? 2 : 4));
        }
      }
    });
  }
});

describe('MathEngine - determinism, repeats and fixed questions', () => {
  it('is deterministic for the same seed', () => {
    const a = new MathEngine(1234);
    const b = new MathEngine(1234);
    for (const spec of ALL_SPECS) expect(a.generate(spec)).toEqual(b.generate(spec));
  });

  it('avoids immediate repeats where the pool allows it', () => {
    const engine = new MathEngine(42);
    const keys: string[] = [];
    for (let i = 0; i < 12; i++) keys.push(engine.generate({ kind: 'add', min: 1, max: 20 }).key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('uses the spec example 12 + 5 with blocks 15, 17, 19', () => {
    const q = new MathEngine(1).generate({ kind: 'add', max: 20, fixed: { a: 12, b: 5, options: [15, 17, 19] } }, { useFixed: true });
    expect(q.prompt).toBe('12 + 5 = ?');
    expect(q.answer).toBe(17);
    expect(q.options).toEqual([15, 17, 19]);
    expect(MathEngine.check(q, 17)).toBe(true);
    expect(MathEngine.check(q, 15)).toBe(false);
  });

  it('builds 18 - 6, 24 vs 42 and 2, 4, ?, 8, 10 from fixed specs', () => {
    const e = new MathEngine(2);
    const sub = e.generate({ kind: 'subtract', max: 20, fixed: { a: 18, b: 6 } }, { useFixed: true });
    expect(sub.prompt).toBe(`18 ${MINUS} 6 = ?`);
    expect(sub.answer).toBe(12);
    const cmp = e.generate({ kind: 'compareGreater', fixed: { a: 24, b: 42 } }, { useFixed: true });
    expect(cmp.answer).toBe(42);
    expect(cmp.options.slice().sort()).toEqual([24, 42]);
    const seq = e.generate({ kind: 'sequence', step: 2, fixed: { sequence: [2, 4, null, 8, 10] } }, { useFixed: true });
    expect(seq.prompt).toBe('2, 4, ?, 8, 10');
    expect(seq.answer).toBe(6);
    const seq2 = e.generate({ kind: 'sequence', step: 10, fixed: { sequence: [10, null, 30, 40, 50] } }, { useFixed: true });
    expect(seq2.answer).toBe(20);
  });

  it('ignores invalid fixed options and falls back to generated ones', () => {
    const q = new MathEngine(3).generate({ kind: 'add', max: 20, fixed: { a: 3, b: 4, options: [5, 6, 8] } }, { useFixed: true });
    expect(q.answer).toBe(7);
    expect(q.options).toContain(7);
    expect(MathEngine.validate(q)).toEqual([]);
  });

  it('rejects comparing equal numbers', () => {
    const e = new MathEngine(4);
    expect(() => e.compare('compareGreater', 5, 5)).toThrow();
  });

  it('spells numbers 0-100', () => {
    expect(numberToWords(0)).toBe('zero');
    expect(numberToWords(14)).toBe('fourteen');
    expect(numberToWords(42)).toBe('forty-two');
    expect(numberToWords(70)).toBe('seventy');
    expect(numberToWords(100)).toBe('one hundred');
  });

  it('provides accurate visual hints for addition and subtraction', () => {
    const e = new MathEngine(5);
    const add = e.add(8, 5);
    expect(add.visual).toMatchObject({ type: 'groups', a: 8, b: 5, op: '+' });
    expect(add.visual.label).toBe('8 + 5 = 13');
    expect(add.hints[0]).toBe('Start at 8 and count on 5 more.');
    const sub = e.subtract(15, 7);
    expect(sub.visual).toMatchObject({ type: 'groups', a: 15, b: 7, op: '-' });
    expect(sub.hints[0]).toBe('Start at 15 and count back 7.');
  });
});
