import { PlayerSettings } from './types';

const SETTINGS_STORAGE_KEY = 'codeblade_settings_v1';

export const DEFAULT_PLAYER_SETTINGS: PlayerSettings = {
  showRangeOverlay: true,
  showGridCoords: false,
  showEnemyIntents: true,
  showDamageNumbers: true,
  animationSpeed: 1,
  soundVolume: 80,
  editorFontSize: 13,
  autoClearEditor: false,
};

export function loadPlayerSettings(): PlayerSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerSettings>;
      return {
        showRangeOverlay: parsed.showRangeOverlay ?? DEFAULT_PLAYER_SETTINGS.showRangeOverlay,
        showGridCoords: parsed.showGridCoords ?? DEFAULT_PLAYER_SETTINGS.showGridCoords,
        showEnemyIntents: parsed.showEnemyIntents ?? DEFAULT_PLAYER_SETTINGS.showEnemyIntents,
        showDamageNumbers: parsed.showDamageNumbers ?? DEFAULT_PLAYER_SETTINGS.showDamageNumbers,
        animationSpeed:
          typeof parsed.animationSpeed === 'number'
            ? parsed.animationSpeed
            : DEFAULT_PLAYER_SETTINGS.animationSpeed,
        soundVolume:
          typeof parsed.soundVolume === 'number'
            ? Math.max(0, Math.min(100, Math.round(parsed.soundVolume)))
            : DEFAULT_PLAYER_SETTINGS.soundVolume,
        editorFontSize:
          typeof parsed.editorFontSize === 'number'
            ? Math.max(11, Math.min(16, Math.round(parsed.editorFontSize)))
            : DEFAULT_PLAYER_SETTINGS.editorFontSize,
        autoClearEditor: parsed.autoClearEditor ?? DEFAULT_PLAYER_SETTINGS.autoClearEditor,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return { ...DEFAULT_PLAYER_SETTINGS };
}

export function savePlayerSettings(settings: PlayerSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota errors
  }
}
