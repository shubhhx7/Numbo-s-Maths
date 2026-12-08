/**
 * Performance stars (0-3 per level) - separate from the five story "number stars".
 * Completion-based and encouraging: finishing always earns one star; perfection is never required.
 */
export interface LevelPerformance {
  coins: number;
  totalCoins: number;
  questions: number;
  firstTry: number;
  hintsUsed: number;
}

export interface StarResult {
  stars: number;
  reasons: { earned: boolean; text: string }[];
  message: string;
}

export const COIN_STAR_RATIO = 0.5;
export const ACCURACY_STAR_RATIO = 0.6;

export function computeStars(p: LevelPerformance): StarResult {
  const coinRatio = p.totalCoins > 0 ? p.coins / p.totalCoins : 1;
  const accuracy = p.questions > 0 ? p.firstTry / p.questions : 1;
  const coinsOk = coinRatio >= COIN_STAR_RATIO;
  const accOk = accuracy >= ACCURACY_STAR_RATIO;
  const reasons = [
    { earned: true, text: 'Finished the level' },
    { earned: coinsOk, text: coinsOk ? 'Lots of coins' : 'Next time: more coins' },
    { earned: accOk, text: accOk ? 'Right first time' : 'Next time: think, then answer' },
  ];
  const stars = reasons.filter((r) => r.earned).length;
  return { stars, reasons, message: encouragement(stars, accuracy) };
}

export function encouragement(stars: number, accuracy: number): string {
  if (stars >= 3) return 'Amazing! Maths superstar!';
  if (stars === 2) return accuracy >= ACCURACY_STAR_RATIO ? 'Great job! Find more coins next time!' : 'Great job! Your brain is growing!';
  return 'You did it! Keep trying!';
}

export const PRAISE = ['Great job!', 'Super!', 'Well done!', 'Brilliant!', 'You got it!', 'Fantastic!'];
export const RETRY = ['Try again!', 'Almost! Try again!', 'Keep going!', 'Good try! Have another go!'];
