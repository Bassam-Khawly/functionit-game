import React, { useEffect, useState } from 'react';
import { Check, Coins, Lock, Play, ShoppingCart, Trophy, X } from 'lucide-react';
import { retroAudio } from '../game/audio';
import { DIFFICULTY_CONFIGS, LevelsProgress, MAX_LEVEL } from '../game/progression';
import { Difficulty } from '../game/types';

interface LevelSelectModalProps {
  progress: LevelsProgress;
  onSelectDifficulty: (diff: Difficulty) => void;
  onStartLevel: (level: number) => void;
  onOpenShop: () => void;
  onClose: () => void;
}

const TIERS = [
  { label: '1–20', start: 1, end: 20 },
  { label: '21–40', start: 21, end: 40 },
  { label: '41–60', start: 41, end: 60 },
  { label: '61–80', start: 61, end: 80 },
  { label: '81–100', start: 81, end: 100 },
];

export const LevelSelectModal: React.FC<LevelSelectModalProps> = ({
  progress,
  onSelectDifficulty,
  onStartLevel,
  onOpenShop,
  onClose,
}) => {
  const initialTier = Math.min(4, Math.floor((progress.unlockedLevel - 1) / 20));
  const [tierIdx, setTierIdx] = useState(initialTier);
  const completedSet = new Set(progress.completedLevels);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const tier = TIERS[tierIdx];
  const levels = Array.from({ length: tier.end - tier.start + 1 }, (_, i) => tier.start + i);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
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
        aria-label="Levels Mode"
        className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#2A3447] bg-[#0B1018] shadow-2xl"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2736] bg-[#111722] px-6 py-4">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold text-white tracking-tight">Levels Mode</h2>
              <span className="rounded border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-300 tabular-nums">
                {progress.completedLevels.length} / {MAX_LEVEL}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Clear levels to earn coins, buy guns, and upgrade gear up to Lv.5.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="flex items-center gap-1.5 rounded border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 font-mono text-xs font-bold text-amber-300 tabular-nums">
              <Coins className="h-3.5 w-3.5" />
              {progress.coins}
            </span>
            <button
              type="button"
              onMouseEnter={() => retroAudio.playHoverTick()}
              onClick={() => {
                retroAudio.playClick();
                onOpenShop();
              }}
              className="flex items-center gap-1.5 rounded bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              <span>Shop</span>
            </button>
            <button
              type="button"
              onClick={() => {
                retroAudio.playClick();
                onClose();
              }}
              aria-label="Close levels"
              className="rounded border border-[#263042] bg-[#0B1018] p-1.5 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Difficulty & Tier Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1A2230] bg-[#0E141F] px-6 py-3">
          <div className="flex items-center gap-1.5">
            {TIERS.map((t, idx) => (
              <button
                key={t.label}
                type="button"
                onMouseEnter={() => retroAudio.playHoverTick()}
                onClick={() => {
                  retroAudio.playClick();
                  setTierIdx(idx);
                }}
                className={`rounded border px-2.5 py-1 font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                  tierIdx === idx
                    ? 'border-sky-400 bg-sky-500/15 text-sky-200'
                    : 'border-[#232D3F] bg-[#131A26] text-slate-400 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => {
              const cfg = DIFFICULTY_CONFIGS[d];
              const active = progress.difficulty === d;
              return (
                <button
                  key={d}
                  type="button"
                  onMouseEnter={() => retroAudio.playHoverTick()}
                  onClick={() => {
                    retroAudio.playClick();
                    onSelectDifficulty(d);
                  }}
                  className={`rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#182235] text-white'
                      : 'border-[#232D3F] bg-[#101622] text-slate-400 hover:text-slate-200'
                  }`}
                  style={active ? { borderColor: cfg.accent, color: cfg.accent } : undefined}
                >
                  {cfg.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 5x4 Level Grid */}
        <div className="flex-1 overflow-y-auto p-5">
          <div className="grid grid-cols-4 sm:grid-cols-5 gap-2.5">
            {levels.map((lv) => {
              const unlocked = lv <= progress.unlockedLevel;
              const done = completedSet.has(lv);
              const isBoss = lv % 10 === 0;
              return (
                <button
                  key={lv}
                  type="button"
                  disabled={!unlocked}
                  onMouseEnter={() => {
                    if (unlocked) retroAudio.playHoverTick();
                  }}
                  onClick={() => {
                    retroAudio.playClick();
                    onStartLevel(lv);
                  }}
                  className={`relative flex h-16 flex-col items-center justify-center rounded-lg border font-mono transition-all ${
                    !unlocked
                      ? 'border-[#1A2230] bg-[#090D14] text-slate-600 cursor-not-allowed'
                      : done
                      ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-200 hover:border-emerald-400 cursor-pointer'
                      : isBoss
                      ? 'border-rose-500/55 bg-rose-500/10 text-rose-200 hover:border-rose-400 cursor-pointer'
                      : 'border-[#263248] bg-[#111827] text-white hover:border-amber-400 hover:bg-[#162034] cursor-pointer'
                  }`}
                >
                  <span className="text-base font-extrabold tabular-nums">{lv}</span>
                  <span className="text-[10px] uppercase tracking-wider opacity-75">
                    {!unlocked ? (
                      <Lock className="h-3 w-3" />
                    ) : done ? (
                      <span className="flex items-center gap-0.5 text-emerald-300">
                        <Check className="h-2.5 w-2.5" />
                        Done
                      </span>
                    ) : isBoss ? (
                      <span className="flex items-center gap-0.5 text-rose-300">
                        <Trophy className="h-2.5 w-2.5" />
                        Boss
                      </span>
                    ) : (
                      <span className="flex items-center gap-0.5 text-amber-300">
                        <Play className="h-2.5 w-2.5 fill-current" />
                        Play
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
