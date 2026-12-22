import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Backpack,
  CheckCircle2,
  Code2,
  Coins,
  GraduationCap,
  Heart,
  Lightbulb,
  Pause,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ArenaCanvas } from './components/ArenaCanvas';
import { ArmoryModal } from './components/ArmoryModal';
import { CppTerminalDock } from './components/CppTerminalDock';
import { EndingCutscene } from './components/EndingCutscene';
import { FunctionLabModal } from './components/FunctionLabModal';
import {
  GameOverModal,
  PauseModal,
  TitleScreen,
  WaveClearModal,
} from './components/GameModals';
import { LevelSelectModal } from './components/LevelSelectModal';
import { ProfileSkinModal } from './components/ProfileSkinModal';
import { ReplayBar } from './components/ReplayBar';
import { StoryCutscene } from './components/StoryCutscene';
import { retroAudio } from './game/audio';
import { executeCppStep } from './game/cppEngine';
import {
  combineCustomFunctions,
  extractFunctionBlocks,
  extractFunctionSignature,
  getDefaultFunctionLibrary,
  loadFunctionLibrary,
  saveFunctionLibrary,
} from './game/customFunctions';
import {
  isDesktopClient,
  loadDesktopLocalSave,
  scheduleDesktopLocalSave,
} from './game/desktopBridge';
import { PixelArenaRenderer } from './game/pixelRenderer';
import { getDefaultHeroProfile, loadHeroProfile, saveHeroProfile } from './game/profile';
import {
  LevelsProgress,
  MAX_LEVEL,
  MAX_WEAPON_UPGRADE,
  getDefaultLevelsProgress,
  getLevelClearReward,
  getUpgradeCost,
  getWeaponUpgradeLevel,
  loadLevelsProgress,
  saveLevelsProgress,
} from './game/progression';
import { DEFAULT_PLAYER_SETTINGS, loadPlayerSettings, savePlayerSettings } from './game/settings';
import { TRAINING_LESSONS } from './game/trainingLessons';
import {
  CustomFunctionLibrary,
  Difficulty,
  GameMode,
  GamePhase,
  HeroProfile,
  HighScoreData,
  PlayerSettings,
  ReplayStepRecord,
  TerminalLogEntry,
  WeaponSpec,
  WorldSnapshot,
} from './game/types';
import {
  FINAL_WAVE,
  GRID_HEIGHT,
  WEAPON_CATALOG,
  createTrainingSnapshot,
  createWaveSnapshot,
  getBiomeForWave,
  getWaveStoryCaption,
} from './game/waves';

const STARTER_RUN_WEAPONS = ['fists', 'sword', 'arrows'];
const EMPTY_HIGH_SCORES: HighScoreData = {
  bestWave: 0,
  bestScore: 0,
  bestKills: 0,
  totalRuns: 0,
};

const HIGH_SCORE_STORAGE_KEY = 'functionit_high_scores_v1';

function loadHighScoresLocal(): HighScoreData {
  try {
    const raw = localStorage.getItem(HIGH_SCORE_STORAGE_KEY);
    if (!raw) return { ...EMPTY_HIGH_SCORES };
    const parsed = JSON.parse(raw) as Partial<HighScoreData>;
    return {
      bestWave: Math.max(0, Number(parsed.bestWave) || 0),
      bestScore: Math.max(0, Number(parsed.bestScore) || 0),
      bestKills: Math.max(0, Number(parsed.bestKills) || 0),
      totalRuns: Math.max(0, Number(parsed.totalRuns) || 0),
    };
  } catch {
    return { ...EMPTY_HIGH_SCORES };
  }
}

function saveHighScoresLocal(hs: HighScoreData): void {
  try {
    localStorage.setItem(HIGH_SCORE_STORAGE_KEY, JSON.stringify(hs));
  } catch {
    // Ignore storage quota errors
  }
}

function mergeHighScores(prev: HighScoreData, wave: number, score: number, kills: number): HighScoreData {
  return {
    bestWave: Math.max(prev.bestWave, wave),
    bestScore: Math.max(prev.bestScore, score),
    bestKills: Math.max(prev.bestKills, kills),
    totalRuns: prev.totalRuns + 1,
  };
}

export default function App() {
  const renderer = useMemo(() => new PixelArenaRenderer(), []);
  const storyPlayedRef = useRef(false);

  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [returnPhaseAfterReplay, setReturnPhaseAfterReplay] = useState<GamePhase>('WAVE_CLEAR');
  const [pauseReturnPhase, setPauseReturnPhase] = useState<GamePhase>('PLAYING');
  const [snapshot, setSnapshot] = useState<WorldSnapshot>(() => createWaveSnapshot(1));
  const [code, setCode] = useState<string>('');
  const [isAnimating, setIsAnimating] = useState(false);
  const [stepCount, setStepCount] = useState(0);
  const [logs, setLogs] = useState<TerminalLogEntry[]>([]);
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [runHistory, setRunHistory] = useState<ReplayStepRecord[]>([]);
  const [muted, setMuted] = useState<boolean>(() => retroAudio.isMuted());
  const [highScores, setHighScores] = useState<HighScoreData>(() => loadHighScoresLocal());

  // Claimed chest weapons in current run (opens dedicated ArmoryModal)
  const [claimedWeapons, setClaimedWeapons] = useState<string[]>([...STARTER_RUN_WEAPONS]);
  const [weaponHint, setWeaponHint] = useState<WeaponSpec | null>(null);
  const [showWeaponBag, setShowWeaponBag] = useState(false);
  const [armoryViewMode, setArmoryViewMode] = useState<'inventory' | 'shop'>('inventory');
  const hintTimerRef = useRef<number | null>(null);

  // Training Ground state
  const [lessonIndex, setLessonIndex] = useState(0);
  const [lessonPassed, setLessonPassed] = useState(false);

  // Player Profile, Settings & Custom Functions (stored locally on this device)
  const [heroProfile, setHeroProfile] = useState<HeroProfile>(() => loadHeroProfile());
  const [settings, setSettings] = useState<PlayerSettings>(() => loadPlayerSettings());
  const [funcLibrary, setFuncLibrary] = useState<CustomFunctionLibrary>(() => loadFunctionLibrary());

  // Mode, Difficulty & 1-100 Levels progression
  const [gameMode, setGameMode] = useState<GameMode>('story');
  const [levelsProgress, setLevelsProgress] = useState<LevelsProgress>(() => loadLevelsProgress());
  const levelsProgressRef = useRef<LevelsProgress>(levelsProgress);
  levelsProgressRef.current = levelsProgress;
  const [showLevelSelect, setShowLevelSelect] = useState(false);
  const [lastCoinsEarned, setLastCoinsEarned] = useState(0);

  // Modal visibility
  const [showFunctionLab, setShowFunctionLab] = useState(false);
  const [functionLabTab, setFunctionLabTab] = useState<string | undefined>(undefined);
  const [showProfileStudio, setShowProfileStudio] = useState(false);
  const [profileInitialTab, setProfileInitialTab] = useState<'skin' | 'settings' | 'controls'>('skin');

  // Replay playback state
  const [replayIndex, setReplayIndex] = useState(0);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [replaySpeed, setReplaySpeed] = useState(1);
  const replayActiveRef = useRef(false);

  const customFunctionsCode = useMemo(
    () => combineCustomFunctions(funcLibrary),
    [funcLibrary]
  );

  // Automatic offline disk save (installed desktop app)
  const desktopReadyRef = useRef(false);
  const skipNextDesktopSaveRef = useRef(false);

  const hydrateSaveData = useCallback(
    (
      saveData: {
        highScores?: Partial<HighScoreData>;
        levelsProgress?: Partial<LevelsProgress>;
        functionLibrary?: Partial<CustomFunctionLibrary>;
        heroProfile?: HeroProfile;
        settings?: Partial<PlayerSettings>;
      } | null
    ) => {
      const nextHighScores: HighScoreData = saveData?.highScores
        ? {
            bestWave: Math.max(0, Number(saveData.highScores.bestWave) || 0),
            bestScore: Math.max(0, Number(saveData.highScores.bestScore) || 0),
            bestKills: Math.max(0, Number(saveData.highScores.bestKills) || 0),
            totalRuns: Math.max(0, Number(saveData.highScores.totalRuns) || 0),
          }
        : { ...EMPTY_HIGH_SCORES };

      const baseProg = getDefaultLevelsProgress();
      const rawProg = saveData?.levelsProgress;
      const nextLevels: LevelsProgress = rawProg
        ? {
            unlockedLevel: Math.max(
              1,
              Math.min(MAX_LEVEL, Math.trunc(Number(rawProg.unlockedLevel) || 1))
            ),
            completedLevels: Array.isArray(rawProg.completedLevels)
              ? rawProg.completedLevels.filter((n): n is number => typeof n === 'number')
              : [],
            coins:
              typeof rawProg.coins === 'number' && Number.isFinite(rawProg.coins) && rawProg.coins >= 0
                ? Math.floor(rawProg.coins)
                : baseProg.coins,
            ownedWeapons: Array.isArray(rawProg.ownedWeapons)
              ? Array.from(new Set([...baseProg.ownedWeapons, ...rawProg.ownedWeapons]))
              : [...baseProg.ownedWeapons],
            weaponUpgrades:
              rawProg.weaponUpgrades && typeof rawProg.weaponUpgrades === 'object'
                ? { ...rawProg.weaponUpgrades }
                : {},
            difficulty:
              rawProg.difficulty === 'easy' ||
              rawProg.difficulty === 'normal' ||
              rawProg.difficulty === 'hard'
                ? rawProg.difficulty
                : baseProg.difficulty,
          }
        : baseProg;

      const baseLib = getDefaultFunctionLibrary();
      const rawLib = saveData?.functionLibrary;
      const nextLib: CustomFunctionLibrary = rawLib
        ? {
            functions: Array.isArray(rawLib.functions) ? rawLib.functions : baseLib.functions,
            completedLessons: Array.isArray(rawLib.completedLessons)
              ? rawLib.completedLessons
              : baseLib.completedLessons,
          }
        : baseLib;

      const nextProfile: HeroProfile =
        saveData?.heroProfile &&
        typeof saveData.heroProfile === 'object' &&
        Array.isArray(saveData.heroProfile.spriteMatrix)
          ? saveData.heroProfile
          : getDefaultHeroProfile();

      const nextSettings: PlayerSettings = saveData?.settings
        ? {
            ...DEFAULT_PLAYER_SETTINGS,
            ...saveData.settings,
          }
        : { ...DEFAULT_PLAYER_SETTINGS };

      setHighScores(nextHighScores);
      saveHighScoresLocal(nextHighScores);

      levelsProgressRef.current = nextLevels;
      setLevelsProgress(nextLevels);
      saveLevelsProgress(nextLevels);

      setFuncLibrary(nextLib);
      saveFunctionLibrary(nextLib);

      setHeroProfile(nextProfile);
      renderer.setHeroProfile(nextProfile);
      saveHeroProfile(nextProfile);

      setSettings(nextSettings);
      savePlayerSettings(nextSettings);
    },
    [renderer]
  );

  // Desktop client: hydrate from permanent offline save.json on boot
  useEffect(() => {
    if (!isDesktopClient()) return;
    let active = true;
    loadDesktopLocalSave().then((saved) => {
      if (!active) return;
      if (saved) {
        skipNextDesktopSaveRef.current = true;
        hydrateSaveData(saved);
      }
      desktopReadyRef.current = true;
    });
    return () => {
      active = false;
    };
  }, [hydrateSaveData]);

  useEffect(() => {
    if (!desktopReadyRef.current) return;
    if (skipNextDesktopSaveRef.current) {
      skipNextDesktopSaveRef.current = false;
      return;
    }
    scheduleDesktopLocalSave({
      highScores,
      levelsProgress,
      functionLibrary: funcLibrary,
      heroProfile,
      settings,
    });
  }, [highScores, levelsProgress, funcLibrary, heroProfile, settings]);

  useEffect(() => {
    renderer.setHeroProfile(heroProfile);
  }, [renderer, heroProfile]);

  useEffect(() => {
    renderer.setDisplayOptions({
      showRangeOverlay: false,
      showGridCoords: settings.showGridCoords,
      showEnemyIntents: false,
      showDamageNumbers: settings.showDamageNumbers,
    });
    retroAudio.setVolume(settings.soundVolume);
  }, [renderer, settings]);

  useEffect(() => {
    renderer.setPaused(
      phase === 'PAUSED' || showFunctionLab || showProfileStudio || showWeaponBag || showLevelSelect
    );
  }, [renderer, phase, showFunctionLab, showProfileStudio, showWeaponBag, showLevelSelect]);

  useEffect(() => {
    return () => {
      if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    };
  }, []);

  const showWeaponHintBanner = useCallback((spec: WeaponSpec) => {
    setWeaponHint(spec);
    if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => {
      setWeaponHint(null);
    }, 14000);
  }, []);

  const handleUpdateSettings = useCallback((next: PlayerSettings) => {
    setSettings(next);
    savePlayerSettings(next);
  }, []);

  const handleSaveFunctionLibrary = useCallback((next: CustomFunctionLibrary) => {
    setFuncLibrary(next);
    saveFunctionLibrary(next);
  }, []);

  const handleSaveHeroProfile = useCallback(
    (next: HeroProfile) => {
      setHeroProfile(next);
      renderer.setHeroProfile(next);
      saveHeroProfile(next);
    },
    [renderer]
  );

  const openFunctionLab = useCallback((tab?: string) => {
    setFunctionLabTab(tab);
    setShowProfileStudio(false);
    setShowFunctionLab(true);
  }, []);

  const openProfileStudio = useCallback((tab: 'skin' | 'settings' | 'controls' = 'skin') => {
    setProfileInitialTab(tab);
    setShowFunctionLab(false);
    setShowProfileStudio(true);
  }, []);

  const handleResetFunctions = useCallback(() => {
    const fresh = getDefaultFunctionLibrary();
    setFuncLibrary(fresh);
    saveFunctionLibrary(fresh);
  }, []);

  const handleResetHighScores = useCallback(() => {
    const empty: HighScoreData = { ...EMPTY_HIGH_SCORES };
    setHighScores(empty);
    saveHighScoresLocal(empty);
  }, []);

  const pushLog = useCallback(
    (kind: TerminalLogEntry['kind'], text: string, wave: number, step: number) => {
      setLogs((prev) => [
        ...prev.slice(-80),
        {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          kind,
          text,
          wave,
          step,
        },
      ]);
    },
    []
  );

  const loadTrainingLesson = useCallback(
    (idx: number) => {
      const lesson = TRAINING_LESSONS[idx];
      const trainSnap = createTrainingSnapshot(lesson.step);
      trainSnap.unlockedWeapons = [...STARTER_RUN_WEAPONS];
      renderer.setSpeedMultiplier(settings.animationSpeed);
      renderer.setSnapshotImmediate(trainSnap);
      setSnapshot(trainSnap);
      setLessonIndex(idx);
      setLessonPassed(false);
      setIsAnimating(false);
      setWeaponHint(null);
      setCode('');
      setLogs([
        {
          id: `train_${lesson.step}_${Date.now()}`,
          kind: 'system',
          text: `Training ${lesson.step}/${TRAINING_LESSONS.length} — ${lesson.title}: ${lesson.goalText}`,
          wave: 0,
          step: 0,
        },
      ]);
    },
    [renderer, settings.animationSpeed]
  );

  const startTraining = useCallback(() => {
    setStepCount(0);
    setRunHistory([]);
    setCommandHistory([]);
    setIsAnimating(false);
    loadTrainingLesson(0);
    setPhase('TRAINING');
  }, [loadTrainingLesson]);

  const updateLevelsProgress = useCallback(
    (updater: (prev: LevelsProgress) => LevelsProgress) => {
      const next = updater(levelsProgressRef.current);
      levelsProgressRef.current = next;
      setLevelsProgress(next);
      saveLevelsProgress(next);
    },
    []
  );

  const handleChangeDifficulty = useCallback(
    (d: Difficulty) => {
      updateLevelsProgress((prev) => ({ ...prev, difficulty: d }));
    },
    [updateLevelsProgress]
  );

  const startLevel = useCallback(
    (levelNum: number) => {
      const prog = levelsProgressRef.current;
      const safeLv = Math.max(1, Math.min(MAX_LEVEL, levelNum));
      setGameMode('levels');
      setShowLevelSelect(false);
      setShowWeaponBag(false);
      const snap = createWaveSnapshot(safeLv, undefined, undefined, {
        mode: 'levels',
        difficulty: prog.difficulty,
      });
      snap.hero.coins = prog.coins;
      snap.unlockedWeapons = [...prog.ownedWeapons];
      renderer.setSpeedMultiplier(settings.animationSpeed);
      renderer.setSnapshotImmediate(snap);
      setSnapshot(snap);
      setClaimedWeapons([...prog.ownedWeapons]);
      setWeaponHint(null);
      setLastCoinsEarned(0);
      setStepCount(0);
      setRunHistory([]);
      setCommandHistory([]);
      setCode('');
      setIsAnimating(false);
      setLogs([
        {
          id: `lvl_${safeLv}_${Date.now()}`,
          kind: 'system',
          text: `Level ${safeLv} · ${snap.map.biomeName} (${prog.difficulty.toUpperCase()})`,
          wave: safeLv,
          step: 0,
        },
      ]);
      setPhase('PLAYING');
    },
    [renderer, settings.animationSpeed]
  );

  const handleBuyWeapon = useCallback(
    (spec: WeaponSpec) => {
      if (armoryViewMode !== 'shop' || gameMode !== 'levels' || spec.cost <= 0) return;
      const prev = levelsProgressRef.current;
      if (prev.ownedWeapons.includes(spec.key)) return;
      if (prev.coins < spec.cost) return;
      const ownedWeapons = Array.from(new Set([...prev.ownedWeapons, spec.key]));
      const next: LevelsProgress = {
        ...prev,
        coins: prev.coins - spec.cost,
        ownedWeapons,
      };
      levelsProgressRef.current = next;
      setLevelsProgress(next);
      saveLevelsProgress(next);
      setClaimedWeapons(ownedWeapons);
      setSnapshot((s) => ({
        ...s,
        unlockedWeapons: ownedWeapons,
        hero: { ...s.hero, coins: next.coins },
      }));
    },
    [armoryViewMode, gameMode]
  );

  const handleUpgradeWeapon = useCallback(
    (spec: WeaponSpec) => {
      if (armoryViewMode !== 'shop' || gameMode !== 'levels') return;
      const prev = levelsProgressRef.current;
      if (!prev.ownedWeapons.includes(spec.key)) return;
      const curLv = getWeaponUpgradeLevel(prev.weaponUpgrades, spec.key);
      if (curLv >= MAX_WEAPON_UPGRADE) return;
      const cost = getUpgradeCost(spec, curLv);
      if (prev.coins < cost) return;
      const next: LevelsProgress = {
        ...prev,
        coins: prev.coins - cost,
        weaponUpgrades: { ...prev.weaponUpgrades, [spec.key]: curLv + 1 },
      };
      levelsProgressRef.current = next;
      setLevelsProgress(next);
      saveLevelsProgress(next);
      setSnapshot((s) => ({
        ...s,
        hero: { ...s.hero, coins: next.coins },
      }));
    },
    [armoryViewMode, gameMode]
  );

  const beginWaveOne = useCallback(() => {
    setGameMode('story');
    // Story Mode uses ONE fixed balanced difficulty ('normal')
    const wave1 = createWaveSnapshot(1, undefined, undefined, {
      mode: 'story',
      difficulty: 'normal',
    });
    wave1.unlockedWeapons = [...STARTER_RUN_WEAPONS];
    renderer.setSpeedMultiplier(settings.animationSpeed);
    renderer.setSnapshotImmediate(wave1);
    setSnapshot(wave1);
    setClaimedWeapons([...STARTER_RUN_WEAPONS]);
    setWeaponHint(null);
    setLastCoinsEarned(0);
    setStepCount(0);
    setRunHistory([]);
    setCommandHistory([]);
    setCode('');
    setIsAnimating(false);
    setLogs([
      {
        id: 'init_1',
        kind: 'system',
        text: `Wave 1/${FINAL_WAVE}: ${wave1.map.biomeName}. ${getWaveStoryCaption(1)}`,
        wave: 1,
        step: 0,
      },
    ]);
    setPhase('PLAYING');
  }, [renderer, settings.animationSpeed]);

  // Story plays ONLY ONCE right before the very first Wave 1
  const startGame = useCallback(() => {
    setGameMode('story');
    if (!storyPlayedRef.current) {
      storyPlayedRef.current = true;
      setPhase('STORY');
    } else {
      beginWaveOne();
    }
  }, [beginWaveOne]);

  const handleFinishStory = useCallback(() => {
    beginWaveOne();
  }, [beginWaveOne]);

  const handleQuitToMenu = useCallback(() => {
    replayActiveRef.current = false;
    setReplayPlaying(false);
    setIsAnimating(false);
    setWeaponHint(null);
    setShowFunctionLab(false);
    setShowProfileStudio(false);
    renderer.setPaused(false);
    renderer.setSnapshotImmediate(snapshot);
    setPhase('TITLE_MENU');
  }, [renderer, snapshot]);

  const handleRestartCurrentWave = useCallback(() => {
    if (pauseReturnPhase === 'TRAINING' || snapshot.isTraining) {
      loadTrainingLesson(lessonIndex);
      renderer.setPaused(false);
      setPhase('TRAINING');
      return;
    }
    const waveNum = Math.max(1, snapshot.waveNumber);
    const waveStartRec = runHistory.find((r) => r.waveNumber === waveNum && r.waveStartSnapshot);
    const activeDiff: Difficulty = gameMode === 'levels' ? levelsProgress.difficulty : 'normal';
    const freshSnap = waveStartRec?.waveStartSnapshot
      ? {
          ...waveStartRec.waveStartSnapshot,
          hero: { ...waveStartRec.waveStartSnapshot.hero },
          enemies: waveStartRec.waveStartSnapshot.enemies.map((e) => ({ ...e })),
          pickups: waveStartRec.waveStartSnapshot.pickups.map((p) => ({ ...p })),
          variables: { ...waveStartRec.waveStartSnapshot.variables },
        }
      : createWaveSnapshot(waveNum, undefined, undefined, {
          mode: gameMode,
          difficulty: activeDiff,
        });
    if (gameMode === 'levels') {
      freshSnap.hero.coins = levelsProgress.coins;
      freshSnap.unlockedWeapons = [...levelsProgress.ownedWeapons];
    } else {
      freshSnap.unlockedWeapons = [...claimedWeapons];
    }
    renderer.setPaused(false);
    renderer.setSpeedMultiplier(settings.animationSpeed);
    renderer.setSnapshotImmediate(freshSnap);
    setSnapshot(freshSnap);
    setWeaponHint(null);
    setIsAnimating(false);
    setCode('');
    setRunHistory((prev) => prev.filter((r) => r.waveNumber < waveNum));
    pushLog(
      'system',
      gameMode === 'levels' ? `Level ${waveNum} restarted.` : `Wave ${waveNum} restarted.`,
      waveNum,
      stepCount
    );
    setPhase('PLAYING');
  }, [
    pauseReturnPhase,
    snapshot,
    lessonIndex,
    loadTrainingLesson,
    runHistory,
    gameMode,
    levelsProgress.difficulty,
    levelsProgress.coins,
    levelsProgress.ownedWeapons,
    claimedWeapons,
    renderer,
    settings.animationSpeed,
    pushLog,
    stepCount,
  ]);

  const handleToggleMute = useCallback(() => {
    const next = !muted;
    retroAudio.setMuted(next);
    setMuted(next);
  }, [muted]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showWeaponBag) {
          setShowWeaponBag(false);
          return;
        }
        if (showLevelSelect) {
          setShowLevelSelect(false);
          return;
        }
        if (showFunctionLab) {
          setShowFunctionLab(false);
          return;
        }
        if (showProfileStudio) {
          setShowProfileStudio(false);
          return;
        }
        if (phase === 'PLAYING' || phase === 'TRAINING') {
          setPauseReturnPhase(phase);
          setPhase('PAUSED');
        } else if (phase === 'PAUSED') {
          setPhase(pauseReturnPhase);
        }
        return;
      }

      if (showFunctionLab || showProfileStudio || showWeaponBag || showLevelSelect || phase === 'STORY' || phase === 'ENDING') return;

      if (phase === 'TITLE_MENU' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        startGame();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    phase,
    isAnimating,
    pauseReturnPhase,
    startGame,
    showFunctionLab,
    showProfileStudio,
    showWeaponBag,
    showLevelSelect,
  ]);

  const handleExecuteCode = useCallback(
    (overrideCode?: string) => {
      if ((phase !== 'PLAYING' && phase !== 'TRAINING') || isAnimating) return;
      const source = (overrideCode ?? code).trim();
      if (!source) return;

      const prevSnap = snapshot;
      let result;
      try {
        result = executeCppStep(source, prevSnap, {
          customFunctionsCode,
          unlockedWeapons: gameMode === 'levels' ? levelsProgress.ownedWeapons : claimedWeapons,
          weaponUpgrades: gameMode === 'levels' ? levelsProgress.weaponUpgrades : undefined,
          mode: gameMode,
          difficulty: gameMode === 'levels' ? levelsProgress.difficulty : 'normal',
        });
      } catch (err) {
        retroAudio.playError();
        pushLog(
          'error',
          err instanceof Error ? err.message : 'Unexpected code execution error.',
          prevSnap.waveNumber,
          stepCount
        );
        return;
      }

      if (!result.ok) {
        retroAudio.playError();
        pushLog('error', result.error ?? 'C++ syntax error', prevSnap.waveNumber, stepCount);
        return;
      }

      const nextUnlocks = result.nextSnapshot.unlockedWeapons ?? claimedWeapons;
      const newlyClaimedKey = nextUnlocks.find((k) => !claimedWeapons.includes(k));
      if (nextUnlocks.length !== claimedWeapons.length) {
        setClaimedWeapons(Array.from(new Set([...claimedWeapons, ...nextUnlocks])));
      }
      const pickupWeaponEv = result.events.find(
        (ev) => ev.type === 'pickup' && ev.kind === 'weapon' && ev.weaponKey
      );
      if (pickupWeaponEv && pickupWeaponEv.type === 'pickup' && pickupWeaponEv.weaponKey) {
        const spec = WEAPON_CATALOG[pickupWeaponEv.weaponKey];
        if (spec) showWeaponHintBanner(spec);
      } else if (newlyClaimedKey && WEAPON_CATALOG[newlyClaimedKey]) {
        showWeaponHintBanner(WEAPON_CATALOG[newlyClaimedKey]);
      }

      if (result.declaredFunctionNames && result.declaredFunctionNames.length > 0) {
        const blocks = extractFunctionBlocks(source);
        if (blocks.length > 0) {
          setFuncLibrary((prevLib) => {
            const nextFns = [...prevLib.functions];
            let changed = false;
            for (const blk of blocks) {
              const meta = extractFunctionSignature(blk);
              if (meta.name === 'main') continue;
              // Never silently overwrite functions already saved in Function Studio
              const existingIdx = nextFns.findIndex(
                (f) => f.name.toLowerCase() === meta.name.toLowerCase()
              );
              if (existingIdx >= 0) continue;
              nextFns.push({
                id: `fn_${Date.now()}_${meta.name}`,
                name: meta.name,
                signature: meta.signature,
                code: blk.trim(),
              });
              changed = true;
            }
            if (!changed) return prevLib;
            const nextLib: CustomFunctionLibrary = { ...prevLib, functions: nextFns };
            saveFunctionLibrary(nextLib);
            return nextLib;
          });
        }
      }

      const nextStep = stepCount + 1;
      setStepCount(nextStep);
      setCommandHistory((prev) => [...prev.slice(-30), source]);
      pushLog('code', source, prevSnap.waveNumber, nextStep);

      result.stdout.forEach((line) => {
        pushLog('stdout', line, prevSnap.waveNumber, nextStep);
      });

      result.events.forEach((ev) => {
        if (ev.type === 'enemy_attack') {
          pushLog('enemy', `${ev.handle} hit you for -${ev.damage} HP`, prevSnap.waveNumber, nextStep);
        } else if (ev.type === 'hazard_damage') {
          pushLog('enemy', `Hazard tile dealt -${ev.amount} HP`, prevSnap.waveNumber, nextStep);
        }
      });

      if (settings.autoClearEditor && !overrideCode) {
        setCode('');
      }

      if (phase === 'PLAYING') {
        const isFirstStepOfWave = !runHistory.some((r) => r.waveNumber === prevSnap.waveNumber);
        const record: ReplayStepRecord = {
          stepNumber: nextStep,
          waveNumber: prevSnap.waveNumber,
          code: source,
          stdout: result.stdout,
          events: result.events,
          waveStartSnapshot: isFirstStepOfWave ? prevSnap : undefined,
          postSnapshot: result.nextSnapshot,
        };
        setRunHistory((prev) => [...prev, record]);
      }

      setIsAnimating(true);

      try {
        renderer.setSpeedMultiplier(settings.animationSpeed);
        renderer.enqueueStepSequence(prevSnap, result.nextSnapshot, result.events, () => {
          setSnapshot(result.nextSnapshot);
          setIsAnimating(false);

        if (phase === 'TRAINING') {
          const activeLesson = TRAINING_LESSONS[lessonIndex];
          if (activeLesson && activeLesson.isCompleted(result.nextSnapshot)) {
            retroAudio.playWaveClear();
            setLessonPassed(true);
            pushLog(
              'stdout',
              `Lesson ${activeLesson.step} complete! Click Next Lesson to continue.`,
              0,
              nextStep
            );
          }
          return;
        }

        if (result.nextSnapshot.hero.hp <= 0) {
          retroAudio.playGameOver();
          setHighScores((prev) => {
            const next = mergeHighScores(
              prev,
              result.nextSnapshot.waveNumber,
              result.nextSnapshot.hero.score,
              result.nextSnapshot.hero.kills
            );
            saveHighScoresLocal(next);
            return next;
          });
          setPhase('GAME_OVER');
        } else if (result.nextSnapshot.enemies.every((e) => !e.alive)) {
          setHighScores((prev) => {
            const next = mergeHighScores(
              prev,
              result.nextSnapshot.waveNumber,
              result.nextSnapshot.hero.score,
              result.nextSnapshot.hero.kills
            );
            saveHighScoresLocal(next);
            return next;
          });
          if (gameMode === 'levels') {
            const clearedLv = result.nextSnapshot.waveNumber;
            const reward = getLevelClearReward(clearedLv, levelsProgress.difficulty);
            setLastCoinsEarned(reward);
            updateLevelsProgress((prev) => ({
              ...prev,
              coins: prev.coins + reward,
              unlockedLevel: Math.min(MAX_LEVEL, Math.max(prev.unlockedLevel, clearedLv + 1)),
              completedLevels: prev.completedLevels.includes(clearedLv)
                ? prev.completedLevels
                : [...prev.completedLevels, clearedLv],
            }));
            retroAudio.playWaveClear();
            setPhase('WAVE_CLEAR');
          } else if (result.nextSnapshot.waveNumber >= FINAL_WAVE) {
            setPhase('ENDING');
          } else {
            retroAudio.playWaveClear();
            setPhase('WAVE_CLEAR');
          }
        }
        });
      } catch (err) {
        setSnapshot(result.nextSnapshot);
        setIsAnimating(false);
        pushLog(
          'error',
          err instanceof Error ? err.message : 'Animation playback error — state synced.',
          prevSnap.waveNumber,
          nextStep
        );
      }
    },
    [
      phase,
      isAnimating,
      code,
      snapshot,
      stepCount,
      runHistory,
      lessonIndex,
      pushLog,
      renderer,
      customFunctionsCode,
      claimedWeapons,
      gameMode,
      levelsProgress.difficulty,
      levelsProgress.ownedWeapons,
      levelsProgress.weaponUpgrades,
      updateLevelsProgress,
      showWeaponHintBanner,
      settings.animationSpeed,
      settings.autoClearEditor,
    ]
  );

  const handleNextWave = useCallback(() => {
    const nextWaveNum = snapshot.waveNumber + 1;
    if (gameMode === 'levels') {
      startLevel(Math.min(MAX_LEVEL, nextWaveNum));
      return;
    }
    const nextSnap = createWaveSnapshot(nextWaveNum, snapshot.hero, snapshot.variables, {
      mode: 'story',
      difficulty: 'normal',
    });
    nextSnap.unlockedWeapons = [...claimedWeapons];
    renderer.setSpeedMultiplier(settings.animationSpeed);
    renderer.setSnapshotImmediate(nextSnap);
    setSnapshot(nextSnap);
    setWeaponHint(null);
    setCode('');
    pushLog(
      'system',
      `Wave ${nextWaveNum}/${FINAL_WAVE}: ${nextSnap.map.biomeName}. ${getWaveStoryCaption(nextWaveNum)}`,
      nextWaveNum,
      stepCount
    );
    setPhase('PLAYING');
  }, [
    snapshot,
    gameMode,
    startLevel,
    levelsProgress.difficulty,
    renderer,
    pushLog,
    stepCount,
    claimedWeapons,
    settings.animationSpeed,
  ]);

  // Replay driver
  const playReplayAtIndex = useCallback(
    (idx: number, records: ReplayStepRecord[], speed: number) => {
      if (!replayActiveRef.current || idx >= records.length) {
        setReplayPlaying(false);
        return;
      }
      const rec = records[idx];
      const prevSnap =
        rec.waveStartSnapshot ??
        (idx > 0 ? records[idx - 1].postSnapshot : rec.postSnapshot);

      if (rec.waveStartSnapshot) {
        renderer.setSnapshotImmediate(rec.waveStartSnapshot);
      }

      renderer.setSpeedMultiplier(speed);
      renderer.enqueueStepSequence(prevSnap, rec.postSnapshot, rec.events, () => {
        if (!replayActiveRef.current) return;
        if (idx + 1 < records.length) {
          setReplayIndex(idx + 1);
        } else {
          setReplayPlaying(false);
        }
      });
    },
    [renderer]
  );

  useEffect(() => {
    if (phase !== 'REPLAY') {
      replayActiveRef.current = false;
      return;
    }
    replayActiveRef.current = replayPlaying;
    renderer.setSpeedMultiplier(replaySpeed);

    if (replayPlaying && !renderer.isAnimating() && replayIndex < runHistory.length) {
      playReplayAtIndex(replayIndex, runHistory, replaySpeed);
    }
  }, [phase, replayPlaying, replayIndex, replaySpeed, runHistory, playReplayAtIndex, renderer]);

  const handleStartReplay = useCallback(
    (returnTo: GamePhase) => {
      if (runHistory.length === 0) return;
      setReturnPhaseAfterReplay(returnTo);
      setReplayIndex(0);
      setReplayPlaying(true);
      replayActiveRef.current = true;
      const firstSnap = runHistory[0].waveStartSnapshot ?? runHistory[0].postSnapshot;
      renderer.setSnapshotImmediate(firstSnap);
      setPhase('REPLAY');
    },
    [runHistory, renderer]
  );

  const handleRestartReplay = useCallback(() => {
    if (runHistory.length === 0) return;
    const firstSnap = runHistory[0].waveStartSnapshot ?? runHistory[0].postSnapshot;
    renderer.setSnapshotImmediate(firstSnap);
    setReplayIndex(0);
    setReplayPlaying(true);
    replayActiveRef.current = true;
  }, [runHistory, renderer]);

  const handleExitReplay = useCallback(() => {
    replayActiveRef.current = false;
    setReplayPlaying(false);
    renderer.setSpeedMultiplier(settings.animationSpeed);
    renderer.setSnapshotImmediate(snapshot);
    setPhase(returnPhaseAfterReplay);
  }, [renderer, snapshot, returnPhaseAfterReplay, settings.animationSpeed]);

  const modals = (
    <>
      {showFunctionLab && (
        <FunctionLabModal
          library={funcLibrary}
          initialTab={functionLabTab}
          editorFontSize={settings.editorFontSize}
          onSave={handleSaveFunctionLibrary}
          onClose={() => setShowFunctionLab(false)}
        />
      )}

      {showProfileStudio && (
        <ProfileSkinModal
          profile={heroProfile}
          settings={settings}
          initialTab={profileInitialTab}
          onSaveProfile={handleSaveHeroProfile}
          onUpdateSettings={handleUpdateSettings}
          onResetArmory={() => setClaimedWeapons([...STARTER_RUN_WEAPONS])}
          onResetFunctions={handleResetFunctions}
          onResetHighScores={handleResetHighScores}
          onClose={() => setShowProfileStudio(false)}
        />
      )}

      {showWeaponBag && (
        <ArmoryModal
          viewMode={armoryViewMode}
          claimedWeapons={gameMode === 'levels' ? levelsProgress.ownedWeapons : claimedWeapons}
          waveNumber={snapshot.waveNumber}
          coins={levelsProgress.coins}
          weaponUpgrades={levelsProgress.weaponUpgrades}
          onBuyWeapon={handleBuyWeapon}
          onUpgradeWeapon={handleUpgradeWeapon}
          onUseWeapon={(spec, snippet) => {
            setCode(snippet);
            showWeaponHintBanner(spec);
            setShowWeaponBag(false);
          }}
          onClose={() => setShowWeaponBag(false)}
        />
      )}

      {showLevelSelect && !showWeaponBag && (
        <LevelSelectModal
          progress={levelsProgress}
          onSelectDifficulty={handleChangeDifficulty}
          onStartLevel={startLevel}
          onOpenShop={() => {
            setGameMode('levels');
            setArmoryViewMode('shop');
            setShowWeaponBag(true);
          }}
          onClose={() => setShowLevelSelect(false)}
        />
      )}
    </>
  );

  if (phase === 'STORY') {
    return (
      <StoryCutscene
        heroProfile={heroProfile}
        muted={muted}
        onToggleMute={handleToggleMute}
        onFinish={handleFinishStory}
      />
    );
  }

  if (phase === 'ENDING') {
    return (
      <EndingCutscene
        heroProfile={heroProfile}
        waveNumber={snapshot.waveNumber}
        kills={snapshot.hero.kills}
        score={snapshot.hero.score}
        totalSteps={stepCount}
        muted={muted}
        onToggleMute={handleToggleMute}
        onWatchReplay={() => handleStartReplay('ENDING')}
        onPlayAgain={beginWaveOne}
        onQuitToMenu={handleQuitToMenu}
      />
    );
  }

  if (phase === 'TITLE_MENU') {
    return (
      <>
        <TitleScreen
          onStartStory={startGame}
          onOpenLevels={() => setShowLevelSelect(true)}
          onStartTraining={startTraining}
          onOpenFunctionLab={() => openFunctionLab('shoot')}
          onOpenProfile={() => openProfileStudio('skin')}
          highScores={highScores}
        />
        {modals}
      </>
    );
  }

  const aliveCount = snapshot.enemies.filter((e) => e.alive).length;
  const hpPercent = Math.max(0, Math.min(100, Math.round((snapshot.hero.hp / snapshot.hero.maxHp) * 100)));
  const nextWaveBiome = getBiomeForWave(snapshot.waveNumber + 1).biomeName;
  const currentLesson = TRAINING_LESSONS[lessonIndex];
  const ownedBagSpecs = claimedWeapons
    .filter((k) => k !== 'fists' && WEAPON_CATALOG[k])
    .map((k) => WEAPON_CATALOG[k]);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#070A10]">
      {/* Left: Maximized Unobstructed Arena Column (HUD docked above canvas) */}
      <div className="flex flex-1 min-w-0 h-full flex-col">
        {/* Sleek Top HUD Bar — Health, Potions & Bag Right Beside Each Other */}
        <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[#1E2736] bg-[#0F1520] px-4">
          <div className="flex items-center gap-3 min-w-0">
            {/* Health Bar */}
            <div className="flex items-center gap-2 shrink-0">
              <Heart className="h-4 w-4 shrink-0 text-rose-400 fill-rose-500" />
              <div className="relative h-2.5 w-24 overflow-hidden rounded-sm border border-[#2A3446] bg-[#090D14]">
                <div
                  className={`h-full transition-all duration-200 ${
                    hpPercent > 55
                      ? 'bg-emerald-500'
                      : hpPercent > 28
                      ? 'bg-amber-400'
                      : 'bg-rose-500'
                  }`}
                  style={{ width: `${hpPercent}%` }}
                />
              </div>
              <span className="font-mono text-xs font-bold text-white tabular-nums">
                {snapshot.hero.hp}/{snapshot.hero.maxHp}
              </span>
              <span
                className="hidden sm:inline font-mono text-[11px] text-emerald-300 tabular-nums whitespace-nowrap"
                title="Extra heal potions — use heal(); to restore +35 HP"
              >
                +{snapshot.hero.potions} heal
              </span>
              <span className="hidden md:inline font-mono text-[11px] text-slate-400 tabular-nums">
                ({snapshot.hero.x},{GRID_HEIGHT - 1 - snapshot.hero.y})
              </span>
            </div>

            {/* Guns Inventory ONLY during active gameplay (Shop opens between levels) */}
            {phase === 'PLAYING' && (
              <>
                <span className="h-4 w-px bg-[#242D3C] shrink-0" />
                {gameMode === 'levels' && (
                  <span className="flex items-center gap-1 font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                    <Coins className="h-3.5 w-3.5" />
                    {levelsProgress.coins}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    retroAudio.playClick();
                    setArmoryViewMode('inventory');
                    setShowWeaponBag(true);
                  }}
                  className="flex items-center gap-1.5 rounded border border-[#263042] bg-[#141B27] px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-amber-400/70 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Backpack className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  <span className="font-mono text-[11px] font-bold">
                    Guns ({gameMode === 'levels' ? Math.max(0, levelsProgress.ownedWeapons.filter((k) => k !== 'fists').length) : ownedBagSpecs.length})
                  </span>
                </button>
              </>
            )}
          </div>

          {/* Slimmed, uncluttered right HUD controls */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-xs tabular-nums text-amber-300 font-bold whitespace-nowrap">
              {phase === 'TRAINING'
                ? `L${currentLesson.step}/${TRAINING_LESSONS.length}`
                : gameMode === 'levels'
                ? `Lv ${snapshot.waveNumber}`
                : `W${snapshot.waveNumber}/${FINAL_WAVE}`}
            </span>
            <span className="hidden sm:inline font-mono text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
              {aliveCount} foes
            </span>

            <span className="h-4 w-px bg-[#242D3C]" />

            {phase === 'TRAINING' && (
              <button
                type="button"
                onClick={startGame}
                className="flex items-center gap-1 rounded bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>Story</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="rounded p-1.5 text-slate-300 hover:bg-[#1A2232] hover:text-white transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            {(phase === 'PLAYING' || phase === 'TRAINING') && (
              <button
                type="button"
                onClick={() => {
                  setPauseReturnPhase(phase);
                  setPhase('PAUSED');
                }}
                aria-label="Pause game"
                className="rounded bg-[#18202E] p-1.5 text-amber-300 hover:bg-[#222D40] transition-colors cursor-pointer"
              >
                <Pause className="h-4 w-4" />
              </button>
            )}
          </div>
        </header>

        {/* Sleek Weapon Hint Strip (only shown after chest claim or clicking a bag chip) */}
        {weaponHint && phase === 'PLAYING' && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-amber-500/40 bg-[#141923] px-4 py-1.5">
            <div className="flex flex-wrap items-center gap-2 min-w-0 text-xs">
              <Sparkles className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span className="font-bold text-amber-300 whitespace-nowrap">
                {weaponHint.label}
              </span>
              <span className="font-mono text-sky-300 whitespace-nowrap">
                {weaponHint.range} tiles
              </span>
              <span className="font-mono text-emerald-300 whitespace-nowrap">
                {weaponHint.damage} dmg
              </span>
              <span className="text-slate-600 hidden md:inline">|</span>
              <code className="font-mono text-[11px] text-slate-100 truncate">
                {weaponHint.kind === 'ranged'
                  ? `string a = "${weaponHint.codeName}"; shoot(a, enemy[0]);`
                  : `attack("${weaponHint.codeName}", enemy[0]);`}
              </code>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setCode(
                    weaponHint.kind === 'ranged'
                      ? `string a = "${weaponHint.codeName}";\nshoot(a, enemy[0]);`
                      : `attack("${weaponHint.codeName}", enemy[0]);`
                  );
                }}
                className="flex items-center gap-1 rounded bg-amber-500 px-2 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
              >
                <Code2 className="h-3 w-3" />
                <span>Use</span>
              </button>
              <button
                type="button"
                onClick={() => setWeaponHint(null)}
                aria-label="Dismiss hint"
                className="rounded p-1 text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Full-Viewport Crisp 2x Pixel Canvas */}
        <main className="relative flex-1 min-h-0">
          <ArenaCanvas renderer={renderer} />

          {/* Training Coach Overlay */}
          {phase === 'TRAINING' && currentLesson && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center px-4 pb-3">
              <div className="pointer-events-auto flex w-full max-w-3xl items-center justify-between gap-4 rounded border border-[#262C36] bg-[#0D1117]/95 px-4 py-2.5 shadow-xl">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
                    {lessonPassed ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    ) : (
                      <GraduationCap className="h-4 w-4 shrink-0" />
                    )}
                    <span>
                      Lesson {currentLesson.step}/{TRAINING_LESSONS.length}: {currentLesson.title}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-white">{currentLesson.goalText}</p>
                  <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <Lightbulb className="h-3 w-3 text-amber-400 shrink-0" />
                    <span>{currentLesson.hintText}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setCode(currentLesson.exampleCode)}
                    className="rounded border border-[#2D3440] bg-[#161B22] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-500/60 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Example
                  </button>

                  {lessonPassed && (
                    <button
                      type="button"
                      onClick={() => {
                        if (lessonIndex + 1 < TRAINING_LESSONS.length) {
                          loadTrainingLesson(lessonIndex + 1);
                        } else {
                          startGame();
                        }
                      }}
                      className="flex items-center gap-1 rounded bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <span>
                        {lessonIndex + 1 < TRAINING_LESSONS.length ? 'Next' : 'Start Wave 1'}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Right: Balanced C++ IDE Dock */}
      <div className="w-[400px] lg:w-[430px] shrink-0 h-full">
        {phase === 'REPLAY' ? (
          <ReplayBar
            records={runHistory}
            currentIndex={replayIndex}
            isPlaying={replayPlaying}
            speed={replaySpeed}
            onTogglePlay={() => {
              if (replayIndex >= runHistory.length - 1 && !replayPlaying) {
                handleRestartReplay();
              } else {
                setReplayPlaying((p) => !p);
              }
            }}
            onChangeSpeed={(s) => setReplaySpeed(s)}
            onRestartReplay={handleRestartReplay}
            onExitReplay={handleExitReplay}
          />
        ) : (
          <CppTerminalDock
            code={code}
            onCodeChange={setCode}
            onRunStep={handleExecuteCode}
            onWaitTurn={() => handleExecuteCode('wait();')}
            isAnimating={isAnimating}
            isDisabled={phase !== 'PLAYING' && phase !== 'TRAINING'}
            isTraining={phase === 'TRAINING'}
            hero={snapshot.hero}
            enemies={snapshot.enemies}
            variables={snapshot.variables}
            logs={logs}
            commandHistory={commandHistory}
            customFunctions={funcLibrary.functions}
            editorFontSize={settings.editorFontSize}
            onClearLogs={() => setLogs([])}
            onOpenFunctionLab={() => openFunctionLab('shoot')}
          />
        )}
      </div>

      {/* Modals */}
      {phase === 'PAUSED' && (
        <PauseModal
          waveNumber={snapshot.waveNumber}
          biomeName={snapshot.map.biomeName}
          hp={snapshot.hero.hp}
          maxHp={snapshot.hero.maxHp}
          potions={snapshot.hero.potions}
          kills={snapshot.hero.kills}
          score={snapshot.hero.score}
          onResume={() => setPhase(pauseReturnPhase)}
          onWatchReplay={() => handleStartReplay('PAUSED')}
          onRestartWave={handleRestartCurrentWave}
          onRestart={beginWaveOne}
          onStartTraining={startTraining}
          onOpenFunctionLab={() => openFunctionLab('shoot')}
          onOpenProfile={() => openProfileStudio('skin')}
          onQuit={handleQuitToMenu}
          hasReplaySteps={runHistory.length > 0}
        />
      )}

      {phase === 'WAVE_CLEAR' && (
        <WaveClearModal
          mode={gameMode}
          waveNumber={snapshot.waveNumber}
          biomeName={snapshot.map.biomeName}
          nextBiomeName={nextWaveBiome}
          kills={snapshot.hero.kills}
          score={snapshot.hero.score}
          coinsEarned={lastCoinsEarned}
          onNextWave={handleNextWave}
          onOpenShop={() => {
            setArmoryViewMode('shop');
            setShowWeaponBag(true);
          }}
          onWatchReplay={() => handleStartReplay('WAVE_CLEAR')}
        />
      )}

      {phase === 'GAME_OVER' && (
        <GameOverModal
          mode={gameMode}
          waveNumber={snapshot.waveNumber}
          biomeName={snapshot.map.biomeName}
          kills={snapshot.hero.kills}
          score={snapshot.hero.score}
          totalSteps={stepCount}
          onOpenShop={() => {
            setArmoryViewMode('shop');
            setShowWeaponBag(true);
          }}
          onWatchReplay={() => handleStartReplay('GAME_OVER')}
          onRestart={() => (gameMode === 'levels' ? startLevel(snapshot.waveNumber) : beginWaveOne())}
          onQuit={handleQuitToMenu}
        />
      )}

      {modals}
    </div>
  );
}
