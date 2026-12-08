export type Topic =
  | 'counting'
  | 'recognition'
  | 'addition'
  | 'subtraction'
  | 'missingNumbers'
  | 'comparison'
  | 'ordering'
  | 'patterns'
  | 'placeValue'
  | 'shapes';

export const TOPIC_LABELS: Record<Topic, string> = {
  counting: 'Counting',
  recognition: 'Number recognition',
  addition: 'Addition',
  subtraction: 'Subtraction',
  missingNumbers: 'Missing numbers',
  comparison: 'Comparing numbers',
  ordering: 'Ordering numbers',
  patterns: 'Patterns & skip counting',
  placeValue: 'Place value',
  shapes: 'Shapes',
};

export type QuestionKind =
  | 'countObjects'
  | 'countExact'
  | 'recognizeNumber'
  | 'add'
  | 'subtract'
  | 'missingAddend'
  | 'missingSubtrahend'
  | 'compareGreater'
  | 'compareLess'
  | 'compareSymbol'
  | 'smallest'
  | 'largest'
  | 'orderAsc'
  | 'orderDesc'
  | 'sequence'
  | 'numberAfter'
  | 'numberBefore'
  | 'numberBetween'
  | 'placeValueTens'
  | 'placeValueOnes'
  | 'shapeSides';

export type Answer = number | string;

export interface FixedQuestion {
  a?: number;
  b?: number;
  numbers?: number[];
  sequence?: (number | null)[];
  options?: Answer[];
  shape?: ShapeName;
}

export interface QuestionSpec {
  kind: QuestionKind;
  /** Smallest number that may appear. */
  min?: number;
  /** Largest number that may appear (including results). */
  max?: number;
  /** Skip-counting step for sequences. */
  step?: number;
  /** Number of answer options to offer (2-4). */
  optionCount?: number;
  /** For sequences: count backwards. */
  descending?: boolean;
  /** For addition: both addends are single digits (1-9). */
  singleDigit?: boolean;
  /** Use exactly these values the first time the level is played. */
  fixed?: FixedQuestion;
}

export type ShapeName = 'triangle' | 'square' | 'rectangle' | 'pentagon' | 'hexagon';

export type VisualHint =
  | { type: 'dots'; count: number; label: string }
  | { type: 'groups'; a: number; b: number; op: '+' | '-'; label: string }
  | { type: 'numberLine'; from: number; to: number; start: number; end: number; step: number; label: string }
  | { type: 'compare'; values: number[]; label: string }
  | { type: 'tensOnes'; value: number; label: string }
  | { type: 'sequence'; items: (number | null)[]; step: number; label: string }
  | { type: 'shape'; shape: ShapeName; sides: number; label: string };

export interface Question {
  id: string;
  kind: QuestionKind;
  topic: Topic;
  /** Short display text, e.g. "12 + 5 = ?". */
  prompt: string;
  /** Plain-language version for screen readers. */
  spoken: string;
  /** The correct answer. For ordering questions this is the ordered list joined by ",". */
  answer: Answer;
  /** Options shown to the child. Exactly one equals `answer` (ordering: the numbers to order). */
  options: Answer[];
  /** For ordering questions: the numbers in the correct order. */
  orderedAnswer?: number[];
  /** For sequences / bridges. */
  sequence?: (number | null)[];
  /** Operands for visual representation. */
  operands?: number[];
  shape?: ShapeName;
  /** Progressive hints: [first hint text, second (visual) hint text]. */
  hints: [string, string];
  visual: VisualHint;
  /** Stable key used to avoid repeating the same question. */
  key: string;
}
