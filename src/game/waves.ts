import {
  BiomeId,
  Difficulty,
  EnemyArchetype,
  EnemyState,
  GameMode,
  HeroState,
  PickupItem,
  TileKind,
  WaveMap,
  WeaponSpec,
  WorldSnapshot,
} from './types';
import { DIFFICULTY_CONFIGS } from './progression';

export const GRID_WIDTH = 16;
export const GRID_HEIGHT = 12;

export const WEAPON_CATALOG: Record<string, WeaponSpec> = {
  fists: {
    key: 'fists',
    codeName: 'fists',
    label: 'Bare Fists',
    kind: 'melee',
    category: 'melee',
    damage: 14,
    range: 1.5,
    cost: 0,
    unlockWave: 0,
    description: 'Close-quarters fallback punch.',
    accentColor: '#94A3B8',
  },
  sword: {
    key: 'sword',
    codeName: 'sword',
    label: 'Steel Sword',
    kind: 'melee',
    category: 'melee',
    damage: 30,
    range: 1.6,
    cost: 0,
    unlockWave: 0,
    description: 'Starter blade for adjacent foes.',
    accentColor: '#E2E8F0',
  },
  iron_sword: {
    key: 'iron_sword',
    codeName: 'iron_sword',
    label: 'Iron Broadsword',
    kind: 'melee',
    category: 'melee',
    damage: 44,
    range: 1.9,
    cost: 0,
    unlockWave: 1,
    description: 'Heavy steel edge with wider reach.',
    accentColor: '#CBD5E1',
  },
  fire_sword: {
    key: 'fire_sword',
    codeName: 'fire_sword',
    label: 'Ember Blade',
    kind: 'melee',
    category: 'melee',
    damage: 60,
    range: 2.2,
    cost: 0,
    unlockWave: 2,
    description: 'Scorching blade that cleaves further.',
    accentColor: '#F59E0B',
  },
  cyber_blade: {
    key: 'cyber_blade',
    codeName: 'cyber_blade',
    label: 'Cyber Katana',
    kind: 'melee',
    category: 'melee',
    damage: 74,
    range: 2.5,
    cost: 0,
    unlockWave: 3,
    description: 'Long-reach plasma-edged katana.',
    accentColor: '#38BDF8',
  },
  arrows: {
    key: 'arrows',
    codeName: 'arrow',
    label: 'Hunter Bow',
    kind: 'ranged',
    category: 'bow',
    damage: 28,
    range: 7,
    cost: 0,
    unlockWave: 0,
    description: 'Starter bow for mid-range shots.',
    accentColor: '#A3E635',
    projectileStyle: 'arrow',
  },
  fire_arrows: {
    key: 'fire_arrows',
    codeName: 'fire_arrow',
    label: 'Fire Arrow',
    kind: 'ranged',
    category: 'bow',
    damage: 46,
    range: 8,
    cost: 0,
    unlockWave: 1,
    description: 'Ignited arrows with stronger punch.',
    accentColor: '#FB923C',
    projectileStyle: 'fire_arrow',
  },
  plasma_arrows: {
    key: 'plasma_arrows',
    codeName: 'plasma_arrow',
    label: 'Plasma Bow',
    kind: 'ranged',
    category: 'bow',
    damage: 58,
    range: 9,
    cost: 0,
    unlockWave: 2,
    description: 'Charged energy arrows for long arcs.',
    accentColor: '#22D3EE',
    projectileStyle: 'plasma_bolt',
  },
  pistol: {
    key: 'pistol',
    codeName: 'pistol',
    label: '9mm Pistol',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'pistol',
    damage: 26,
    range: 9.5,
    cost: 0,
    unlockWave: 1,
    description: 'Reliable sidearm with flat recoil.',
    accentColor: '#FACC15',
    projectileStyle: 'bullet',
  },
  glock: {
    key: 'glock',
    codeName: 'glock',
    label: 'Glock-17',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'pistol',
    damage: 24,
    range: 9,
    cost: 0,
    unlockWave: 0,
    description: 'Light 9mm polymer pistol. Starter in Levels.',
    accentColor: '#EAB308',
    projectileStyle: 'bullet',
  },
  usp: {
    key: 'usp',
    codeName: 'usp',
    label: 'USP-S',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'pistol',
    damage: 30,
    range: 10.5,
    cost: 110,
    unlockWave: 1,
    description: 'Suppressed tactical pistol for crisp shots.',
    accentColor: '#94A3B8',
    projectileStyle: 'bullet',
  },
  revolver: {
    key: 'revolver',
    codeName: 'revolver',
    label: '.357 Magnum',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'pistol',
    damage: 54,
    range: 10,
    cost: 220,
    unlockWave: 2,
    description: 'Heavy wheelgun with high stopping power.',
    accentColor: '#CBD5E1',
    projectileStyle: 'bullet',
  },
  deagle: {
    key: 'deagle',
    codeName: 'deagle',
    label: 'Desert Eagle',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'pistol',
    damage: 64,
    range: 10.5,
    cost: 320,
    unlockWave: 3,
    description: '.50 AE hand cannon built for armor.',
    accentColor: '#F59E0B',
    projectileStyle: 'bullet',
  },
  uzi: {
    key: 'uzi',
    codeName: 'uzi',
    label: 'Mini-Uzi',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'smg',
    damage: 25,
    range: 8,
    cost: 145,
    unlockWave: 1,
    description: 'Rapid close-range SMG burst.',
    accentColor: '#A3E635',
    projectileStyle: 'bullet',
  },
  mp5: {
    key: 'mp5',
    codeName: 'mp5',
    label: 'MP5',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'smg',
    damage: 31,
    range: 9.5,
    cost: 210,
    unlockWave: 2,
    description: 'Controlled 9mm submachine gun.',
    accentColor: '#38BDF8',
    projectileStyle: 'bullet',
  },
  p90: {
    key: 'p90',
    codeName: 'p90',
    label: 'P90',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'smg',
    damage: 36,
    range: 10,
    cost: 290,
    unlockWave: 3,
    description: 'High-velocity armor-piercing PDW.',
    accentColor: '#22D3EE',
    projectileStyle: 'bullet',
  },
  vector: {
    key: 'vector',
    codeName: 'vector',
    label: 'Kriss Vector',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'smg',
    damage: 42,
    range: 9.5,
    cost: 380,
    unlockWave: 4,
    description: 'Ultra-fast .45 ACP burst SMG.',
    accentColor: '#818CF8',
    projectileStyle: 'bullet',
  },
  shotgun: {
    key: 'shotgun',
    codeName: 'shotgun',
    label: 'Remington 870',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'shotgun',
    damage: 78,
    range: 5.5,
    cost: 260,
    unlockWave: 2,
    description: 'Devastating buckshot up close. Drops off at range.',
    accentColor: '#FB923C',
    projectileStyle: 'bullet',
    ballistics: 'shotgun',
  },
  spas12: {
    key: 'spas12',
    codeName: 'spas12',
    label: 'SPAS-12',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'shotgun',
    damage: 96,
    range: 6,
    cost: 460,
    unlockWave: 4,
    description: 'Heavy combat shotgun built for breaches.',
    accentColor: '#F97316',
    projectileStyle: 'bullet',
    ballistics: 'shotgun',
  },
  famas: {
    key: 'famas',
    codeName: 'famas',
    label: 'FAMAS',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'rifle',
    damage: 41,
    range: 11.5,
    cost: 340,
    unlockWave: 3,
    description: 'Crisp three-round burst bullpup rifle.',
    accentColor: '#94A3B8',
    projectileStyle: 'bullet',
  },
  m4a1: {
    key: 'm4a1',
    codeName: 'm4a1',
    label: 'M4A1',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'rifle',
    damage: 47,
    range: 12.5,
    cost: 440,
    unlockWave: 4,
    description: 'Accurate tactical carbine at mid-to-long range.',
    accentColor: '#60A5FA',
    projectileStyle: 'bullet',
  },
  ak47: {
    key: 'ak47',
    codeName: 'ak47',
    label: 'AK-47',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'rifle',
    damage: 56,
    range: 12,
    cost: 520,
    unlockWave: 4,
    description: 'Hard-hitting 7.62mm rifle. Built to shred armor.',
    accentColor: '#D97706',
    projectileStyle: 'bullet',
  },
  rifle: {
    key: 'rifle',
    codeName: 'rifle',
    label: 'Tactical Rifle',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'rifle',
    damage: 52,
    range: 12,
    cost: 480,
    unlockWave: 3,
    description: 'Long-range precision firearm.',
    accentColor: '#FDE047',
    projectileStyle: 'bullet',
  },
  scar: {
    key: 'scar',
    codeName: 'scar',
    label: 'SCAR-H',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'rifle',
    damage: 66,
    range: 13,
    cost: 680,
    unlockWave: 5,
    description: 'Heavy 7.62 NATO battle rifle with lethal range.',
    accentColor: '#FBBF24',
    projectileStyle: 'bullet',
  },
  svd: {
    key: 'svd',
    codeName: 'svd',
    label: 'Dragunov SVD',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'sniper',
    damage: 90,
    range: 14.5,
    cost: 760,
    unlockWave: 6,
    description: 'Designated marksman rifle. Bonus crit at 7+ tiles.',
    accentColor: '#34D399',
    projectileStyle: 'bullet',
    ballistics: 'sniper',
  },
  awm: {
    key: 'awm',
    codeName: 'awm',
    label: 'AWM Sniper',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'sniper',
    damage: 122,
    range: 15.5,
    cost: 980,
    unlockWave: 7,
    description: 'Bolt-action .338 sniper. Massive long-range crit.',
    accentColor: '#10B981',
    projectileStyle: 'bullet',
    ballistics: 'sniper',
  },
  barrett: {
    key: 'barrett',
    codeName: 'barrett',
    label: 'Barrett .50',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'sniper',
    damage: 152,
    range: 16.5,
    cost: 1400,
    unlockWave: 9,
    description: 'Anti-materiel .50 BMG rifle. One-shots most foes.',
    accentColor: '#F43F5E',
    projectileStyle: 'laser_beam',
    ballistics: 'sniper',
  },
  minigun: {
    key: 'minigun',
    codeName: 'minigun',
    label: 'M134 Minigun',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'heavy',
    damage: 74,
    range: 11.5,
    cost: 1150,
    unlockWave: 8,
    description: 'Rotary heavy cannon built to melt waves.',
    accentColor: '#FB7185',
    projectileStyle: 'bullet',
  },
  laser_gun: {
    key: 'laser_gun',
    codeName: 'laser',
    label: 'Laser Carbine',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'heavy',
    damage: 78,
    range: 13.5,
    cost: 880,
    unlockWave: 5,
    description: 'Focused high-speed beam rifle.',
    accentColor: '#F43F5E',
    projectileStyle: 'laser_beam',
  },
  plasma_rifle: {
    key: 'plasma_rifle',
    codeName: 'plasma',
    label: 'Plasma Cannon',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'heavy',
    damage: 108,
    range: 14.5,
    cost: 1280,
    unlockWave: 7,
    description: 'Full-arena superheated energy cannon.',
    accentColor: '#38BDF8',
    projectileStyle: 'plasma_round',
  },
  railgun: {
    key: 'railgun',
    codeName: 'railgun',
    label: 'Gauss Railgun',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'heavy',
    damage: 142,
    range: 16.5,
    cost: 1620,
    unlockWave: 9,
    description: 'Hyper-velocity electromagnetic rail launcher.',
    accentColor: '#22D3EE',
    projectileStyle: 'laser_beam',
    ballistics: 'sniper',
  },
  rpg: {
    key: 'rpg',
    codeName: 'rpg',
    label: 'RPG-7',
    kind: 'ranged',
    category: 'gun',
    subcategory: 'heavy',
    damage: 175,
    range: 13,
    cost: 1950,
    unlockWave: 10,
    description: 'Anti-armor rocket launcher with splash shock.',
    accentColor: '#EF4444',
    projectileStyle: 'plasma_round',
    ballistics: 'explosive',
  },
  // Hidden secret weapon — unlocked through the lantern Easter egg
  lantern_blade: {
    key: 'lantern_blade',
    codeName: 'lantern_blade',
    label: "Maya's Lantern Blade",
    kind: 'melee',
    category: 'melee',
    subcategory: 'blade',
    damage: 96,
    range: 2.3,
    cost: 0,
    unlockWave: 99,
    description: 'A warm golden blade forged from a promise.',
    accentColor: '#FDE047',
  },
};

export const WEAPON_LIST: WeaponSpec[] = Object.values(WEAPON_CATALOG);

const WEAPON_ALIASES: Record<string, string> = {
  arrow: 'arrows',
  arrows: 'arrows',
  bow: 'arrows',
  fire_arrow: 'fire_arrows',
  fire_arrows: 'fire_arrows',
  plasma_arrow: 'plasma_arrows',
  plasma_arrows: 'plasma_arrows',
  laser: 'laser_gun',
  plasma: 'plasma_rifle',
  lantern: 'lantern_blade',
  maya_blade: 'lantern_blade',
  glock17: 'glock',
  glock_17: 'glock',
  usps: 'usp',
  usp_s: 'usp',
  magnum: 'revolver',
  '357': 'revolver',
  desert_eagle: 'deagle',
  deag: 'deagle',
  mini_uzi: 'uzi',
  kriss: 'vector',
  kriss_vector: 'vector',
  remington: 'shotgun',
  remington_870: 'shotgun',
  pump: 'shotgun',
  spas: 'spas12',
  spas_12: 'spas12',
  m4: 'm4a1',
  ak: 'ak47',
  ak_47: 'ak47',
  scar_h: 'scar',
  scarh: 'scar',
  dragunov: 'svd',
  awp: 'awm',
  sniper: 'awm',
  '50cal': 'barrett',
  barret: 'barrett',
  m134: 'minigun',
  gauss: 'railgun',
  rocket: 'rpg',
  rpg7: 'rpg',
  rpg_7: 'rpg',
  sowrd: 'sword',
  sowrds: 'sword',
  araow: 'arrows',
  araows: 'arrows',
};

export function isKnownWeaponString(rawValue: string): boolean {
  const normalized = rawValue.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!normalized) return false;
  if (WEAPON_CATALOG[normalized] || WEAPON_ALIASES[normalized]) return true;
  return /sword|blade|axe|dagger|spear|katana|arrow|bow|dart|plasma|laser|rifle|sniper|awm|awp|barrett|ak|m4|scar|famas|svd|pistol|gun|glock|usp|revolver|magnum|deagle|smg|uzi|mp5|p90|vector|shotgun|spas|minigun|railgun|rpg|rocket|bullet|fist|punch/.test(
    normalized
  );
}

export function resolveWeaponSpec(rawValue: string): WeaponSpec {
  const normalized = rawValue.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (WEAPON_CATALOG[normalized]) {
    return WEAPON_CATALOG[normalized];
  }
  const aliasKey = WEAPON_ALIASES[normalized];
  if (aliasKey && WEAPON_CATALOG[aliasKey]) {
    return WEAPON_CATALOG[aliasKey];
  }
  if (normalized.includes('plasma') && (normalized.includes('arrow') || normalized.includes('bow') || normalized.includes('bolt'))) {
    return { ...WEAPON_CATALOG.plasma_arrows, label: rawValue };
  }
  if (normalized.includes('rpg') || normalized.includes('rocket')) return WEAPON_CATALOG.rpg;
  if (normalized.includes('rail')) return WEAPON_CATALOG.railgun;
  if (normalized.includes('mini')) return WEAPON_CATALOG.minigun;
  if (normalized.includes('barrett') || normalized.includes('50')) return WEAPON_CATALOG.barrett;
  if (normalized.includes('awm') || normalized.includes('awp') || normalized.includes('sniper')) return WEAPON_CATALOG.awm;
  if (normalized.includes('svd') || normalized.includes('dragunov')) return WEAPON_CATALOG.svd;
  if (normalized.includes('scar')) return WEAPON_CATALOG.scar;
  if (normalized.includes('ak')) return WEAPON_CATALOG.ak47;
  if (normalized.includes('m4')) return WEAPON_CATALOG.m4a1;
  if (normalized.includes('famas')) return WEAPON_CATALOG.famas;
  if (normalized.includes('spas')) return WEAPON_CATALOG.spas12;
  if (normalized.includes('shotgun') || normalized.includes('pump')) return WEAPON_CATALOG.shotgun;
  if (normalized.includes('vector')) return WEAPON_CATALOG.vector;
  if (normalized.includes('p90')) return WEAPON_CATALOG.p90;
  if (normalized.includes('mp5')) return WEAPON_CATALOG.mp5;
  if (normalized.includes('uzi')) return WEAPON_CATALOG.uzi;
  if (normalized.includes('deagle') || normalized.includes('desert')) return WEAPON_CATALOG.deagle;
  if (normalized.includes('revolver') || normalized.includes('magnum')) return WEAPON_CATALOG.revolver;
  if (normalized.includes('usp')) return WEAPON_CATALOG.usp;
  if (normalized.includes('glock')) return WEAPON_CATALOG.glock;
  if (normalized.includes('plasma')) return WEAPON_CATALOG.plasma_rifle;
  if (normalized.includes('laser')) return WEAPON_CATALOG.laser_gun;
  if (normalized.includes('rifle')) return WEAPON_CATALOG.rifle;
  if (normalized.includes('pistol') || normalized.includes('gun') || normalized.includes('bullet')) {
    return WEAPON_CATALOG.pistol;
  }
  if (normalized.includes('fire') && (normalized.includes('arrow') || normalized.includes('bow'))) {
    return { ...WEAPON_CATALOG.fire_arrows, label: rawValue };
  }
  if (normalized.includes('arrow') || normalized.includes('bow') || normalized.includes('dart')) {
    return { ...WEAPON_CATALOG.arrows, label: rawValue };
  }
  if (normalized.includes('fist') || normalized.includes('punch')) {
    return { ...WEAPON_CATALOG.fists, label: rawValue };
  }
  if (normalized.includes('cyber') || normalized.includes('katana') || normalized.includes('neon')) {
    return { ...WEAPON_CATALOG.cyber_blade, label: rawValue };
  }
  if (normalized.includes('fire') || normalized.includes('flame') || normalized.includes('ember')) {
    return { ...WEAPON_CATALOG.fire_sword, label: rawValue };
  }
  if (normalized.includes('iron') || normalized.includes('heavy') || normalized.includes('great')) {
    return { ...WEAPON_CATALOG.iron_sword, label: rawValue };
  }
  if (
    normalized.includes('sword') ||
    normalized.includes('blade') ||
    normalized.includes('axe') ||
    normalized.includes('dagger') ||
    normalized.includes('spear')
  ) {
    return { ...WEAPON_CATALOG.sword, label: rawValue };
  }
  return {
    key: 'sword',
    codeName: 'sword',
    label: rawValue,
    kind: 'melee',
    category: 'melee',
    subcategory: 'blade',
    damage: 28,
    range: 1.6,
    cost: 0,
    unlockWave: 0,
    description: 'Custom melee weapon.',
    accentColor: '#F59E0B',
  };
}

export function isWeaponLikeString(val: string): boolean {
  return isKnownWeaponString(val);
}

export function getBiomeForWave(waveNumber: number): { biome: BiomeId; biomeName: string } {
  if (waveNumber === 0) {
    return { biome: 'training', biomeName: 'Training Courtyard' };
  }
  const mod = ((waveNumber - 1) % 3) + 1;
  if (mod === 1) {
    return { biome: 'village', biomeName: 'Meadow Village' };
  }
  if (mod === 2) {
    return { biome: 'dungeon', biomeName: 'Shadow Ruins' };
  }
  return { biome: 'cyber', biomeName: 'Cyber Grid Lab' };
}

export const FINAL_WAVE = 10;

export function getWaveStoryCaption(waveNumber: number): string {
  if (waveNumber === 0) return 'Practice your code quietly before the storm breaks.';
  if (waveNumber === 1) return 'Her paper lantern lies torn by the gate. The trail starts here.';
  if (waveNumber === 2) return 'Footprints fade into the stone ruins. Keep moving forward.';
  if (waveNumber === 3) return 'Turrets wake along the inner wall. Use cover smartly.';
  if (waveNumber === 4) return 'The ash grows thicker. Stronger squads block the courtyard.';
  if (waveNumber === 5) return 'Halfway through the fortress. Do not let your HP drop.';
  if (waveNumber === 6) return 'Iron Revenants hold the bridge ahead. Watch your sightlines.';
  if (waveNumber === 7) return 'Cyber relays hum in the rain. You are closing in on the keep.';
  if (waveNumber === 8) return 'Heavy wardens guard the inner sanctum. Bring your strongest gear.';
  if (waveNumber === 9) return 'One gate left. Break their final vanguard.';
  if (waveNumber === 10) return 'Final wave. Clear the chamber and reach Maya.';
  return `Wave ${waveNumber} — Hold the line and push deeper.`;
}

function randInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pickOne<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function getReachableCells(tiles: TileKind[][], startX: number, startY: number): Set<string> {
  const visited = new Set<string>();
  const startKey = `${startX},${startY}`;
  if (
    startX < 0 ||
    startY < 0 ||
    startY >= tiles.length ||
    startX >= (tiles[0]?.length ?? 0) ||
    tiles[startY][startX] === 'wall' ||
    tiles[startY][startX] === 'water'
  ) {
    return visited;
  }
  const queue: Array<[number, number]> = [[startX, startY]];
  visited.add(startKey);
  const dirs: Array<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (queue.length > 0) {
    const [cx, cy] = queue.shift()!;
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx <= 0 || ny <= 0 || nx >= GRID_WIDTH - 1 || ny >= GRID_HEIGHT - 1) continue;
      const key = `${nx},${ny}`;
      if (visited.has(key)) continue;
      const t = tiles[ny][nx];
      if (t === 'wall' || t === 'water' || t === 'hazard') continue;
      visited.add(key);
      queue.push([nx, ny]);
    }
  }
  return visited;
}

function createEmptyGrid(): TileKind[][] {
  return Array.from({ length: GRID_HEIGHT }, () =>
    Array.from({ length: GRID_WIDTH }, () => 'floor' as TileKind)
  );
}

function isInSpawnZone(x: number, y: number): boolean {
  return x >= 1 && x <= 4 && y >= 4 && y <= 8;
}

function buildWaveMap(waveNumber: number): WaveMap {
  const { biome, biomeName } = getBiomeForWave(waveNumber);

  if (biome === 'training') {
    const tiles = createEmptyGrid();
    for (let y = 0; y < GRID_HEIGHT; y++) {
      for (let x = 0; x < GRID_WIDTH; x++) {
        if (x === 0 || y === 0 || x === GRID_WIDTH - 1 || y === GRID_HEIGHT - 1) {
          tiles[y][x] = 'wall';
        }
      }
    }
    for (let x = 2; x < GRID_WIDTH - 2; x++) {
      tiles[6][x] = 'path';
    }
    for (let y = 3; y < 9; y++) {
      tiles[y][5] = 'path';
      tiles[y][10] = 'path';
    }
    // Practice fences (don't block shots along lane 6)
    tiles[2][7] = 'wall';
    tiles[2][8] = 'wall';
    tiles[9][7] = 'wall';
    tiles[9][8] = 'wall';
    // Highlighted step marker for Lesson 1
    tiles[6][5] = 'goal';
    tiles[5][2] = 'path';
    tiles[6][2] = 'path';
    tiles[5][3] = 'path';
    tiles[6][3] = 'path';
    return {
      width: GRID_WIDTH,
      height: GRID_HEIGHT,
      biome,
      biomeName,
      waveNumber,
      tiles,
    };
  }

  let finalTiles = createEmptyGrid();

  for (let attempt = 0; attempt < 8; attempt++) {
    const tiles = createEmptyGrid();

    for (let y = 0; y < GRID_HEIGHT; y++) {
      for (let x = 0; x < GRID_WIDTH; x++) {
        if (x === 0 || y === 0 || x === GRID_WIDTH - 1 || y === GRID_HEIGHT - 1) {
          tiles[y][x] = 'wall';
        }
      }
    }

    // Randomized biome road lanes so every wave feels fresh
    const mainRowA = randInt(4, 6);
    const mainRowB = Math.random() < 0.65 ? mainRowA + (mainRowA <= 5 ? 1 : -1) : mainRowA;
    for (let x = 1; x < GRID_WIDTH - 1; x++) {
      tiles[mainRowA][x] = 'path';
      tiles[mainRowB][x] = 'path';
    }

    const crossColA = randInt(5, 7);
    const crossColB = randInt(9, 12);
    for (let y = 1; y < GRID_HEIGHT - 1; y++) {
      tiles[y][crossColA] = 'path';
      if (waveNumber >= 2 || Math.random() < 0.7) {
        tiles[y][crossColB] = 'path';
      }
    }

    // Random bulletproof cover wall clusters (Wave 1 easier, later waves richer cover)
    const clusterCount =
      waveNumber === 1 ? randInt(4, 5) : waveNumber === 2 ? randInt(5, 8) : randInt(6, 10);

    const shapes: Array<Array<[number, number]>> =
      waveNumber === 1
        ? [
            [[0, 0]],
            [[0, 0], [1, 0]],
            [[0, 0], [0, 1]],
          ]
        : [
            [[0, 0]],
            [[0, 0], [1, 0]],
            [[0, 0], [0, 1]],
            [[0, 0], [1, 0], [0, 1]],
            [[0, 0], [1, 0], [2, 0]],
            [[0, 0], [0, 1], [0, 2]],
          ];

    for (let c = 0; c < clusterCount; c++) {
      const shape = pickOne(shapes);
      for (let tries = 0; tries < 14; tries++) {
        const bx = randInt(5, GRID_WIDTH - 3);
        const by = randInt(2, GRID_HEIGHT - 3);
        const fits = shape.every(([dx, dy]) => {
          const tx = bx + dx;
          const ty = by + dy;
          if (tx < 5 || tx >= GRID_WIDTH - 1 || ty < 2 || ty >= GRID_HEIGHT - 1) return false;
          if (isInSpawnZone(tx, ty)) return false;
          if (tiles[ty][tx] === 'wall' || tiles[ty][tx] === 'water' || tiles[ty][tx] === 'hazard') {
            return false;
          }
          // Avoid choking Bassam's direct exit row right next to spawn
          if (tx <= 5 && ty === 6) return false;
          return true;
        });
        if (!fits) continue;
        for (const [dx, dy] of shape) {
          tiles[by + dy][bx + dx] = 'wall';
        }
        break;
      }
    }

    // Occasional scenic water pond in Meadow Village
    if (biome === 'village' && Math.random() < 0.75) {
      const wx = randInt(9, 13);
      const wy = Math.random() < 0.5 ? randInt(2, 3) : randInt(8, 9);
      const pondCells: Array<[number, number]> = [
        [wx, wy],
        [wx + (wx < 13 ? 1 : -1), wy],
      ];
      for (const [px, py] of pondCells) {
        if (px > 4 && px < GRID_WIDTH - 1 && py > 1 && py < GRID_HEIGHT - 1 && tiles[py][px] !== 'wall') {
          tiles[py][px] = 'water';
        }
      }
    }

    // Hazards: Wave 1 ALWAYS has 0 hazards; Wave 2 has 1-2; Wave 3+ has 2-3
    const hazardCount = waveNumber <= 1 ? 0 : waveNumber === 2 ? randInt(1, 2) : randInt(2, 3);
    for (let h = 0; h < hazardCount; h++) {
      for (let tries = 0; tries < 18; tries++) {
        const hx = randInt(5, GRID_WIDTH - 2);
        const hy = randInt(2, GRID_HEIGHT - 3);
        if (isInSpawnZone(hx, hy)) continue;
        if (tiles[hy][hx] !== 'floor' && tiles[hy][hx] !== 'path') continue;
        tiles[hy][hx] = 'hazard';
        break;
      }
    }

    // Guarantee Bassam's spawn sanctuary stays completely open
    for (let y = 4; y <= 8; y++) {
      for (let x = 1; x <= 4; x++) {
        if (tiles[y][x] === 'wall' || tiles[y][x] === 'water' || tiles[y][x] === 'hazard') {
          tiles[y][x] = 'path';
        }
      }
    }
    tiles[5][2] = 'path';
    tiles[6][2] = 'path';
    tiles[5][3] = 'path';
    tiles[6][3] = 'path';

    const reachable = getReachableCells(tiles, 2, 6);
    let rightReachable = 0;
    reachable.forEach((key) => {
      const rx = Number(key.split(',')[0]);
      if (rx >= 7) rightReachable++;
    });

    finalTiles = tiles;
    if (rightReachable >= 24) {
      break;
    }
  }

  // Final safety carve if somehow all attempts were overly cramped
  const checkReach = getReachableCells(finalTiles, 2, 6);
  if (checkReach.size < 40) {
    for (let x = 2; x < GRID_WIDTH - 2; x++) {
      finalTiles[6][x] = 'path';
    }
    for (let y = 2; y < GRID_HEIGHT - 2; y++) {
      finalTiles[y][9] = 'path';
    }
  }

  return {
    width: GRID_WIDTH,
    height: GRID_HEIGHT,
    biome,
    biomeName,
    waveNumber,
    tiles: finalTiles,
  };
}

function makeEnemy(
  index: number,
  archetype: EnemyArchetype,
  x: number,
  y: number,
  waveScale: number,
  difficulty: Difficulty = 'normal'
): EnemyState {
  const stats: Record<
    EnemyArchetype,
    { name: string; hp: number; damage: number; range: number; speed: number }
  > = {
    dummy: { name: 'Straw Dummy', hp: 40, damage: 0, range: 0, speed: 0 },
    slime: { name: 'Bramble Slime', hp: 38, damage: 10, range: 1, speed: 1 },
    goblin: { name: 'Ash Goblin', hp: 56, damage: 14, range: 1, speed: 2 },
    skeleton_archer: { name: 'Hollow Archer', hp: 64, damage: 16, range: 5, speed: 1 },
    shadow_knight: { name: 'Iron Revenant', hp: 96, damage: 22, range: 1, speed: 1 },
    cyber_drone: { name: 'Vesper Drone', hp: 78, damage: 18, range: 4, speed: 2 },
    laser_turret: { name: 'Bastion Turret', hp: 108, damage: 24, range: 6, speed: 0 },
    mech_warden: { name: 'Dread Warden', hp: 175, damage: 30, range: 3, speed: 1 },
  };

  const diffCfg = DIFFICULTY_CONFIGS[difficulty];
  const base = stats[archetype];
  const hpBoost =
    archetype === 'dummy'
      ? base.hp
      : Math.max(15, Math.round(base.hp * (1 + (waveScale - 1) * 0.16) * diffCfg.enemyHpMult));
  const dmgBoost =
    archetype === 'dummy'
      ? 0
      : Math.max(3, Math.round(base.damage * (1 + (waveScale - 1) * 0.1) * diffCfg.enemyDmgMult));

  return {
    id: `e_${waveScale}_${index}`,
    index,
    handle: `enemy[${index}]`,
    archetype,
    name: base.name,
    x,
    y,
    hp: hpBoost,
    maxHp: hpBoost,
    damage: dmgBoost,
    range: base.range,
    speed: base.speed,
    alive: true,
    intent: archetype === 'dummy' ? 'wait' : 'move',
  };
}

function findSafeCell(
  map: WaveMap,
  preferredX: number,
  preferredY: number,
  occupied: Set<string>
): { x: number; y: number } {
  const isFree = (cx: number, cy: number) =>
    cx >= 1 &&
    cx < map.width - 1 &&
    cy >= 1 &&
    cy < map.height - 1 &&
    map.tiles[cy][cx] !== 'wall' &&
    map.tiles[cy][cx] !== 'water' &&
    map.tiles[cy][cx] !== 'hazard' &&
    !occupied.has(`${cx},${cy}`);

  if (isFree(preferredX, preferredY)) return { x: preferredX, y: preferredY };

  for (let r = 1; r <= 6; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (isFree(preferredX + dx, preferredY + dy)) {
          return { x: preferredX + dx, y: preferredY + dy };
        }
      }
    }
  }
  return { x: 10, y: 5 };
}

export function createTrainingSnapshot(lessonStep = 1): WorldSnapshot {
  const map = buildWaveMap(0);
  const hero: HeroState = {
    x: 2,
    y: 6,
    facing: 'right',
    hp: 100,
    maxHp: 100,
    equippedWeapon: 'sword',
    equippedLabel: 'sword',
    potions: 2,
    coins: 100,
    kills: 0,
    score: 0,
  };

  const enemies: EnemyState[] = [];
  const pickups: PickupItem[] = [];

  if (lessonStep === 1) {
    // Lesson 1: Movement & reading coordinates (reach golden goal tile at 5,6)
    enemies.push(makeEnemy(0, 'dummy', 11, 6, 1));
  } else if (lessonStep === 2) {
    // Lesson 2: Sword melee against adjacent dummy at (6,6)
    hero.x = 5;
    hero.y = 6;
    const dummy = makeEnemy(0, 'dummy', 6, 6, 1);
    dummy.hp = 28;
    dummy.maxHp = 28;
    enemies.push(dummy);
  } else if (lessonStep === 3) {
    // Lesson 3: Ranged bow shooting (no equip needed!)
    hero.x = 4;
    hero.y = 6;
    const dummy = makeEnemy(0, 'dummy', 10, 6, 1);
    dummy.hp = 28;
    dummy.maxHp = 28;
    enemies.push(dummy);
  } else if (lessonStep === 4) {
    // Lesson 4: Walk onto glowing chest to claim "pistol", then shoot dummy
    hero.x = 3;
    hero.y = 6;
    pickups.push({
      id: 'train_chest_1',
      x: 5,
      y: 6,
      kind: 'weapon',
      label: '9mm Pistol',
      weaponValue: 'pistol',
      collected: false,
    });
    const dummy = makeEnemy(0, 'dummy', 11, 6, 1);
    dummy.hp = 26;
    dummy.maxHp = 26;
    enemies.push(dummy);
  } else if (lessonStep === 5) {
    // Lesson 5: Distance check — one close dummy (dist = 1) and one far dummy (dist = 5)
    hero.x = 6;
    hero.y = 6;
    const closeDummy = makeEnemy(0, 'dummy', 7, 6, 1);
    closeDummy.hp = 36;
    closeDummy.maxHp = 36;
    const farDummy = makeEnemy(1, 'dummy', 11, 6, 1);
    farDummy.hp = 36;
    farDummy.maxHp = 36;
    enemies.push(closeDummy);
    enemies.push(farDummy);
  } else if (lessonStep === 6) {
    // Lesson 6: For-loop volley against 3 training dummies
    hero.x = 3;
    hero.y = 6;
    enemies.push(makeEnemy(0, 'dummy', 9, 4, 1));
    enemies.push(makeEnemy(1, 'dummy', 11, 6, 1));
    enemies.push(makeEnemy(2, 'dummy', 9, 8, 1));
  } else {
    // Lesson 7: Survive low HP + custom smartFight() function against 2 dummies
    hero.x = 6;
    hero.y = 6;
    hero.hp = 55;
    hero.potions = 2;
    enemies.push(makeEnemy(0, 'dummy', 7, 6, 1));
    enemies.push(makeEnemy(1, 'dummy', 11, 6, 1));
  }

  return {
    waveNumber: 0,
    isTraining: true,
    map,
    hero,
    enemies,
    pickups,
    variables: {},
  };
}

function findReachableFreeCell(
  map: WaveMap,
  reachable: Set<string>,
  occupied: Set<string>,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number
): { x: number; y: number } {
  const candidates: Array<{ x: number; y: number }> = [];
  reachable.forEach((key) => {
    if (occupied.has(key)) return;
    const [xs, ys] = key.split(',');
    const x = Number(xs);
    const y = Number(ys);
    if (x < minX || x > maxX || y < minY || y > maxY) return;
    const tile = map.tiles[y]?.[x];
    if (tile === 'wall' || tile === 'water' || tile === 'hazard') return;
    candidates.push({ x, y });
  });

  if (candidates.length > 0) {
    return pickOne(candidates);
  }

  // Fallback to any reachable free cell outside spawn sanctuary
  const anyReachable: Array<{ x: number; y: number }> = [];
  reachable.forEach((key) => {
    if (occupied.has(key)) return;
    const [xs, ys] = key.split(',');
    const x = Number(xs);
    const y = Number(ys);
    if (isInSpawnZone(x, y)) return;
    const tile = map.tiles[y]?.[x];
    if (tile === 'wall' || tile === 'water' || tile === 'hazard') return;
    anyReachable.push({ x, y });
  });

  if (anyReachable.length > 0) {
    return pickOne(anyReachable);
  }

  return findSafeCell(map, 10, 5, occupied);
}

export function createWaveSnapshot(
  waveNumber: number,
  carryHero?: HeroState,
  carryVars?: WorldSnapshot['variables'],
  opts?: { mode?: GameMode; difficulty?: Difficulty }
): WorldSnapshot {
  const mode: GameMode = opts?.mode ?? 'story';
  const difficulty: Difficulty = opts?.difficulty ?? 'normal';
  const diffCfg = DIFFICULTY_CONFIGS[difficulty];
  const map = buildWaveMap(waveNumber);

  const hero: HeroState = carryHero
    ? {
        ...carryHero,
        x: 2,
        y: 6,
        facing: 'right',
        hp: mode === 'levels' ? diffCfg.heroStartHp : Math.min(diffCfg.heroStartHp, carryHero.hp),
        maxHp: diffCfg.heroStartHp,
      }
    : {
        x: 2,
        y: 6,
        facing: 'right',
        hp: diffCfg.heroStartHp,
        maxHp: diffCfg.heroStartHp,
        equippedWeapon: mode === 'levels' ? 'glock' : 'sword',
        equippedLabel: mode === 'levels' ? 'glock' : 'sword',
        potions: difficulty === 'easy' ? 2 : 1,
        coins: 100,
        kills: 0,
        score: 0,
      };

  const reachable = getReachableCells(map.tiles, hero.x, hero.y);
  const occupied = new Set<string>([`${hero.x},${hero.y}`]);
  const enemies: EnemyState[] = [];

  // Smooth scaling for both 10-wave Story and 100-level Mode
  const waveScale =
    mode === 'levels'
      ? Math.max(1, 1 + Math.floor((waveNumber - 1) / 3))
      : Math.max(1, Math.ceil(waveNumber / 2));

  const biomeKey = (map.biome === 'training' ? 'village' : map.biome) as Exclude<BiomeId, 'training'>;

  const roster: EnemyArchetype[] = [];
  if (waveNumber <= 1) {
    const count = randInt(2, 3);
    roster.push('slime');
    for (let i = 1; i < count; i++) {
      roster.push(pickOne<EnemyArchetype>(['slime', 'goblin']));
    }
  } else if (waveNumber === 2) {
    const count = randInt(3, 4);
    const pool: EnemyArchetype[] = ['skeleton_archer', 'shadow_knight', 'goblin', 'slime'];
    roster.push(pickOne<EnemyArchetype>(['skeleton_archer', 'shadow_knight']));
    for (let i = 1; i < count; i++) {
      roster.push(pickOne(pool));
    }
  } else {
    const count =
      mode === 'levels'
        ? Math.min(8, 3 + Math.floor(waveNumber / 8) + (waveNumber % 10 === 0 ? 1 : 0))
        : Math.min(8, 4 + Math.floor((waveNumber - 3) / 1.5));
    const pool: EnemyArchetype[] =
      biomeKey === 'cyber'
        ? ['cyber_drone', 'laser_turret', 'mech_warden', 'shadow_knight']
        : biomeKey === 'dungeon'
        ? ['skeleton_archer', 'shadow_knight', 'cyber_drone', 'goblin']
        : ['goblin', 'skeleton_archer', 'shadow_knight', 'cyber_drone'];

    const isBossStage = (mode === 'levels' && waveNumber % 10 === 0) || (mode === 'story' && waveNumber === FINAL_WAVE);
    if (isBossStage) roster.push('mech_warden');

    let wardenCount = isBossStage ? 1 : 0;
    const maxWardens = waveNumber >= 40 || waveNumber >= 8 ? 3 : 2;
    for (let i = roster.length; i < count; i++) {
      let pick = pickOne(pool);
      if (pick === 'mech_warden') {
        if (wardenCount >= maxWardens) pick = 'shadow_knight';
        else wardenCount++;
      }
      roster.push(pick);
    }
  }

  const enemyMinX = waveNumber <= 1 ? 8 : 7;
  shuffleArray(roster).forEach((arch, idx) => {
    const pos = findReachableFreeCell(map, reachable, occupied, enemyMinX, GRID_WIDTH - 2, 1, GRID_HEIGHT - 2);
    occupied.add(`${pos.x},${pos.y}`);
    enemies.push(makeEnemy(idx, arch, pos.x, pos.y, waveScale, difficulty));
  });

  const pickups: PickupItem[] = [];
  const p1 = findReachableFreeCell(map, reachable, occupied, 4, 9, 1, GRID_HEIGHT - 2);
  occupied.add(`${p1.x},${p1.y}`);
  pickups.push({
    id: `pk_${waveNumber}_1`,
    x: p1.x,
    y: p1.y,
    kind: 'heal',
    label: 'Extra Heal (+1)',
    healAmount: 35,
    collected: false,
  });

  // Only Story Mode spawns weapon chests — Levels Mode uses the exclusive Gun Shop & Upgrades!
  if (mode === 'story') {
    const tierPool =
      waveNumber <= 2
        ? ['pistol', 'usp', 'uzi', 'fire_arrow', 'iron_sword']
        : waveNumber <= 4
        ? ['deagle', 'mp5', 'shotgun', 'rifle', 'fire_sword', 'plasma_arrow']
        : waveNumber <= 7
        ? ['ak47', 'm4a1', 'spas12', 'scar', 'cyber_blade', 'laser']
        : ['awm', 'barrett', 'minigun', 'plasma', 'railgun', 'cyber_blade'];
    const [chestDropA, chestDropB] = shuffleArray(tierPool);

    const p2 = findReachableFreeCell(map, reachable, occupied, 4, 10, 1, GRID_HEIGHT - 2);
    occupied.add(`${p2.x},${p2.y}`);
    const specA = resolveWeaponSpec(chestDropA);
    pickups.push({
      id: `pk_${waveNumber}_2`,
      x: p2.x,
      y: p2.y,
      kind: 'weapon',
      label: specA.label,
      weaponValue: specA.codeName,
      collected: false,
    });

    const p3 = findReachableFreeCell(map, reachable, occupied, 4, 10, 1, GRID_HEIGHT - 2);
    occupied.add(`${p3.x},${p3.y}`);
    const specB = resolveWeaponSpec(chestDropB);
    pickups.push({
      id: `pk_${waveNumber}_3`,
      x: p3.x,
      y: p3.y,
      kind: 'weapon',
      label: specB.label,
      weaponValue: specB.codeName,
      collected: false,
    });
  } else {
    // Extra heal pickup on harder levels for fair sustained fights
    if (waveNumber % 2 === 0 || difficulty === 'hard') {
      const p2 = findReachableFreeCell(map, reachable, occupied, 4, 10, 1, GRID_HEIGHT - 2);
      occupied.add(`${p2.x},${p2.y}`);
      pickups.push({
        id: `pk_${waveNumber}_h2`,
        x: p2.x,
        y: p2.y,
        kind: 'heal',
        label: 'Medkit (+1)',
        healAmount: 35,
        collected: false,
      });
    }
  }

  enemies.forEach((e) => {
    const dist = Math.abs(e.x - hero.x) + Math.abs(e.y - hero.y);
    e.intent = dist <= e.range ? 'attack' : e.speed > 0 ? 'move' : 'wait';
    e.intentTarget = { x: hero.x, y: hero.y };
  });

  const baseVars = carryVars ? { ...carryVars } : {};

  return {
    waveNumber,
    isTraining: false,
    mode,
    difficulty,
    map,
    hero,
    enemies,
    pickups,
    variables: baseVars,
    unlockedWeapons: mode === 'levels' ? ['fists', 'sword', 'arrows', 'glock'] : ['fists', 'sword', 'arrows'],
    secretLanternUsed: false,
  };
}

export function cloneSnapshot(snap: WorldSnapshot): WorldSnapshot {
  return {
    waveNumber: snap.waveNumber,
    isTraining: snap.isTraining,
    mode: snap.mode,
    difficulty: snap.difficulty,
    map: snap.map,
    hero: { ...snap.hero },
    enemies: snap.enemies.map((e) => ({
      ...e,
      intentTarget: e.intentTarget ? { ...e.intentTarget } : undefined,
    })),
    pickups: snap.pickups.map((p) => ({ ...p })),
    variables: Object.fromEntries(
      Object.entries(snap.variables).map(([k, v]) => [
        k,
        { ...v, value: Array.isArray(v.value) ? [...v.value] : v.value },
      ])
    ),
    unlockedWeapons: snap.unlockedWeapons ? [...snap.unlockedWeapons] : undefined,
    secretLanternUsed: snap.secretLanternUsed,
  };
}
