import React from 'react';
import { FastForward, Pause, Play, RotateCcw, X } from 'lucide-react';
import { ReplayStepRecord } from '../game/types';

interface ReplayBarProps {
  records: ReplayStepRecord[];
  currentIndex: number;
  isPlaying: boolean;
  speed: number;
  onTogglePlay: () => void;
  onChangeSpeed: (speed: number) => void;
  onRestartReplay: () => void;
  onExitReplay: () => void;
}

export const ReplayBar: React.FC<ReplayBarProps> = ({
  records,
  currentIndex,
  isPlaying,
  speed,
  onTogglePlay,
  onChangeSpeed,
  onRestartReplay,
  onExitReplay,
}) => {
  const activeStep = records[Math.min(currentIndex, Math.max(0, records.length - 1))];
  const total = records.length;
  const displayStepNum = Math.min(currentIndex + 1, total);

  return (
    <div className="flex h-full w-full flex-col border-l border-[#262C36] bg-[#11161E] text-[#E6EDF3]">
      <div className="flex items-center justify-between border-b border-[#262C36] bg-[#161B22] px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-amber-400">Full Run Replay</h2>
          <p className="text-xs text-slate-400 tabular-nums">
            Step {displayStepNum} of {total} · Wave {activeStep?.waveNumber ?? 1}
          </p>
        </div>
        <button
          type="button"
          onClick={onExitReplay}
          className="flex items-center gap-1.5 rounded border border-[#2D3440] bg-[#0D1117] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#1E2530] transition-colors whitespace-nowrap"
        >
          <X className="h-3.5 w-3.5" />
          <span>Exit Replay</span>
        </button>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between border-b border-[#262C36] bg-[#141922] px-4 py-3 gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePlay}
            className="flex items-center gap-1.5 rounded bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <button
            type="button"
            onClick={onRestartReplay}
            className="flex items-center gap-1.5 rounded border border-[#2D3440] bg-[#0D1117] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#1E2530] transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>From Start</span>
          </button>
        </div>

        <div className="flex items-center gap-1 rounded border border-[#2D3440] bg-[#0D1117] p-1">
          <FastForward className="h-3.5 w-3.5 text-slate-500 mx-1" />
          {[1, 2, 4].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onChangeSpeed(s)}
              className={`rounded px-2 py-1 font-mono text-xs transition-colors ${
                speed === s
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>

      {/* Step Timeline List */}
      <div className="flex-1 overflow-y-auto bg-[#0D1117] p-3 space-y-2">
        {records.map((rec, idx) => {
          const isCurrent = idx === currentIndex;
          const isDone = idx < currentIndex;
          return (
            <div
              key={`${rec.waveNumber}_${rec.stepNumber}_${idx}`}
              className={`rounded border p-2.5 font-mono text-xs transition-colors ${
                isCurrent
                  ? 'border-amber-500/80 bg-amber-500/10 text-amber-100'
                  : isDone
                  ? 'border-[#1E242E] bg-[#131820] text-slate-400'
                  : 'border-[#1A2029] bg-[#0F141B] text-slate-500'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className={isCurrent ? 'text-amber-400 font-semibold' : 'text-slate-500'}>
                  Wave {rec.waveNumber} · Step {rec.stepNumber}
                </span>
                {isCurrent && <span className="text-amber-400">Executing</span>}
              </div>
              <pre className="whitespace-pre-wrap text-xs leading-relaxed">{rec.code}</pre>
            </div>
          );
        })}
      </div>
    </div>
  );
};
