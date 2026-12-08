import type { ThemeId } from '../types/level';

export interface ThemeConfig {
  id: ThemeId;
  terrain: 'grass' | 'sand' | 'dirt' | 'purple' | 'stone' | 'snow';
  sky: number;
  skyBottom: number;
  far: string; // far parallax image key: SunnyLand sky/sea, or the generated cave backdrop
  farTint?: number;
  farAlpha?: number;
  clouds: boolean;
  dark: boolean;
  particle: number;
  music: { root: number; tempo: number; mode: 'major' | 'mixolydian' | 'dorian' | 'lydian'; lead: OscillatorType };
  mapColor: number;
}

export const THEMES: Record<ThemeId, ThemeConfig> = {
  forest: {
    id: 'forest', terrain: 'grass', sky: 0x4dbdfb, skyBottom: 0xc4f0ff, far: 'sl-back',
    clouds: true, dark: false, particle: 0x9be36b, music: { root: 60, tempo: 104, mode: 'major', lead: 'triangle' }, mapColor: 0x3ec46d,
  },
  valley: {
    id: 'valley', terrain: 'sand', sky: 0x5cc6ff, skyBottom: 0xffeab8, far: 'sl-back',
    clouds: true, dark: false, particle: 0xffd84d, music: { root: 62, tempo: 112, mode: 'mixolydian', lead: 'square' }, mapColor: 0xf2c38b,
  },
  cave: {
    id: 'cave', terrain: 'dirt', sky: 0x2a1f4d, skyBottom: 0x5b3a86, far: 'cave-bg', clouds: false, dark: true,
    particle: 0xffc46b, music: { root: 57, tempo: 92, mode: 'dorian', lead: 'triangle' }, mapColor: 0xb86b45,
  },
  kingdom: {
    id: 'kingdom', terrain: 'purple', sky: 0x6cc2ff, skyBottom: 0xffdcea, far: 'sl-back',
    clouds: true, dark: false, particle: 0xc6a6ff, music: { root: 65, tempo: 108, mode: 'lydian', lead: 'triangle' }, mapColor: 0xa78bfa,
  },
  castle: {
    id: 'castle', terrain: 'stone', sky: 0x3fa9f5, skyBottom: 0xc9ecff, far: 'sl-back',
    clouds: true, dark: false, particle: 0xffffff, music: { root: 55, tempo: 100, mode: 'major', lead: 'square' }, mapColor: 0x9aa7b8,
  },
};
