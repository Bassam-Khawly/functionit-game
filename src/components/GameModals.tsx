import React from 'react';
import {
  BookOpen,
  Coins,
  Film,
  FlaskConical,
  GraduationCap,
  Heart,
  Layers,
  LogOut,
  Play,
  RotateCcw,
  ShieldAlert,
  ShoppingCart,
  Trophy,
  User,
} from 'lucide-react';
import { retroAudio } from '../game/audio';
import { DIFFICULTY_CONFIGS } from '../game/progression';
import { Difficulty, GameMode, HighScoreData } from '../game/types';
import { FINAL_WAVE } from '../game/waves';
import menuBackdrop from '../assets/images/menu-backdrop.jpg';

interface TitleScreenProps {
  onStartStory: () => void;
  onOpenLevels: () => void;
  onStartTraining: () => void;
  onOpenFunctionLab: () => void;
  onOpenProfile: () => void;
  highScores: HighScoreData;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStartStory,
  onOpenLevels,
  onStartTraining,
  onOpenProfile,
  highScores,
}) => {
  const [imgError, setImgError] = React.useState(false);
  const [hoveredId, setHoveredId] = React.useState<string>('story');

  const menuItems: {
    id: string;
    label: string;
    onClick: () => void;
    primary?: boolean;
  }[] = [
    {
      id: 'story',
      label: 'Story Mode',
      onClick: onStartStory,
      primary: true,
    },
    {
      id: 'levels',
      label: 'Levels',
      onClick: onOpenLevels,
    },
    {
      id: 'training',
      label: 'Training Ground',
      onClick: onStartTraining,
    },
    {
      id: 'settings',
      label: 'Settings',
      onClick: onOpenProfile,
    },
  ];

  return (
    <div className="relative flex h-screen w-screen flex-col justify-between overflow-hidden bg-[#060911]">
      {!imgError ? (
        <img
          src={menuBackdrop}
          alt="Twilight pixel-art fortress archway lit by a warm brazier"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="absolute inset-0 h-full w-full object-cover object-right pixel-canvas scale-[1.01]"
        />
      ) : (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_78%_58%,#1F2937_0%,#060911_70%)]" />
      )}

      {/* Measured contrast scrim so left typography reads crisply over the twilight sky */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050810]/92 via-[#050810]/62 to-transparent" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050810]/85 via-transparent to-[#050810]/35" />

      {/* Subtle warm brazier embers drifting upward */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {[
          { left: '62%', bottom: '28%', delay: '0s', dur: '5.5s' },
          { left: '65%', bottom: '34%', delay: '1.3s', dur: '6.2s' },
          { left: '60%', bottom: '24%', delay: '2.4s', dur: '4.8s' },
          { left: '68%', bottom: '30%', delay: '0.7s', dur: '6.8s' },
          { left: '57%', bottom: '22%', delay: '3.1s', dur: '5.9s' },
          { left: '71%', bottom: '38%', delay: '1.9s', dur: '7.1s' },
        ].map((e, i) => (
          <span
            key={i}
            className="absolute h-1 w-1 rounded-[1px] bg-amber-300/80 animate-pulse"
            style={{
              left: e.left,
              bottom: e.bottom,
              animationDelay: e.delay,
              animationDuration: e.dur,
              boxShadow: '0 0 8px rgba(251, 191, 36, 0.8)',
            }}
          />
        ))}
      </div>

      {/* Spacer to keep title menu balanced vertically */}
      <div className="relative z-10 h-12" aria-hidden="true" />

      {/* Atmospheric Story-Game Stacked Title Menu */}
      <main className="relative z-10 flex max-w-xl flex-col items-start px-10 md:px-20">
        <h1
          className="font-bold tracking-tight text-slate-50 leading-[0.98]"
          style={{
            fontFamily: "'Cinzel', 'Bricolage Grotesque', Georgia, serif",
            fontSize: 'clamp(3.2rem, 6.2vw, 5.2rem)',
            textShadow: '0 8px 36px rgba(0, 0, 0, 0.65)',
          }}
        >
          Function<span className="text-amber-400">IT</span>
        </h1>

        <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-slate-300/90">
          Write the code. Survive the night.
        </p>

        {/* Quiet thin hairline rule */}
        <div className="my-7 h-px w-48 bg-gradient-to-r from-amber-400/70 via-amber-200/20 to-transparent" />

        {/* Unboxed stacked story-game menu choices */}
        <nav
          aria-label="Main Menu"
          className="flex flex-col items-start gap-2"
          onMouseLeave={() => setHoveredId('story')}
        >
          {menuItems.map((item) => {
            const active = hoveredId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  retroAudio.playClick();
                  item.onClick();
                }}
                onMouseEnter={() => {
                  if (hoveredId !== item.id) retroAudio.playHoverTick();
                  setHoveredId(item.id);
                }}
                onFocus={() => {
                  if (hoveredId !== item.id) retroAudio.playHoverTick();
                  setHoveredId(item.id);
                }}
                className="group flex items-baseline gap-3 py-1.5 text-left transition-all duration-150 focus-visible:outline-none cursor-pointer"
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-2 w-2 rotate-45 transition-all duration-150 ${
                    active
                      ? 'bg-amber-400 opacity-100 scale-100 shadow-[0_0_10px_rgba(251,191,36,0.9)]'
                      : 'bg-slate-500 opacity-0 scale-75'
                  }`}
                />
                <span
                  className={`text-xl md:text-2xl tracking-wide transition-all duration-150 whitespace-nowrap ${
                    active
                      ? 'text-white translate-x-1 font-semibold'
                      : item.primary
                      ? 'text-slate-100/95 font-medium'
                      : 'text-slate-300/80 font-normal'
                  }`}
                  style={{ fontFamily: "'Bricolage Grotesque', sans-serif" }}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

      </main>

      {/* Quiet Story-Game Footer */}
      <footer className="relative z-10 flex flex-wrap items-center justify-between gap-4 px-10 md:px-20 pb-7 text-xs text-slate-400/80 tabular-nums">
        <span>
          FunctionIT
          {highScores.bestWave > 0 && ` · Best Wave ${highScores.bestWave} · ${highScores.bestScore} pts`}
        </span>
      </footer>
    </div>
  );
};

interface PauseModalProps {
  waveNumber: number;
  biomeName: string;
  hp: number;
  maxHp: number;
  potions: number;
  kills: number;
  score: number;
  onResume: () => void;
  onWatchReplay: () => void;
  onRestartWave: () => void;
  onRestart: () => void;
  onStartTraining: () => void;
  onOpenFunctionLab: () => void;
  onOpenProfile: () => void;
  onQuit: () => void;
  hasReplaySteps: boolean;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  waveNumber,
  biomeName,
  hp,
  maxHp,
  potions,
  kills,
  score,
  onResume,
  onWatchReplay,
  onRestartWave,
  onRestart,
  onStartTraining,
  onOpenFunctionLab,
  onOpenProfile,
  onQuit,
  hasReplaySteps,
}) => {
  const hpPct = Math.max(0, Math.min(100, Math.round((hp / maxHp) * 100)));
  const isTraining = waveNumber === 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-md overflow-hidden rounded-lg border border-[#242E3F] bg-[#0F1520] shadow-2xl">
        {/* Header & Vital Strip */}
        <div className="border-b border-[#1E2736] bg-[#141C2A] px-6 py-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-amber-400">
                {isTraining ? 'Training Ground' : `Wave ${waveNumber} · ${biomeName}`}
              </p>
              <h2 className="mt-0.5 text-2xl font-bold tracking-tight text-white">Paused</h2>
            </div>
            <span className="font-mono text-xs text-slate-400 border border-[#2A3446] bg-[#0D131D] rounded px-2 py-1">
              Esc
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span className="flex items-center gap-1.5 text-slate-300">
                <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-400" />
                <span>Health</span>
              </span>
              <span className="font-mono font-semibold text-white">
                {hp} / {maxHp}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-sm bg-[#090D14]">
              <div
                className={`h-full transition-all duration-200 ${
                  hpPct > 55 ? 'bg-emerald-500' : hpPct > 28 ? 'bg-amber-400' : 'bg-rose-500'
                }`}
                style={{ width: `${hpPct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 divide-x divide-[#242E3F] border-t border-[#222B3B] pt-3 text-center font-mono tabular-nums">
            <div>
              <div className="text-[11px] text-slate-400 font-sans">Extra Heals</div>
              <div className="text-sm font-bold text-emerald-300">{potions}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400 font-sans">Kills</div>
              <div className="text-sm font-bold text-white">{kills}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400 font-sans">Score</div>
              <div className="text-sm font-bold text-amber-300">{score}</div>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="p-5 space-y-3">
          <button
            type="button"
            onMouseEnter={() => retroAudio.playHoverTick()}
            onClick={onResume}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-amber-500 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-amber-400 active:scale-[0.99] transition-all cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Resume Game</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onMouseEnter={() => retroAudio.playHoverTick()}
              onClick={onOpenFunctionLab}
              className="flex items-center justify-center gap-2 rounded-md border border-[#242E3F] bg-[#0B1018] px-3 py-2.5 text-xs font-medium text-sky-200 hover:border-sky-500/60 hover:bg-[#121A28] transition-colors whitespace-nowrap cursor-pointer"
            >
              <FlaskConical className="h-4 w-4 text-sky-400" />
              <span>Function Studio</span>
            </button>
            <button
              type="button"
              onMouseEnter={() => retroAudio.playHoverTick()}
              onClick={onOpenProfile}
              className="flex items-center justify-center gap-2 rounded-md border border-[#242E3F] bg-[#0B1018] px-3 py-2.5 text-xs font-medium text-slate-100 hover:border-amber-500/60 hover:bg-[#121A28] transition-colors whitespace-nowrap cursor-pointer"
            >
              <User className="h-4 w-4 text-amber-400" />
              <span>Settings &amp; Skin</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onMouseEnter={() => retroAudio.playHoverTick()}
              onClick={onRestartWave}
              className="flex items-center justify-center gap-2 rounded-md border border-[#242E3F] bg-[#0B1018] px-3 py-2.5 text-xs font-medium text-slate-200 hover:border-amber-500/50 hover:bg-[#121A28] transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
              <span>{isTraining ? 'Reset Lesson' : 'Restart Wave'}</span>
            </button>
            <button
              type="button"
              onMouseEnter={() => retroAudio.playHoverTick()}
              onClick={onStartTraining}
              className="flex items-center justify-center gap-2 rounded-md border border-[#242E3F] bg-[#0B1018] px-3 py-2.5 text-xs font-medium text-slate-200 hover:border-sky-500/50 hover:bg-[#121A28] transition-colors whitespace-nowrap cursor-pointer"
            >
              <GraduationCap className="h-4 w-4 text-sky-400" />
              <span>Training Ground</span>
            </button>
          </div>

          {hasReplaySteps && (
            <button
              type="button"
              onMouseEnter={() => retroAudio.playHoverTick()}
              onClick={onWatchReplay}
              className="flex w-full items-center justify-center gap-2 rounded-md border border-[#242E3F] bg-[#0B1018] px-3 py-2.5 text-xs font-medium text-slate-200 hover:border-amber-500/50 hover:bg-[#121A28] transition-colors cursor-pointer"
            >
              <Film className="h-4 w-4 text-amber-400" />
              <span>Watch Replay</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5 border-t border-[#1E2736] pt-3">
            <button
              type="button"
              onMouseEnter={() => retroAudio.playHoverTick()}
              onClick={onRestart}
              className="flex items-center justify-center gap-1.5 rounded-md border border-[#2A3446] bg-[#141C2A] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#1B2536] transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>New Run</span>
            </button>
            <button
              type="button"
              onMouseEnter={() => retroAudio.playHoverTick()}
              onClick={onQuit}
              className="flex items-center justify-center gap-1.5 rounded-md border border-rose-800/60 bg-rose-950/30 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-900/45 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Quit to Menu</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface WaveClearModalProps {
  mode: GameMode;
  waveNumber: number;
  biomeName: string;
  nextBiomeName: string;
  kills: number;
  score: number;
  coinsEarned?: number;
  onNextWave: () => void;
  onOpenShop?: () => void;
  onWatchReplay: () => void;
}

export const WaveClearModal: React.FC<WaveClearModalProps> = ({
  mode,
  waveNumber,
  biomeName,
  nextBiomeName,
  kills,
  score,
  coinsEarned = 0,
  onNextWave,
  onOpenShop,
  onWatchReplay,
}) => {
  const isLevels = mode === 'levels';
  const isFinalStoryWave = !isLevels && waveNumber === FINAL_WAVE - 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-md overflow-hidden rounded-lg border border-[#242E3F] bg-[#0F1520] shadow-2xl">
        <div className="border-b border-[#1E2736] bg-[#141C2A] px-6 py-5 flex items-start gap-3.5">
          <Trophy className="h-6 w-6 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-white tracking-tight">
              {isLevels ? `Level ${waveNumber} Cleared` : `Wave ${waveNumber} Cleared`}
            </h2>
            <p className="text-sm text-slate-300">
              {biomeName} secured. Next:{' '}
              <span className="text-amber-300 font-medium">
                {isFinalStoryWave ? `Final Wave · ${nextBiomeName}` : isLevels ? `Level ${waveNumber + 1}` : nextBiomeName}
              </span>
            </p>
            {isLevels && coinsEarned > 0 && (
              <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <Coins className="h-3.5 w-3.5" />
                <span>+{coinsEarned} coins earned</span>
              </p>
            )}
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 divide-x divide-[#242E3F] border border-[#222B3B] rounded-md bg-[#0B1018] py-3 text-center font-mono tabular-nums">
            <div>
              <div className="text-[11px] font-sans text-slate-400">Kills</div>
              <div className="text-base font-bold text-white">{kills}</div>
            </div>
            <div>
              <div className="text-[11px] font-sans text-slate-400">Score</div>
              <div className="text-base font-bold text-amber-300">{score}</div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {isLevels && onOpenShop ? (
              <button
                type="button"
                onClick={onOpenShop}
                className="flex flex-1 items-center justify-center gap-2 rounded-md border border-sky-500/50 bg-sky-500/15 px-4 py-2.5 text-sm font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer whitespace-nowrap"
              >
                <ShoppingCart className="h-4 w-4" />
                <span>Shop</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onWatchReplay}
                className="flex flex-1 items-center justify-center gap-2 rounded-md border border-[#2A3446] bg-[#0B1018] px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-[#141C2A] cursor-pointer whitespace-nowrap"
              >
                <Film className="h-4 w-4 text-amber-400" />
                <span>Replay</span>
              </button>
            )}
            <button
              type="button"
              onClick={onNextWave}
              className="flex flex-1 items-center justify-center gap-2 rounded-md bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 cursor-pointer whitespace-nowrap"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{isLevels ? 'Next Level' : isFinalStoryWave ? 'Final Wave' : 'Next Wave'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  mode?: GameMode;
  waveNumber: number;
  biomeName: string;
  kills: number;
  score: number;
  totalSteps: number;
  onOpenShop?: () => void;
  onWatchReplay: () => void;
  onRestart: () => void;
  onQuit: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  mode = 'story',
  waveNumber,
  biomeName,
  kills,
  score,
  totalSteps,
  onOpenShop,
  onWatchReplay,
  onRestart,
  onQuit,
}) => {
  const isLevels = mode === 'levels';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-md overflow-hidden rounded-lg border border-rose-900/60 bg-[#0F1520] shadow-2xl">
        <div className="border-b border-[#1E2736] bg-[#191520] px-6 py-5 flex items-start gap-3.5">
          <ShieldAlert className="h-6 w-6 text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-white tracking-tight">
              {isLevels ? `Level ${waveNumber} Failed` : 'Bassam Fell'}
            </h2>
            <p className="text-sm text-slate-300">
              {isLevels ? `Level ${waveNumber}` : `Wave ${waveNumber}`} · {biomeName} · {totalSteps} coded turns
            </p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 divide-x divide-[#242E3F] border border-[#222B3B] rounded-md bg-[#0B1018] py-3 text-center font-mono tabular-nums">
            <div>
              <div className="text-[11px] font-sans text-slate-400">Kills</div>
              <div className="text-base font-bold text-white">{kills}</div>
            </div>
            <div>
              <div className="text-[11px] font-sans text-slate-400">Score</div>
              <div className="text-base font-bold text-amber-300">{score}</div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-2.5">
              {isLevels && onOpenShop ? (
                <button
                  type="button"
                  onClick={onOpenShop}
                  className="flex flex-1 items-center justify-center gap-2 rounded-md border border-sky-500/50 bg-sky-500/15 px-4 py-2.5 text-sm font-semibold text-sky-200 hover:bg-sky-500/25 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ShoppingCart className="h-4 w-4" />
                  <span>Shop</span>
                </button>
              ) : (
                totalSteps > 0 && (
                  <button
                    type="button"
                    onClick={onWatchReplay}
                    className="flex flex-1 items-center justify-center gap-2 rounded-md border border-[#2A3446] bg-[#0B1018] px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-[#141C2A] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Film className="h-4 w-4 text-amber-400" />
                    <span>Replay</span>
                  </button>
                )
              )}
              <button
                type="button"
                onClick={onRestart}
                className="flex flex-1 items-center justify-center gap-2 rounded-md bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{isLevels ? 'Retry Level' : 'Play Again'}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={onQuit}
              className="flex w-full items-center justify-center gap-2 rounded-md border border-[#242E3F] bg-transparent px-4 py-2 text-xs font-medium text-slate-300 hover:text-white hover:border-rose-700/60 transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Quit to Menu</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
