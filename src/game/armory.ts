import { ArmoryState } from './types';

const ARMORY_STORAGE_KEY = 'codeblade_armory_v1';

export const STARTER_UNLOCKED_WEAPONS = ['fists', 'sword', 'arrows'];
export const STARTING_COINS = 100;

export function getDefaultArmory(): ArmoryState {
  return {
    unlockedWeapons: [...STARTER_UNLOCKED_WEAPONS],
    coins: STARTING_COINS,
  };
}

export function loadArmory(): ArmoryState {
  try {
    const raw = localStorage.getItem(ARMORY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ArmoryState>;
      const unlocked = Array.isArray(parsed.unlockedWeapons)
        ? Array.from(new Set([...STARTER_UNLOCKED_WEAPONS, ...parsed.unlockedWeapons]))
        : [...STARTER_UNLOCKED_WEAPONS];
      const coins =
        typeof parsed.coins === 'number' && Number.isFinite(parsed.coins)
          ? Math.max(0, Math.round(parsed.coins))
          : STARTING_COINS;
      return { unlockedWeapons: unlocked, coins };
    }
  } catch {
    // Ignore corrupt localStorage
  }
  return getDefaultArmory();
}

export function saveArmory(state: ArmoryState): void {
  try {
    localStorage.setItem(ARMORY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function resetArmory(): ArmoryState {
  const fresh = getDefaultArmory();
  saveArmory(fresh);
  return fresh;
}

export function isWeaponUnlocked(unlockedList: string[] | undefined, weaponKey: string): boolean {
  if (!unlockedList) return true;
  return unlockedList.includes(weaponKey);
}
