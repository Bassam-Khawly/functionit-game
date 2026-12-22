import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpCircle,
  Check,
  Code2,
  Coins,
  Copy,
  Crosshair,
  Lock,
  Search,
  ShoppingCart,
  X,
} from 'lucide-react';
import { retroAudio } from '../game/audio';
import {
  MAX_WEAPON_UPGRADE,
  getUpgradeCost,
  getUpgradedWeaponStats,
} from '../game/progression';
import { WeaponSpec } from '../game/types';
import { WEAPON_LIST } from '../game/waves';

type SubFilter = 'all' | 'pistol' | 'smg' | 'shotgun' | 'rifle' | 'sniper' | 'heavy' | 'bow' | 'blade';

export type ArmoryViewMode = 'inventory' | 'shop';

interface ArmoryModalProps {
  /** Strictly controls whether Buy/Upgrade controls are exposed ('shop' ONLY outside active gameplay). */
  viewMode: ArmoryViewMode;
  claimedWeapons: string[];
  waveNumber: number;
  coins?: number;
  weaponUpgrades?: Record<string, number>;
  onBuyWeapon?: (spec: WeaponSpec) => void;
  onUpgradeWeapon?: (spec: WeaponSpec) => void;
  onUseWeapon: (spec: WeaponSpec, snippet: string) => void;
  onClose: () => void;
}

const MAX_DAMAGE = 180;
const MAX_RANGE = 17;

const TABS: { id: SubFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pistol', label: 'Pistols' },
  { id: 'smg', label: 'SMGs' },
  { id: 'shotgun', label: 'Shotguns' },
  { id: 'rifle', label: 'Rifles' },
  { id: 'sniper', label: 'Snipers' },
  { id: 'heavy', label: 'Heavy' },
  { id: 'bow', label: 'Bows' },
  { id: 'blade', label: 'Blades' },
];

function getWeaponSub(w: WeaponSpec): SubFilter {
  if (w.subcategory) return w.subcategory as SubFilter;
  if (w.category === 'bow') return 'bow';
  if (w.category === 'melee') return 'blade';
  return 'pistol';
}

function getWeaponSnippet(spec: WeaponSpec): string {
  return spec.kind === 'ranged'
    ? `shoot("${spec.codeName}", enemy[0]);`
    : `attack("${spec.codeName}", enemy[0]);`;
}

/** Memoized pixel-inspired inline SVG silhouettes — avoids re-rendering 24+ SVGs on every click. */
const WeaponArtwork = memo<{ weapon: WeaponSpec; locked: boolean }>(({ weapon, locked }) => {
  const accent = locked ? '#475569' : weapon.accentColor;
  const body = locked ? '#1E293B' : '#CBD5E1';
  const dark = locked ? '#0F172A' : '#334155';
  const grip = locked ? '#1E293B' : '#78350F';
  const sub = getWeaponSub(weapon);

  const renderShape = () => {
    if (weapon.key === 'rpg') {
      return (
        <g shapeRendering="crispEdges">
          <rect x="8" y="22" width="58" height="10" fill={dark} />
          <rect x="16" y="20" width="26" height="14" fill={grip} />
          <rect x="6" y="19" width="5" height="16" fill="#475569" />
          <rect x="66" y="19" width="10" height="16" fill={accent} />
          <polygon points="76,19 84,27 76,35" fill={accent} />
          <rect x="28" y="34" width="6" height="12" fill={dark} />
          <rect x="44" y="34" width="6" height="10" fill={grip} />
        </g>
      );
    }
    if (weapon.key === 'minigun') {
      return (
        <g shapeRendering="crispEdges">
          <rect x="8" y="20" width="28" height="18" fill={dark} />
          <rect x="12" y="14" width="18" height="6" fill={accent} />
          <rect x="36" y="21" width="38" height="3" fill={body} />
          <rect x="36" y="26" width="38" height="3" fill={body} />
          <rect x="36" y="31" width="38" height="3" fill={body} />
          <rect x="46" y="19" width="4" height="17" fill={accent} />
          <rect x="64" y="19" width="4" height="17" fill={accent} />
          <rect x="14" y="38" width="14" height="10" fill={grip} />
        </g>
      );
    }
    if (weapon.key === 'railgun' || weapon.key === 'laser_gun') {
      return (
        <g shapeRendering="crispEdges">
          <rect x="6" y="25" width="15" height="9" fill={dark} />
          <rect x="21" y="19" width="34" height="14" fill={dark} />
          <rect x="23" y="21" width="30" height="4" fill={body} />
          <rect x="26" y="26" width="28" height="4" fill={accent} />
          <rect x="55" y="19" width="20" height="4" fill={body} />
          <rect x="55" y="29" width="20" height="4" fill={body} />
          <rect x="55" y="24" width="24" height="4" fill={accent} />
          <rect x="26" y="33" width="8" height="12" fill={dark} />
        </g>
      );
    }
    if (weapon.key === 'plasma_rifle') {
      return (
        <g shapeRendering="crispEdges">
          <rect x="6" y="22" width="16" height="16" fill={dark} />
          <rect x="22" y="16" width="36" height="20" fill={dark} />
          <rect x="28" y="23" width="6" height="9" fill={accent} />
          <rect x="37" y="23" width="6" height="9" fill={accent} />
          <rect x="46" y="23" width="6" height="9" fill={accent} />
          <rect x="58" y="18" width="18" height="5" fill={body} />
          <rect x="58" y="29" width="18" height="5" fill={body} />
          <rect x="58" y="23" width="19" height="6" fill={accent} />
        </g>
      );
    }
    switch (sub) {
      case 'pistol':
        return (
          <g shapeRendering="crispEdges">
            <rect x="18" y="18" width={weapon.key === 'usp' ? 48 : 38} height="11" fill={body} />
            {weapon.key === 'usp' && <rect x="60" y="19" width="15" height="9" fill={dark} />}
            <rect x="20" y="29" width="28" height="5" fill={dark} />
            <rect x="20" y="32" width="10" height="18" fill={grip} />
            <rect x="50" y="15" width="4" height="3" fill={accent} />
            <rect x="32" y="34" width="10" height="5" fill="none" stroke={dark} strokeWidth="2.5" />
          </g>
        );
      case 'smg':
        return (
          <g shapeRendering="crispEdges">
            <rect x="10" y="25" width="12" height="5" fill={dark} />
            <rect x="22" y="20" width="32" height="12" fill={dark} />
            <rect x="24" y="22" width="28" height="4" fill={body} />
            <rect x="54" y="23" width="16" height="5" fill={body} />
            <rect x="64" y="22" width="4" height="7" fill={accent} />
            <rect x="38" y="32" width="7" height="15" fill={dark} />
            <rect x="26" y="32" width="6" height="11" fill={grip} />
            <rect x="44" y="27" width="8" height="3" fill={accent} />
          </g>
        );
      case 'shotgun':
        return (
          <g shapeRendering="crispEdges">
            <rect x="6" y="25" width="18" height="10" fill={grip} />
            <rect x="24" y="21" width="26" height="10" fill={dark} />
            <rect x="50" y="21" width="28" height="5" fill={body} />
            <rect x="50" y="27" width="20" height="5" fill={accent} />
            <rect x="38" y="31" width="12" height="5" fill={grip} />
            <rect x="25" y="31" width="7" height="11" fill={grip} />
          </g>
        );
      case 'sniper':
        return (
          <g shapeRendering="crispEdges">
            <rect x="4" y="25" width="16" height="10" fill={dark} />
            <rect x="20" y="22" width="26" height="8" fill={body} />
            <rect x="24" y="13" width="22" height="5" fill={dark} />
            <rect x="29" y="18" width="3" height="4" fill={dark} />
            <rect x="39" y="18" width="3" height="4" fill={dark} />
            <rect x="44" y="14" width="3" height="3" fill={accent} />
            <rect x="46" y="23" width="32" height="4" fill={body} />
            <rect x="76" y="22" width="5" height="6" fill={accent} />
            <rect x="33" y="30" width="7" height="12" fill={dark} />
            <rect x="22" y="30" width="6" height="11" fill={grip} />
          </g>
        );
      case 'rifle':
        return (
          <g shapeRendering="crispEdges">
            <rect x="6" y="24" width="15" height="10" fill={weapon.key === 'ak47' ? grip : dark} />
            <rect x="21" y="20" width="28" height="11" fill={body} />
            <rect x="26" y="14" width="16" height="5" fill={dark} />
            <rect x="49" y="22" width="18" height="6" fill={weapon.key === 'ak47' ? grip : dark} />
            <rect x="67" y="23" width="11" height="4" fill={body} />
            <rect x="75" y="22" width="3" height="6" fill={accent} />
            <rect x="38" y="31" width="7" height="15" fill={accent} opacity={locked ? 0.35 : 0.85} />
            <rect x="24" y="31" width="7" height="12" fill={grip} />
          </g>
        );
      case 'bow':
        return (
          <g shapeRendering="crispEdges">
            <line x1="27" y1="8" x2="27" y2="48" stroke={locked ? '#334155' : '#E2E8F0'} strokeWidth="2" />
            <path d="M27 8 L40 15 L44 28 L40 41 L27 48" fill="none" stroke={accent} strokeWidth="5" />
            <rect x="14" y="26.5" width="48" height="3" fill={body} />
            <polygon points="62,22 76,28 62,34" fill={accent} />
          </g>
        );
      case 'blade':
      default:
        return (
          <g shapeRendering="crispEdges" transform="rotate(-38 42 28)">
            <rect x="30" y="23" width="36" height="9" fill={weapon.key === 'fire_sword' || weapon.key === 'cyber_blade' || weapon.key === 'lantern_blade' ? accent : body} />
            <polygon points="66,23 78,27.5 66,32" fill={weapon.key === 'fire_sword' || weapon.key === 'cyber_blade' || weapon.key === 'lantern_blade' ? accent : body} />
            <rect x="25" y="16" width="5" height="23" fill={dark} />
            <rect x="13" y="24" width="12" height="7" fill={grip} />
          </g>
        );
    }
  };

  return (
    <svg viewBox="0 0 86 56" className="h-full w-full overflow-visible" aria-hidden="true">
      {renderShape()}
    </svg>
  );
});
WeaponArtwork.displayName = 'WeaponArtwork';

interface WeaponRowData {
  spec: WeaponSpec;
  snippet: string;
  sub: SubFilter;
  owned: boolean;
  damage: number;
  range: number;
  level: number;
  dmgPct: number;
  rngPct: number;
  upgradeCost: number;
  isSecret: boolean;
}

interface WeaponCardProps {
  row: WeaponRowData;
  isShop: boolean;
  selected: boolean;
  copied: boolean;
  coins: number;
  onSelect: (key: string) => void;
  onCopy: (spec: WeaponSpec, snippet: string) => void;
  onUse: (spec: WeaponSpec, snippet: string) => void;
  onBuy?: (spec: WeaponSpec) => void;
  onUpgrade?: (spec: WeaponSpec) => void;
}

const WeaponCard = memo<WeaponCardProps>(({
  row,
  isShop,
  selected,
  copied,
  coins,
  onSelect,
  onCopy,
  onUse,
  onBuy,
  onUpgrade,
}) => {
  const { spec, snippet, owned, damage, range, level, dmgPct, rngPct, upgradeCost, isSecret } = row;
  const canUpgrade = isShop && owned && level < MAX_WEAPON_UPGRADE && coins >= upgradeCost;
  const canBuy = isShop && !owned && spec.cost > 0 && coins >= spec.cost;

  return (
    <div
      onClick={() => onSelect(spec.key)}
      className={`flex flex-col overflow-hidden rounded-lg border cursor-pointer transition-colors ${
        selected
          ? 'border-amber-400 bg-[#141C2B]'
          : owned
          ? 'border-[#243044] bg-[#101724] hover:border-[#3A4A64]'
          : 'border-[#1B2331] bg-[#0D121B]'
      }`}
    >
      {/* Artwork */}
      <div
        className="relative flex h-20 items-center justify-center border-b border-[#1D2636] px-6 py-2"
        style={{
          backgroundColor: owned ? '#0B111C' : '#080C13',
        }}
      >
        <div className="h-12 w-24">
          <WeaponArtwork weapon={spec} locked={!owned && !isShop} />
        </div>

        <span
          className={`absolute left-2 top-2 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
            isSecret
              ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
              : owned
              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
              : isShop
              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/35'
              : 'bg-slate-800 text-slate-400 border border-slate-700'
          }`}
        >
          {isSecret
            ? 'Secret'
            : owned
            ? level > 1
              ? `Lv.${level}`
              : 'Owned'
            : isShop
            ? `$${spec.cost}`
            : `W${spec.unlockWave}+`}
        </span>

        <span className="absolute right-2 top-2 rounded bg-[#070B12] border border-[#253042] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
          "{spec.codeName}"
        </span>
      </div>

      {/* Details */}
      <div className="flex flex-1 flex-col gap-2.5 p-3">
        <div>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white truncate">{spec.label}</h3>
            <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold shrink-0">
              {spec.ballistics === 'shotgun'
                ? 'buckshot'
                : spec.ballistics === 'sniper'
                ? 'crit 7t+'
                : spec.ballistics === 'explosive'
                ? 'splash'
                : row.sub}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400 line-clamp-1">{spec.description}</p>
        </div>

        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px]">
            <span className="w-7 font-mono text-slate-400">DMG</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-[#090D14]">
              <div
                className="h-full"
                style={{ width: `${dmgPct}%`, backgroundColor: owned ? '#34D399' : '#475569' }}
              />
            </div>
            <span className="w-7 text-right font-mono font-bold text-emerald-300 tabular-nums">
              {damage}
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px]">
            <span className="w-7 font-mono text-slate-400">RNG</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-[#090D14]">
              <div
                className="h-full"
                style={{ width: `${rngPct}%`, backgroundColor: owned ? '#38BDF8' : '#475569' }}
              />
            </div>
            <span className="w-7 text-right font-mono font-bold text-sky-300 tabular-nums">
              {range}
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-auto pt-1 flex items-center gap-1.5">
          {owned ? (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCopy(spec, snippet);
                }}
                className="flex items-center justify-center rounded border border-[#283347] bg-[#0B1018] px-2.5 py-1.5 text-[11px] text-slate-200 hover:border-slate-400 cursor-pointer"
                title="Copy code"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onUse(spec, snippet);
                }}
                className="flex flex-1 items-center justify-center gap-1 rounded bg-amber-500 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                <Code2 className="h-3 w-3" />
                <span>Use</span>
              </button>
              {isShop && onUpgrade && (
                <button
                  type="button"
                  disabled={!canUpgrade}
                  onClick={(e) => {
                    e.stopPropagation();
                    onUpgrade(spec);
                  }}
                  className="flex items-center justify-center gap-1 rounded border border-sky-500/50 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                  title={
                    level >= MAX_WEAPON_UPGRADE
                      ? 'Max level'
                      : `Upgrade to Lv.${level + 1} (+14% dmg, +0.4 range)`
                  }
                >
                  <ArrowUpCircle className="h-3 w-3" />
                  <span>{level >= MAX_WEAPON_UPGRADE ? 'MAX' : `$${upgradeCost}`}</span>
                </button>
              )}
            </>
          ) : isShop && onBuy && spec.cost > 0 ? (
            <button
              type="button"
              disabled={!canBuy}
              onClick={(e) => {
                e.stopPropagation();
                onBuy(spec);
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded bg-emerald-500 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-emerald-400 disabled:bg-[#182130] disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed"
            >
              <ShoppingCart className="h-3 w-3" />
              <span>{coins < spec.cost ? `Need $${spec.cost - coins}` : `Buy · $${spec.cost}`}</span>
            </button>
          ) : (
            <div className="flex w-full items-center justify-center gap-1.5 rounded border border-[#1E2736] bg-[#090D14] py-1.5 text-[11px] text-slate-500">
              <Lock className="h-3 w-3" />
              <span>{isShop ? 'Locked' : `Chest · Wave ${spec.unlockWave}+`}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
WeaponCard.displayName = 'WeaponCard';

export const ArmoryModal: React.FC<ArmoryModalProps> = ({
  viewMode,
  claimedWeapons,
  waveNumber,
  coins = 0,
  weaponUpgrades,
  onBuyWeapon,
  onUpgradeWeapon,
  onUseWeapon,
  onClose,
}) => {
  const isShop = viewMode === 'shop';
  const claimedSet = useMemo(() => new Set(claimedWeapons), [claimedWeapons]);

  // Precompute all weapon rows once when ownership/upgrades/mode changes
  const allRows = useMemo<WeaponRowData[]>(() => {
    return WEAPON_LIST.filter((w) => {
      if (w.key === 'fists') return false;
      if (w.key === 'lantern_blade' && !claimedSet.has('lantern_blade')) return false;
      if (!isShop && !claimedSet.has(w.key)) return false;
      return true;
    }).map((spec) => {
      const owned = claimedSet.has(spec.key);
      const eff = getUpgradedWeaponStats(spec, weaponUpgrades);
      return {
        spec,
        snippet: getWeaponSnippet(spec),
        sub: getWeaponSub(spec),
        owned,
        damage: eff.damage,
        range: eff.range,
        level: eff.level,
        dmgPct: Math.min(100, Math.round((eff.damage / MAX_DAMAGE) * 100)),
        rngPct: Math.min(100, Math.round((eff.range / MAX_RANGE) * 100)),
        upgradeCost: getUpgradeCost(spec, eff.level),
        isSecret: spec.key === 'lantern_blade',
      };
    });
  }, [claimedSet, isShop, weaponUpgrades]);

  const totalCatalogCount = useMemo(
    () => WEAPON_LIST.filter((w) => w.key !== 'fists' && (w.key !== 'lantern_blade' || claimedSet.has('lantern_blade'))).length,
    [claimedSet]
  );
  const ownedCount = useMemo(() => allRows.filter((r) => r.owned).length, [allRows]);

  const [subFilter, setSubFilter] = useState<SubFilter>('all');
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedKey, setSelectedKey] = useState<string>(() => allRows.find((r) => r.owned)?.spec.key ?? allRows[0]?.spec.key ?? 'sword');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRows.filter((row) => {
      if (subFilter !== 'all' && row.sub !== subFilter) return false;
      if (isShop && ownedOnly && !row.owned) return false;
      if (!q) return true;
      return (
        row.spec.label.toLowerCase().includes(q) ||
        row.spec.codeName.toLowerCase().includes(q) ||
        row.spec.description.toLowerCase().includes(q)
      );
    });
  }, [allRows, subFilter, isShop, ownedOnly, query]);

  const selectedRow = useMemo(
    () => allRows.find((r) => r.spec.key === selectedKey) ?? allRows[0],
    [allRows, selectedKey]
  );

  const handleSelect = useCallback((key: string) => {
    retroAudio.playClick();
    setSelectedKey(key);
  }, []);

  const handleCopy = useCallback((spec: WeaponSpec, snippet: string) => {
    navigator.clipboard?.writeText(snippet).catch(() => {});
    retroAudio.playClick();
    setCopiedKey(spec.key);
    window.setTimeout(() => {
      setCopiedKey((curr) => (curr === spec.key ? null : curr));
    }, 1400);
  }, []);

  const handleUse = useCallback(
    (spec: WeaponSpec, snippet: string) => {
      retroAudio.playEquip();
      onUseWeapon(spec, snippet);
    },
    [onUseWeapon]
  );

  const handleBuy = useCallback(
    (spec: WeaponSpec) => {
      if (!onBuyWeapon) return;
      retroAudio.playUnlock();
      onBuyWeapon(spec);
    },
    [onBuyWeapon]
  );

  const handleUpgrade = useCallback(
    (spec: WeaponSpec) => {
      if (!onUpgradeWeapon) return;
      retroAudio.playUnlock();
      onUpgradeWeapon(spec);
    },
    [onUpgradeWeapon]
  );

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/82 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          retroAudio.playClick();
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isShop ? 'Gun Shop & Upgrades' : 'Guns Inventory'}
        className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#2A3447] bg-[#0B1018]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#1E2736] bg-[#111722] px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-500/35 bg-amber-500/10 text-amber-400">
              {isShop ? <ShoppingCart className="h-4 w-4" /> : <Crosshair className="h-4 w-4" />}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-bold text-white tracking-tight">
                  {isShop ? 'Gun Shop & Upgrades' : 'Guns Inventory'}
                </h2>
                <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300 tabular-nums">
                  {isShop ? `${ownedCount} / ${totalCatalogCount} Owned` : `${ownedCount} Owned`}
                </span>
                {isShop && (
                  <span className="flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                    <Coins className="h-3 w-3" />
                    {coins}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                {isShop
                  ? `Between levels — buy guns or upgrade owned gear up to Lv.${MAX_WEAPON_UPGRADE}.`
                  : `Stage ${waveNumber} — your equipped arsenal. Visit the Shop between levels to buy or upgrade.`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              retroAudio.playClick();
              onClose();
            }}
            aria-label="Close"
            className="rounded-lg border border-[#263042] bg-[#0B1018] p-2 text-slate-400 hover:border-slate-500 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Clean Filters */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#1A2230] bg-[#0E141F] px-6 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {TABS.map((tab) => {
              const active = subFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    retroAudio.playClick();
                    setSubFilter(tab.id);
                  }}
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                    active
                      ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                      : 'border-[#232D3F] bg-[#131A26] text-slate-300 hover:border-[#3A475E] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <label className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search guns..."
                className="w-36 rounded-md border border-[#232D3F] bg-[#0A0F17] py-1.5 pl-8 pr-2.5 text-xs text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </label>

            {isShop && (
              <button
                type="button"
                onClick={() => {
                  retroAudio.playClick();
                  setOwnedOnly((p) => !p);
                }}
                className={`rounded-md border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer ${
                  ownedOnly
                    ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                    : 'border-[#232D3F] bg-[#131A26] text-slate-400 hover:text-slate-200'
                }`}
              >
                Owned
              </button>
            )}
          </div>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto p-5" style={{ contain: 'content' }}>
          {filteredRows.length === 0 ? (
            <div className="flex h-40 flex-col items-center justify-center rounded-lg border border-dashed border-[#243043] text-center">
              <p className="text-sm font-medium text-slate-300">No matching weapons</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredRows.map((row) => (
                <WeaponCard
                  key={row.spec.key}
                  row={row}
                  isShop={isShop}
                  selected={selectedRow?.spec.key === row.spec.key}
                  copied={copiedKey === row.spec.key}
                  coins={coins}
                  onSelect={handleSelect}
                  onCopy={handleCopy}
                  onUse={handleUse}
                  onBuy={isShop ? handleBuy : undefined}
                  onUpgrade={isShop ? handleUpgrade : undefined}
                />
              ))}
            </div>
          )}
        </div>

        {/* Quick Code Strip */}
        {selectedRow && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1E2736] bg-[#111722] px-6 py-3">
            <div className="flex flex-wrap items-center gap-3 min-w-0 text-xs">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: selectedRow.owned ? selectedRow.spec.accentColor : '#475569' }}
              />
              <span className="font-bold text-white whitespace-nowrap">{selectedRow.spec.label}</span>
              <code className="rounded border border-[#243043] bg-[#090D14] px-2.5 py-1 font-mono text-[11px] text-amber-200 truncate">
                {selectedRow.snippet}
              </code>
              <code className="hidden md:inline rounded border border-[#1E2736] bg-[#090D14] px-2 py-1 font-mono text-[11px] text-sky-300">
                bestGun()
              </code>
            </div>

            {selectedRow.owned && (
              <button
                type="button"
                onClick={() => handleUse(selectedRow.spec, selectedRow.snippet)}
                className="flex items-center gap-1.5 rounded bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer shrink-0"
              >
                <Code2 className="h-3.5 w-3.5" />
                <span>Insert Into Editor</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
