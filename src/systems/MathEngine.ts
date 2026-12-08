import { Random } from '../utils/Random';
import type { Answer, Question, QuestionKind, QuestionSpec, ShapeName, Topic, VisualHint } from '../types/math';

/**
 * Pure mathematics engine: generates Grade 2 questions with exactly one correct answer,
 * plausible distractors, progressive hints and visual explanations.
 * No Phaser dependency - fully unit-testable with seeded randomness.
 */

export const MINUS = '−';

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

export function numberToWords(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 100) throw new Error(`numberToWords: unsupported ${n}`);
  if (n === 100) return 'one hundred';
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o === 0 ? TENS[t] : `${TENS[t]}-${ONES[o]}`;
}

export const SHAPE_SIDES: Record<ShapeName, number> = { triangle: 3, square: 4, rectangle: 4, pentagon: 5, hexagon: 6 };

export const KIND_TOPIC: Record<QuestionKind, Topic> = {
  countObjects: 'counting',
  countExact: 'counting',
  recognizeNumber: 'recognition',
  add: 'addition',
  subtract: 'subtraction',
  missingAddend: 'missingNumbers',
  missingSubtrahend: 'missingNumbers',
  compareGreater: 'comparison',
  compareLess: 'comparison',
  compareSymbol: 'comparison',
  smallest: 'comparison',
  largest: 'comparison',
  orderAsc: 'ordering',
  orderDesc: 'ordering',
  sequence: 'patterns',
  numberAfter: 'missingNumbers',
  numberBefore: 'missingNumbers',
  numberBetween: 'missingNumbers',
  placeValueTens: 'placeValue',
  placeValueOnes: 'placeValue',
  shapeSides: 'shapes',
};

/** Absolute limits for Grade 2: never negative, never above 100. */
export const ABS_MIN = 0;
export const ABS_MAX = 100;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export class MathEngine {
  private rng: Random;
  private recent: string[] = [];
  private counter = 0;
  readonly seed: number;

  constructor(seed: number = Date.now()) {
    this.seed = seed >>> 0;
    this.rng = new Random(this.seed);
  }

  /** Forget recently asked questions (e.g. on a new level). */
  resetHistory(): void {
    this.recent = [];
  }

  generate(spec: QuestionSpec, opts: { useFixed?: boolean } = {}): Question {
    if (opts.useFixed && spec.fixed) {
      const fixed = this.fromFixed(spec);
      if (fixed && MathEngine.validate(fixed).length === 0) {
        this.remember(fixed.key);
        return fixed;
      }
    }
    let q = this.build(spec);
    for (let i = 0; i < 30 && this.recent.includes(q.key); i++) q = this.build(spec);
    this.remember(q.key);
    return q;
  }

  /** Check an answer. For ordering questions pass the full ordered list joined with ",". */
  static check(q: Question, value: Answer): boolean {
    return String(value) === String(q.answer);
  }

  /** Returns a list of problems (empty when the question is valid). */
  static validate(q: Question): string[] {
    const problems: string[] = [];
    const isOrder = q.kind === 'orderAsc' || q.kind === 'orderDesc';
    if (q.kind === 'countExact') {
      if (typeof q.answer !== 'number' || q.answer < 1) problems.push('countExact needs positive target');
      return problems;
    }
    const keys = q.options.map(String);
    if (new Set(keys).size !== keys.length) problems.push('duplicate options');
    if (isOrder) {
      const sorted = (q.orderedAnswer ?? []).slice();
      if (sorted.length !== q.options.length) problems.push('ordered answer length mismatch');
      const expect = (q.options as number[]).slice().sort((a, b) => (q.kind === 'orderAsc' ? a - b : b - a));
      if (expect.join(',') !== String(q.answer)) problems.push('order answer incorrect');
    } else {
      const matches = keys.filter((k) => k === String(q.answer)).length;
      if (matches !== 1) problems.push(`answer appears ${matches} times in options`);
    }
    for (const o of q.options) {
      if (typeof o === 'number' && (!Number.isInteger(o) || o < ABS_MIN || o > ABS_MAX)) problems.push(`option out of range: ${o}`);
    }
    if (typeof q.answer === 'number' && (!Number.isInteger(q.answer) || q.answer < ABS_MIN || q.answer > ABS_MAX)) problems.push('answer out of range');
    return problems;
  }

  // ---------------------------------------------------------------------------

  private remember(key: string): void {
    this.recent.push(key);
    if (this.recent.length > 16) this.recent.shift();
  }

  private nextId(kind: QuestionKind): string {
    this.counter += 1;
    return `${kind}-${this.seed.toString(36)}-${this.counter}`;
  }

  private range(spec: QuestionSpec, defMin: number, defMax: number): [number, number] {
    const min = clamp(spec.min ?? defMin, ABS_MIN, ABS_MAX);
    const max = clamp(spec.max ?? defMax, ABS_MIN, ABS_MAX);
    return min <= max ? [min, max] : [max, min];
  }

  /** Build option list: the answer plus unique, in-range, plausible distractors. */
  private options(answer: number, candidates: number[], count: number, lo: number, hi: number): number[] {
    const n = clamp(count, 2, 4);
    const low = Math.max(ABS_MIN, lo);
    const high = Math.min(ABS_MAX, hi);
    const pool: number[] = [];
    for (const c of this.rng.shuffle(candidates)) {
      if (Number.isInteger(c) && c !== answer && c >= low && c <= high && !pool.includes(c)) pool.push(c);
    }
    // Prefer the first (most plausible) candidates but keep variety.
    const chosen = pool.slice(0, n - 1);
    let spread = 1;
    while (chosen.length < n - 1 && spread < 60) {
      for (const d of [answer + spread, answer - spread]) {
        if (chosen.length < n - 1 && d !== answer && d >= low && d <= high && !chosen.includes(d)) chosen.push(d);
      }
      spread += 1;
    }
    return this.rng.shuffle([answer, ...chosen]);
  }

  private base(kind: QuestionKind, partial: Omit<Question, 'id' | 'kind' | 'topic'>): Question {
    return { id: this.nextId(kind), kind, topic: KIND_TOPIC[kind], ...partial };
  }

  private build(spec: QuestionSpec): Question {
    const r = this.rng;
    const oc = spec.optionCount ?? 3;
    switch (spec.kind) {
      case 'countObjects': {
        const [min, max] = this.range(spec, 3, 10);
        const n = r.int(Math.max(1, min), Math.min(20, max));
        return this.countObjects(n, oc);
      }
      case 'countExact': {
        const [min, max] = this.range(spec, 4, 8);
        const n = r.int(Math.max(1, min), Math.min(20, max));
        return this.base('countExact', {
          prompt: `Collect exactly ${n} coins`,
          spoken: `Collect exactly ${n} coins, then go to the gate.`,
          answer: n,
          options: [],
          hints: [`Count each coin as you collect it. Stop at ${n}!`, `Let's count together! The counter shows how many you have.`],
          visual: { type: 'dots', count: n, label: `${n} coins` },
          key: `countExact:${n}`,
        });
      }
      case 'recognizeNumber': {
        const [min, max] = this.range(spec, 0, 20);
        return this.recognize(r.int(min, max), oc, min, max);
      }
      case 'add': {
        const [min, max] = this.range(spec, 1, 10);
        const lo = Math.max(1, min);
        if (spec.singleDigit) {
          const a = r.int(lo, Math.min(9, Math.max(lo, max - lo)));
          const b = r.int(lo, Math.max(lo, Math.min(9, max - a)));
          return this.add(a, b, oc, max);
        }
        const sum = r.int(Math.max(lo * 2, 2), Math.max(lo * 2, max));
        const a = r.int(lo, sum - lo);
        return this.add(a, sum - a, oc, max);
      }
      case 'subtract': {
        const [min, max] = this.range(spec, 2, 10);
        const a = r.int(Math.max(2, min), Math.max(2, max));
        const b = r.int(1, a - 1 > 0 ? a - 1 : 1);
        return this.subtract(a, b, oc, max);
      }
      case 'missingAddend': {
        const [min, max] = this.range(spec, 2, 10);
        const c = r.int(Math.max(3, min), Math.max(3, max));
        const a = r.int(1, c - 1);
        return this.missingAddend(a, c, oc, max);
      }
      case 'missingSubtrahend': {
        const [min, max] = this.range(spec, 3, 10);
        const a = r.int(Math.max(3, min), Math.max(3, max));
        const c = r.int(0, a - 1);
        return this.missingSubtrahend(a, c, oc, max);
      }
      case 'compareGreater':
      case 'compareLess':
      case 'compareSymbol': {
        const [min, max] = this.range(spec, 0, 20);
        const [a, b] = this.distinctPair(min, max);
        return this.compare(spec.kind, a, b);
      }
      case 'smallest':
      case 'largest': {
        const [min, max] = this.range(spec, 0, 50);
        return this.extreme(spec.kind, this.distinct(clamp(oc, 3, 4), min, max), max);
      }
      case 'orderAsc':
      case 'orderDesc': {
        const [min, max] = this.range(spec, 0, 50);
        return this.order(spec.kind, this.distinct(clamp(oc, 3, 4), min, max));
      }
      case 'sequence': {
        const step = spec.step ?? 1;
        const [min, max] = this.range(spec, 0, step * 10);
        const len = 5;
        const lowStart = Math.ceil(min / step);
        const highStart = Math.floor((max - step * (len - 1)) / step);
        const k = r.int(lowStart, Math.max(lowStart, highStart));
        let items = Array.from({ length: len }, (_, i) => (k + i) * step);
        if (spec.descending) items = items.reverse();
        const missing = r.int(1, len - 2);
        return this.sequence(items, missing, step, oc, max);
      }
      case 'numberAfter':
      case 'numberBefore':
      case 'numberBetween': {
        const [min, max] = this.range(spec, 1, 50);
        const n = r.int(Math.max(1, min), Math.min(99, max));
        return this.neighbour(spec.kind, n, oc);
      }
      case 'placeValueTens':
      case 'placeValueOnes': {
        const [min, max] = this.range(spec, 11, 99);
        let n = r.int(Math.max(11, min), Math.min(99, max));
        for (let i = 0; i < 40 && (Math.floor(n / 10) === n % 10 || n % 10 === 0); i++) n = r.int(Math.max(11, min), Math.min(99, max));
        return this.placeValue(spec.kind, n, oc);
      }
      case 'shapeSides': {
        const shape = r.pick(Object.keys(SHAPE_SIDES) as ShapeName[]);
        return this.shapeSides(shape, oc);
      }
    }
  }

  private distinctPair(min: number, max: number): [number, number] {
    const r = this.rng;
    const a = r.int(min, max);
    // Occasionally create a "digit swap" pair like 24 / 42 which is a classic confusion.
    if (a >= 12 && a <= 98 && a % 10 !== 0 && Math.floor(a / 10) !== a % 10 && r.chance(0.35)) {
      const swapped = (a % 10) * 10 + Math.floor(a / 10);
      if (swapped >= min && swapped <= max && swapped !== a) return [a, swapped];
    }
    let b = r.int(min, max);
    for (let i = 0; i < 50 && b === a; i++) b = r.int(min, max);
    if (b === a) b = a + 1 <= max ? a + 1 : a - 1;
    return [a, b];
  }

  private distinct(count: number, min: number, max: number): number[] {
    const set = new Set<number>();
    for (let i = 0; set.size < count && i < 500; i++) set.add(this.rng.int(min, max));
    let fill = min;
    while (set.size < count) set.add(fill++);
    return this.rng.shuffle([...set]);
  }

  // ----- question builders (also used for fixed questions) -----

  countObjects(n: number, oc = 3): Question {
    return this.base('countObjects', {
      prompt: 'How many gems?',
      spoken: 'How many gems can you count?',
      answer: n,
      options: this.options(n, [n - 1, n + 1, n - 2, n + 2], oc, 1, 20),
      operands: [n],
      hints: ['Touch each gem with your eyes and count them one by one.', "Let's count together! Count the dots in rows of five."],
      visual: { type: 'dots', count: n, label: `${n} gems` },
      key: `countObjects:${n}`,
    });
  }

  recognize(n: number, oc = 3, min = 0, max = 20): Question {
    const word = numberToWords(n);
    const tens = Math.floor(n / 10);
    const ones = n % 10;
    const swapped = ones * 10 + tens;
    const cands = [n >= 10 && ones !== tens ? swapped : n + 1, n + 1, n - 1, n + 10, n - 10];
    const hint1 = n >= 10 && n < 20
      ? `Teen numbers start with 1. ${capital(word)} is 1 ten and ${ones} ones.`
      : n >= 20 ? `${capital(word)} has ${tens} tens and ${ones} ones.` : `${capital(word)} comes after ${n === 0 ? 'nothing - it is zero' : numberToWords(n - 1)} when you count.`;
    return this.base('recognizeNumber', {
      prompt: `Find ${word}`,
      spoken: `Find the number ${word}.`,
      answer: n,
      options: this.options(n, cands, oc, Math.max(0, min - 10), Math.max(max + 10, swapped)),
      operands: [n],
      hints: [hint1, "Let's look at the tens and ones together."],
      visual: { type: 'tensOnes', value: n, label: `${word} = ${n}` },
      key: `recognize:${n}`,
    });
  }

  add(a: number, b: number, oc = 3, max = 20): Question {
    const s = a + b;
    const big = Math.max(a, b);
    const small = Math.min(a, b);
    return this.base('add', {
      prompt: `${a} + ${b} = ?`,
      spoken: `What is ${a} plus ${b}?`,
      answer: s,
      options: this.options(s, [s + 1, s - 1, s + 2, s - 2, Math.abs(a - b), s + 10, s - 10], oc, 0, Math.max(max, s) + 2),
      operands: [a, b],
      hints: [`Start at ${big} and count on ${small} more.`, `Let's count together! ${big} ... then ${small} more jumps.`],
      visual: { type: 'groups', a, b, op: '+', label: `${a} + ${b} = ${s}` },
      key: `add:${a}+${b}`,
    });
  }

  subtract(a: number, b: number, oc = 3, max = 20): Question {
    const d = a - b;
    return this.base('subtract', {
      prompt: `${a} ${MINUS} ${b} = ?`,
      spoken: `What is ${a} take away ${b}?`,
      answer: d,
      options: this.options(d, [d + 1, d - 1, d + 2, d - 2, a + b <= Math.max(max, a) ? a + b : d + 3], oc, 0, Math.max(max, a)),
      operands: [a, b],
      hints: [`Start at ${a} and count back ${b}.`, `Let's count together! Cross out ${b} of the ${a} counters.`],
      visual: { type: 'groups', a, b, op: '-', label: `${a} ${MINUS} ${b} = ${d}` },
      key: `sub:${a}-${b}`,
    });
  }

  missingAddend(a: number, c: number, oc = 3, max = 20): Question {
    const ans = c - a;
    return this.base('missingAddend', {
      prompt: `${a} + ? = ${c}`,
      spoken: `${a} plus what makes ${c}?`,
      answer: ans,
      options: this.options(ans, [ans + 1, ans - 1, ans + 2, c, a], oc, 0, Math.max(max, c)),
      operands: [a, c],
      hints: [`Count on from ${a} up to ${c}. How many jumps?`, `Let's count the jumps on the number line together!`],
      visual: { type: 'numberLine', from: Math.max(0, a - 1), to: c + 1, start: a, end: c, step: 1, label: `${a} + ${ans} = ${c}` },
      key: `madd:${a}+?=${c}`,
    });
  }

  missingSubtrahend(a: number, c: number, oc = 3, max = 20): Question {
    const ans = a - c;
    return this.base('missingSubtrahend', {
      prompt: `${a} ${MINUS} ? = ${c}`,
      spoken: `${a} take away what leaves ${c}?`,
      answer: ans,
      options: this.options(ans, [ans + 1, ans - 1, ans + 2, c, a + c <= Math.max(max, a) ? a + c : ans + 3], oc, 0, Math.max(max, a)),
      operands: [a, c],
      hints: [`Count back from ${a} to ${c}. How many jumps?`, `Let's count the jumps back together!`],
      visual: { type: 'numberLine', from: Math.max(0, c - 1), to: a + 1, start: a, end: c, step: -1, label: `${a} ${MINUS} ${ans} = ${c}` },
      key: `msub:${a}-?=${c}`,
    });
  }

  compare(kind: 'compareGreater' | 'compareLess' | 'compareSymbol', a: number, b: number): Question {
    if (a === b) throw new Error('compare needs two different numbers');
    const twoDigit = Math.max(a, b) >= 10;
    const tensHint = twoDigit ? 'Look at the tens first - more tens means a bigger number.' : 'The bigger number comes later when you count.';
    const visual: VisualHint = { type: 'compare', values: [a, b], label: `${Math.min(a, b)} is less than ${Math.max(a, b)}` };
    if (kind === 'compareSymbol') {
      const ans = a < b ? '<' : '>';
      return this.base(kind, {
        prompt: `${a}  ?  ${b}`,
        spoken: `Is ${a} less than or greater than ${b}?`,
        answer: ans,
        options: this.rng.shuffle(['<', '>']),
        operands: [a, b],
        hints: [`The open side of < and > faces the bigger number. ${tensHint}`, `Let's compare them with tens and ones blocks.`],
        visual,
        key: `cmpS:${a}?${b}`,
      });
    }
    const greater = kind === 'compareGreater';
    return this.base(kind, {
      prompt: greater ? 'Which number is greater?' : 'Which number is less?',
      spoken: `Which number is ${greater ? 'greater' : 'less'}: ${a} or ${b}?`,
      answer: greater ? Math.max(a, b) : Math.min(a, b),
      options: this.rng.shuffle([a, b]),
      operands: [a, b],
      hints: [tensHint, `Let's compare them with tens and ones blocks.`],
      visual,
      key: `cmp${greater ? 'G' : 'L'}:${Math.min(a, b)},${Math.max(a, b)}`,
    });
  }

  extreme(kind: 'smallest' | 'largest', nums: number[], max = 50): Question {
    const small = kind === 'smallest';
    const ans = small ? Math.min(...nums) : Math.max(...nums);
    return this.base(kind, {
      prompt: small ? 'Which number is the smallest?' : 'Which number is the largest?',
      spoken: `Which number is the ${small ? 'smallest' : 'largest'}: ${nums.join(', ')}?`,
      answer: ans,
      options: nums.slice(),
      operands: nums.slice(),
      hints: [max >= 10 ? 'Compare the tens first, then the ones.' : `Which comes ${small ? 'first' : 'last'} when you count?`, "Let's find them on the number line together."],
      visual: { type: 'compare', values: nums.slice(), label: `${small ? 'Smallest' : 'Largest'}: ${ans}` },
      key: `${kind}:${nums.slice().sort((x, y) => x - y).join(',')}`,
    });
  }

  order(kind: 'orderAsc' | 'orderDesc', nums: number[]): Question {
    const asc = kind === 'orderAsc';
    const ordered = nums.slice().sort((a, b) => (asc ? a - b : b - a));
    return this.base(kind, {
      prompt: asc ? 'Smallest to largest' : 'Largest to smallest',
      spoken: `Put these numbers in order from ${asc ? 'smallest to largest' : 'largest to smallest'}: ${nums.join(', ')}.`,
      answer: ordered.join(','),
      options: nums.slice(),
      orderedAnswer: ordered,
      operands: nums.slice(),
      hints: [asc ? 'Find the smallest number first.' : 'Find the largest number first.', "Let's put them on the number line together."],
      visual: { type: 'compare', values: ordered, label: ordered.join(asc ? ' < ' : ' > ') },
      key: `${kind}:${ordered.join(',')}`,
    });
  }

  sequence(items: number[], missingIndex: number, step: number, oc = 3, max = 100): Question {
    const ans = items[missingIndex];
    const seq = items.map((v, i) => (i === missingIndex ? null : v));
    const desc = items.length > 1 && items[1] < items[0];
    const word = desc ? 'less' : 'more';
    const hint1 = step === 1 ? `Count ${desc ? 'back' : 'on'} by ones.` : `Count ${desc ? 'back' : ''} by ${step}s! Each number is ${step} ${word}.`.replace('  ', ' ');
    return this.base('sequence', {
      prompt: seq.map((v) => (v === null ? '?' : String(v))).join(', '),
      spoken: `What number is missing: ${seq.map((v) => (v === null ? 'blank' : String(v))).join(', ')}?`,
      answer: ans,
      options: this.options(ans, [ans + 1, ans - 1, ans + step + 1, ans - step + 1, ans + 10, ans - 10, ans + 2], oc, 0, Math.max(max, ...items) + step),
      sequence: seq,
      operands: items.slice(),
      hints: [hint1, "Let's hop along the number line together!"],
      visual: { type: 'sequence', items: seq, step: desc ? -step : step, label: items.join(', ') },
      key: `seq:${seq.join(',')}`,
    });
  }

  neighbour(kind: 'numberAfter' | 'numberBefore' | 'numberBetween', n: number, oc = 3): Question {
    const prompts = {
      numberAfter: [`What comes after ${n}?`, `What number comes right after ${n}?`, n + 1],
      numberBefore: [`What comes before ${n}?`, `What number comes right before ${n}?`, n - 1],
      numberBetween: [`What is between ${n - 1} and ${n + 1}?`, `What number is between ${n - 1} and ${n + 1}?`, n],
    } as const;
    const [prompt, spoken, ans] = prompts[kind];
    return this.base(kind, {
      prompt,
      spoken,
      answer: ans,
      options: this.options(ans, [ans + 1, ans - 1, ans + 10, ans - 10, ans + 2], oc, 0, 100),
      operands: [n],
      hints: ['Say the numbers out loud in counting order.', "Let's look at the number line together."],
      visual: { type: 'numberLine', from: Math.max(0, n - 3), to: Math.min(100, n + 3), start: n - 1 < 0 ? 0 : n - 1, end: n + 1, step: 1, label: `${n - 1}, ${n}, ${n + 1}` },
      key: `${kind}:${n}`,
    });
  }

  placeValue(kind: 'placeValueTens' | 'placeValueOnes', n: number, oc = 3): Question {
    const tens = Math.floor(n / 10);
    const ones = n % 10;
    const tensQ = kind === 'placeValueTens';
    const ans = tensQ ? tens : ones;
    return this.base(kind, {
      prompt: `How many ${tensQ ? 'tens' : 'ones'} in ${n}?`,
      spoken: `How many ${tensQ ? 'tens' : 'ones'} are in ${n}?`,
      answer: ans,
      options: this.options(ans, [tensQ ? ones : tens, ans + 1, ans - 1, tensQ ? tens * 10 : ones + 10], oc, 0, 99),
      operands: [n],
      hints: [tensQ ? 'The first digit tells how many tens.' : 'The last digit tells how many ones.', "Let's build the number with tens and ones."],
      visual: { type: 'tensOnes', value: n, label: `${n} = ${tens} tens and ${ones} ones` },
      key: `${kind}:${n}`,
    });
  }

  shapeSides(shape: ShapeName, oc = 3): Question {
    const sides = SHAPE_SIDES[shape];
    return this.base('shapeSides', {
      prompt: `Sides on a ${shape}?`,
      spoken: `How many sides does a ${shape} have?`,
      answer: sides,
      options: this.options(sides, [sides - 1, sides + 1, sides + 2], oc, 3, 8),
      shape,
      hints: ['Count each straight side as you go around the shape.', "Let's count the sides together!"],
      visual: { type: 'shape', shape, sides, label: `A ${shape} has ${sides} sides` },
      key: `shape:${shape}`,
    });
  }

  private fromFixed(spec: QuestionSpec): Question | null {
    const f = spec.fixed!;
    const oc = spec.optionCount ?? 3;
    let q: Question | null = null;
    switch (spec.kind) {
      case 'add': if (f.a != null && f.b != null) q = this.add(f.a, f.b, oc, spec.max ?? 20); break;
      case 'subtract': if (f.a != null && f.b != null && f.a >= f.b) q = this.subtract(f.a, f.b, oc, spec.max ?? 20); break;
      case 'missingAddend': if (f.a != null && f.b != null) q = this.missingAddend(f.a, f.b, oc, spec.max ?? 20); break;
      case 'missingSubtrahend': if (f.a != null && f.b != null) q = this.missingSubtrahend(f.a, f.b, oc, spec.max ?? 20); break;
      case 'countObjects': if (f.a != null) q = this.countObjects(f.a, oc); break;
      case 'countExact': if (f.a != null) { q = this.build({ kind: 'countExact', min: f.a, max: f.a }); } break;
      case 'recognizeNumber': if (f.a != null) q = this.recognize(f.a, oc); break;
      case 'compareGreater': case 'compareLess': case 'compareSymbol':
        if (f.a != null && f.b != null && f.a !== f.b) q = this.compare(spec.kind, f.a, f.b); break;
      case 'smallest': case 'largest': if (f.numbers && new Set(f.numbers).size === f.numbers.length) q = this.extreme(spec.kind, f.numbers.slice(), spec.max ?? 100); break;
      case 'orderAsc': case 'orderDesc': if (f.numbers && new Set(f.numbers).size === f.numbers.length) q = this.order(spec.kind, f.numbers.slice()); break;
      case 'sequence': {
        const s = f.sequence;
        if (s && s.filter((v) => v === null).length === 1 && s[0] !== null) {
          const idx = s.indexOf(null);
          // Step from the first pair of neighbouring known values.
          let step: number | null = null;
          for (let i = 0; i + 1 < s.length && step === null; i++) {
            if (s[i] !== null && s[i + 1] !== null) step = (s[i + 1] as number) - (s[i] as number);
          }
          if (step) {
            const items = s.map((_, i) => (s[0] as number) + step! * i);
            const consistent = s.every((v, i) => v === null || v === items[i]);
            if (consistent && items.every((v) => v >= ABS_MIN && v <= ABS_MAX)) q = this.sequence(items, idx, Math.abs(step), oc, spec.max ?? 100);
          }
        }
        break;
      }
      case 'placeValueTens': case 'placeValueOnes': if (f.a != null) q = this.placeValue(spec.kind, f.a, oc); break;
      case 'shapeSides': if (f.shape) q = this.shapeSides(f.shape, oc); break;
      default: q = null;
    }
    if (q && f.options && f.options.length >= 2) {
      const opts = f.options.slice();
      if (opts.filter((o) => String(o) === String(q!.answer)).length === 1 && new Set(opts.map(String)).size === opts.length) {
        q.options = opts;
      }
    }
    return q;
  }
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
