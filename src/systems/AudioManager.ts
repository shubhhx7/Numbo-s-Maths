import Phaser from 'phaser';
import { MusicSynth, type MusicStyle } from './MusicSynth';
import type { AudioKey } from '../data/asset-manifest/manifest';

type SfxKey = AudioKey | string;

const SFX_VOLUME: Record<string, number> = {
  'sfx-jump': 0.35,
  'sfx-coin': 0.4,
  'sfx-gem': 0.5,
  'sfx-bump': 0.45,
  'sfx-hurt': 0.3,
  'sfx-try-again': 0.35,
  'sfx-hint': 0.4,
  'sfx-correct': 0.55,
  'sfx-click': 0.5,
  'sfx-land': 0.25,
  'sfx-soft': 0.35,
};

export const MENU_MUSIC: MusicStyle = { root: 60, tempo: 96, mode: 'major', lead: 'triangle', seed: 7 };

/**
 * Sound effects with overlap protection, music (synth by default, optional file),
 * separate music/SFX toggles. Audio only starts after the first user interaction
 * (Phaser unlocks the AudioContext on the first gesture).
 */
export class AudioManager {
  private game: Phaser.Game;
  private lastPlayed = new Map<string, number>();
  private synth: MusicSynth | null = null;
  private fileMusic: Phaser.Sound.BaseSound | null = null;
  private currentStyle: MusicStyle | null = null;
  musicEnabled: boolean;
  sfxEnabled: boolean;

  constructor(game: Phaser.Game, music: boolean, sfx: boolean) {
    this.game = game;
    this.musicEnabled = music;
    this.sfxEnabled = sfx;
    game.sound.pauseOnBlur = true;
  }

  private get ctx(): AudioContext | null {
    const mgr = this.game.sound as Phaser.Sound.WebAudioSoundManager;
    return 'context' in mgr ? (mgr.context as AudioContext) : null;
  }

  play(key: SfxKey, opts: { volume?: number; rate?: number; detune?: number } = {}): void {
    if (!this.sfxEnabled || this.game.sound.locked) return;
    if (!this.game.cache.audio.exists(key)) return;
    const now = performance.now();
    const minGap = key === 'sfx-coin' ? 40 : 70;
    if (now - (this.lastPlayed.get(key) ?? 0) < minGap) return;
    if (this.game.sound.getAll(key).filter((s) => s.isPlaying).length >= 3) return;
    this.lastPlayed.set(key, now);
    const volume = (opts.volume ?? 1) * (SFX_VOLUME[key] ?? 0.5);
    this.game.sound.play(key, { volume, rate: opts.rate ?? 1, detune: opts.detune ?? 0 });
  }

  playMusic(style: MusicStyle): void {
    if (this.currentStyle === style && (this.synth || this.fileMusic?.isPlaying)) return;
    this.currentStyle = style;
    if (!this.musicEnabled) return;
    if (this.game.cache.audio.exists('music-main')) {
      if (!this.fileMusic) {
        this.fileMusic = this.game.sound.add('music-main', { loop: true, volume: 0.35 });
      }
      if (!this.fileMusic.isPlaying) this.fileMusic.play();
      return;
    }
    const ctx = this.ctx;
    if (!ctx) return;
    this.stopSynth();
    const start = () => {
      if (!this.musicEnabled || this.currentStyle !== style) return;
      this.stopSynth();
      this.synth = new MusicSynth(ctx, ctx.destination, style, 0.45);
      this.synth.start();
    };
    if (this.game.sound.locked) this.game.sound.once(Phaser.Sound.Events.UNLOCKED, start);
    else start();
  }

  stopMusic(): void {
    this.currentStyle = null;
    this.stopSynth();
    this.fileMusic?.stop();
  }

  private stopSynth(): void {
    this.synth?.stop();
    this.synth = null;
  }

  setMusicEnabled(on: boolean): void {
    this.musicEnabled = on;
    if (!on) {
      const style = this.currentStyle;
      this.stopSynth();
      this.fileMusic?.stop();
      this.currentStyle = style;
    } else if (this.currentStyle) {
      this.playMusic(this.currentStyle);
    }
  }

  setSfxEnabled(on: boolean): void {
    this.sfxEnabled = on;
  }

  /** Duck music while results/celebrations play. */
  duck(on: boolean): void {
    this.synth?.setVolume(on ? 0.15 : 0.45);
  }
}
