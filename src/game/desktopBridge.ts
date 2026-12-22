import { LevelsProgress } from './progression';
import {
  CustomFunctionLibrary,
  HeroProfile,
  HighScoreData,
  PlayerSettings,
} from './types';

export interface DesktopSavePayload {
  highScores: HighScoreData;
  levelsProgress: LevelsProgress;
  functionLibrary: CustomFunctionLibrary;
  heroProfile: HeroProfile;
  settings: PlayerSettings;
  updatedAt: number;
}

interface DesktopBridgeAPI {
  isDesktop: true;
  platform: string;
  toggleFullscreen: () => Promise<boolean>;
  isFullscreen: () => Promise<boolean>;
  loadLocalSave?: () => Promise<Partial<DesktopSavePayload> | null>;
  writeLocalSave?: (payload: DesktopSavePayload) => Promise<boolean>;
}

declare global {
  interface Window {
    functionitDesktop?: DesktopBridgeAPI;
  }
}

let writeTimer: number | null = null;
let latestPayload: DesktopSavePayload | null = null;

export function isDesktopClient(): boolean {
  return typeof window !== 'undefined' && Boolean(window.functionitDesktop?.isDesktop);
}

export async function loadDesktopLocalSave(): Promise<Partial<DesktopSavePayload> | null> {
  if (!isDesktopClient() || !window.functionitDesktop?.loadLocalSave) return null;
  try {
    const data = await window.functionitDesktop.loadLocalSave();
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

export function scheduleDesktopLocalSave(
  payload: Omit<DesktopSavePayload, 'updatedAt'>
): void {
  if (!isDesktopClient() || !window.functionitDesktop?.writeLocalSave) return;
  latestPayload = { ...payload, updatedAt: Date.now() };
  if (writeTimer !== null) {
    window.clearTimeout(writeTimer);
  }
  writeTimer = window.setTimeout(() => {
    writeTimer = null;
    if (!latestPayload || !window.functionitDesktop?.writeLocalSave) return;
    window.functionitDesktop.writeLocalSave(latestPayload).catch(() => {
      // Ignore write failures; localStorage remains active as fallback.
    });
  }, 250);
}
