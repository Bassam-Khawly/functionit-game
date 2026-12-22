import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  FlaskConical,
  Play,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { retroAudio } from '../game/audio';
import { executeCppStep } from '../game/cppEngine';
import {
  CommandDocCategory,
  ENGINE_COMMAND_DOCS,
  FUNCTION_STARTER_TEMPLATES,
  buildCallFromSignature,
  buildTestCallFromSignature,
  combineCustomFunctions,
  extractFunctionSignature,
  getDefaultFunctionLibrary,
  parseFunctionSignature,
} from '../game/customFunctions';
import { CustomFunctionDef, CustomFunctionLibrary, WorldSnapshot } from '../game/types';
import { GRID_HEIGHT, createTrainingSnapshot } from '../game/waves';
import { CppCodeEditor } from './CppCodeEditor';

interface FunctionLabModalProps {
  library: CustomFunctionLibrary;
  onSave: (next: CustomFunctionLibrary) => void;
  onClose: () => void;
  initialTab?: string;
  editorFontSize?: number;
}

type TestScenarioId = 'close' | 'far' | 'wall' | 'lowhp';

const TEST_SCENARIOS: Array<{ id: TestScenarioId; label: string; desc: string }> = [
  { id: 'close', label: 'Close Dummy', desc: 'Straw Dummy right next to Bassam' },
  { id: 'far', label: 'Far Dummy', desc: 'Straw Dummy downrange with clear sight' },
  { id: 'wall', label: 'Wall Cover', desc: 'Bulletproof wall between Bassam & target' },
  { id: 'lowhp', label: 'Low HP', desc: 'Bassam at 45/100 HP with 1 extra heal' },
];

interface TestMetrics {
  damage: number;
  startPos: string;
  endPos: string;
  startHp: number;
  endHp: number;
  turnUsed: boolean;
}

interface TestState {
  ok: boolean;
  title: string;
  lines: string[];
  metrics?: TestMetrics;
}

function buildTestScenarioSnapshot(scenario: TestScenarioId): WorldSnapshot {
  if (scenario === 'close') {
    const snap = createTrainingSnapshot(2);
    return snap;
  }
  if (scenario === 'far') {
    return createTrainingSnapshot(4);
  }
  if (scenario === 'wall') {
    const snap = createTrainingSnapshot(4);
    const midX = Math.min(snap.map.width - 2, Math.max(snap.hero.x + 2, Math.round((snap.hero.x + (snap.enemies[0]?.x ?? snap.hero.x + 4)) / 2)));
    for (let dy = -1; dy <= 1; dy++) {
      const wy = snap.hero.y + dy;
      if (wy > 0 && wy < snap.map.height - 1) {
        snap.map.tiles[wy][midX] = 'wall';
      }
    }
    return snap;
  }
  // lowhp
  const snap = createTrainingSnapshot(4);
  snap.hero.hp = 45;
  snap.hero.potions = 1;
  return snap;
}

export const FunctionLabModal: React.FC<FunctionLabModalProps> = ({
  library,
  onSave,
  onClose,
  initialTab,
  editorFontSize = 13,
}) => {
  const [functions, setFunctions] = useState<CustomFunctionDef[]>(() =>
    library.functions.map((f) => ({ ...f }))
  );

  const initialId = useMemo(() => {
    if (initialTab) {
      const byName = library.functions.find(
        (f) => f.name.toLowerCase() === initialTab.toLowerCase() || f.id === initialTab
      );
      if (byName) return byName.id;
    }
    return library.functions[0]?.id ?? '';
  }, [initialTab, library.functions]);

  const [selectedId, setSelectedId] = useState<string>(initialId);
  const [showNewForm, setShowNewForm] = useState(false);
  const [newRetType, setNewRetType] = useState('void');
  const [newName, setNewName] = useState('');
  const [newParams, setNewParams] = useState('');
  const [testCall, setTestCall] = useState(() => {
    const first = library.functions.find((f) => f.id === initialId) ?? library.functions[0];
    return first ? buildTestCallFromSignature(first) : 'go(5, 5);';
  });
  const [testScenario, setTestScenario] = useState<TestScenarioId>('far');
  const [showPrimitives, setShowPrimitives] = useState(true);
  const [docCategory, setDocCategory] = useState<'All' | CommandDocCategory>('All');
  const [docQuery, setDocQuery] = useState('');
  const [testState, setTestState] = useState<TestState | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);

  const filteredDocs = useMemo(() => {
    const q = docQuery.trim().toLowerCase();
    return ENGINE_COMMAND_DOCS.filter((item) => {
      if (docCategory !== 'All' && item.category !== docCategory) return false;
      if (!q) return true;
      return (
        item.code.toLowerCase().includes(q) ||
        item.desc.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [docCategory, docQuery]);

  const selectedFn = functions.find((f) => f.id === selectedId) ?? functions[0] ?? null;

  const updateSelectedCode = (code: string) => {
    if (!selectedFn) return;
    const meta = extractFunctionSignature(code);
    const updatedFn: CustomFunctionDef = {
      ...selectedFn,
      code,
      name: meta.name,
      signature: meta.signature,
    };
    const prevSig = selectedFn.signature;
    setFunctions((prev) => prev.map((f) => (f.id === selectedFn.id ? updatedFn : f)));
    // Keep test call synced when the player edits the function name or parameters
    if (prevSig !== meta.signature) {
      setTestCall(buildTestCallFromSignature(updatedFn));
    }
    setDirty(true);
    setSavedNotice(false);
  };

  const handleSelectFn = (fn: CustomFunctionDef) => {
    setSelectedId(fn.id);
    setTestState(null);
    setTestCall(buildTestCallFromSignature(fn));
  };

  const createEmptyByType = (retType: string, defaultParams = '') => {
    const idx = functions.length + 1;
    const name =
      retType === 'int'
        ? `calc${idx}`
        : retType === 'bool'
        ? `check${idx}`
        : retType === 'string'
        ? `pick${idx}`
        : `action${idx}`;
    const signature = `${retType} ${name}(${defaultParams})`;
    const body =
      retType === 'int'
        ? `  \n  return 0;`
        : retType === 'bool'
        ? `  \n  return false;`
        : retType === 'string'
        ? `  \n  return "";`
        : `  `;
    const code = `${signature} {\n${body}\n}`;
    const created: CustomFunctionDef = {
      id: `fn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      signature,
      code,
    };
    setFunctions((prev) => [...prev, created]);
    setSelectedId(created.id);
    setTestCall(buildTestCallFromSignature(created));
    setDirty(true);
    setSavedNotice(false);
    setTestState(null);
  };

  const handleCreateBlank = () => {
    const cleanName = newName.trim().replace(/[^a-zA-Z0-9_]/g, '') || `customFn${functions.length + 1}`;
    const cleanParams = newParams.trim();
    const signature = `${newRetType} ${cleanName}(${cleanParams})`;
    const body =
      newRetType === 'int'
        ? `  \n  return 0;`
        : newRetType === 'bool'
        ? `  \n  return false;`
        : newRetType === 'string'
        ? `  \n  return "";`
        : `  `;
    const code = `${signature} {\n${body}\n}`;
    const created: CustomFunctionDef = {
      id: `fn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      signature,
      code,
    };
    setFunctions((prev) => [...prev, created]);
    setSelectedId(created.id);
    setDirty(true);
    setSavedNotice(false);
    setNewName('');
    setNewParams('');
    setShowNewForm(false);
    setTestCall(buildTestCallFromSignature(created));
    setTestState({
      ok: true,
      title: `Created empty function ${signature}`,
      lines: ['Write your own body inside { } using commands from the right panel, then Save.'],
    });
  };

  const handleDeleteFn = (id: string) => {
    setFunctions((prev) => {
      const next = prev.filter((f) => f.id !== id);
      if (selectedId === id) {
        const nextSel = next[0] ?? null;
        setSelectedId(nextSel?.id ?? '');
        if (nextSel) setTestCall(buildTestCallFromSignature(nextSel));
      }
      return next;
    });
    setDirty(true);
    setSavedNotice(false);
    setTestState(null);
  };

  const handleApplyTemplate = (tplCode: string) => {
    const meta = extractFunctionSignature(tplCode);
    const created: CustomFunctionDef = {
      id: `fn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: meta.name,
      signature: meta.signature,
      code: tplCode,
    };
    setFunctions((prev) => [...prev, created]);
    setSelectedId(created.id);
    setTestCall(buildTestCallFromSignature(created));
    setDirty(true);
    setSavedNotice(false);
    setTestState(null);
  };

  const handleTest = () => {
    const combined = combineCustomFunctions({ functions, completedLessons: [] });
    const dummySnap = buildTestScenarioSnapshot(testScenario);
    const res = executeCppStep(testCall, dummySnap, { customFunctionsCode: combined });

    if (!res.ok) {
      retroAudio.playError();
      setTestState({
        ok: false,
        title: 'Compile or Runtime Error',
        lines: [res.error ?? 'Unknown syntax error'],
      });
      return;
    }

    retroAudio.playCompileSuccess();
    const dmg =
      dummySnap.enemies.reduce((a, e) => a + e.hp, 0) -
      res.nextSnapshot.enemies.reduce((a, e) => a + e.hp, 0);
    const startPos = `(${dummySnap.hero.x}, ${GRID_HEIGHT - 1 - dummySnap.hero.y})`;
    const endPos = `(${res.nextSnapshot.hero.x}, ${GRID_HEIGHT - 1 - res.nextSnapshot.hero.y})`;
    setTestState({
      ok: true,
      title: dmg > 0 ? `Passed — dealt ${dmg} dmg` : 'Passed cleanly',
      lines: res.stdout.length > 0 ? res.stdout : ['No stdout printed.'],
      metrics: {
        damage: dmg,
        startPos,
        endPos,
        startHp: dummySnap.hero.hp,
        endHp: res.nextSnapshot.hero.hp,
        turnUsed: res.worldTurnAdvanced,
      },
    });
  };

  const handleSaveAll = (): boolean => {
    const nextLib: CustomFunctionLibrary = {
      functions,
      completedLessons: library.completedLessons,
    };
    const combined = combineCustomFunctions(nextLib);
    if (combined.trim()) {
      const syntaxCheck = executeCppStep('int __check = 1;', createTrainingSnapshot(2), {
        customFunctionsCode: combined,
      });
      if (!syntaxCheck.ok) {
        retroAudio.playError();
        setTestState({
          ok: false,
          title: 'Fix Syntax Error Before Saving',
          lines: [syntaxCheck.error ?? 'Invalid C++ function syntax'],
        });
        return false;
      }
    }

    retroAudio.playCompileSuccess();
    onSave(nextLib);
    setDirty(false);
    setConfirmClose(false);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2200);
    return true;
  };

  const handleRequestClose = () => {
    if (dirty) {
      setConfirmClose(true);
      return;
    }
    onClose();
  };

  const handleResetDefaults = () => {
    const fresh = getDefaultFunctionLibrary();
    setFunctions(fresh.functions);
    setSelectedId(fresh.functions[0]?.id ?? '');
    setTestState(null);
    setConfirmReset(false);
    setDirty(false);
    onSave(fresh);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-[2px] p-4">
      <div className="flex h-[92vh] w-full max-w-[1380px] flex-col overflow-hidden rounded-lg border border-[#242E3F] bg-[#0B1018] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2736] bg-[#111722] px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <FlaskConical className="h-5 w-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-bold text-white whitespace-nowrap">Function Studio</h2>
                <span className="text-xs text-slate-400 whitespace-nowrap">
                  {dirty
                    ? '· Unsaved changes'
                    : savedNotice
                    ? '· Saved permanently'
                    : '· Saved across all waves'}
                </span>
              </div>
              <p className="text-xs text-slate-400 truncate">
                Saved functions stay permanent across waves, retries, and browser reloads.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {confirmReset ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="rounded bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-400 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Confirm Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded border border-[#2D3648] bg-[#0D131D] px-2.5 py-1.5 text-xs text-slate-300 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              functions.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="flex items-center gap-1.5 rounded border border-[#263042] bg-[#0D131D] px-3 py-1.5 text-xs text-slate-300 hover:border-rose-500/50 hover:text-rose-200 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Clear All</span>
                </button>
              )
            )}
            <button
              type="button"
              onClick={handleRequestClose}
              aria-label="Close Function Studio"
              className="rounded border border-[#263042] bg-[#0D131D] p-2 text-slate-300 hover:border-slate-500 hover:text-white transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Unsaved Changes Guard Banner */}
        {confirmClose && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/40 bg-[#181D27] px-5 py-2.5 text-xs">
            <span className="text-amber-200 font-medium">
              You have unsaved edits. Save them permanently before closing?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (handleSaveAll()) onClose();
                }}
                className="rounded bg-amber-500 px-3.5 py-1.5 font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap cursor-pointer"
              >
                Save &amp; Close
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded border border-rose-700/60 bg-rose-950/30 px-3 py-1.5 text-rose-200 hover:bg-rose-900/40 transition-colors whitespace-nowrap cursor-pointer"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={() => setConfirmClose(false)}
                className="rounded px-2.5 py-1.5 text-slate-400 hover:text-white whitespace-nowrap cursor-pointer"
              >
                Keep Editing
              </button>
            </div>
          </div>
        )}

        {/* Main 2-Pane IDE Layout */}
        <div className="flex flex-1 min-h-0 flex-col md:flex-row">
          {/* Left Sidebar: Declared Functions List */}
          <aside className="flex w-full md:w-[270px] shrink-0 flex-col border-b md:border-b-0 md:border-r border-[#262C36] bg-[#11161E]">
            <div className="flex items-center justify-between border-b border-[#262C36] px-4 py-3">
              <span className="text-xs font-semibold text-slate-200">
                Your Functions ({functions.length})
              </span>
              <button
                type="button"
                onClick={() => setShowNewForm((p) => !p)}
                className="flex items-center gap-1 rounded bg-amber-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Empty</span>
              </button>
            </div>

            {showNewForm && (
              <div className="border-b border-[#262C36] bg-[#0D1117] p-3.5 space-y-2.5">
                <div className="text-xs font-semibold text-slate-200">Create Empty Function</div>
                <div className="flex gap-2">
                  <select
                    value={newRetType}
                    onChange={(e) => setNewRetType(e.target.value)}
                    aria-label="Return type"
                    className="rounded border border-[#2D3440] bg-[#141922] px-2 py-1.5 font-mono text-xs text-sky-300 focus:border-amber-500 focus:outline-none"
                  >
                    <option value="void">void</option>
                    <option value="int">int</option>
                    <option value="bool">bool</option>
                    <option value="string">string</option>
                  </select>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="snipe"
                    className="flex-1 min-w-0 rounded border border-[#2D3440] bg-[#141922] px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Parameters</label>
                  <input
                    type="text"
                    value={newParams}
                    onChange={(e) => setNewParams(e.target.value)}
                    placeholder="gun type, target e"
                    className="w-full rounded border border-[#2D3440] bg-[#141922] px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewForm(false)}
                    className="rounded px-2.5 py-1 text-xs text-slate-400 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateBlank}
                    className="rounded bg-sky-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors"
                  >
                    Create
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
              {functions.length === 0 ? (
                <div className="px-2 py-6 text-center text-xs text-slate-500">
                  No custom functions yet. Click New Empty above to declare one.
                </div>
              ) : (
                functions.map((fn) => {
                  const active = selectedFn?.id === fn.id;
                  return (
                    <div
                      key={fn.id}
                      className={`group flex items-center justify-between gap-2 rounded border px-3 py-2 cursor-pointer transition-colors ${
                        active
                          ? 'border-amber-500/60 bg-amber-500/10 text-white'
                          : 'border-[#232934] bg-[#0D1117] text-slate-300 hover:border-[#3A4352]'
                      }`}
                      onClick={() => handleSelectFn(fn)}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-amber-300 truncate">
                          <Code2 className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{fn.name}()</span>
                        </div>
                        <div className="font-mono text-[10px] text-slate-400 truncate mt-0.5">
                          {fn.signature}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteFn(fn.id);
                        }}
                        title="Delete function"
                        className="rounded p-1 text-slate-500 opacity-70 hover:bg-rose-950/40 hover:text-rose-400 hover:opacity-100 transition-colors shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {/* Blank Type Starters (always empty bodies) */}
            <div className="border-t border-[#262C36] p-3 space-y-2">
              <div className="text-[11px] font-semibold text-slate-400">New Blank Starter</div>
              <div className="grid grid-cols-2 gap-1.5">
                {FUNCTION_STARTER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => handleApplyTemplate(tpl.code)}
                    title={tpl.desc}
                    className="rounded border border-[#232934] bg-[#0D1117] px-2 py-1.5 text-left font-mono text-[11px] font-medium text-sky-300 hover:border-amber-500/60 hover:text-amber-200 transition-colors cursor-pointer truncate"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>
          </aside>

          {/* Right: Clean Syntax-Highlighted Function Editor + Test Runner */}
          <main className="flex flex-1 min-w-0 flex-col bg-[#0D1117] p-5 gap-3.5 overflow-y-auto">
            {selectedFn ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-mono text-sm font-semibold text-sky-300">
                      {selectedFn.signature}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Types supported: <code className="text-slate-200">gun</code>,{' '}
                      <code className="text-slate-200">weapon</code>,{' '}
                      <code className="text-slate-200">bow</code>,{' '}
                      <code className="text-slate-200">sword</code>,{' '}
                      <code className="text-slate-200">string</code>,{' '}
                      <code className="text-slate-200">target</code>,{' '}
                      <code className="text-slate-200">int</code>,{' '}
                      <code className="text-slate-200">bool</code>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowPrimitives((p) => !p)}
                    className="rounded border border-[#2D3440] bg-[#161B22] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-500/60 hover:text-amber-300 transition-colors whitespace-nowrap"
                  >
                    {showPrimitives
                      ? 'Hide Command Guide'
                      : `All Commands (${ENGINE_COMMAND_DOCS.length})`}
                  </button>
                </div>

                {/* Main Syntax-Highlighted Editor */}
                <CppCodeEditor
                  value={selectedFn.code}
                  onChange={updateSelectedCode}
                  fontSize={editorFontSize}
                  minHeight="250px"
                  className="flex-1"
                  placeholder="void shoot(gun type, target e) {\n  \n}"
                />

                {/* Upgraded Test Runner Bar */}
                <div className="rounded-md border border-[#1E2736] bg-[#101620] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-white">Test Runner</span>
                      <span className="text-[11px] text-slate-400">
                        Tab inserts: <code className="text-amber-300 font-mono">{buildCallFromSignature(selectedFn)}</code>
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {TEST_SCENARIOS.map((sc) => (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => setTestScenario(sc.id)}
                          title={sc.desc}
                          className={`rounded px-2 py-1 text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                            testScenario === sc.id
                              ? 'bg-sky-500 text-slate-950 font-semibold'
                              : 'bg-[#192231] text-slate-300 hover:text-white'
                          }`}
                        >
                          {sc.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-3 items-stretch">
                    <CppCodeEditor
                      value={testCall}
                      onChange={setTestCall}
                      fontSize={12}
                      minHeight="58px"
                      extraSuggestions={[
                        {
                          label: `${selectedFn.name}(${parseFunctionSignature(selectedFn.signature).params.map((p) => p.raw).join(', ')})`,
                          insertText: buildCallFromSignature(selectedFn),
                          kind: 'fn',
                          detail: `${parseFunctionSignature(selectedFn.signature).returnType} · active function`,
                        },
                      ]}
                    />
                    <div className="flex flex-row lg:flex-col justify-end gap-2">
                      <button
                        type="button"
                        onClick={handleTest}
                        className="flex items-center justify-center gap-2 rounded border border-sky-500/60 bg-sky-500/15 px-4 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Run Test</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveAll()}
                        className={`flex items-center justify-center gap-2 rounded px-5 py-2 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                          dirty
                            ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                            : savedNotice
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-amber-500/90 text-slate-950 hover:bg-amber-400'
                        }`}
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>
                          {savedNotice ? 'Saved Permanently' : dirty ? 'Save Changes' : 'Save Functions'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                {testState && (
                  <div
                    className={`rounded border px-3.5 py-2.5 text-xs ${
                      testState.ok
                        ? 'border-emerald-700/70 bg-emerald-950/30 text-emerald-200'
                        : 'border-rose-800/70 bg-rose-950/30 text-rose-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-semibold">
                        {testState.ok ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                        ) : (
                          <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
                        )}
                        <span>{testState.title}</span>
                      </div>
                      {testState.metrics && (
                        <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] text-slate-300">
                          <span>DMG: <strong className="text-amber-300">{testState.metrics.damage}</strong></span>
                          <span>Pos: <strong className="text-sky-300">{testState.metrics.startPos} → {testState.metrics.endPos}</strong></span>
                          <span>HP: <strong className="text-emerald-300">{testState.metrics.startHp} → {testState.metrics.endHp}</strong></span>
                          <span>Turn: <strong className="text-white">{testState.metrics.turnUsed ? 'Yes' : 'No'}</strong></span>
                        </div>
                      )}
                    </div>
                    <div className="mt-1.5 font-mono text-[11px] space-y-0.5 text-slate-200">
                      {testState.lines.map((line, idx) => (
                        <div key={idx}>{line}</div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center p-6">
                <div className="max-w-md space-y-1.5">
                  <h3 className="text-base font-bold text-white">Build Your Own C++ Functions</h3>
                  <p className="text-xs leading-relaxed text-slate-400">
                    Nothing is pre-filled. Pick an empty return type below to start writing from scratch using the built-in commands on the right, then verify it with the Test Runner.
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(
                    [
                      ['void', 'Action'],
                      ['int', 'Number'],
                      ['bool', 'True / False'],
                      ['string', 'Text / Weapon'],
                    ] as const
                  ).map(([retType, hint]) => (
                    <button
                      key={retType}
                      type="button"
                      onClick={() => createEmptyByType(retType)}
                      className="rounded-md border border-[#283244] bg-[#111722] px-4 py-3 text-left hover:border-amber-500/70 hover:bg-[#161E2D] transition-colors cursor-pointer"
                    >
                      <div className="font-mono text-sm font-bold text-sky-300">{retType}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{hint}</div>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewForm(true)}
                  className="flex items-center gap-2 rounded bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>Custom Name &amp; Parameters</span>
                </button>
              </div>
            )}
          </main>

          {/* Right Sidebar: Complete Searchable Command Guide */}
          {showPrimitives && (
            <aside className="flex w-full xl:w-[340px] shrink-0 flex-col border-t xl:border-t-0 xl:border-l border-[#262C36] bg-[#11161E] max-h-[38vh] xl:max-h-none">
              <div className="border-b border-[#262C36] px-3.5 py-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    All Available Commands ({filteredDocs.length})
                  </span>
                  <span className="text-[10px] text-slate-400">Click to insert</span>
                </div>
                <input
                  type="text"
                  value={docQuery}
                  onChange={(e) => setDocQuery(e.target.value)}
                  placeholder="Search move, sight, heal, shoot..."
                  className="w-full rounded border border-[#2D3440] bg-[#0D1117] px-2.5 py-1.5 font-mono text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                />
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      'All',
                      'Movement',
                      'Sight & Targeting',
                      'Combat & Weapons',
                      'Healing & Hero',
                      'Math & Utilities',
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setDocCategory(cat)}
                      className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                        docCategory === cat
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-[#19202C] text-slate-300 hover:bg-[#232C3B] hover:text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
                {filteredDocs.length === 0 ? (
                  <div className="px-2 py-6 text-center text-xs text-slate-500">
                    No commands match "{docQuery}".
                  </div>
                ) : (
                  filteredDocs.map((item) => (
                    <button
                      key={`${item.category}-${item.code}`}
                      type="button"
                      onClick={() => {
                        if (!selectedFn) return;
                        const code = selectedFn.code;
                        const idx = code.lastIndexOf('}');
                        if (idx !== -1) {
                          updateSelectedCode(
                            `${code.slice(0, idx).trimEnd()}\n  ${item.insertCode}\n${code.slice(idx)}`
                          );
                        } else {
                          updateSelectedCode(`${code}\n${item.insertCode}`);
                        }
                      }}
                      className="block w-full rounded border border-[#232934] bg-[#0D1117] px-3 py-2 text-left hover:border-amber-500/60 transition-colors cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-amber-300 break-words">
                          {item.code}
                        </span>
                        {item.returns && (
                          <span className="shrink-0 rounded bg-[#182130] px-1.5 py-0.5 font-mono text-[9px] text-sky-300">
                            {item.returns}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-[11px] leading-relaxed text-slate-300">
                        {item.desc}
                      </div>
                      <div className="mt-1 text-[10px] text-slate-500">{item.category}</div>
                    </button>
                  ))
                )}
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
};
