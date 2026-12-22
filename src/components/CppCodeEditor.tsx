import React, { useEffect, useMemo, useRef, useState } from 'react';

export interface AutocompleteItem {
  label: string;
  insertText: string;
  kind: 'fn' | 'prop' | 'var' | 'key' | 'str';
  detail?: string;
}

interface CppCodeEditorProps {
  value: string;
  onChange: (next: string) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  placeholder?: string;
  disabled?: boolean;
  fontSize?: number;
  minHeight?: string;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  className?: string;
  extraSuggestions?: AutocompleteItem[];
}

const TOKEN_RE =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:if|else|for|while|return|break|continue|using|namespace|true|false|endl|cout|cin|std)\b|\b(?:void|int|float|double|bool|string|auto|const|vector|size_t|target|gun|weapon|ammo|sword|bow)\b|\b\d+(?:\.\d+)?\b|\b[a-zA-Z_][a-zA-Z0-9_]*(?=\s*\()|\benem(?:y|ies)\b)/g;

const KEYWORDS = new Set([
  'if',
  'else',
  'for',
  'while',
  'return',
  'break',
  'continue',
  'using',
  'namespace',
  'true',
  'false',
  'endl',
  'cout',
  'cin',
  'std',
]);

const TYPES = new Set([
  'void',
  'int',
  'float',
  'double',
  'bool',
  'string',
  'auto',
  'const',
  'vector',
  'size_t',
  'target',
  'gun',
  'weapon',
  'ammo',
  'sword',
  'bow',
]);

const BUILTIN_SUGGESTIONS: AutocompleteItem[] = [
  // Movement (clean core set)
  { label: 'go(x, y);', insertText: 'go(x, y);', kind: 'fn', detail: 'Smart safe path to (x, y) around walls' },
  { label: 'move(dx, dy);', insertText: 'move(1, 0);', kind: 'fn', detail: 'Move relative (+y = UP) or ("dir", n)' },
  { label: 'moveTo(target);', insertText: 'moveTo(enemy[0]);', kind: 'fn', detail: 'Step 1 tile toward enemy or (x, y)' },
  { label: 'moveAway(e, steps);', insertText: 'moveAway(enemy[0], 2);', kind: 'fn', detail: 'Retreat (auto-reroutes around walls)' },
  { label: 'moveOrOpposite(dx, dy);', insertText: 'moveOrOpposite(-2, 0);', kind: 'fn', detail: 'Walk opposite if blocked by wall' },
  { label: 'isBlocked(dx, dy)', insertText: 'isBlocked(-1, 0)', kind: 'fn', detail: 'True if wall blocks path' },
  { label: 'wait();', insertText: 'wait();', kind: 'fn', detail: 'Hold position 1 turn' },

  // Combat & Weapons
  { label: 'shoot(weapon, target);', insertText: 'shoot("arrow", enemy[0]);', kind: 'fn', detail: 'Fire bow/gun (stops at walls)' },
  { label: 'attack(weapon, target);', insertText: 'attack("sword", enemy[0]);', kind: 'fn', detail: 'Melee blade strike' },
  { label: 'hasWeapon("name")', insertText: 'hasWeapon("pistol")', kind: 'fn', detail: 'Check if weapon is unlocked' },
  { label: 'getWeaponDamage(type)', insertText: 'getWeaponDamage("arrow")', kind: 'fn', detail: 'Get weapon damage' },
  { label: 'getWeaponRange(type)', insertText: 'getWeaponRange("arrow")', kind: 'fn', detail: 'Get weapon range in tiles' },
  { label: 'getWeaponKind(type)', insertText: 'getWeaponKind("arrow")', kind: 'fn', detail: 'Returns "melee" or "ranged"' },
  { label: 'setWeapon(type);', insertText: 'setWeapon("sword");', kind: 'fn', detail: 'Switch active weapon string' },
  { label: 'swingBlade(e, dmg);', insertText: 'swingBlade(e, dmg);', kind: 'fn', detail: 'Low-level melee slash' },
  { label: 'fireProjectile(type, e, dmg);', insertText: 'fireProjectile(type, e, dmg);', kind: 'fn', detail: 'Low-level ranged shot' },
  { label: 'dealDamage(e, dmg);', insertText: 'dealDamage(e, 20);', kind: 'fn', detail: 'Subtract enemy HP directly' },

  // Sight & Targeting
  { label: 'nearestEnemy()', insertText: 'nearestEnemy()', kind: 'fn', detail: 'Closest living enemy' },
  { label: 'nearestVisibleEnemy()', insertText: 'nearestVisibleEnemy()', kind: 'fn', detail: 'Closest enemy not behind wall' },
  { label: 'hasSightLine(e)', insertText: 'hasSightLine(enemy[0])', kind: 'fn', detail: 'True if wall does not block' },
  { label: 'hasLineOfSight(e)', insertText: 'hasLineOfSight(enemy[0])', kind: 'fn', detail: 'Check line of sight to target' },
  { label: 'canSee(e)', insertText: 'canSee(enemy[0])', kind: 'fn', detail: 'Alias for hasSightLine' },
  { label: 'distance(e)', insertText: 'distance(enemy[0])', kind: 'fn', detail: 'Distance in tiles to enemy' },
  { label: 'inRange(e)', insertText: 'inRange(enemy[0])', kind: 'fn', detail: 'True if inside weapon range' },
  { label: 'isAlive(e)', insertText: 'isAlive(enemy[0])', kind: 'fn', detail: 'True if enemy still alive' },
  { label: 'aliveCount()', insertText: 'aliveCount()', kind: 'fn', detail: 'Living enemies left' },
  { label: 'enemyCount()', insertText: 'enemyCount()', kind: 'fn', detail: 'Total enemies in wave' },

  // Healing, Stats & Economy
  { label: 'heal();', insertText: 'heal();', kind: 'fn', detail: 'Spend 1 extra heal (+35 HP)' },
  { label: 'bestGun()', insertText: 'bestGun()', kind: 'fn', detail: 'Highest-damage owned gun name' },
  { label: 'damageOf("gun")', insertText: 'damageOf("ak47")', kind: 'fn', detail: 'Upgraded damage of a weapon' },
  { label: 'rangeOf("gun")', insertText: 'rangeOf("ak47")', kind: 'fn', detail: 'Upgraded range of a weapon' },
  { label: 'coins()', insertText: 'coins()', kind: 'fn', detail: 'Current coin balance' },
  { label: 'level()', insertText: 'level()', kind: 'fn', detail: 'Current level or wave number' },
  { label: 'wave()', insertText: 'wave()', kind: 'fn', detail: 'Alias for level()' },
  { label: 'difficulty()', insertText: 'difficulty()', kind: 'fn', detail: '"easy", "normal", or "hard"' },
  { label: 'endTurn();', insertText: 'endTurn();', kind: 'fn', detail: 'Advance enemy counter-move' },
  { label: 'log("...");', insertText: 'log("");', kind: 'fn', detail: 'Print to Output console' },
  { label: 'cout << ', insertText: 'cout << ', kind: 'key', detail: 'Print values to Output' },
  { label: 'to_string(val)', insertText: 'to_string()', kind: 'fn', detail: 'Convert value to string' },
  { label: 'abs(x)', insertText: 'abs()', kind: 'fn', detail: 'Absolute value' },
  { label: 'sqrt(x)', insertText: 'sqrt()', kind: 'fn', detail: 'Square root' },
  { label: 'pow(a, b)', insertText: 'pow(2, 2)', kind: 'fn', detail: 'Exponentiation' },
  { label: 'min(a, b)', insertText: 'min(a, b)', kind: 'fn', detail: 'Smaller number' },
  { label: 'max(a, b)', insertText: 'max(a, b)', kind: 'fn', detail: 'Larger number' },

  // Core objects & properties
  { label: 'player', insertText: 'player', kind: 'var', detail: 'Bassam state (.hp, .x, .y, .potions)' },
  { label: 'hero', insertText: 'hero', kind: 'var', detail: 'Alias for player' },
  { label: 'enemies.size()', insertText: 'enemies.size()', kind: 'prop', detail: 'Number of enemies in wave' },
  { label: 'enemy[0]', insertText: 'enemy[0]', kind: 'var', detail: 'First enemy handle' },
  { label: 'enemy[i]', insertText: 'enemy[i]', kind: 'var', detail: 'Current loop enemy handle' },

  // C++ keywords & control flow
  { label: 'for', insertText: 'for (int i = 0; i < enemies.size(); i++) {\n  \n}', kind: 'key', detail: 'Loop over enemies' },
  { label: 'if', insertText: 'if () {\n  \n}', kind: 'key', detail: 'Conditional branch' },
  { label: 'else', insertText: 'else {\n  \n}', kind: 'key', detail: 'Alternative branch' },
  { label: 'while', insertText: 'while () {\n  \n}', kind: 'key', detail: 'While loop (safe & block-scoped)' },
  { label: 'do', insertText: 'do {\n  \n} while ();', kind: 'key', detail: 'Do-while loop' },
  { label: 'const', insertText: 'const ', kind: 'key', detail: 'Constant declaration' },
  { label: 'int', insertText: 'int ', kind: 'key', detail: 'Integer variable' },
  { label: 'float', insertText: 'float ', kind: 'key', detail: 'Decimal number' },
  { label: 'double', insertText: 'double ', kind: 'key', detail: 'Decimal number' },
  { label: 'string', insertText: 'string ', kind: 'key', detail: 'Text or weapon string' },
  { label: 'bool', insertText: 'bool ', kind: 'key', detail: 'true / false value' },
  { label: 'void', insertText: 'void ', kind: 'key', detail: 'Function return type' },
  { label: 'target', insertText: 'target ', kind: 'key', detail: 'Enemy handle type' },
  { label: 'gun', insertText: 'gun ', kind: 'key', detail: 'Weapon string type' },
  { label: 'return', insertText: 'return ', kind: 'key', detail: 'Exit function' },
  { label: 'break', insertText: 'break;', kind: 'key', detail: 'Stop current loop' },
  { label: 'continue', insertText: 'continue;', kind: 'key', detail: 'Skip to next loop step' },
  { label: 'true', insertText: 'true', kind: 'key', detail: 'Boolean true' },
  { label: 'false', insertText: 'false', kind: 'key', detail: 'Boolean false' },
];

const PLAYER_PROPS: AutocompleteItem[] = [
  { label: 'hp', insertText: 'hp', kind: 'prop', detail: 'Current HP (carries to next wave)' },
  { label: 'maxHp', insertText: 'maxHp', kind: 'prop', detail: 'Maximum HP (100)' },
  { label: 'x', insertText: 'x', kind: 'prop', detail: 'Current X column' },
  { label: 'y', insertText: 'y', kind: 'prop', detail: 'Current Y row' },
  { label: 'potions', insertText: 'potions', kind: 'prop', detail: 'Extra heal potions in bag' },
  { label: 'weapon', insertText: 'weapon', kind: 'prop', detail: 'Active weapon string' },
];

const ENEMY_PROPS: AutocompleteItem[] = [
  { label: 'distance', insertText: 'distance', kind: 'prop', detail: 'Tile distance from Bassam' },
  { label: 'inSight', insertText: 'inSight', kind: 'prop', detail: 'True if no wall blocks view' },
  { label: 'visible', insertText: 'visible', kind: 'prop', detail: 'Alias for inSight' },
  { label: 'alive', insertText: 'alive', kind: 'prop', detail: 'True if enemy is still alive' },
  { label: 'hp', insertText: 'hp', kind: 'prop', detail: 'Enemy current HP' },
  { label: 'maxHp', insertText: 'maxHp', kind: 'prop', detail: 'Enemy max HP' },
  { label: 'x', insertText: 'x', kind: 'prop', detail: 'Enemy X column' },
  { label: 'y', insertText: 'y', kind: 'prop', detail: 'Enemy Y row' },
  { label: 'name', insertText: 'name', kind: 'prop', detail: 'Enemy display name' },
];

interface WeaponAutocompleteItem extends AutocompleteItem {
  aliases?: string[];
}

const WEAPON_STRINGS: WeaponAutocompleteItem[] = [
  { label: '"glock"', insertText: 'glock', kind: 'str', detail: 'Glock-17 (24 dmg · 9t)', aliases: ['glock17', 'glock_17'] },
  { label: '"usp"', insertText: 'usp', kind: 'str', detail: 'USP-S (30 dmg · 10.5t)', aliases: ['usps', 'usp_s'] },
  { label: '"revolver"', insertText: 'revolver', kind: 'str', detail: '.357 Magnum (54 dmg · 10t)', aliases: ['magnum', '357'] },
  { label: '"deagle"', insertText: 'deagle', kind: 'str', detail: 'Desert Eagle (64 dmg · 10.5t)', aliases: ['desert_eagle', 'deag'] },
  { label: '"uzi"', insertText: 'uzi', kind: 'str', detail: 'Mini-Uzi (25 dmg · 8t)', aliases: ['mini_uzi'] },
  { label: '"mp5"', insertText: 'mp5', kind: 'str', detail: 'MP5 (31 dmg · 9.5t)' },
  { label: '"p90"', insertText: 'p90', kind: 'str', detail: 'P90 (36 dmg · 10t)' },
  { label: '"vector"', insertText: 'vector', kind: 'str', detail: 'Kriss Vector (42 dmg · 9.5t)', aliases: ['kriss', 'kriss_vector'] },
  { label: '"shotgun"', insertText: 'shotgun', kind: 'str', detail: 'Remington 870 (78 dmg · 5.5t)', aliases: ['remington', 'remington_870', 'pump'] },
  { label: '"spas12"', insertText: 'spas12', kind: 'str', detail: 'SPAS-12 (96 dmg · 6t)', aliases: ['spas', 'spas_12'] },
  { label: '"famas"', insertText: 'famas', kind: 'str', detail: 'FAMAS (41 dmg · 11.5t)' },
  { label: '"m4a1"', insertText: 'm4a1', kind: 'str', detail: 'M4A1 (47 dmg · 12.5t)', aliases: ['m4'] },
  { label: '"ak47"', insertText: 'ak47', kind: 'str', detail: 'AK-47 (56 dmg · 12t)', aliases: ['ak', 'ak_47'] },
  { label: '"scar"', insertText: 'scar', kind: 'str', detail: 'SCAR-H (66 dmg · 13t)', aliases: ['scar_h', 'scarh'] },
  { label: '"svd"', insertText: 'svd', kind: 'str', detail: 'Dragunov SVD (90 dmg · 14.5t)', aliases: ['dragunov'] },
  { label: '"awm"', insertText: 'awm', kind: 'str', detail: 'AWM Sniper (122 dmg · 15.5t)', aliases: ['awp', 'sniper'] },
  { label: '"barrett"', insertText: 'barrett', kind: 'str', detail: 'Barrett .50 (152 dmg · 16.5t)', aliases: ['50cal', 'barret'] },
  { label: '"minigun"', insertText: 'minigun', kind: 'str', detail: 'M134 Minigun (74 dmg · 11.5t)', aliases: ['m134'] },
  { label: '"railgun"', insertText: 'railgun', kind: 'str', detail: 'Gauss Railgun (142 dmg · 16.5t)', aliases: ['gauss'] },
  { label: '"rpg"', insertText: 'rpg', kind: 'str', detail: 'RPG-7 (175 dmg splash · 13t)', aliases: ['rocket', 'rpg7', 'rpg_7'] },
  { label: '"arrow"', insertText: 'arrow', kind: 'str', detail: 'Hunter Bow (28 dmg · 7t)', aliases: ['arrows', 'bow'] },
  { label: '"fire_arrow"', insertText: 'fire_arrow', kind: 'str', detail: 'Fire Arrow (46 dmg · 8t)', aliases: ['fire_arrows'] },
  { label: '"plasma_arrow"', insertText: 'plasma_arrow', kind: 'str', detail: 'Plasma Bow (58 dmg · 9t)', aliases: ['plasma_arrows'] },
  { label: '"pistol"', insertText: 'pistol', kind: 'str', detail: '9mm Pistol (26 dmg · 9.5t)' },
  { label: '"rifle"', insertText: 'rifle', kind: 'str', detail: 'Tactical Rifle (52 dmg · 12t)' },
  { label: '"laser"', insertText: 'laser', kind: 'str', detail: 'Laser Carbine (78 dmg · 13.5t)', aliases: ['laser_gun'] },
  { label: '"plasma"', insertText: 'plasma', kind: 'str', detail: 'Plasma Cannon (108 dmg · 14.5t)', aliases: ['plasma_rifle'] },
  { label: '"sword"', insertText: 'sword', kind: 'str', detail: 'Steel Sword (30 dmg · 1.6t)' },
  { label: '"iron_sword"', insertText: 'iron_sword', kind: 'str', detail: 'Iron Broadsword (44 dmg · 1.9t)' },
  { label: '"fire_sword"', insertText: 'fire_sword', kind: 'str', detail: 'Ember Blade (60 dmg · 2.2t)' },
  { label: '"cyber_blade"', insertText: 'cyber_blade', kind: 'str', detail: 'Cyber Katana (74 dmg · 2.5t)' },
];

const NON_WEAPON_STRING_FNS = new Set(['log', 'print', 'printf', 'move', 'isblocked', 'moveoropposite']);

function matchWeapons(rawQuery: string, manualTrigger: boolean): WeaponAutocompleteItem[] {
  const q = rawQuery.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!q) return WEAPON_STRINGS.slice(0, 8);

  const exactPrefix: WeaponAutocompleteItem[] = [];
  const aliasPrefix: WeaponAutocompleteItem[] = [];
  const contains: WeaponAutocompleteItem[] = [];

  for (const item of WEAPON_STRINGS) {
    const code = item.insertText.toLowerCase();
    const aliases = (item.aliases ?? []).map((a) => a.toLowerCase());
    const detail = (item.detail ?? '').toLowerCase();
    if (!manualTrigger && code === q) continue;
    if (code.startsWith(q)) {
      exactPrefix.push(item);
    } else if (aliases.some((a) => a.startsWith(q))) {
      aliasPrefix.push(item);
    } else if (code.includes(q) || aliases.some((a) => a.includes(q)) || detail.includes(q)) {
      contains.push(item);
    }
  }

  return [...exactPrefix, ...aliasPrefix, ...contains].slice(0, 8);
}

interface CompletionContext {
  replaceStart: number;
  replaceEnd: number;
  query: string;
  items: AutocompleteItem[];
  isWeaponString?: boolean;
  quoteChar?: '"' | "'";
  hasClosingQuote?: boolean;
}

function findOpenStringOnLine(lineBefore: string): { quoteChar: '"' | "'"; quoteIndex: number; text: string } | null {
  let openQuote: '"' | "'" | null = null;
  let openIdx = -1;
  for (let i = 0; i < lineBefore.length; i++) {
    const ch = lineBefore[i];
    if (openQuote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === openQuote) {
        openQuote = null;
        openIdx = -1;
      }
    } else if (ch === '"' || ch === "'") {
      openQuote = ch;
      openIdx = i;
    }
  }
  if (!openQuote || openIdx < 0) return null;
  return {
    quoteChar: openQuote,
    quoteIndex: openIdx,
    text: lineBefore.slice(openIdx + 1),
  };
}

function getCompletionContext(
  value: string,
  cursorPos: number,
  extraSuggestions: AutocompleteItem[],
  manualTrigger = false
): CompletionContext | null {
  const before = value.slice(0, cursorPos);
  const currentLineStart = before.lastIndexOf('\n') + 1;
  const lineBefore = before.slice(currentLineStart);

  // Don't suggest inside single-line comments
  if (lineBefore.includes('//')) return null;

  // 1. Inside an open quoted string (e.g. shoot("rev, string g = "rev, smartFight("rev, player.weapon == "rev)
  const openStr = findOpenStringOnLine(lineBefore);
  if (openStr) {
    const beforeQuote = lineBefore.slice(0, openStr.quoteIndex).trimEnd();
    const fnCallMatch = beforeQuote.match(/([a-zA-Z_][a-zA-Z0-9_]*)\s*\(\s*$/);
    const isNonWeaponFn = fnCallMatch ? NON_WEAPON_STRING_FNS.has(fnCallMatch[1].toLowerCase()) : false;
    const isStreamOut = /cout\s*<<$/.test(beforeQuote) || /<<\s*$/.test(beforeQuote);
    const looksLikeWeaponSlot =
      manualTrigger ||
      (!isNonWeaponFn &&
        !isStreamOut &&
        (/[=(,\[]$/.test(beforeQuote) || /\breturn$/.test(beforeQuote) || /\?$/.test(beforeQuote) || /:$/.test(beforeQuote)));

    if (looksLikeWeaponSlot && /^[a-zA-Z0-9_\s-]*$/.test(openStr.text)) {
      const q = openStr.text.trim().toLowerCase();
      // Auto-dismiss once the exact weapon codeName is already typed (unless Ctrl+Space)
      if (!manualTrigger && q && WEAPON_STRINGS.some((w) => w.insertText.toLowerCase() === q)) {
        return null;
      }
      const items = matchWeapons(openStr.text, manualTrigger);
      if (items.length === 0) return null;
      const hasClosingQuote = value[cursorPos] === openStr.quoteChar;
      return {
        replaceStart: cursorPos - openStr.text.length,
        replaceEnd: cursorPos,
        query: openStr.text,
        items: items.map((w) => ({
          ...w,
          label: `${openStr.quoteChar}${w.insertText}${openStr.quoteChar}`,
          insertText: hasClosingQuote ? w.insertText : `${w.insertText}${openStr.quoteChar}`,
        })),
        isWeaponString: true,
        quoteChar: openStr.quoteChar,
        hasClosingQuote,
      };
    }
    return null;
  }

  // 2. Member property completion after `.`
  const dotMatch = lineBefore.match(/([a-zA-Z_][a-zA-Z0-9_]*(?:\[[^\]]*\])?)\s*\.\s*([a-zA-Z_0-9]*)$/);
  if (dotMatch) {
    const owner = dotMatch[1].toLowerCase();
    const q = dotMatch[2].toLowerCase();
    const source =
      owner === 'player' || owner === 'hero'
        ? PLAYER_PROPS
        : owner === 'enemies'
        ? [{ label: 'size()', insertText: 'size()', kind: 'prop' as const, detail: 'Total enemies in wave' }]
        : ENEMY_PROPS;
    const items = source.filter(
      (it) => !q || ((it.label.toLowerCase().startsWith(q) || it.label.toLowerCase().includes(q)) && it.insertText.toLowerCase() !== q)
    );
    if (items.length === 0) return null;
    return {
      replaceStart: cursorPos - dotMatch[2].length,
      replaceEnd: cursorPos,
      query: dotMatch[2],
      items: items.slice(0, 5),
    };
  }

  // 3. Regular identifier / keyword / function / bare weapon completion (requires 2+ chars unless Ctrl+Space)
  const wordMatch = lineBefore.match(/([a-zA-Z_][a-zA-Z0-9_]*)$/);
  if (!wordMatch) {
    if (!manualTrigger) return null;
    return {
      replaceStart: cursorPos,
      replaceEnd: cursorPos,
      query: '',
      items: [...extraSuggestions, ...BUILTIN_SUGGESTIONS].slice(0, 5),
    };
  }
  const query = wordMatch[1];
  if (!manualTrigger && query.length < 2) return null;

  const q = query.toLowerCase();
  const seen = new Set<string>();
  const combined: AutocompleteItem[] = [];
  for (const item of [...extraSuggestions, ...BUILTIN_SUGGESTIONS]) {
    if (seen.has(item.label)) continue;
    seen.add(item.label);
    combined.push(item);
  }

  const starts: AutocompleteItem[] = [];
  const contains: AutocompleteItem[] = [];
  for (const item of combined) {
    const nameLower = item.label.toLowerCase();
    const insertLower = item.insertText.toLowerCase();
    const baseFnName = insertLower.split('(')[0].replace(/[^a-z0-9_]/g, '');
    // Auto-close once the user has already typed the exact word/name
    if (!manualTrigger && (insertLower === q || baseFnName === q)) return null;
    if (nameLower.startsWith(q) || insertLower.startsWith(q)) {
      starts.push(item);
    } else if (nameLower.includes(q)) {
      contains.push(item);
    }
  }

  // Also suggest matching quoted gun/weapon names when typed bare (e.g. shoot(rev -> Tab -> shoot("revolver")
  const weaponMatches = matchWeapons(query, manualTrigger)
    .filter((w) => w.insertText.toLowerCase().startsWith(q) || (w.aliases ?? []).some((a) => a.toLowerCase().startsWith(q)))
    .map((w) => ({
      ...w,
      insertText: `"${w.insertText}"`,
    }));

  const items = [...starts, ...weaponMatches, ...contains].slice(0, 6);
  if (items.length === 0) return null;
  return {
    replaceStart: cursorPos - query.length,
    replaceEnd: cursorPos,
    query,
    items,
  };
}

function kindBadge(kind: AutocompleteItem['kind']): { tag: string; cls: string } {
  switch (kind) {
    case 'fn':
      return { tag: 'fn', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' };
    case 'prop':
      return { tag: 'pr', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/30' };
    case 'var':
      return { tag: 'vr', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' };
    case 'str':
      return { tag: 'wp', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' };
    default:
      return { tag: 'kw', cls: 'bg-slate-700/60 text-slate-300 border-slate-600/50' };
  }
}

function renderHighlighted(code: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  TOKEN_RE.lastIndex = 0;

  let key = 0;
  while ((match = TOKEN_RE.exec(code)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(<span key={key++}>{code.slice(lastIndex, match.index)}</span>);
    }
    const tok = match[0];
    let cls = 'text-slate-100';
    if (tok.startsWith('//') || tok.startsWith('/*')) {
      cls = 'text-slate-500 italic';
    } else if (tok.startsWith('"') || tok.startsWith("'")) {
      cls = 'text-emerald-300';
    } else if (KEYWORDS.has(tok)) {
      cls = 'text-amber-400 font-semibold';
    } else if (TYPES.has(tok)) {
      cls = 'text-sky-400 font-semibold';
    } else if (/^\d/.test(tok)) {
      cls = 'text-orange-300';
    } else if (tok === 'enemy' || tok === 'enemies') {
      cls = 'text-rose-300';
    } else {
      cls = 'text-amber-200';
    }
    nodes.push(
      <span key={key++} className={cls}>
        {tok}
      </span>
    );
    lastIndex = TOKEN_RE.lastIndex;
  }

  if (lastIndex < code.length) {
    nodes.push(<span key={key++}>{code.slice(lastIndex)}</span>);
  }
  if (code.endsWith('\n') || code.length === 0) {
    nodes.push(<span key={key++}>{'\n'}</span>);
  }
  return nodes;
}

export const CppCodeEditor: React.FC<CppCodeEditorProps> = ({
  value,
  onChange,
  onKeyDown,
  placeholder,
  disabled = false,
  fontSize = 13,
  minHeight = '160px',
  textareaRef,
  className = '',
  extraSuggestions = [],
}) => {
  const internalRef = useRef<HTMLTextAreaElement | null>(null);
  const preRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const activeRef = textareaRef ?? internalRef;

  const [cursorPos, setCursorPos] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [menuDismissed, setMenuDismissed] = useState(true);
  const [manualTrigger, setManualTrigger] = useState(false);
  const [scrollTop, setScrollTop] = useState(0);

  const lines = useMemo(() => {
    const count = Math.max(1, value.split('\n').length);
    return Array.from({ length: count }, (_, i) => i + 1);
  }, [value]);

  const highlighted = useMemo(() => renderHighlighted(value), [value]);

  const completion = useMemo(() => {
    if (disabled || menuDismissed) return null;
    return getCompletionContext(value, cursorPos, extraSuggestions, manualTrigger);
  }, [value, cursorPos, extraSuggestions, disabled, menuDismissed, manualTrigger]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [completion?.query, completion?.replaceStart]);

  const applyCompletion = (item: AutocompleteItem) => {
    if (!completion) return;
    const next =
      value.slice(0, completion.replaceStart) +
      item.insertText +
      value.slice(completion.replaceEnd);
    onChange(next);
    const nextCaret =
      completion.replaceStart +
      item.insertText.length +
      (completion.isWeaponString && completion.hasClosingQuote ? 1 : 0);
    setCursorPos(nextCaret);
    setMenuDismissed(true);
    setManualTrigger(false);
    requestAnimationFrame(() => {
      const el = activeRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextCaret, nextCaret);
      }
    });
  };

  const handleScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    const target = e.currentTarget;
    setScrollTop(target.scrollTop);
    if (preRef.current) {
      preRef.current.scrollTop = target.scrollTop;
      preRef.current.scrollLeft = target.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = target.scrollTop;
    }
  };

  const handleChangeInternal = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const nextVal = e.target.value;
    const nextPos = e.target.selectionStart ?? nextVal.length;
    onChange(nextVal);
    setCursorPos(nextPos);
    setManualTrigger(false);
    setMenuDismissed(false);
  };

  const handleKeyDownInternal = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Ctrl/Cmd + Enter always runs code immediately
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      setMenuDismissed(true);
      setManualTrigger(false);
      onKeyDown?.(e);
      return;
    }

    // Ctrl + Space opens suggestions anytime manually
    if (e.ctrlKey && e.code === 'Space') {
      e.preventDefault();
      setCursorPos(e.currentTarget.selectionStart ?? value.length);
      setManualTrigger(true);
      setMenuDismissed(false);
      return;
    }

    if (completion && completion.items.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % completion.items.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + completion.items.length) % completion.items.length);
        return;
      }
      // ONLY Tab accepts autocomplete — Enter always adds a normal newline!
      if (e.key === 'Tab') {
        e.preventDefault();
        const chosen = completion.items[selectedIndex] ?? completion.items[0];
        if (chosen) applyCompletion(chosen);
        return;
      }
      if (e.key === 'Escape' || e.key === 'Enter') {
        setMenuDismissed(true);
        setManualTrigger(false);
      }
    }

    if (e.key === 'Tab' && !onKeyDown) {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart ?? value.length;
      const end = el.selectionEnd ?? value.length;
      const next = value.slice(0, start) + '  ' + value.slice(end);
      onChange(next);
      setCursorPos(start + 2);
      requestAnimationFrame(() => {
        el.setSelectionRange(start + 2, start + 2);
      });
      return;
    }
    onKeyDown?.(e);
  };

  const lineHeightPx = Math.round(fontSize * 1.6);

  // Position popup right beneath current caret line
  const beforeCaret = value.slice(0, cursorPos);
  const caretLineIndex = beforeCaret.split('\n').length - 1;
  const popupTop = Math.max(28, (caretLineIndex + 1) * lineHeightPx + 14 - scrollTop);

  return (
    <div
      className={`relative flex w-full overflow-hidden rounded border border-[#2D3440] bg-[#0A0E14] focus-within:border-amber-500/80 transition-colors ${className}`}
      style={{ minHeight }}
    >
      {/* Line number gutter */}
      <div
        ref={gutterRef}
        aria-hidden="true"
        className="select-none overflow-hidden border-r border-[#1C222D] bg-[#0D1118] px-3 py-3 text-right font-mono text-slate-600 tabular-nums shrink-0"
        style={{ fontSize: `${fontSize}px`, lineHeight: `${lineHeightPx}px`, minWidth: '42px' }}
      >
        {lines.map((n) => (
          <div key={n}>{n}</div>
        ))}
      </div>

      {/* Layered syntax-highlighted pre + transparent textarea */}
      <div className="relative flex-1 min-w-0 overflow-hidden">
        <pre
          ref={preRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 m-0 overflow-hidden whitespace-pre px-3.5 py-3 font-mono text-slate-100"
          style={{
            fontSize: `${fontSize}px`,
            lineHeight: `${lineHeightPx}px`,
            tabSize: 2,
          }}
        >
          {highlighted}
        </pre>
        <textarea
          ref={activeRef}
          value={value}
          onChange={handleChangeInternal}
          onClick={(e) => {
            setCursorPos(e.currentTarget.selectionStart ?? value.length);
          }}
          onKeyUp={(e) => {
            if (!['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) {
              setCursorPos(e.currentTarget.selectionStart ?? value.length);
            }
          }}
          onBlur={() => {
            setTimeout(() => setMenuDismissed(true), 120);
          }}
          onScroll={handleScroll}
          onKeyDown={handleKeyDownInternal}
          disabled={disabled}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          placeholder={placeholder}
          className="relative z-10 h-full w-full resize-none overflow-auto whitespace-pre bg-transparent px-3.5 py-3 font-mono text-transparent caret-amber-400 placeholder:text-slate-600 selection:bg-amber-500/30 focus:outline-none disabled:opacity-50"
          style={{
            fontSize: `${fontSize}px`,
            lineHeight: `${lineHeightPx}px`,
            tabSize: 2,
          }}
        />

        {/* VS Code–style Tab Autocomplete Popover */}
        {completion && completion.items.length > 0 && (
          <div
            role="listbox"
            aria-label="Code suggestions"
            className="absolute left-3 right-3 z-30 max-h-56 overflow-y-auto rounded border border-[#303A4A] bg-[#111722] shadow-2xl"
            style={{ top: `max(8px, min(${popupTop}px, calc(100% - 140px)))` }}
          >
            {completion.items.map((item, idx) => {
              const badge = kindBadge(item.kind);
              const active = idx === selectedIndex;
              return (
                <button
                  key={`${item.kind}-${item.label}-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applyCompletion(item);
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left font-mono text-[11px] transition-colors cursor-pointer ${
                    active ? 'bg-amber-500/20 text-white' : 'text-slate-200 hover:bg-[#192231]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`shrink-0 rounded border px-1 py-0.2 text-[9px] font-bold uppercase ${badge.cls}`}
                    >
                      {badge.tag}
                    </span>
                    <span className="truncate font-semibold">{item.label}</span>
                  </div>
                  {item.detail && (
                    <span className="truncate text-[10px] text-slate-400 font-sans max-w-[46%]">
                      {item.detail}
                    </span>
                  )}
                </button>
              );
            })}
            <div className="border-t border-[#1F2736] bg-[#0C1119] px-2.5 py-1 text-[10px] text-slate-500 flex items-center justify-between">
              <span>Tab to fill · Enter = newline</span>
              <span>Ctrl+Space · Esc</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
