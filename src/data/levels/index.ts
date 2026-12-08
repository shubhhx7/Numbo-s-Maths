import type { LevelDef } from '../../types/level';
import level1 from './level1.json';
import level2 from './level2.json';
import level3 from './level3.json';
import level4 from './level4.json';
import level5 from './level5.json';

export const LEVELS: LevelDef[] = [level1, level2, level3, level4, level5] as LevelDef[];

export function getLevel(id: number): LevelDef {
  const def = LEVELS.find((l) => l.id === id);
  if (!def) throw new Error(`Unknown level ${id}`);
  return def;
}
