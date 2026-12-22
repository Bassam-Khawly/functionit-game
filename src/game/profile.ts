import { HeroProfile } from './types';

const PROFILE_STORAGE_KEY = 'codeblade_hero_profile_v1';

export const HERO_NAME = 'Bassam' as const;

export const DEFAULT_HERO_SPRITE = [
  '.....OOOOOO.....',
  '....OBBBBBBO....',
  '...OBBCCCCBBO...',
  '...OBSSSSSSBO...',
  '...OBDDDDDDBO...',
  '...OBDCCCCCBO...',
  '..OOBBAAAAABOO..',
  '.OPBBBBBBBBBBPO.',
  '.OPBBBAABBBABPO.',
  '.OSBBBBBBBBBBSSO',
  '..OOBBBBBBBBOO..',
  '...OBBO..OBBO...',
  '...ODDO..ODDO...',
  '..ODDDO..ODDDO..',
  '..OOOO....OOOO..',
  '................',
];

export const RANGER_SPRITE = [
  '....OOOOOOOO....',
  '...OBBBBBBBBO...',
  '..OBBGGGGGGBBO..',
  '..OBBSSSSSSBBO..',
  '...OBDDDDDDBO...',
  '...OBDCCCCCBO...',
  '..OOBBAAAAABOO..',
  '.OPBBBBBBBBBBPO.',
  '.OPBAAAAAAAAAPO.',
  '..OSBBBBBBBBSSO.',
  '..OOBBBBBBBBOO..',
  '...OBBO..OBBO...',
  '...ODDO..ODDO...',
  '..ODDDO..ODDDO..',
  '..OOOO....OOOO..',
  '................',
];

export const RONIN_SPRITE = [
  '..OOOOOOOOOOOO..',
  '.OAAAAAAAAAAAOO.',
  'OAAABBBBBBBBAAAO',
  '...OOBBBBBBOO...',
  '...OBDDDDDDBO...',
  '...OBDCCCCCBO...',
  '..OOBBSSSSSBOO..',
  '.OPBBBBBBBBBBPO.',
  '.OPBBAAAAAABBPO.',
  '..OSBBBBBBBBSSO.',
  '..OOBBBBBBBBOO..',
  '...OBBO..OBBO...',
  '...ODDO..ODDO...',
  '..ODDDO..ODDDO..',
  '..OOOO....OOOO..',
  '................',
];

export const MAGE_SPRITE = [
  '......OOOO......',
  '.....OPPPPO.....',
  '....OPPPPPPO....',
  '..OOBBBBBBBBOO..',
  '.OBBBBBBBBBBBBO.',
  '...OBDDDDDDBO...',
  '...OBDCCCCCBO...',
  '...OBSSSSSSBO...',
  '..OPPBBBBBBPPO..',
  '.OPPBBAAAABBPPO.',
  '.OPBBBBBBBBBBPO.',
  '.OPPPPPPPPPPPPO.',
  '..OODDO..ODDOO..',
  '...ODDO..ODDO...',
  '...OOOO..OOOO...',
  '................',
];

export interface SkinPreset {
  id: string;
  label: string;
  description: string;
  name: string;
  palette: Record<string, string>;
  spriteMatrix: string[];
}

export function buildProfileCode(
  _name: string,
  palette: Record<string, string>,
  spriteMatrix: string[]
): string {
  const rows = spriteMatrix.map((row) => `  "${row}"`).join(',\n');
  return `const string name = "${HERO_NAME}";

string armor   = "${palette.B ?? '#3B82F6'}"; // B
string visor   = "${palette.C ?? '#38BDF8'}"; // C
string trim    = "${palette.A ?? '#F59E0B'}"; // A
string cape    = "${palette.P ?? '#1D4ED8'}"; // P
string skin    = "${palette.S ?? '#FDE68A'}"; // S
string boots   = "${palette.D ?? '#1E293B'}"; // D
string outline = "${palette.O ?? '#0B1120'}"; // O

string sprite[16] = {
${rows}
};`;
}

export const SKIN_PRESETS: SkinPreset[] = [
  {
    id: 'cobalt_knight',
    label: 'Cobalt Knight',
    description: 'Classic blue steel and amber trim',
    name: HERO_NAME,
    palette: {
      B: '#3B82F6',
      C: '#38BDF8',
      A: '#F59E0B',
      P: '#1D4ED8',
      S: '#FDE68A',
      D: '#1E293B',
    },
    spriteMatrix: DEFAULT_HERO_SPRITE,
  },
  {
    id: 'crimson_paladin',
    label: 'Crimson Paladin',
    description: 'Ruby plate with a gold crest',
    name: HERO_NAME,
    palette: {
      B: '#DC2626',
      C: '#FEF08A',
      A: '#F59E0B',
      P: '#7F1D1D',
      S: '#FDE68A',
      D: '#27272A',
    },
    spriteMatrix: DEFAULT_HERO_SPRITE,
  },
  {
    id: 'cyber_ronin',
    label: 'Cyber Ronin',
    description: 'Wide-hat neon katana warrior',
    name: HERO_NAME,
    palette: {
      B: '#1E293B',
      C: '#22D3EE',
      A: '#F43F5E',
      P: '#0EA5E9',
      S: '#FDE68A',
      D: '#090D16',
    },
    spriteMatrix: RONIN_SPRITE,
  },
  {
    id: 'forest_ranger',
    label: 'Forest Ranger',
    description: 'Emerald hood and bowman cloak',
    name: HERO_NAME,
    palette: {
      G: '#16A34A',
      B: '#16A34A',
      C: '#A3E635',
      A: '#D97706',
      P: '#14532D',
      S: '#FDE68A',
      D: '#451A03',
    },
    spriteMatrix: RANGER_SPRITE,
  },
  {
    id: 'void_mage',
    label: 'Void Mage',
    description: 'Pointed hat and arcane robe',
    name: HERO_NAME,
    palette: {
      B: '#4F46E5',
      C: '#E879F9',
      A: '#FACC15',
      P: '#312E81',
      S: '#FDE68A',
      D: '#1E1B4B',
    },
    spriteMatrix: MAGE_SPRITE,
  },
];

export function getDefaultHeroProfile(): HeroProfile {
  const preset = SKIN_PRESETS[0];
  return {
    name: HERO_NAME,
    palette: { ...preset.palette },
    spriteMatrix: [...preset.spriteMatrix],
    code: buildProfileCode(HERO_NAME, preset.palette, preset.spriteMatrix),
    presetId: preset.id,
  };
}

export function loadHeroProfile(): HeroProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<HeroProfile>;
      if (parsed.palette && Array.isArray(parsed.spriteMatrix)) {
        return {
          name: HERO_NAME,
          palette: parsed.palette,
          spriteMatrix: parsed.spriteMatrix,
          code: buildProfileCode(HERO_NAME, parsed.palette, parsed.spriteMatrix),
          presetId: parsed.presetId,
        };
      }
    }
  } catch {
    // Fallback to default
  }
  return getDefaultHeroProfile();
}

export function saveHeroProfile(profile: HeroProfile): void {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage errors
  }
}

export const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
