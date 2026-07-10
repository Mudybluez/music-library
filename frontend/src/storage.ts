// localStorage-backed app settings and "recently played" history.

import type { AppSettings, Track } from './types';

// v2: DJ crossfade became on-by-default — key bumped so previously
// persisted defaults don't pin the old value.
const SETTINGS_KEY = 'km_settings_v2';
const RECENTS_KEY = 'km_recents_v1';
const RECENTS_CAP = 20;

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'auto',
  autoplayNext: true,
  transition: 'mix',
  crossfadeSeconds: 6,
  visualizer: true,
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    // Legacy shape had `crossfade: boolean`; map it onto the new
    // three-way `transition` mode when the new field is absent.
    const saved = JSON.parse(raw) as Partial<AppSettings> & { crossfade?: boolean };
    const settings = { ...DEFAULT_SETTINGS, ...saved };
    if (!saved.transition && saved.crossfade !== undefined) {
      settings.transition = saved.crossfade ? 'mix' : 'off';
    }
    return settings;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* unavailable */
  }
}

export function applyTheme(theme: AppSettings['theme']) {
  const root = document.documentElement;
  if (theme === 'auto') {
    delete root.dataset.theme;
  } else {
    root.dataset.theme = theme;
  }
}

export function loadRecents(): Track[] {
  try {
    const raw = localStorage.getItem(RECENTS_KEY);
    return raw ? (JSON.parse(raw) as Track[]) : [];
  } catch {
    return [];
  }
}

/** Push a track to the front of the recents list (deduped, capped). */
export function pushRecent(track: Track): Track[] {
  const next = [track, ...loadRecents().filter((t) => t.id !== track.id)].slice(0, RECENTS_CAP);
  try {
    localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
  } catch {
    /* unavailable */
  }
  return next;
}
