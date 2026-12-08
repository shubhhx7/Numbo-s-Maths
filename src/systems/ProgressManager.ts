import type { Topic } from '../types/math';
import { TOPIC_LABELS } from '../types/math';

/**
 * Versioned LocalStorage save. Handles missing, corrupt and outdated data safely.
 * Stores no personal information; nothing is ever sent anywhere.
 */

export const SAVE_KEY = 'numbo-math-adventure-save';
export const SAVE_VERSION = 2;
export const LEVEL_COUNT = 5;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface TopicStats {
  questions: number; // questions completed
  firstTry: number; // answered correctly on the first attempt
  attempts: number; // total attempts including retries
}

export interface LevelRecord {
  completed: boolean;
  plays: number;
  bestCoins: number;
  totalCoins: number;
  bestStars: number; // performance stars 0-3
  storyStar: boolean; // the magical number star for this level
  objectives: string[]; // completed challenge ids
  questions: number;
  firstTry: number;
}

export interface Settings {
  music: boolean;
  sfx: boolean;
  reducedMotion: boolean;
}

export interface SaveData {
  version: number;
  createdAt: number;
  updatedAt: number;
  introSeen: boolean;
  unlockedLevel: number; // highest playable level (1-5)
  levels: Record<number, LevelRecord>;
  topics: Partial<Record<Topic, TopicStats>>;
  settings: Settings;
  finaleSeen: boolean;
}

export function defaultLevel(): LevelRecord {
  return { completed: false, plays: 0, bestCoins: 0, totalCoins: 0, bestStars: 0, storyStar: false, objectives: [], questions: 0, firstTry: 0 };
}

export function defaultSave(now = Date.now(), reducedMotion = false): SaveData {
  const levels: Record<number, LevelRecord> = {};
  for (let i = 1; i <= LEVEL_COUNT; i++) levels[i] = defaultLevel();
  return {
    version: SAVE_VERSION,
    createdAt: now,
    updatedAt: now,
    introSeen: false,
    unlockedLevel: 1,
    levels,
    topics: {},
    settings: { music: true, sfx: true, reducedMotion },
    finaleSeen: false,
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, def: number, min = 0, max = Number.MAX_SAFE_INTEGER): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.floor(v))) : def;
const bool = (v: unknown, def: boolean): boolean => (typeof v === 'boolean' ? v : def);

/** Bring any older save shape up to the current version. */
export function migrate(raw: Record<string, unknown>): Record<string, unknown> {
  const data = { ...raw };
  let version = num(data.version, 0);
  if (version < 1) {
    // Unversioned prototype saves: only trust the unlocked level.
    return { unlockedLevel: data.unlockedLevel, version: SAVE_VERSION };
  }
  if (version === 1) {
    // v1 stored audio as `audio: { music, sfx }` and had no topic stats.
    const audio = isObj(data.audio) ? data.audio : {};
    data.settings = { music: audio.music, sfx: audio.sfx, reducedMotion: false, ...(isObj(data.settings) ? data.settings : {}) };
    delete data.audio;
    data.topics = data.topics ?? {};
    version = 2;
  }
  data.version = version;
  return data;
}

/** Validate and repair every field; unknown fields are dropped. */
export function sanitize(input: unknown, now = Date.now()): SaveData {
  const def = defaultSave(now);
  if (!isObj(input)) return def;
  const raw = migrate(input);
  const out = defaultSave(num(raw.createdAt, now), false);
  out.updatedAt = num(raw.updatedAt, now);
  out.introSeen = bool(raw.introSeen, false);
  out.finaleSeen = bool(raw.finaleSeen, false);
  out.unlockedLevel = num(raw.unlockedLevel, 1, 1, LEVEL_COUNT);
  if (isObj(raw.levels)) {
    for (let i = 1; i <= LEVEL_COUNT; i++) {
      const l = raw.levels[i];
      if (!isObj(l)) continue;
      const totalCoins = num(l.totalCoins, 0, 0, 999);
      out.levels[i] = {
        completed: bool(l.completed, false),
        plays: num(l.plays, 0, 0, 99999),
        totalCoins,
        bestCoins: num(l.bestCoins, 0, 0, totalCoins || 999),
        bestStars: num(l.bestStars, 0, 0, 3),
        storyStar: bool(l.storyStar, false),
        objectives: Array.isArray(l.objectives) ? l.objectives.filter((o): o is string => typeof o === 'string').slice(0, 50) : [],
        questions: num(l.questions, 0),
        firstTry: num(l.firstTry, 0),
      };
      if (out.levels[i].firstTry > out.levels[i].questions) out.levels[i].firstTry = out.levels[i].questions;
    }
  }
  // A completed level always unlocks the next one.
  for (let i = 1; i < LEVEL_COUNT; i++) if (out.levels[i].completed) out.unlockedLevel = Math.max(out.unlockedLevel, i + 1);
  if (isObj(raw.topics)) {
    for (const key of Object.keys(TOPIC_LABELS) as Topic[]) {
      const t = raw.topics[key];
      if (!isObj(t)) continue;
      const questions = num(t.questions, 0);
      out.topics[key] = { questions, firstTry: Math.min(num(t.firstTry, 0), questions), attempts: Math.max(num(t.attempts, 0), questions) };
    }
  }
  if (isObj(raw.settings)) {
    out.settings = {
      music: bool(raw.settings.music, true),
      sfx: bool(raw.settings.sfx, true),
      reducedMotion: bool(raw.settings.reducedMotion, false),
    };
  }
  return out;
}

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(k: string) { return this.map.has(k) ? this.map.get(k)! : null; }
  setItem(k: string, v: string) { this.map.set(k, v); }
  removeItem(k: string) { this.map.delete(k); }
}

function browserStorage(): StorageLike {
  try {
    const s = globalThis.localStorage;
    const probe = '__numbo_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return new MemoryStorage();
  }
}

export interface QuestionResult {
  topic: Topic;
  attempts: number;
  firstTry: boolean;
}

export class ProgressManager {
  private data: SaveData;
  readonly storage: StorageLike;
  /** Set when the stored save could not be read and was replaced. */
  readonly recoveredFromCorruption: boolean;

  constructor(storage?: StorageLike, prefersReducedMotion = false) {
    this.storage = storage ?? browserStorage();
    let recovered = false;
    let data: SaveData;
    const text = safeGet(this.storage, SAVE_KEY);
    if (text == null) {
      data = defaultSave(Date.now(), prefersReducedMotion);
    } else {
      try {
        const parsed: unknown = JSON.parse(text);
        if (isObj(parsed) && num(parsed.version, 0) > SAVE_VERSION) {
          // Save from a newer game version: keep a backup, play with a fresh save.
          safeSet(this.storage, `${SAVE_KEY}-backup`, text);
          data = defaultSave(Date.now(), prefersReducedMotion);
          recovered = true;
        } else {
          data = sanitize(parsed);
        }
      } catch {
        safeSet(this.storage, `${SAVE_KEY}-corrupt`, text.slice(0, 20000));
        data = defaultSave(Date.now(), prefersReducedMotion);
        recovered = true;
      }
    }
    this.data = data;
    this.recoveredFromCorruption = recovered;
  }

  get save(): Readonly<SaveData> {
    return this.data;
  }

  get settings(): Readonly<Settings> {
    return this.data.settings;
  }

  hasProgress(): boolean {
    return this.data.introSeen || Object.values(this.data.levels).some((l) => l.plays > 0 || l.completed);
  }

  level(id: number): Readonly<LevelRecord> {
    return this.data.levels[id] ?? defaultLevel();
  }

  isUnlocked(id: number): boolean {
    return id >= 1 && id <= this.data.unlockedLevel;
  }

  storyStars(): number {
    return Object.values(this.data.levels).filter((l) => l.storyStar).length;
  }

  totalPerformanceStars(): number {
    return Object.values(this.data.levels).reduce((a, l) => a + l.bestStars, 0);
  }

  allComplete(): boolean {
    return Object.values(this.data.levels).every((l) => l.completed);
  }

  updateSettings(patch: Partial<Settings>): void {
    this.data.settings = { ...this.data.settings, ...patch };
    this.persist();
  }

  markIntroSeen(): void {
    this.data.introSeen = true;
    this.persist();
  }

  markFinaleSeen(): void {
    this.data.finaleSeen = true;
    this.persist();
  }

  recordLevelStart(id: number): void {
    const l = this.data.levels[id];
    if (!l) return;
    l.plays += 1;
    this.persist();
  }

  recordObjective(id: number, objectiveId: string): void {
    const l = this.data.levels[id];
    if (!l || l.objectives.includes(objectiveId)) return;
    l.objectives.push(objectiveId);
    this.persist();
  }

  recordQuestion(levelId: number, result: QuestionResult): void {
    const t = this.data.topics[result.topic] ?? { questions: 0, firstTry: 0, attempts: 0 };
    t.questions += 1;
    t.attempts += Math.max(1, result.attempts);
    if (result.firstTry) t.firstTry += 1;
    this.data.topics[result.topic] = t;
    const l = this.data.levels[levelId];
    if (l) {
      l.questions += 1;
      if (result.firstTry) l.firstTry += 1;
    }
    this.persist();
  }

  /** Returns whether this completion unlocked a new level. */
  recordLevelComplete(id: number, coins: number, totalCoins: number, stars: number): { unlockedNew: boolean; newBestStars: boolean } {
    const l = this.data.levels[id];
    if (!l) return { unlockedNew: false, newBestStars: false };
    const newBestStars = stars > l.bestStars;
    l.completed = true;
    l.storyStar = true;
    l.totalCoins = totalCoins;
    l.bestCoins = Math.max(l.bestCoins, Math.min(coins, totalCoins));
    l.bestStars = Math.max(l.bestStars, Math.max(0, Math.min(3, stars)));
    let unlockedNew = false;
    if (id < LEVEL_COUNT && this.data.unlockedLevel < id + 1) {
      this.data.unlockedLevel = id + 1;
      unlockedNew = true;
    }
    this.persist();
    return { unlockedNew, newBestStars };
  }

  learningSummary(): { topics: { topic: Topic; label: string; questions: number; firstTry: number; accuracy: number }[]; questions: number; firstTry: number; practise: string[]; strengths: string[] } {
    const topics = (Object.keys(this.data.topics) as Topic[])
      .map((topic) => {
        const t = this.data.topics[topic]!;
        return { topic, label: TOPIC_LABELS[topic], questions: t.questions, firstTry: t.firstTry, accuracy: t.questions ? t.firstTry / t.questions : 0 };
      })
      .filter((t) => t.questions > 0)
      .sort((a, b) => b.questions - a.questions);
    const questions = topics.reduce((a, t) => a + t.questions, 0);
    const firstTry = topics.reduce((a, t) => a + t.firstTry, 0);
    const practise = topics.filter((t) => t.questions >= 2 && t.accuracy < 0.6).map((t) => t.label);
    const strengths = topics.filter((t) => t.questions >= 2 && t.accuracy >= 0.8).map((t) => t.label);
    return { topics, questions, firstTry, practise, strengths };
  }

  resetAll(): void {
    const reduced = this.data.settings.reducedMotion;
    const settings = { ...this.data.settings };
    this.data = defaultSave(Date.now(), reduced);
    this.data.settings = settings;
    this.persist();
  }

  persist(): void {
    this.data.updatedAt = Date.now();
    safeSet(this.storage, SAVE_KEY, JSON.stringify(this.data));
  }
}

function safeGet(s: StorageLike, k: string): string | null {
  try { return s.getItem(k); } catch { return null; }
}

function safeSet(s: StorageLike, k: string, v: string): void {
  try { s.setItem(k, v); } catch { /* storage full or unavailable - play on without saving */ }
}
