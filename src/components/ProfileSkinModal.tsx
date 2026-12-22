import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eraser,
  Keyboard,
  Palette,
  Play,
  RotateCcw,
  Save,
  SlidersHorizontal,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { retroAudio } from '../game/audio';
import { evaluateCppVariables } from '../game/cppEngine';
import { drawHeroPreview } from '../game/pixelRenderer';
import {
  HERO_NAME,
  HEX_COLOR_RE,
  SKIN_PRESETS,
  buildProfileCode,
  getDefaultHeroProfile,
} from '../game/profile';
import { HeroProfile, PlayerSettings } from '../game/types';
import { CppCodeEditor } from './CppCodeEditor';

interface ProfileSkinModalProps {
  profile: HeroProfile;
  settings: PlayerSettings;
  onSaveProfile: (next: HeroProfile) => void;
  onUpdateSettings: (next: PlayerSettings) => void;
  onResetArmory: () => void;
  onResetFunctions: () => void;
  onResetHighScores: () => void;
  onClose: () => void;
  initialTab?: 'skin' | 'settings' | 'controls';
}

const TOKEN_LIST: Array<{ key: string; label: string; varName: string }> = [
  { key: 'B', label: 'Armor', varName: 'armor' },
  { key: 'C', label: 'Visor', varName: 'visor' },
  { key: 'A', label: 'Trim', varName: 'trim' },
  { key: 'P', label: 'Cape', varName: 'cape' },
  { key: 'S', label: 'Skin', varName: 'skin' },
  { key: 'D', label: 'Boots', varName: 'boots' },
  { key: 'O', label: 'Outline', varName: 'outline' },
];

export const ProfileSkinModal: React.FC<ProfileSkinModalProps> = ({
  profile,
  settings,
  onSaveProfile,
  onUpdateSettings,
  onResetArmory,
  onResetFunctions,
  onResetHighScores,
  onClose,
  initialTab = 'skin',
}) => {
  const [activeTab, setActiveTab] = useState<'skin' | 'settings' | 'controls'>(initialTab);
  const [code, setCode] = useState(profile.code);
  const [previewProfile, setPreviewProfile] = useState<HeroProfile>(profile);
  const [previewWeapon, setPreviewWeapon] = useState<'fists' | 'sword' | 'arrows' | 'pistol'>(
    'pistol'
  );
  const [activeBrush, setActiveBrush] = useState<string>('B');
  const [isPainting, setIsPainting] = useState(false);
  const [skinMode, setSkinMode] = useState<'paint' | 'code'>('paint');
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (activeTab !== 'skin') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const render = (now: number) => {
      drawHeroPreview(ctx, previewProfile, now / 1000, previewWeapon);
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [activeTab, previewProfile, previewWeapon]);

  const syncProfileToCode = (_name: string, palette: Record<string, string>, matrix: string[]) => {
    const nextCode = buildProfileCode(HERO_NAME, palette, matrix);
    setCode(nextCode);
    setPreviewProfile({
      name: HERO_NAME,
      palette: { ...palette },
      spriteMatrix: [...matrix],
      code: nextCode,
    });
  };

  const paintCell = (r: number, c: number) => {
    const nextMatrix = previewProfile.spriteMatrix.map((row, idx) => {
      if (idx !== r) return row;
      const chars = row.padEnd(16, '.').split('');
      chars[c] = activeBrush;
      return chars.join('');
    });
    syncProfileToCode(HERO_NAME, previewProfile.palette, nextMatrix);
  };

  const handleColorChange = (token: string, hex: string) => {
    const nextPalette = { ...previewProfile.palette, [token]: hex };
    syncProfileToCode(HERO_NAME, nextPalette, previewProfile.spriteMatrix);
  };

  const compileProfile = (source: string): HeroProfile | null => {
    const res = evaluateCppVariables(source);
    if (!res.ok) {
      retroAudio.playError();
      setStatus({ ok: false, msg: res.error ?? 'Syntax error in profile code.' });
      return null;
    }

    const vars = res.variables;
    const nextPalette: Record<string, string> = { O: '#0B1120', ...previewProfile.palette };
    const mapVarToToken: Array<[string[], string]> = [
      [['armor', 'body', 'primary', 'B'], 'B'],
      [['visor', 'eyes', 'accent', 'glow', 'C'], 'C'],
      [['trim', 'gold', 'belt', 'A'], 'A'],
      [['cape', 'cloak', 'arms', 'P'], 'P'],
      [['skin', 'face', 'S'], 'S'],
      [['boots', 'dark', 'D'], 'D'],
      [['outline', 'O'], 'O'],
      [['hood', 'green', 'G'], 'G'],
    ];

    for (const [varNames, token] of mapVarToToken) {
      for (const vn of varNames) {
        const val = vars[vn]?.value;
        if (typeof val === 'string' && HEX_COLOR_RE.test(val.trim())) {
          nextPalette[token] = val.trim();
        }
      }
    }

    let nextMatrix = previewProfile.spriteMatrix;
    const spriteVar = vars.sprite?.value ?? vars.skin_grid?.value;
    if (Array.isArray(spriteVar) && spriteVar.length > 0) {
      nextMatrix = spriteVar.slice(0, 16).map((row) => String(row).padEnd(16, '.').slice(0, 16));
      while (nextMatrix.length < 16) nextMatrix.push('................');
    }

    return {
      name: HERO_NAME,
      palette: nextPalette,
      spriteMatrix: nextMatrix,
      code: buildProfileCode(HERO_NAME, nextPalette, nextMatrix),
    };
  };

  const handleSaveSkin = () => {
    const compiled = skinMode === 'code' ? compileProfile(code) : { ...previewProfile, name: HERO_NAME };
    if (!compiled) return;
    retroAudio.playCompileSuccess();
    setPreviewProfile(compiled);
    setCode(compiled.code);
    onSaveProfile(compiled);
    setStatus({ ok: true, msg: `Saved ${HERO_NAME}'s pixel skin.` });
  };

  const handleLoadPreset = (presetId: string) => {
    const preset = SKIN_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const pal = { O: '#0B1120', ...preset.palette };
    syncProfileToCode(preset.name, pal, preset.spriteMatrix);
    retroAudio.playEquip();
    setStatus({ ok: true, msg: `Loaded ${preset.label} preset.` });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-[2px] p-4"
      onMouseUp={() => setIsPainting(false)}
    >
      <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-[#242E3F] bg-[#0B1018] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1E2736] bg-[#111722] px-6 py-4">
          <div className="flex items-center gap-3">
            <User className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-bold text-white tracking-tight">Settings &amp; Skin Studio</h2>
              <p className="text-xs text-slate-400">
                Tune gameplay, audio, and shortcuts, or customize Bassam’s pixel armor
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="rounded-md border border-[#263042] bg-[#0D131D] p-2 text-slate-300 hover:border-slate-500 hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 border-b border-[#1E2736] bg-[#0F1520] px-6 py-2.5">
          {(
            [
              { id: 'skin', label: 'Hero & Skin', icon: Palette },
              { id: 'settings', label: 'Gameplay Settings', icon: SlidersHorizontal },
              { id: 'controls', label: 'Controls & Data', icon: Keyboard },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'text-slate-300 hover:bg-[#192232] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: Hero Profile, Pixel Painter & C++ Skin Code */}
        {activeTab === 'skin' && (
          <div className="flex flex-1 min-h-0 flex-col md:flex-row">
            {/* Left Preview Column */}
            <div className="w-full md:w-[290px] shrink-0 overflow-y-auto border-b md:border-b-0 md:border-r border-[#262C36] bg-[#11161E] p-5 space-y-4">
              <div className="flex flex-col items-center gap-3">
                <canvas
                  ref={canvasRef}
                  width={220}
                  height={176}
                  className="pixel-canvas rounded border border-[#2D3440] bg-[#0B1119]"
                />

                <div className="flex items-center gap-1 rounded border border-[#262C36] bg-[#0D1117] p-1">
                  {(
                    [
                      ['fists', 'Idle'],
                      ['sword', 'Sword'],
                      ['arrows', 'Bow'],
                      ['pistol', 'Gun'],
                    ] as const
                  ).map(([wKey, label]) => (
                    <button
                      key={wKey}
                      type="button"
                      onClick={() => setPreviewWeapon(wKey)}
                      className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        previewWeapon === wKey
                          ? 'bg-sky-500 text-slate-950 font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Locked Hero Name */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-300">Hero Name (Locked)</div>
                <div className="w-full rounded border border-[#2D3440] bg-[#0D1117] px-3 py-2 font-mono text-xs text-amber-300 select-all">
                  const string name = "{HERO_NAME}";
                </div>
              </div>

              {/* Presets */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-300">Skin Presets</div>
                <div className="space-y-1.5">
                  {SKIN_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleLoadPreset(preset.id)}
                      className="flex w-full items-center justify-between rounded border border-[#232934] bg-[#0D1117] px-3 py-2 text-left hover:border-amber-500/60 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-100 truncate">
                          {preset.label}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {preset.description}
                        </div>
                      </div>
                      <div className="flex gap-1 shrink-0 ml-2">
                        <span
                          className="h-3 w-3 rounded-sm border border-white/20"
                          style={{ backgroundColor: preset.palette.B }}
                        />
                        <span
                          className="h-3 w-3 rounded-sm border border-white/20"
                          style={{ backgroundColor: preset.palette.C }}
                        />
                        <span
                          className="h-3 w-3 rounded-sm border border-white/20"
                          style={{ backgroundColor: preset.palette.A }}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Column: Interactive Pixel Painter OR Synced C++ Code */}
            <div className="flex flex-1 min-w-0 flex-col bg-[#0D1117] p-5 gap-4 overflow-y-auto">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1 rounded border border-[#262C36] bg-[#11161E] p-1">
                  <button
                    type="button"
                    onClick={() => setSkinMode('paint')}
                    className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                      skinMode === 'paint'
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Pixel Painter
                  </button>
                  <button
                    type="button"
                    onClick={() => setSkinMode('code')}
                    className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                      skinMode === 'code'
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    C++ Skin Code
                  </button>
                </div>

                {skinMode === 'code' && (
                  <button
                    type="button"
                    onClick={() => {
                      const compiled = compileProfile(code);
                      if (compiled) {
                        retroAudio.playVarAssign();
                        setPreviewProfile(compiled);
                        setStatus({ ok: true, msg: `Preview updated for "${compiled.name}".` });
                      }
                    }}
                    className="flex items-center gap-1.5 rounded border border-sky-500/60 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 transition-colors whitespace-nowrap"
                  >
                    <Play className="h-3 w-3 fill-current" />
                    <span>Preview Code</span>
                  </button>
                )}
              </div>

              {skinMode === 'paint' ? (
                <div className="flex flex-1 flex-col lg:flex-row gap-5 items-start">
                  {/* Interactive 16x16 Painter Grid */}
                  <div className="select-none rounded border border-[#2D3440] bg-[#0A0E14] p-2.5">
                    <div
                      className="grid gap-[1px] bg-[#1E2530]"
                      style={{ gridTemplateColumns: 'repeat(16, 18px)' }}
                      onMouseLeave={() => setIsPainting(false)}
                    >
                      {previewProfile.spriteMatrix.map((row, r) =>
                        row
                          .padEnd(16, '.')
                          .split('')
                          .map((ch, c) => (
                            <button
                              key={`${r}_${c}`}
                              type="button"
                              onMouseDown={() => {
                                setIsPainting(true);
                                paintCell(r, c);
                              }}
                              onMouseEnter={() => {
                                if (isPainting) paintCell(r, c);
                              }}
                              aria-label={`Pixel ${c},${r}`}
                              className="h-[18px] w-[18px] transition-none"
                              style={{
                                backgroundColor:
                                  ch === '.'
                                    ? (r + c) % 2 === 0
                                      ? '#0F151F'
                                      : '#131B28'
                                    : previewProfile.palette[ch] ?? '#0B1120',
                              }}
                            />
                          ))
                      )}
                    </div>
                  </div>

                  {/* Color Palette Brush & Live Hex Pickers */}
                  <div className="flex-1 min-w-0 space-y-3 w-full">
                    <div className="text-xs text-slate-400">
                      Pick a color brush and paint on the 16×16 grid. Changes automatically update your C++ sprite code!
                    </div>
                    <div className="space-y-2">
                      {TOKEN_LIST.map((t) => {
                        const hex = previewProfile.palette[t.key] ?? '#0B1120';
                        const active = activeBrush === t.key;
                        return (
                          <div
                            key={t.key}
                            className={`flex items-center justify-between gap-2 rounded border px-3 py-1.5 transition-colors ${
                              active
                                ? 'border-amber-500/70 bg-amber-500/10'
                                : 'border-[#232934] bg-[#11161E]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setActiveBrush(t.key)}
                              className="flex flex-1 items-center gap-2.5 text-left text-xs text-slate-100"
                            >
                              <span
                                className="h-4 w-4 rounded-sm border border-white/25 shrink-0"
                                style={{ backgroundColor: hex }}
                              />
                              <span className="font-medium">{t.label}</span>
                              <span className="font-mono text-[11px] text-slate-400">
                                ({t.key})
                              </span>
                            </button>
                            <input
                              type="color"
                              value={HEX_COLOR_RE.test(hex) ? hex : '#3B82F6'}
                              onChange={(e) => handleColorChange(t.key, e.target.value)}
                              aria-label={`${t.label} color`}
                              className="h-6 w-8 cursor-pointer rounded border border-[#2D3440] bg-transparent p-0"
                            />
                          </div>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => setActiveBrush('.')}
                        className={`flex w-full items-center gap-2.5 rounded border px-3 py-2 text-xs transition-colors ${
                          activeBrush === '.'
                            ? 'border-amber-500/70 bg-amber-500/10 text-white'
                            : 'border-[#232934] bg-[#11161E] text-slate-300 hover:text-white'
                        }`}
                      >
                        <Eraser className="h-3.5 w-3.5" />
                        <span>Eraser (.)</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <CppCodeEditor
                  value={code}
                  onChange={setCode}
                  fontSize={settings.editorFontSize}
                  minHeight="280px"
                  className="flex-1"
                />
              )}

              {status && (
                <div
                  className={`flex items-center gap-2 rounded border px-3 py-2 text-xs ${
                    status.ok
                      ? 'border-emerald-700/70 bg-emerald-950/30 text-emerald-200'
                      : 'border-rose-800/70 bg-rose-950/30 text-rose-200'
                  }`}
                >
                  {status.ok ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
                  )}
                  <span>{status.msg}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleSaveSkin}
                  className="flex items-center gap-2 rounded bg-amber-500 px-5 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Hero &amp; Skin</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Gameplay & Display Settings */}
        {activeTab === 'settings' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Arena Visuals */}
              <section className="space-y-3.5">
                <h3 className="text-sm font-bold text-white border-b border-[#1E2736] pb-2">
                  Arena &amp; Terminal
                </h3>

                {(
                  [
                    [
                      'showGridCoords',
                      'Tile Coordinates (x, y)',
                      'Show bottom-left coordinates on arena tiles for precise movement coding',
                    ],
                    [
                      'showDamageNumbers',
                      'Floating Damage Numbers',
                      'Display hit damage and heal values directly above units',
                    ],
                    [
                      'autoClearEditor',
                      'Clear Terminal After Run',
                      'Automatically empty the code editor after each executed turn',
                    ],
                  ] as const
                ).map(([key, title, desc]) => {
                  const checked = Boolean(settings[key]);
                  return (
                    <button
                      key={key}
                      type="button"
                      role="switch"
                      aria-checked={checked}
                      onClick={() => onUpdateSettings({ ...settings, [key]: !checked })}
                      className="flex w-full items-center justify-between gap-4 rounded-md border border-[#222B3B] bg-[#111722] px-4 py-3.5 text-left hover:border-[#344258] transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white">{title}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">{desc}</div>
                      </div>
                      <span
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                          checked ? 'bg-amber-500' : 'bg-[#253042]'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                            checked ? 'translate-x-[18px]' : 'translate-x-[3px]'
                          }`}
                        />
                      </span>
                    </button>
                  );
                })}
              </section>

              {/* Audio, Speed & Editor Preferences */}
              <section className="space-y-3.5">
                <h3 className="text-sm font-bold text-white border-b border-[#1E2736] pb-2">
                  Audio, Speed &amp; Font
                </h3>

                <div className="rounded-md border border-[#222B3B] bg-[#111722] px-4 py-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          soundVolume: settings.soundVolume === 0 ? 70 : 0,
                        })
                      }
                      className="flex items-center gap-2 font-semibold text-white hover:text-amber-300 transition-colors cursor-pointer"
                    >
                      {settings.soundVolume === 0 ? (
                        <VolumeX className="h-4 w-4 text-rose-400" />
                      ) : (
                        <Volume2 className="h-4 w-4 text-amber-400" />
                      )}
                      <span>Master Sound Volume</span>
                    </button>
                    <span className="font-mono text-amber-300 tabular-nums">
                      {settings.soundVolume === 0 ? 'Muted' : `${settings.soundVolume}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={settings.soundVolume}
                    onChange={(e) => {
                      const vol = Number(e.target.value);
                      onUpdateSettings({ ...settings, soundVolume: vol });
                    }}
                    onMouseUp={() => retroAudio.playVarAssign()}
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>

                <div className="rounded-md border border-[#222B3B] bg-[#111722] px-4 py-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">Combat Animation Speed</span>
                    <span className="font-mono text-sky-300 tabular-nums">
                      {settings.animationSpeed}x
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[0.75, 1, 1.5, 2].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => onUpdateSettings({ ...settings, animationSpeed: spd })}
                        className={`rounded-md py-1.5 font-mono text-xs transition-colors cursor-pointer ${
                          settings.animationSpeed === spd
                            ? 'bg-sky-500 text-slate-950 font-bold'
                            : 'bg-[#0B1018] text-slate-400 hover:text-white border border-[#222B3B]'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-md border border-[#222B3B] bg-[#111722] px-4 py-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">Code Editor Font Size</span>
                    <span className="font-mono text-amber-300 tabular-nums">
                      {settings.editorFontSize}px
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[12, 13, 14, 15].map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => onUpdateSettings({ ...settings, editorFontSize: sz })}
                        className={`rounded-md py-1.5 font-mono text-xs transition-colors cursor-pointer ${
                          settings.editorFontSize === sz
                            ? 'bg-amber-500 text-slate-950 font-bold'
                            : 'bg-[#0B1018] text-slate-400 hover:text-white border border-[#222B3B]'
                        }`}
                      >
                        {sz}px
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            </div>
          </div>
        )}

        {/* TAB 3: Keyboard Controls & Local Data Resets */}
        {activeTab === 'controls' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-white border-b border-[#1E2736] pb-2">
                Keyboard Shortcuts
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {[
                  ['Ctrl + Enter', 'Run the C++ code in the combat terminal'],
                  ['Ctrl + Space', 'Open code autocomplete suggestions anytime'],
                  ['Tab', 'Accept highlighted suggestion or indent 2 spaces'],
                  ['Enter', 'Always insert a new line (never auto-fills)'],
                  ['Up / Down', 'Move inside suggestions or browse history'],
                  ['Esc', 'Dismiss suggestions, close modal, or pause'],
                ].map(([key, label]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-3 rounded-md border border-[#222B3B] bg-[#111722] px-4 py-2.5"
                  >
                    <span className="text-slate-300">{label}</span>
                    <kbd className="rounded border border-[#323E52] bg-[#0B1018] px-2 py-0.5 font-mono text-[11px] text-amber-300 whitespace-nowrap shrink-0">
                      {key}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-bold text-white border-b border-[#1E2736] pb-2">
                Reset Saved Progress
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    id: 'skin',
                    title: 'Reset Hero Skin',
                    desc: `Restore ${HERO_NAME}'s default Cobalt Knight sprite`,
                    action: () => {
                      const def = getDefaultHeroProfile();
                      syncProfileToCode(HERO_NAME, def.palette, def.spriteMatrix);
                      onSaveProfile(def);
                    },
                  },
                  {
                    id: 'funcs',
                    title: 'Clear Custom Functions',
                    desc: 'Remove all saved custom functions and start empty',
                    action: onResetFunctions,
                  },
                  {
                    id: 'armory',
                    title: 'Reset Claimed Bag Weapons',
                    desc: 'Return to starter sword and Hunter Bow for this run',
                    action: onResetArmory,
                  },
                  {
                    id: 'scores',
                    title: 'Reset High Scores',
                    desc: 'Clear best wave, score, and kill records',
                    action: onResetHighScores,
                  },
                ].map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-md border border-[#222B3B] bg-[#111722] px-4 py-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white">{item.title}</div>
                      <div className="text-[11px] text-slate-400">{item.desc}</div>
                    </div>
                    {confirmReset === item.id ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            item.action();
                            setConfirmReset(null);
                            retroAudio.playVarAssign();
                          }}
                          className="rounded bg-rose-500 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-rose-400 whitespace-nowrap cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmReset(null)}
                          className="rounded border border-[#2D3648] bg-[#0B1018] px-2 py-1.5 text-xs text-slate-300 hover:text-white whitespace-nowrap cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmReset(item.id)}
                        className="flex items-center gap-1 rounded border border-[#2A3446] bg-[#0B1018] px-3 py-1.5 text-xs text-rose-300 hover:border-rose-600/60 hover:bg-rose-950/30 whitespace-nowrap cursor-pointer shrink-0"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
