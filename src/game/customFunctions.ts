import { CustomFunctionDef, CustomFunctionLibrary } from './types';

const FUNC_STORAGE_KEY = 'codeblade_custom_functions_v2';
const LEGACY_FUNC_KEY = 'codeblade_custom_functions_v1';

// Start empty — players craft every custom function themselves using the built-in engine commands.
export const DEFAULT_CUSTOM_FUNCTIONS: CustomFunctionDef[] = [];

export const FUNCTION_STARTER_TEMPLATES: Array<{
  label: string;
  desc: string;
  signature: string;
  code: string;
}> = [
  {
    label: 'void',
    desc: 'Action function (no return value)',
    signature: 'void myAction()',
    code: `void myAction() {\n  \n}`,
  },
  {
    label: 'int',
    desc: 'Returns a whole number',
    signature: 'int myCount()',
    code: `int myCount() {\n  \n  return 0;\n}`,
  },
  {
    label: 'bool',
    desc: 'Returns true or false',
    signature: 'bool myCheck()',
    code: `bool myCheck() {\n  \n  return false;\n}`,
  },
  {
    label: 'string',
    desc: 'Returns text or a weapon name',
    signature: 'string myText()',
    code: `string myText() {\n  \n  return "";\n}`,
  },
  {
    label: 'target param',
    desc: 'Empty function taking an enemy target',
    signature: 'void myTargetFn(target e)',
    code: `void myTargetFn(target e) {\n  \n}`,
  },
  {
    label: 'gun + target',
    desc: 'Empty function taking weapon & enemy',
    signature: 'void myWeaponFn(gun w, target e)',
    code: `void myWeaponFn(gun w, target e) {\n  \n}`,
  },
];

export type CommandDocCategory =
  | 'Movement'
  | 'Sight & Targeting'
  | 'Combat & Weapons'
  | 'Healing & Hero'
  | 'Math & Utilities';

export interface EngineCommandDoc {
  category: CommandDocCategory;
  code: string;
  insertCode: string;
  returns?: string;
  desc: string;
}

export const ENGINE_COMMAND_DOCS: EngineCommandDoc[] = [
  // Movement (clean, non-duplicated core set)
  {
    category: 'Movement',
    code: 'move(dx, dy);',
    insertCode: 'move(2, 0);',
    desc: 'Move Bassam relative to bottom-left (0,0): +dx right, -dx left, +dy up, -dy down. Also accepts ("right", 2).',
  },
  {
    category: 'Movement',
    code: 'go(x, y);',
    insertCode: 'go(5, 5);',
    desc: 'Smart pathfinder to bottom-left (x, y) — automatically walks around bulletproof walls, water, hazards, and enemies. Also accepts go(enemy[0]).',
  },
  {
    category: 'Movement',
    code: 'moveTo(target);',
    insertCode: 'moveTo(enemy[0]);',
    desc: 'Step 1 tile closer to enemy[i] or bottom-left (x, y) coordinates.',
  },
  {
    category: 'Movement',
    code: 'moveAway(e, steps);',
    insertCode: 'moveAway(enemy[0], 2);',
    desc: 'Retreat away from an enemy; if blocked by a wall, automatically walks an open or opposite path.',
  },
  {
    category: 'Movement',
    code: 'moveOrOpposite(dx, dy);',
    insertCode: 'moveOrOpposite(-2, 0);',
    desc: 'Walk that way if clear; if blocked by a wall, flip and walk the opposite way. Also works with ("left", 2).',
  },
  {
    category: 'Movement',
    code: 'isBlocked(dx, dy)',
    insertCode: 'isBlocked(-1, 0)',
    returns: 'bool',
    desc: 'True if a wall, border, or enemy blocks that move (also works with ("left", 2) or isWallAt(x, y)).',
  },
  {
    category: 'Movement',
    code: 'wait();',
    insertCode: 'wait();',
    desc: 'Hold Bassam in place for 1 turn and let enemies move.',
  },

  // Sight & Targeting
  {
    category: 'Sight & Targeting',
    code: 'nearestEnemy()',
    insertCode: 'nearestEnemy()',
    returns: 'target',
    desc: 'Returns the closest living enemy handle (e.g. "enemy[1]"), or "" if none.',
  },
  {
    category: 'Sight & Targeting',
    code: 'nearestVisibleEnemy()',
    insertCode: 'nearestVisibleEnemy()',
    returns: 'target',
    desc: 'Returns the closest living enemy with a clear sight line (not behind a wall).',
  },
  {
    category: 'Sight & Targeting',
    code: 'hasSightLine(e)',
    insertCode: 'hasSightLine(e)',
    returns: 'bool',
    desc: 'True if no bulletproof wall blocks the shot to e (or pass x, y). Aliases: hasLineOfSight, lineOfSight, canSee.',
  },
  {
    category: 'Sight & Targeting',
    code: 'distance(e)',
    insertCode: 'distance(e)',
    returns: 'float',
    desc: 'Tile distance to enemy e, or distance(x1, y1, x2, y2) between two points. Aliases: distanceTo, scan.',
  },
  {
    category: 'Sight & Targeting',
    code: 'inRange(e) / inRange(e, r)',
    insertCode: 'inRange(e)',
    returns: 'bool',
    desc: 'True if enemy e is inside your active weapon range (or custom range r).',
  },
  {
    category: 'Sight & Targeting',
    code: 'isAlive(e)',
    insertCode: 'isAlive(e)',
    returns: 'bool',
    desc: 'True if enemy e is still alive and standing.',
  },
  {
    category: 'Sight & Targeting',
    code: 'enemy[i].inSight / .distance',
    insertCode: 'enemy[i].inSight',
    returns: 'bool/float',
    desc: 'Check if enemy[i] has a clear sight line (.inSight/.visible) or read distance, .x, .y, .hp, .maxHp, .alive, .name.',
  },
  {
    category: 'Sight & Targeting',
    code: 'enemies.size() / aliveCount()',
    insertCode: 'enemies.size()',
    returns: 'int',
    desc: 'Total enemy slots in the wave vs number of living enemies remaining (also enemyCount()).',
  },

  // Combat & Weapons
  {
    category: 'Combat & Weapons',
    code: 'shoot(weapon, target);',
    insertCode: 'shoot("arrow", e);',
    desc: 'Fire a ranged weapon ("arrow", "fire_arrow", "plasma_arrow", "pistol", "rifle", "laser", "plasma"). Stops at walls!',
  },
  {
    category: 'Combat & Weapons',
    code: 'attack(weapon, target);',
    insertCode: 'attack("sword", e);',
    desc: 'Strike with a melee blade ("sword", "iron_sword", "fire_sword", "cyber_blade", "fists"). Blocked by walls.',
  },
  {
    category: 'Combat & Weapons',
    code: 'hasWeapon("name")',
    insertCode: 'hasWeapon("pistol")',
    returns: 'bool',
    desc: 'True if you have unlocked/claimed that weapon from a chest in this run.',
  },
  {
    category: 'Combat & Weapons',
    code: 'setWeapon(type); / equip(type);',
    insertCode: 'setWeapon(type);',
    desc: 'Switch active weapon string before querying range/damage or calling swingBlade().',
  },
  {
    category: 'Combat & Weapons',
    code: 'getWeaponDamage(type)',
    insertCode: 'getWeaponDamage(type)',
    returns: 'int',
    desc: 'Returns damage dealt per hit for the given weapon string.',
  },
  {
    category: 'Combat & Weapons',
    code: 'getWeaponRange(type)',
    insertCode: 'getWeaponRange(type)',
    returns: 'int',
    desc: 'Returns maximum attack reach in tiles for the given weapon.',
  },
  {
    category: 'Combat & Weapons',
    code: 'getWeaponKind(type)',
    insertCode: 'getWeaponKind(type)',
    returns: 'string',
    desc: 'Returns "melee" or "ranged" for the given weapon name.',
  },
  {
    category: 'Combat & Weapons',
    code: 'swingBlade(e, dmg);',
    insertCode: 'swingBlade(e, dmg);',
    desc: 'Low-level melee slash animation + custom damage (does not end turn automatically).',
  },
  {
    category: 'Combat & Weapons',
    code: 'fireProjectile(type, e, dmg);',
    insertCode: 'fireProjectile(type, e, dmg);',
    desc: 'Low-level ranged projectile respecting bulletproof walls (does not end turn automatically).',
  },
  {
    category: 'Combat & Weapons',
    code: 'dealDamage(e, dmg);',
    insertCode: 'dealDamage(e, 20);',
    desc: 'Low-level helper to subtract dmg directly from enemy e.',
  },

  // Healing & Hero
  {
    category: 'Healing & Hero',
    code: 'heal();',
    insertCode: 'heal();',
    desc: 'Spend 1 extra heal potion to restore +35 HP. Blocked if potions == 0 or HP is full. HP carries over unchanged between waves.',
  },
  {
    category: 'Healing & Hero',
    code: 'player.hp / player.maxHp',
    insertCode: 'player.hp',
    returns: 'int',
    desc: 'Bassam’s current and maximum HP (also getHp() or hero.hp). Exact HP stays x -> x into the next wave.',
  },
  {
    category: 'Healing & Hero',
    code: 'player.potions',
    insertCode: 'player.potions',
    returns: 'int',
    desc: 'Number of extra heal potions in your bag. Pick up green bottles in the arena to add +1.',
  },
  {
    category: 'Healing & Hero',
    code: 'player.x / player.y',
    insertCode: 'player.x',
    returns: 'int',
    desc: 'Bassam’s grid coordinates with (0, 0) at bottom-left (+y is UP). Also getX(), getY(), hero.x, hero.y.',
  },
  {
    category: 'Healing & Hero',
    code: 'player.weapon',
    insertCode: 'player.weapon',
    returns: 'string',
    desc: 'Name of the last weapon string used or equipped.',
  },

  // Math & Utilities
  {
    category: 'Math & Utilities',
    code: 'log("..."); / cout << val;',
    insertCode: 'log("Hello");',
    desc: 'Print text, variables, or numbers to the Output console.',
  },
  {
    category: 'Math & Utilities',
    code: 'endTurn();',
    insertCode: 'endTurn();',
    desc: 'Advance the enemy counter-move after low-level actions (swingBlade / fireProjectile).',
  },
  {
    category: 'Math & Utilities',
    code: 'abs(x), sqrt(x), pow(a, b)',
    insertCode: 'sqrt(9)',
    returns: 'float',
    desc: 'Standard math helpers for custom distance and coordinate formulas.',
  },
  {
    category: 'Math & Utilities',
    code: 'min(a, b), max(a, b)',
    insertCode: 'min(10, 20)',
    returns: 'float',
    desc: 'Return the smaller or larger of two numbers.',
  },
  {
    category: 'Math & Utilities',
    code: 'to_string(val)',
    insertCode: 'to_string(player.hp)',
    returns: 'string',
    desc: 'Convert any number or bool into a string for logging.',
  },
  {
    category: 'Math & Utilities',
    code: 'if / else / for / while / ? :',
    insertCode: 'if (cond) {\n  \n} else {\n  \n}',
    desc: 'Full C++ control flow, const variables, int/float/double/string/bool, arrays, and ternary expressions.',
  },
];

export const ENGINE_PRIMITIVES: Array<{ code: string; desc: string }> = ENGINE_COMMAND_DOCS.map(
  (d) => ({ code: d.insertCode, desc: d.desc })
);

export interface ParsedFunctionParam {
  type: string;
  name: string;
  raw: string;
}

export function parseFunctionSignature(signature: string): {
  returnType: string;
  name: string;
  params: ParsedFunctionParam[];
} {
  const match = signature.match(
    /^\s*([a-zA-Z_][a-zA-Z0-9_]*)\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]*)\)/
  );
  if (!match) {
    return { returnType: 'void', name: 'customFn', params: [] };
  }
  const returnType = match[1];
  const name = match[2];
  const rawParams = match[3].trim();
  if (!rawParams) {
    return { returnType, name, params: [] };
  }
  const params: ParsedFunctionParam[] = rawParams
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      // Strip default values if any
      const noDefault = part.split('=')[0].trim();
      const tokens = noDefault.split(/\s+/).filter(Boolean);
      const paramName = (tokens[tokens.length - 1] ?? '').replace(/[*&]/g, '');
      const type = tokens.slice(0, -1).join(' ') || 'auto';
      return { type, name: paramName || 'arg', raw: part };
    });
  return { returnType, name, params };
}

/**
 * Builds a live call snippet from the user's edited function signature
 * so Tab autocomplete ALWAYS matches the exact parameters they wrote.
 */
export function buildCallFromSignature(fn: CustomFunctionDef): string {
  const parsed = parseFunctionSignature(fn.signature);
  if (parsed.params.length === 0) {
    return `${fn.name}();`;
  }
  return `${fn.name}(${parsed.params.map((p) => p.name).join(', ')});`;
}

/**
 * Builds a clean sample test call with typed placeholders based on the edited signature.
 */
export function buildTestCallFromSignature(fn: CustomFunctionDef): string {
  const parsed = parseFunctionSignature(fn.signature);
  if (parsed.params.length === 0) {
    return `${fn.name}();`;
  }
  const sampleArgs = parsed.params.map((p) => {
    const t = p.type.toLowerCase();
    const n = p.name.toLowerCase();
    if (t.includes('target') || n === 'e' || n.includes('enemy') || n.includes('target')) {
      return 'enemy[0]';
    }
    if (t.includes('gun') || t.includes('weapon') || t.includes('ammo') || t.includes('bow')) {
      return '"arrow"';
    }
    if (t.includes('sword')) {
      return '"sword"';
    }
    if (t.includes('string')) {
      return n.includes('dir') ? '"right"' : n.includes('weap') || n.includes('gun') ? '"arrow"' : '"hello"';
    }
    if (t.includes('bool')) {
      return 'true';
    }
    if (t.includes('int') || t.includes('float') || t.includes('double')) {
      return n === 'x' || n === 'y' ? '5' : '1';
    }
    return p.name;
  });
  return `${fn.name}(${sampleArgs.join(', ')});`;
}

export function extractFunctionSignature(code: string): { name: string; signature: string } {
  const match = code.match(/\b([a-zA-Z_][a-zA-Z0-9_]*)\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]*)\)/);
  if (match) {
    const ret = match[1];
    const name = match[2];
    const params = match[3].trim();
    return { name, signature: `${ret} ${name}(${params})` };
  }
  return { name: 'customFn', signature: 'void customFn()' };
}

/**
 * Extracts top-level C++ function definition blocks using brace-depth tracking
 * so nested `if { ... }` or `for { ... }` blocks and string literals never truncate.
 */
export function extractFunctionBlocks(source: string): string[] {
  const blocks: string[] = [];
  const headerRe = /\b([a-zA-Z_][a-zA-Z0-9_]*)\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\([^)]*\)\s*\{/g;
  const controlKeywords = new Set(['if', 'else', 'for', 'while', 'switch', 'return', 'do']);

  let match: RegExpExecArray | null;
  while ((match = headerRe.exec(source)) !== null) {
    const retType = match[1];
    if (controlKeywords.has(retType)) continue;
    const openBraceIdx = headerRe.lastIndex - 1;
    let depth = 0;
    let i = openBraceIdx;
    let inString: string | null = null;

    while (i < source.length) {
      const ch = source[i];
      if (inString) {
        if (ch === '\\') {
          i += 2;
          continue;
        }
        if (ch === inString) inString = null;
        i += 1;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inString = ch;
        i += 1;
        continue;
      }
      if (ch === '/' && source[i + 1] === '/') {
        const nl = source.indexOf('\n', i + 2);
        i = nl === -1 ? source.length : nl + 1;
        continue;
      }
      if (ch === '/' && source[i + 1] === '*') {
        const end = source.indexOf('*/', i + 2);
        i = end === -1 ? source.length : end + 2;
        continue;
      }
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          blocks.push(source.slice(match.index, i + 1).trim());
          headerRe.lastIndex = i + 1;
          break;
        }
      }
      i += 1;
    }
  }
  return blocks;
}

export function getDefaultFunctionLibrary(): CustomFunctionLibrary {
  return {
    functions: DEFAULT_CUSTOM_FUNCTIONS.map((f) => ({ ...f })),
    completedLessons: [],
  };
}

export function loadFunctionLibrary(): CustomFunctionLibrary {
  try {
    const raw = localStorage.getItem(FUNC_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CustomFunctionLibrary>;
      if (Array.isArray(parsed.functions)) {
        return {
          functions: parsed.functions,
          completedLessons: Array.isArray(parsed.completedLessons) ? parsed.completedLessons : [],
        };
      }
    }
    // Migrate v1 library if present
    const legacyRaw = localStorage.getItem(LEGACY_FUNC_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as Partial<CustomFunctionLibrary>;
      const migrated: CustomFunctionDef[] = [];
      if (legacy.attackCode) {
        const meta = extractFunctionSignature(legacy.attackCode);
        migrated.push({ id: 'fn_attack', name: meta.name, signature: meta.signature, code: legacy.attackCode });
      }
      if (legacy.shootCode) {
        const meta = extractFunctionSignature(legacy.shootCode);
        migrated.push({ id: 'fn_shoot', name: meta.name, signature: meta.signature, code: legacy.shootCode });
      }
      if (legacy.helpersCode) {
        const meta = extractFunctionSignature(legacy.helpersCode);
        migrated.push({ id: 'fn_helpers', name: meta.name, signature: meta.signature, code: legacy.helpersCode });
      }
      if (migrated.length > 0) {
        const migratedLib = {
          functions: migrated,
          completedLessons: Array.isArray(legacy.completedLessons) ? legacy.completedLessons : [],
        };
        saveFunctionLibrary(migratedLib);
        return migratedLib;
      }
    }
  } catch {
    // Fallback to defaults only if storage is unreadable
  }
  return getDefaultFunctionLibrary();
}

export function saveFunctionLibrary(lib: CustomFunctionLibrary): void {
  try {
    localStorage.setItem(FUNC_STORAGE_KEY, JSON.stringify(lib));
  } catch {
    // Ignore quota errors
  }
}

export function combineCustomFunctions(lib: CustomFunctionLibrary): string {
  return lib.functions
    .map((f) => f.code.trim())
    .filter(Boolean)
    .join('\n\n');
}
