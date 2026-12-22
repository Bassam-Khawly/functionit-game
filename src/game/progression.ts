import { Difficulty, WeaponSpec } from './types';

export const MAX_LEVEL = 100;
export const MAX_WEAPON_UPGRADE = 5;

const PROGRESS_STORAGE_KEY = 'functionit_levels_v1';

export const STARTER_LEVEL_WEAPONS = ['fists', 'sword', 'arrows', 'glock'];

export interface DifficultyConfig {
  id: Difficulty;
  label: string;
  tagline: string;
  enemyHpMult: number;
  enemyDmgMult: number;
  heroStartHp: number;
  coinMult: number;
  accent: string;
}

export const DIFFICULTY_CONFIGS: Record<Difficulty, DifficultyConfig> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    tagline: 'More HP, softer hits',
    enemyHpMult: 0.72,
    enemyDmgMult: 0.65,
    heroStartHp: 130,
    coinMult: 0.85,
    accent: '#34D399',
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    tagline: 'Balanced challenge',
    enemyHpMult: 1.0,
    enemyDmgMult: 1.0,
    heroStartHp: 100,
    coinMult: 1.0,
    accent: '#F59E0B',
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    tagline: 'Tough foes, 1.5x coins',
    enemyHpMult: 1.38,
    enemyDmgMult: 1.35,
    heroStartHp: 85,
    coinMult: 1.5,
    accent: '#F43F5E',
  },
};

export interface LevelsProgress {
  unlockedLevel: number;
  completedLevels: number[];
  coins: number;
  ownedWeapons: string[];
  weaponUpgrades: Record<string, number>;
  difficulty: Difficulty;
}

export function getDefaultLevelsProgress(): LevelsProgress {
  return {
    unlockedLevel: 1,
    completedLevels: [],
    coins: 180,
    ownedWeapons: [...STARTER_LEVEL_WEAPONS],
    weaponUpgrades: {},
    difficulty: 'normal',
  };
}

export function loadLevelsProgress(): LevelsProgress {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return getDefaultLevelsProgress();
    const parsed = JSON.parse(raw) as Partial<LevelsProgress>;
    const owned = Array.isArray(parsed.ownedWeapons)
      ? Array.from(new Set([...STARTER_LEVEL_WEAPONS, ...parsed.ownedWeapons]))
      : [...STARTER_LEVEL_WEAPONS];
    const diff: Difficulty =
      parsed.difficulty === 'easy' || parsed.difficulty === 'hard' ? parsed.difficulty : 'normal';
    return {
      unlockedLevel: Math.max(1, Math.min(MAX_LEVEL, Math.trunc(parsed.unlockedLevel ?? 1))),
      completedLevels: Array.isArray(parsed.completedLevels)
        ? parsed.completedLevels.filter((n) => typeof n === 'number' && n >= 1 && n <= MAX_LEVEL)
        : [],
      coins: typeof parsed.coins === 'number' && parsed.coins >= 0 ? Math.floor(parsed.coins) : 180,
      ownedWeapons: owned,
      weaponUpgrades:
        parsed.weaponUpgrades && typeof parsed.weaponUpgrades === 'object'
          ? parsed.weaponUpgrades
          : {},
      difficulty: diff,
    };
  } catch {
    return getDefaultLevelsProgress();
  }
}

export function saveLevelsProgress(progress: LevelsProgress): void {
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage errors
  }
}

export function getWeaponUpgradeLevel(
  upgrades: Record<string, number> | undefined,
  weaponKey: string
): number {
  const lv = upgrades?.[weaponKey] ?? 1;
  return Math.max(1, Math.min(MAX_WEAPON_UPGRADE, Math.trunc(lv)));
}

export function getUpgradedWeaponStats(
  spec: WeaponSpec,
  upgrades?: Record<string, number>
): { damage: number; range: number; level: number } {
  const level = getWeaponUpgradeLevel(upgrades, spec.key);
  const damage = Math.round(spec.damage * (1 + (level - 1) * 0.14));
  const range = Number((spec.range + (level - 1) * 0.4).toFixed(1));
  return { damage, range, level };
}

export function getUpgradeCost(spec: WeaponSpec, currentLevel: number): number {
  const base = Math.max(85, spec.cost || 120);
  return Math.round(base * 0.45 * currentLevel);
}

export function getLevelClearReward(levelNumber: number, difficulty: Difficulty): number {
  const diff = DIFFICULTY_CONFIGS[difficulty];
  const base = 60 + levelNumber * 12 + (levelNumber % 10 === 0 ? 180 : 0);
  return Math.round(base * diff.coinMult);
}
