export type GamePhase =
  | 'TITLE_MENU'
  | 'STORY'
  | 'TRAINING'
  | 'PLAYING'
  | 'PAUSED'
  | 'WAVE_CLEAR'
  | 'ENDING'
  | 'GAME_OVER'
  | 'REPLAY';

export type GameMode = 'story' | 'levels';

export type Difficulty = 'easy' | 'normal' | 'hard';

export type BiomeId = 'training' | 'village' | 'dungeon' | 'cyber';

export type Direction = 'up' | 'down' | 'left' | 'right';

export type TileKind = 'floor' | 'path' | 'wall' | 'water' | 'hazard' | 'chest' | 'goal';

export type EnemyArchetype =
  | 'dummy'
  | 'slime'
  | 'goblin'
  | 'skeleton_archer'
  | 'shadow_knight'
  | 'cyber_drone'
  | 'laser_turret'
  | 'mech_warden';

export type WeaponCategory = 'melee' | 'bow' | 'gun';

export type ProjectileStyle =
  | 'arrow'
  | 'fire_arrow'
  | 'plasma_bolt'
  | 'bullet'
  | 'laser_beam'
  | 'plasma_round';

export type WeaponSubcategory =
  | 'blade'
  | 'bow'
  | 'pistol'
  | 'smg'
  | 'shotgun'
  | 'rifle'
  | 'sniper'
  | 'heavy';

export interface WeaponSpec {
  key: string;
  codeName: string; // Simple string players type in code, e.g. "ak47", "awm", "sword"
  label: string;
  kind: 'melee' | 'ranged';
  category: WeaponCategory;
  subcategory?: WeaponSubcategory;
  damage: number;
  range: number;
  cost: number;
  unlockWave: number;
  description: string;
  accentColor: string;
  projectileStyle?: ProjectileStyle;
  ballistics?: 'standard' | 'shotgun' | 'sniper' | 'explosive';
}

export interface EnemyState {
  id: string;
  index: number; // 0-based index for enemy[i]
  handle: string; // e.g., "enemy[0]", "enemy[1]"
  archetype: EnemyArchetype;
  name: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  damage: number;
  range: number;
  speed: number;
  alive: boolean;
  intent: 'move' | 'attack' | 'wait';
  intentTarget?: { x: number; y: number };
}

export interface PickupItem {
  id: string;
  x: number;
  y: number;
  kind: 'heal' | 'weapon';
  label: string;
  weaponValue?: string;
  healAmount?: number;
  collected: boolean;
}

export interface HeroState {
  x: number;
  y: number;
  facing: Direction;
  hp: number;
  maxHp: number;
  equippedWeapon: string;
  equippedLabel: string;
  potions: number;
  coins: number;
  kills: number;
  score: number;
}

export interface HeroProfile {
  name: string;
  palette: Record<string, string>;
  spriteMatrix: string[];
  code: string;
  presetId?: string;
}

export interface PlayerSettings {
  showRangeOverlay: boolean;
  showGridCoords: boolean;
  showEnemyIntents: boolean;
  showDamageNumbers: boolean;
  animationSpeed: number; // 0.75, 1, 1.5, 2
  soundVolume: number; // 0..100
  editorFontSize: number; // 12, 13, 14, 15
  autoClearEditor: boolean;
}

export interface ArmoryState {
  unlockedWeapons: string[];
  coins: number;
}

export interface CustomFunctionDef {
  id: string;
  name: string;
  signature: string;
  code: string;
}

export interface CustomFunctionLibrary {
  functions: CustomFunctionDef[];
  // Legacy fields retained for migration safety
  attackCode?: string;
  shootCode?: string;
  helpersCode?: string;
  completedLessons: string[];
}

export type CppVarType = 'string' | 'int' | 'float' | 'bool' | 'target' | 'array';

export type CppValue = string | number | boolean | Array<string | number | boolean>;

export interface CppVariable {
  name: string;
  type: CppVarType;
  value: CppValue;
  isWeapon?: boolean;
}

export interface WaveMap {
  width: number;
  height: number;
  biome: BiomeId;
  biomeName: string;
  waveNumber: number;
  tiles: TileKind[][];
}

export interface WorldSnapshot {
  waveNumber: number;
  isTraining?: boolean;
  mode?: GameMode;
  difficulty?: Difficulty;
  map: WaveMap;
  hero: HeroState;
  enemies: EnemyState[];
  pickups: PickupItem[];
  variables: Record<string, CppVariable>;
  unlockedWeapons?: string[];
  secretLanternUsed?: boolean;
}

export type StepActionEvent =
  | {
      type: 'declare_var';
      varName: string;
      varType: CppVarType;
      value: CppValue;
      isWeapon: boolean;
    }
  | {
      type: 'walk';
      from: { x: number; y: number };
      to: { x: number; y: number };
      dir: Direction;
      blocked?: boolean;
    }
  | {
      type: 'equip';
      weaponKey: string;
      label: string;
      varName?: string;
    }
  | {
      type: 'attack';
      from: { x: number; y: number };
      to: { x: number; y: number };
      targetHandle: string;
      weaponKey: string;
      damage: number;
      hit: boolean;
      killed: boolean;
      reason?: string;
    }
  | {
      type: 'shoot';
      from: { x: number; y: number };
      to: { x: number; y: number };
      targetHandle: string;
      weaponKey: string;
      projectileStyle: ProjectileStyle;
      damage: number;
      hit: boolean;
      killed: boolean;
      reason?: string;
    }
  | {
      type: 'pickup';
      x: number;
      y: number;
      label: string;
      kind: 'heal' | 'weapon';
      weaponKey?: string;
    }
  | {
      type: 'heal';
      amount: number;
    }
  | {
      type: 'wait';
    }
  | {
      type: 'enemy_move';
      handle: string;
      from: { x: number; y: number };
      to: { x: number; y: number };
    }
  | {
      type: 'enemy_attack';
      handle: string;
      from: { x: number; y: number };
      to: { x: number; y: number };
      damage: number;
      isRanged: boolean;
    }
  | {
      type: 'hazard_damage';
      amount: number;
    };

export interface TerminalLogEntry {
  id: string;
  kind: 'code' | 'stdout' | 'action' | 'enemy' | 'error' | 'system';
  text: string;
  wave: number;
  step: number;
}

export interface ReplayStepRecord {
  stepNumber: number;
  waveNumber: number;
  code: string;
  stdout: string[];
  events: StepActionEvent[];
  waveStartSnapshot?: WorldSnapshot;
  postSnapshot: WorldSnapshot;
}

export interface HighScoreData {
  bestWave: number;
  bestScore: number;
  bestKills: number;
  totalRuns: number;
}
