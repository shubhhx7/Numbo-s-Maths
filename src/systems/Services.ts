import type { AudioManager } from './AudioManager';
import type { ProgressManager } from './ProgressManager';
import type { ResponsiveManager } from './ResponsiveManager';
import type { TouchControls } from '../ui/TouchControls';

/** Game-wide singletons, created once in main.ts. */
export const services = {} as {
  progress: ProgressManager;
  audio: AudioManager;
  responsive: ResponsiveManager;
  touch: TouchControls;
  testMode: boolean;
};

let lastAnnouncement = '';
/** Send text to the aria-live region for screen-reader users. */
export function announce(text: string): void {
  const el = document.getElementById('sr-announcer');
  if (!el || text === lastAnnouncement) return;
  lastAnnouncement = text;
  el.textContent = text;
}

export function reducedMotion(): boolean {
  return services.progress?.settings.reducedMotion ?? false;
}
