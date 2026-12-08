import { describe, expect, it } from 'vitest';
import { ProgressManager, SAVE_KEY, SAVE_VERSION, sanitize, type StorageLike } from '../../src/systems/ProgressManager';
import { computeStars } from '../../src/systems/RewardManager';

class FakeStorage implements StorageLike {
  map = new Map<string, string>();
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, v); }
  removeItem(k: string) { this.map.delete(k); }
}

describe('ProgressManager', () => {
  it('starts fresh with level 1 unlocked', () => {
    const p = new ProgressManager(new FakeStorage());
    expect(p.save.unlockedLevel).toBe(1);
    expect(p.isUnlocked(1)).toBe(true);
    expect(p.isUnlocked(2)).toBe(false);
    expect(p.hasProgress()).toBe(false);
    expect(p.save.version).toBe(SAVE_VERSION);
  });

  it('unlocks levels sequentially and persists', () => {
    const s = new FakeStorage();
    const p = new ProgressManager(s);
    p.recordLevelStart(1);
    const res = p.recordLevelComplete(1, 20, 30, 2);
    expect(res.unlockedNew).toBe(true);
    const again = new ProgressManager(s);
    expect(again.isUnlocked(2)).toBe(true);
    expect(again.isUnlocked(3)).toBe(false);
    expect(again.level(1).bestStars).toBe(2);
    expect(again.level(1).storyStar).toBe(true);
    expect(again.storyStars()).toBe(1);
  });

  it('keeps the best results on replay', () => {
    const p = new ProgressManager(new FakeStorage());
    p.recordLevelComplete(1, 25, 30, 3);
    p.recordLevelComplete(1, 10, 30, 1);
    expect(p.level(1).bestCoins).toBe(25);
    expect(p.level(1).bestStars).toBe(3);
  });

  it('recovers from corrupt JSON and keeps a copy', () => {
    const s = new FakeStorage();
    s.setItem(SAVE_KEY, '{not json!!');
    const p = new ProgressManager(s);
    expect(p.recoveredFromCorruption).toBe(true);
    expect(p.save.unlockedLevel).toBe(1);
    expect(s.getItem(`${SAVE_KEY}-corrupt`)).toBe('{not json!!');
  });

  it('repairs invalid field values', () => {
    const data = sanitize({ version: SAVE_VERSION, unlockedLevel: 99, levels: { 1: { completed: 'yes', bestStars: 12, bestCoins: -5, objectives: [1, 'a'] } }, settings: { music: 'loud' } });
    expect(data.unlockedLevel).toBe(5);
    expect(data.levels[1].completed).toBe(false);
    expect(data.levels[1].bestStars).toBe(3);
    expect(data.levels[1].bestCoins).toBe(0);
    expect(data.levels[1].objectives).toEqual(['a']);
    expect(data.settings.music).toBe(true);
  });

  it('migrates a version 1 save', () => {
    const data = sanitize({ version: 1, unlockedLevel: 3, audio: { music: false, sfx: true }, levels: { 1: { completed: true }, 2: { completed: true } } });
    expect(data.version).toBe(SAVE_VERSION);
    expect(data.settings.music).toBe(false);
    expect(data.unlockedLevel).toBe(3);
  });

  it('backs up saves from a newer version instead of crashing', () => {
    const s = new FakeStorage();
    s.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION + 5, unlockedLevel: 5 }));
    const p = new ProgressManager(s);
    expect(p.save.unlockedLevel).toBe(1);
    expect(s.getItem(`${SAVE_KEY}-backup`)).toContain('"unlockedLevel":5');
  });

  it('survives storage that throws', () => {
    const throwing: StorageLike = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('full'); }, removeItem: () => undefined };
    const p = new ProgressManager(throwing);
    expect(() => p.recordLevelComplete(1, 1, 1, 1)).not.toThrow();
  });

  it('tracks topics and builds a learning summary', () => {
    const p = new ProgressManager(new FakeStorage());
    p.recordQuestion(1, { topic: 'addition', attempts: 1, firstTry: true });
    p.recordQuestion(1, { topic: 'addition', attempts: 1, firstTry: true });
    p.recordQuestion(1, { topic: 'subtraction', attempts: 3, firstTry: false });
    p.recordQuestion(1, { topic: 'subtraction', attempts: 2, firstTry: false });
    const s = p.learningSummary();
    expect(s.questions).toBe(4);
    expect(s.firstTry).toBe(2);
    expect(s.strengths).toContain('Addition');
    expect(s.practise).toContain('Subtraction');
    expect(p.level(1).questions).toBe(4);
  });

  it('stores settings', () => {
    const s = new FakeStorage();
    new ProgressManager(s).updateSettings({ music: false, reducedMotion: true });
    const p = new ProgressManager(s);
    expect(p.settings.music).toBe(false);
    expect(p.settings.sfx).toBe(true);
    expect(p.settings.reducedMotion).toBe(true);
  });
});

describe('RewardManager', () => {
  it('always gives at least one star for finishing', () => {
    expect(computeStars({ coins: 0, totalCoins: 40, questions: 5, firstTry: 0, hintsUsed: 9 }).stars).toBe(1);
  });
  it('gives stars for coins and first-try accuracy without needing perfection', () => {
    expect(computeStars({ coins: 20, totalCoins: 40, questions: 5, firstTry: 2, hintsUsed: 0 }).stars).toBe(2);
    expect(computeStars({ coins: 20, totalCoins: 40, questions: 5, firstTry: 3, hintsUsed: 0 }).stars).toBe(3);
  });
  it('has encouraging messages', () => {
    expect(computeStars({ coins: 0, totalCoins: 10, questions: 1, firstTry: 0, hintsUsed: 0 }).message).toMatch(/You did it/);
  });
});
