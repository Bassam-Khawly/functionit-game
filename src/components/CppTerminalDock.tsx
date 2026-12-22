import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronRight,
  FileCode2,
  FlaskConical,
  Play,
  RotateCcw,
  ScrollText,
  Trash2,
} from 'lucide-react';
import {
  CppVariable,
  CustomFunctionDef,
  EnemyState,
  HeroState,
  TerminalLogEntry,
} from '../game/types';
import {
  buildCallFromSignature,
  parseFunctionSignature,
} from '../game/customFunctions';
import { GRID_HEIGHT } from '../game/waves';
import { AutocompleteItem, CppCodeEditor } from './CppCodeEditor';

function checkQuickSyntax(source: string): string | null {
  if (!source.trim()) return null;
  let braces = 0;
  let parens = 0;
  let inStr: string | null = null;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1];
    if (!inStr && ch === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') i++;
      continue;
    }
    if (inStr) {
      if (ch === '\\') { i++; continue; }
      if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'") inStr = ch;
    else if (ch === '{') braces++;
    else if (ch === '}') braces--;
    else if (ch === '(') parens++;
    else if (ch === ')') parens--;
    if (braces < 0) return 'Extra closing brace "}"';
    if (parens < 0) return 'Extra closing parenthesis ")"';
  }
  if (inStr) return `Unclosed quote ${inStr}`;
  if (braces > 0) return `Missing ${braces} closing "}"`;
  if (parens > 0) return `Missing ${parens} closing ")"`;
  return null;
}

interface CppTerminalDockProps {
  code: string;
  onCodeChange: (next: string) => void;
  onRunStep: (codeToRun?: string) => void;
  onWaitTurn: () => void;
  isAnimating: boolean;
  isDisabled: boolean;
  hero: HeroState;
  enemies: EnemyState[];
  variables: Record<string, CppVariable>;
  logs: TerminalLogEntry[];
  commandHistory: string[];
  customFunctions: CustomFunctionDef[];
  editorFontSize: number;
  isTraining: boolean;
  onClearLogs: () => void;
  onOpenFunctionLab: () => void;
}

const SNIPPETS = [
  {
    label: 'for',
    code: `for (int i = 0; i < enemies.size(); i++) {\n  if (enemy[i].alive) {\n    if (enemy[i].distance < 2) {\n      moveAway(enemy[i], 2);\n    } else {\n      shoot("arrow", enemy[i]);\n    }\n  }\n}`,
  },
  {
    label: 'shoot',
    code: `string a = "arrow";\nshoot(a, enemy[0]);`,
  },
  {
    label: 'if',
    code: `if (enemy[0].distance < 2) {\n  moveAway(enemy[0], 2);\n} else {\n  shoot("arrow", enemy[0]);\n}`,
  },
  {
    label: 'move',
    code: `move(2, 0);`,
  },
];

const EXAMPLES = [
  {
    title: 'Distance: Move or Shoot',
    code: `for (int i = 0; i < enemies.size(); i++) {
  if (!enemy[i].alive) continue;
  if (enemy[i].distance < 2) {
    moveAway(enemy[i], 2);
  } else {
    shoot("arrow", enemy[i]);
  }
}`,
  },
  {
    title: 'Open Chest & Switch Weapon',
    code: `move(2, 0);
if (hasWeapon("pistol")) {
  shoot("pistol", enemy[0]);
} else {
  shoot("arrow", enemy[0]);
}`,
  },
  {
    title: 'Smart Custom Function',
    code: `void smartFight(gun w, target e) {
  if (!isAlive(e)) return;
  if (e.distance < 2) {
    moveAway(e, 2);
  } else {
    shoot(w, e);
  }
}

smartFight("arrow", nearestEnemy());`,
  },
];

export const CppTerminalDock: React.FC<CppTerminalDockProps> = ({
  code,
  onCodeChange,
  onRunStep,
  onWaitTurn,
  isAnimating,
  isDisabled,
  hero,
  enemies,
  variables,
  logs,
  commandHistory,
  customFunctions,
  editorFontSize,
  isTraining,
  onClearLogs,
  onOpenFunctionLab,
}) => {
  const [activeTab, setActiveTab] = useState<'code' | 'output' | 'docs'>('code');
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const logEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!isTraining && activeTab === 'docs') {
      setActiveTab('code');
    }
  }, [isTraining, activeTab]);

  useEffect(() => {
    if (activeTab === 'output') {
      logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, activeTab]);

  const insertAtCursor = (snippet: string) => {
    setActiveTab('code');
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) {
        onCodeChange(code ? `${code}\n${snippet}` : snippet);
        return;
      }
      const start = el.selectionStart ?? code.length;
      const end = el.selectionEnd ?? code.length;
      const next = code.slice(0, start) + snippet + code.slice(end);
      onCodeChange(next);
      requestAnimationFrame(() => {
        el.focus();
        const pos = start + snippet.length;
        el.setSelectionRange(pos, pos);
      });
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!isAnimating && !isDisabled) {
        setHistoryIdx(-1);
        onRunStep();
      }
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart ?? code.length;
      const end = el.selectionEnd ?? code.length;
      const next = code.slice(0, start) + '  ' + code.slice(end);
      onCodeChange(next);
      requestAnimationFrame(() => el.setSelectionRange(start + 2, start + 2));
      return;
    }

    if (!code.includes('\n') && commandHistory.length > 0) {
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        const nextIdx = Math.min(commandHistory.length - 1, historyIdx + 1);
        setHistoryIdx(nextIdx);
        onCodeChange(commandHistory[commandHistory.length - 1 - nextIdx]);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (historyIdx <= 0) {
          setHistoryIdx(-1);
          onCodeChange('');
        } else {
          const nextIdx = historyIdx - 1;
          setHistoryIdx(nextIdx);
          onCodeChange(commandHistory[commandHistory.length - 1 - nextIdx]);
        }
      }
    }
  };

  const aliveEnemies = useMemo(() => enemies.filter((e) => e.alive), [enemies]);
  const varList = useMemo(() => Object.values(variables), [variables]);
  const lastLog = logs[logs.length - 1];
  const lineCount = Math.max(1, code.split('\n').length);
  const displayHeroY = GRID_HEIGHT - 1 - hero.y;

  const extraSuggestions = useMemo<AutocompleteItem[]>(() => {
    const fnItems: AutocompleteItem[] = customFunctions.map((fn) => {
      const parsed = parseFunctionSignature(fn.signature);
      const paramList = parsed.params.map((p) => p.raw).join(', ');
      return {
        label: `${fn.name}(${paramList})`,
        insertText: buildCallFromSignature(fn),
        kind: 'fn',
        detail: `${parsed.returnType} · custom function`,
      };
    });
    return [
      ...fnItems,
      ...varList.map((v): AutocompleteItem => ({
        label: v.name,
        insertText: v.name,
        kind: 'var',
        detail: `${v.type} = ${String(v.value)}`,
      })),
      ...aliveEnemies.map((e): AutocompleteItem => ({
        label: e.handle,
        insertText: e.handle,
        kind: 'var',
        detail: `${e.name} (${e.hp}/${e.maxHp} HP)`,
      })),
    ];
  }, [customFunctions, varList, aliveEnemies]);

  const visibleTabs = isTraining
    ? ([
        { id: 'code', label: 'combat.cpp', icon: FileCode2 },
        { id: 'output', label: 'Output', icon: ScrollText },
        { id: 'docs', label: 'Docs', icon: BookOpen },
      ] as const)
    : ([
        { id: 'code', label: 'combat.cpp', icon: FileCode2 },
        { id: 'output', label: 'Output', icon: ScrollText },
      ] as const);

  return (
    <aside className="flex h-full w-full flex-col border-l border-[#1E2633] bg-[#0B0F17] text-[#E6EDF3]">
      {/* Modern IDE File Tab Bar */}
      <div className="flex h-10 items-center justify-between border-b border-[#1E2633] bg-[#111620] px-1">
        <div className="flex h-full items-center">
          {visibleTabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`relative flex h-full items-center gap-1.5 px-3 font-mono text-[11px] transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#0B0F17] text-white font-semibold'
                    : 'text-slate-400 hover:bg-[#171E2B] hover:text-slate-200'
                }`}
              >
                {active && (
                  <span className="absolute inset-x-0 top-0 h-[2px] bg-amber-400" />
                )}
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-amber-400' : 'text-slate-500'}`} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onOpenFunctionLab}
          title="Open Function Studio"
          className="mr-1.5 flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-sky-400 hover:bg-[#1A2232] transition-colors cursor-pointer"
        >
          <FlaskConical className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">fn()</span>
        </button>
      </div>

      {/* TAB 1: Sleek Full-Height C++ IDE */}
      {activeTab === 'code' && (
        <div className="flex flex-1 min-h-0 flex-col">
          {/* Training shows helper quick-insert toolbar; real waves stay clean and unassisted */}
          {isTraining ? (
            <div className="flex flex-col gap-1.5 border-b border-[#18202C] bg-[#0E131D] px-3 py-2 font-mono text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1 min-w-0">
                  {aliveEnemies.length === 0 ? (
                    <span className="text-emerald-400">All targets cleared</span>
                  ) : (
                    aliveEnemies.map((e) => (
                      <button
                        key={e.id}
                        type="button"
                        onClick={() => insertAtCursor(e.handle)}
                        className="rounded border border-[#263042] bg-[#131926] px-1.5 py-0.5 text-rose-300 hover:border-amber-400 hover:text-amber-200 transition-colors cursor-pointer"
                        title={`Insert ${e.handle}`}
                      >
                        {e.handle}
                      </button>
                    ))
                  )}
                </div>
                <span className="text-slate-400 shrink-0 tabular-nums">
                  pos({hero.x},{displayHeroY}) · {hero.potions} pot
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {SNIPPETS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => insertAtCursor(s.code)}
                    className="rounded bg-[#151C29] px-1.5 py-0.5 text-[10px] text-sky-300 hover:bg-[#1E293D] hover:text-white transition-colors cursor-pointer"
                  >
                    +{s.label}
                  </button>
                ))}
                {varList.slice(0, 4).map((v) => (
                  <button
                    key={v.name}
                    type="button"
                    onClick={() => insertAtCursor(v.name)}
                    className="rounded bg-[#151C29] px-1.5 py-0.5 text-[10px] text-emerald-300 hover:bg-[#1E293D] transition-colors cursor-pointer"
                  >
                    {v.name}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between border-b border-[#18202C] bg-[#0E131D] px-3 py-1.5 font-mono text-[11px] text-slate-400">
              <span className="tabular-nums">
                player ({hero.x}, {displayHeroY})
              </span>
              <span className="tabular-nums">
                {aliveEnemies.length} alive · {hero.potions} pot
              </span>
            </div>
          )}

          {/* Edge-to-Edge Syntax-Highlighted Code Editor */}
          <div className="flex-1 min-h-0 p-2">
            <CppCodeEditor
              textareaRef={textareaRef}
              value={code}
              onChange={onCodeChange}
              onKeyDown={handleKeyDown}
              disabled={isDisabled}
              fontSize={editorFontSize}
              minHeight="100%"
              className="h-full border-[#1E2633] bg-[#080C12]"
              placeholder="// Type here — press Tab to autocomplete"
              extraSuggestions={extraSuggestions}
            />
          </div>

          {/* Live Syntax Pre-Check Hint */}
          {(() => {
            const issue = checkQuickSyntax(code);
            return issue ? (
              <div className="mx-2 mb-1.5 flex items-center gap-2 rounded border border-amber-700/60 bg-amber-950/35 px-2.5 py-1 font-mono text-[11px] text-amber-200">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400 shrink-0" />
                <span className="truncate">{issue}</span>
              </div>
            ) : null;
          })()}

          {/* Single-Line Live Console Output Strip */}
          {lastLog && (
            <button
              type="button"
              onClick={() => setActiveTab('output')}
              className={`mx-2 mb-2 flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-left font-mono text-[11px] transition-colors cursor-pointer ${
                lastLog.kind === 'error'
                  ? 'border-rose-800/70 bg-rose-950/30 text-rose-300'
                  : lastLog.kind === 'enemy'
                  ? 'border-orange-900/60 bg-orange-950/20 text-orange-300'
                  : 'border-[#1E2633] bg-[#0E131C] text-slate-300 hover:border-[#303B4E]'
              }`}
            >
              <span className="truncate">{lastLog.text}</span>
              <span className="text-[10px] text-slate-500 shrink-0">log</span>
            </button>
          )}

          {/* Crisp IDE Action Footer */}
          <div className="flex items-center justify-between gap-2 border-t border-[#1E2633] bg-[#111620] px-2.5 py-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onWaitTurn}
                disabled={isAnimating || isDisabled}
                className="flex items-center gap-1 rounded border border-[#252E3E] bg-[#161D2A] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#1E2738] disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
                <span>Wait</span>
              </button>
              <button
                type="button"
                onClick={() => onCodeChange('')}
                disabled={isDisabled || !code}
                title="Clear editor"
                className="rounded border border-[#252E3E] bg-[#161D2A] p-1.5 text-slate-400 hover:text-white disabled:opacity-40 transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <span className="hidden sm:inline pl-1 font-mono text-[10px] text-slate-500 tabular-nums">
                {lineCount}L · C++17
              </span>
            </div>

            <button
              type="button"
              onClick={() => onRunStep()}
              disabled={isAnimating || isDisabled || !code.trim()}
              className="flex items-center gap-1.5 rounded bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>{isAnimating ? 'Running' : 'Run'}</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: Execution Output Console */}
      {activeTab === 'output' && (
        <div className="flex flex-1 min-h-0 flex-col">
          <div className="flex items-center justify-between border-b border-[#1E2633] bg-[#0E131D] px-3 py-2 text-[11px] font-mono text-slate-400">
            <span>{logs.length} lines</span>
            <button
              type="button"
              onClick={onClearLogs}
              className="flex items-center gap-1 text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          </div>
          <div className="flex-1 overflow-y-auto bg-[#080C12] px-3.5 py-3 font-mono text-[11px] space-y-2">
            {logs.length === 0 ? (
              <div className="text-slate-600">Run code to view output here.</div>
            ) : (
              logs.map((entry) => {
                const colorClass =
                  entry.kind === 'error'
                    ? 'text-rose-400'
                    : entry.kind === 'enemy'
                    ? 'text-orange-300'
                    : entry.kind === 'code'
                    ? 'text-amber-300'
                    : entry.kind === 'stdout'
                    ? 'text-emerald-300'
                    : entry.kind === 'system'
                    ? 'text-sky-300'
                    : 'text-slate-300';
                return (
                  <div key={entry.id} className={`leading-relaxed whitespace-pre-wrap ${colorClass}`}>
                    {entry.kind === 'code' && <span className="text-slate-600 mr-1">&gt;</span>}
                    {entry.text}
                  </div>
                );
              })
            )}
            <div ref={logEndRef} />
          </div>
        </div>
      )}

      {/* TAB 3: Quick Reference & Functions (Training Only) */}
      {isTraining && activeTab === 'docs' && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
          <section className="space-y-1.5">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-white">Your Functions</h3>
              <button
                type="button"
                onClick={onOpenFunctionLab}
                className="text-sky-400 hover:text-sky-300 font-medium cursor-pointer"
              >
                Edit →
              </button>
            </div>
            <div className="space-y-1">
              {customFunctions.map((fn) => (
                <button
                  key={fn.id}
                  type="button"
                  onClick={() => insertAtCursor(`${fn.name}();`)}
                  className="block w-full rounded border border-[#1E2633] bg-[#0E131D] px-2.5 py-2 text-left font-mono text-[11px] text-amber-300 hover:border-amber-500/60 transition-colors cursor-pointer"
                >
                  {fn.signature}
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-semibold text-white">Commands & Coordinates</h3>
            <div className="rounded border border-[#1E2633] bg-[#0E131D] p-3 font-mono text-[11px] space-y-1.5 text-slate-300">
              <div><span className="text-amber-300">nearestEnemy</span>() · <span className="text-amber-300">nearestVisibleEnemy</span>()</div>
              <div><span className="text-amber-300">hasSightLine</span>(e) · <span className="text-amber-300">enemy[i].inSight</span></div>
              <div><span className="text-amber-300">enemy[i].distance</span> · <span className="text-amber-300">player.x</span>, <span className="text-amber-300">player.y</span></div>
              <div><span className="text-amber-300">isBlocked</span>(<span className="text-emerald-300">"left"</span>) · <span className="text-amber-300">moveOrOpposite</span>(<span className="text-emerald-300">"left"</span>, 2);</div>
              <div><span className="text-amber-300">canMove</span>(dx, dy) · <span className="text-amber-300">isWallAt</span>(x, y)</div>
              <div><span className="text-amber-300">move</span>(dx, dy); · <span className="text-amber-300">moveAway</span>(e, 2); <span className="text-slate-500">// auto-flips if blocked</span></div>
              <div><span className="text-amber-300">hasWeapon</span>(<span className="text-emerald-300">"pistol"</span>) · <span className="text-amber-300">heal</span>(); <span className="text-slate-500">// needs potion</span></div>
              <div><span className="text-amber-300">shoot</span>(<span className="text-emerald-300">"arrow"</span>, e); <span className="text-slate-500">// blocked by walls</span></div>
              <div><span className="text-amber-300">attack</span>(<span className="text-emerald-300">"sword"</span>, e);</div>
            </div>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-semibold text-white">Examples</h3>
            {EXAMPLES.map((ex) => (
              <button
                key={ex.title}
                type="button"
                onClick={() => {
                  onCodeChange(ex.code);
                  setActiveTab('code');
                }}
                className="block w-full rounded border border-[#1E2633] bg-[#0E131D] p-2.5 text-left hover:border-amber-500/60 transition-colors cursor-pointer"
              >
                <div className="font-semibold text-amber-300 mb-1 text-[11px]">{ex.title}</div>
                <pre className="whitespace-pre-wrap font-mono text-[10px] text-slate-300 leading-relaxed">
                  {ex.code}
                </pre>
              </button>
            ))}
          </section>
        </div>
      )}
    </aside>
  );
};
