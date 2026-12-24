import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CircleDot,
  Dices,
  Layers,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Moon,
  Repeat,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DURATION_MS,
  type AnimationMode,
  type DrawDuration,
  type DrawRecord,
  type Entry,
  type EntryCategory,
  type RangeConfig,
  type ThemeMode,
} from './types/draw';
import { DEFAULT_ENTRIES } from './data/defaultEntries';
import { soundEngine } from './utils/sound';
import { SpotlightReel } from './components/SpotlightReel';
import { RouletteWheel } from './components/RouletteWheel';
import { Roulette3D } from './components/Roulette3D';
import { GridSweep } from './components/GridSweep';
import { GridGroupSweep } from './components/GridGroupSweep';
import { GroupKnockout } from './components/GroupKnockout';
import { WinnerModal } from './components/WinnerModal';
import { RosterDrawer } from './components/RosterDrawer';
import { AddEntriesModal } from './components/AddEntriesModal';
import { HistoryDrawer } from './components/HistoryDrawer';
import { SettingsModal } from './components/SettingsModal';
import { PrintSheetView } from './components/PrintSheetView';

const STORAGE_KEY = 'drawstage-state-v1';

interface PersistedState {
  entries: Entry[];
  history: DrawRecord[];
  mode: AnimationMode;
  duration: DrawDuration;
  interactiveMode: boolean;
  allowRepeat: boolean;
  soundEnabled: boolean;
  range: RangeConfig;
  theme: ThemeMode;
}

const DEFAULT_RANGE: RangeConfig = {
  enabled: false,
  min: 0,
  max: 80,
};

const DEFAULT_ENTRY_BY_ID = new Map(DEFAULT_ENTRIES.map((e) => [e.id, e]));

/** Updates cached default entries whose icon duplicates another entry so returning browsers get 130 unique icons */
function repairDuplicateDefaultIcons(entries: Entry[]): Entry[] {
  const counts = new Map<string, number>();
  for (const e of entries) {
    counts.set(e.icon, (counts.get(e.icon) ?? 0) + 1);
  }
  const hasDuplicates = Array.from(counts.values()).some((c) => c > 1);
  if (!hasDuplicates) return entries;
  return entries.map((entry) => {
    const def = DEFAULT_ENTRY_BY_ID.get(entry.id);
    if (def && (counts.get(entry.icon) ?? 0) > 1 && def.icon !== entry.icon) {
      return { ...entry, icon: def.icon };
    }
    return entry;
  });
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        entries: DEFAULT_ENTRIES,
        history: [],
        mode: 'reel',
        duration: '10s',
        interactiveMode: false,
        allowRepeat: false,
        soundEnabled: true,
        range: DEFAULT_RANGE,
        theme: 'dark',
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const rawEntries = Array.isArray(parsed.entries) && parsed.entries.length > 0 ? parsed.entries : DEFAULT_ENTRIES;
    const entries = repairDuplicateDefaultIcons(rawEntries);
    const history = Array.isArray(parsed.history) ? parsed.history : [];
    const mode: AnimationMode =
      parsed.mode === 'reel' ||
      parsed.mode === 'wheel' ||
      parsed.mode === 'roulette3d' ||
      parsed.mode === 'grid' ||
      parsed.mode === 'gridgroup' ||
      parsed.mode === 'knockout'
        ? parsed.mode
        : 'reel';
    const duration: DrawDuration =
      parsed.duration === '10s' || parsed.duration === '15s' || parsed.duration === '20s'
        ? parsed.duration
        : '10s';
    const interactiveMode = typeof parsed.interactiveMode === 'boolean' ? parsed.interactiveMode : false;
    const allowRepeat = typeof parsed.allowRepeat === 'boolean' ? parsed.allowRepeat : false;
    const soundEnabled = typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true;
    const range: RangeConfig =
      parsed.range &&
      typeof parsed.range.enabled === 'boolean' &&
      typeof parsed.range.min === 'number' &&
      typeof parsed.range.max === 'number'
        ? parsed.range
        : DEFAULT_RANGE;
    const theme: ThemeMode = parsed.theme === 'light' || parsed.theme === 'dark' ? parsed.theme : 'dark';
    return { entries, history, mode, duration, interactiveMode, allowRepeat, soundEnabled, range, theme };
  } catch {
    return {
      entries: DEFAULT_ENTRIES,
      history: [],
      mode: 'reel',
      duration: '10s',
      interactiveMode: false,
      allowRepeat: false,
      soundEnabled: true,
      range: DEFAULT_RANGE,
      theme: 'dark',
    };
  }
}

function pickRandomEntry(pool: Entry[]): Entry | null {
  if (pool.length === 0) return null;
  if (pool.length === 1) return pool[0];
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    const limit = Math.floor(0xffffffff / pool.length) * pool.length;
    let rand = 0;
    do {
      crypto.getRandomValues(arr);
      rand = arr[0];
    } while (rand >= limit);
    return pool[rand % pool.length];
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

export default function App() {
  const initial = useMemo(() => loadInitialState(), []);
  const [entries, setEntries] = useState<Entry[]>(initial.entries);
  const [history, setHistory] = useState<DrawRecord[]>(initial.history);
  const [mode, setMode] = useState<AnimationMode>(initial.mode);
  const [duration, setDuration] = useState<DrawDuration>(initial.duration);
  const [interactiveMode, setInteractiveMode] = useState<boolean>(initial.interactiveMode);
  const [allowRepeat, setAllowRepeat] = useState<boolean>(initial.allowRepeat);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(initial.soundEnabled);
  const [theme, setTheme] = useState<ThemeMode>(initial.theme);

  const [spinning, setSpinning] = useState(false);
  const [spinNonce, setSpinNonce] = useState(0);
  const [spaceNonce, setSpaceNonce] = useState(0);
  const [pendingWinner, setPendingWinner] = useState<Entry | null>(null);
  const [revealedWinner, setRevealedWinner] = useState<Entry | null>(null);
  const [revealedRound, setRevealedRound] = useState<number>(1);
  const [lastHighlighted, setLastHighlighted] = useState<Entry | null>(null);

  const [rosterOpen, setRosterOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [range, setRange] = useState<RangeConfig>(initial.range);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const noticeTimerRef = useRef<number>(0);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 2600);
  }, []);

  // Sync Tailwind v4 class-based dark mode on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  // Persist to localStorage whenever core data changes
  useEffect(() => {
    try {
      const payload: PersistedState = {
        entries,
        history,
        mode,
        duration,
        interactiveMode,
        allowRepeat,
        soundEnabled,
        range,
        theme,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors gracefully
    }
  }, [entries, history, mode, duration, interactiveMode, allowRepeat, soundEnabled, range, theme]);

  useEffect(() => {
    soundEngine.setEnabled(soundEnabled);
  }, [soundEnabled]);

  // Listen to browser fullscreen exit
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const drawnEntryIds = useMemo(() => new Set(history.map((r) => r.entryId)), [history]);

  const inActiveRange = useCallback(
    (entry: Entry) => {
      if (!range.enabled) return true;
      const min = Math.min(range.min, range.max);
      const max = Math.max(range.min, range.max);
      return entry.number >= min && entry.number <= max;
    },
    [range]
  );

  const eligibleEntries = useMemo(
    () =>
      entries.filter(
        (e) => !e.excluded && inActiveRange(e) && (allowRepeat || !drawnEntryIds.has(e.id))
      ),
    [entries, drawnEntryIds, inActiveRange, allowRepeat]
  );

  const eligibleEntryIds = useMemo(
    () => new Set(eligibleEntries.map((e) => e.id)),
    [eligibleEntries]
  );

  const excludedCount = useMemo(
    () =>
      entries.filter(
        (e) => (allowRepeat || !drawnEntryIds.has(e.id)) && (e.excluded || !inActiveRange(e))
      ).length,
    [entries, drawnEntryIds, inActiveRange, allowRepeat]
  );

  const toggleRepeatableMode = useCallback(() => {
    setAllowRepeat((prev) => {
      const next = !prev;
      showNotice(
        next
          ? 'Repeatable Winners ON — previously drawn entries stay in the pool'
          : 'No-Repeat Mode ON — drawn winners are removed from the pool'
      );
      return next;
    });
  }, [showNotice]);

  const handleApplyExclusionsToEntries = useCallback(
    (min: number, max: number) => {
      setEntries((prev) =>
        prev.map((e) => ({
          ...e,
          excluded: e.number < min || e.number > max,
        }))
      );
      showNotice(`Excluded all entries outside #${min}–#${max}`);
    },
    [showNotice]
  );

  const existingNames = useMemo(
    () => new Set(entries.map((e) => e.name.toUpperCase())),
    [entries]
  );

  const nextNumber = useMemo(
    () => entries.reduce((max, e) => Math.max(max, e.number), 0) + 1,
    [entries]
  );

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        if (stageRef.current?.requestFullscreen) {
          await stageRef.current.requestFullscreen();
        } else {
          setIsFullscreen(true);
        }
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  }, []);

  const cancelDraw = useCallback(() => {
    setSpinning(false);
    setPendingWinner(null);
    showNotice('Draw cancelled');
  }, [showNotice]);

  const startDraw = useCallback(
    (overrideEligible?: Entry[]) => {
      if (spinning) return;
      const pool = overrideEligible ?? eligibleEntries;
      if (pool.length === 0) {
        showNotice('No eligible entries left. Restore winners or add names.');
        return;
      }
      const picked = pickRandomEntry(pool);
      if (!picked) return;

      // Attempt native browser fullscreen silently on user-initiated draw
      if (!document.fullscreenElement && stageRef.current?.requestFullscreen) {
        void stageRef.current.requestFullscreen().catch(() => {
          // Fallback to edge-to-edge full-screen stage overlay when iframe restricts native fullscreen
        });
      }

      setRevealedWinner(null);
      setPendingWinner(picked);
      setLastHighlighted(picked);
      setSpinNonce((n) => n + 1);
      setSpinning(true);
      soundEngine.playStart();
    },
    [spinning, eligibleEntries, showNotice]
  );

  const handleSpinComplete = useCallback(
    (selected?: Entry) => {
      setSpinning(false);
      setPendingWinner((current) => {
        const finalWinner = selected ?? current;
        if (!finalWinner) return null;
        const round = history.length + 1;
        const record: DrawRecord = {
          id: `d-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          entryId: finalWinner.id,
          round,
          drawnAt: new Date().toISOString(),
          entryNumber: finalWinner.number,
          entryName: finalWinner.name,
          entryIcon: finalWinner.icon,
          entryCategory: finalWinner.category,
        };
        setHistory((prev) => [...prev, record]);
        setLastHighlighted(finalWinner);
        setRevealedWinner(finalWinner);
        setRevealedRound(round);
        soundEngine.playReveal();
        return null;
      });
    },
    [history.length]
  );

  const triggerInteractiveSpace = useCallback(() => {
    setSpaceNonce((n) => n + 1);
  }, []);

  const handleToggleExclude = useCallback(
    (id: string) => {
      setEntries((prev) =>
        prev.map((entry) => {
          if (entry.id !== id) return entry;
          const nextExcluded = !entry.excluded;
          showNotice(nextExcluded ? `Excluded ${entry.name}` : `Included ${entry.name}`);
          return { ...entry, excluded: nextExcluded };
        })
      );
    },
    [showNotice]
  );

  const handleIncludeAll = useCallback(() => {
    setEntries((prev) => prev.map((e) => (e.excluded ? { ...e, excluded: false } : e)));
    showNotice('All excluded entries restored');
  }, [showNotice]);

  const handleRestoreDrawn = useCallback(
    (entryId: string) => {
      setHistory((prev) => prev.filter((r) => r.entryId !== entryId));
      const target = entries.find((e) => e.id === entryId);
      if (target) showNotice(`Returned ${target.name} to the pool`);
    },
    [entries, showNotice]
  );

  const handleReturnCurrentWinner = useCallback(() => {
    if (!revealedWinner) return;
    handleRestoreDrawn(revealedWinner.id);
    setRevealedWinner(null);
    setLastHighlighted(null);
  }, [revealedWinner, handleRestoreDrawn]);

  const handleExcludeAndRedraw = useCallback(() => {
    if (!revealedWinner) return;
    const excludedId = revealedWinner.id;
    const excludedName = revealedWinner.name;
    // Remove from draw history and mark excluded
    setHistory((prev) => prev.filter((r) => r.entryId !== excludedId));
    setEntries((prev) =>
      prev.map((e) => (e.id === excludedId ? { ...e, excluded: true } : e))
    );
    setRevealedWinner(null);
    const nextPool = eligibleEntries.filter((e) => e.id !== excludedId);
    if (nextPool.length > 0) {
      showNotice(`Excluded ${excludedName} — redrawing`);
      window.setTimeout(() => startDraw(nextPool), 180);
    } else {
      showNotice(`Excluded ${excludedName}`);
    }
  }, [revealedWinner, eligibleEntries, showNotice, startDraw]);

  const handleUpdateEntry = useCallback(
    (id: string, patch: Partial<Pick<Entry, 'name' | 'icon' | 'category'>>) => {
      setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
    },
    []
  );

  const handleDeleteEntry = useCallback(
    (id: string) => {
      setEntries((prev) => prev.filter((e) => e.id !== id));
      setHistory((prev) => prev.filter((r) => r.entryId !== id));
    },
    []
  );

  const handleAddEntries = useCallback(
    (items: Array<{ name: string; icon: string; category: EntryCategory }>) => {
      if (items.length === 0) return;
      setEntries((prev) => {
        let num = prev.reduce((max, e) => Math.max(max, e.number), 0) + 1;
        const additions: Entry[] = items.map((item, idx) => ({
          id: `c-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          number: num++,
          name: item.name,
          icon: item.icon,
          category: item.category,
          excluded: false,
        }));
        return [...prev, ...additions];
      });
      showNotice(`Added ${items.length} ${items.length === 1 ? 'name' : 'names'} to pool`);
    },
    [showNotice]
  );

  const handleResetHistory = useCallback(() => {
    setHistory([]);
    setLastHighlighted(null);
    setRevealedWinner(null);
    showNotice('Draw history cleared — full pool ready');
  }, [showNotice]);

  const handleResetDefaults = useCallback(() => {
    setEntries(DEFAULT_ENTRIES);
    setHistory([]);
    setLastHighlighted(null);
    setRevealedWinner(null);
    showNotice('Restored default 130 entries');
  }, [showNotice]);

  // Global keyboard shortcuts (disabled when typing inside inputs/textareas)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (isTyping) return;

      if (e.key === 'Escape') {
        if (spinning) cancelDraw();
        else if (printOpen) setPrintOpen(false);
        else if (settingsOpen) setSettingsOpen(false);
        else if (addModalOpen) setAddModalOpen(false);
        else if (rosterOpen) setRosterOpen(false);
        else if (historyOpen) setHistoryOpen(false);
        return;
      }

      if (e.code === 'Space') {
        if (rosterOpen || historyOpen || addModalOpen || settingsOpen || printOpen) return;
        e.preventDefault();
        if (e.repeat) return;
        if (spinning) {
          if (interactiveMode) {
            triggerInteractiveSpace();
          }
          return;
        }
        if (revealedWinner) {
          if (eligibleEntries.length > 0) startDraw();
          else setRevealedWinner(null);
        } else {
          startDraw();
        }
      } else if (e.key.toLowerCase() === 'f') {
        if (rosterOpen || historyOpen || addModalOpen || settingsOpen || printOpen) return;
        void toggleFullscreen();
      } else if (e.key.toLowerCase() === 'm') {
        setSoundEnabled((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    addModalOpen,
    rosterOpen,
    historyOpen,
    settingsOpen,
    printOpen,
    revealedWinner,
    spinning,
    interactiveMode,
    eligibleEntries.length,
    startDraw,
    cancelDraw,
    toggleFullscreen,
    triggerInteractiveSpace,
  ]);

  const recentWinners = useMemo(() => [...history].slice(-4).reverse(), [history]);
  const activeDurationMs =
    mode === 'knockout' || mode === 'gridgroup' ? 0 : DURATION_MS[duration][mode];
  const modeLabel: Record<AnimationMode, string> = {
    reel: 'Spotlight Reel',
    wheel: '3D Wheel (2×5 → 5 → 1)',
    roulette3d: '3D Roulette (8 → 1)',
    grid: 'Grid Sweep',
    gridgroup: 'Grid-Group Sweep',
    knockout: 'Group Knockout (20 → 4 → 4 → 1)',
  };

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return (
    <div
      ref={stageRef}
      className="stage-backdrop relative flex min-h-screen w-full flex-col overflow-x-hidden text-slate-900 dark:text-slate-100"
    >
      {/* Subtle architectural grid overlay */}
      <div aria-hidden="true" className="stage-grid-pattern pointer-events-none absolute inset-0 opacity-60 dark:opacity-50" />

      {/* Top Navigation Bar: strict 3-zone contract */}
      <header className="print:hidden relative z-20 flex h-16 shrink-0 items-center justify-between gap-8 border-b border-slate-200 bg-white/80 px-5 sm:px-8 backdrop-blur-md dark:border-white/[0.07] dark:bg-[#090D16]/75">
        <a
          href="#stage"
          onClick={(e) => {
            e.preventDefault();
            setRosterOpen(false);
            setHistoryOpen(false);
            setAddModalOpen(false);
            setSettingsOpen(false);
            setPrintOpen(false);
          }}
          className="font-display text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-white"
        >
          DrawStage
        </a>

        <nav className="hidden sm:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
          <button
            type="button"
            onClick={() => {
              setRosterOpen(false);
              setHistoryOpen(false);
              setAddModalOpen(false);
              setSettingsOpen(false);
              setPrintOpen(false);
            }}
            className="text-slate-900 hover:text-amber-600 transition-colors whitespace-nowrap shrink-0 dark:text-white dark:hover:text-amber-300"
          >
            Stage
          </button>
          <button
            type="button"
            onClick={() => {
              setHistoryOpen(false);
              setRosterOpen(true);
            }}
            className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 dark:hover:text-white"
          >
            Roster
          </button>
          <button
            type="button"
            onClick={() => {
              setRosterOpen(false);
              setHistoryOpen(true);
            }}
            className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 dark:hover:text-white"
          >
            History
          </button>
          <button
            type="button"
            onClick={() => setPrintOpen(true)}
            className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 dark:hover:text-white"
          >
            Print A4
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 dark:hover:text-white"
          >
            Settings
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={spinning}
            onClick={toggleRepeatableMode}
            aria-pressed={allowRepeat}
            title={
              allowRepeat
                ? `Repeatable Winners ON (${excludedCount} excluded)`
                : 'Enable Repeatable Winners'
            }
            className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-50 whitespace-nowrap shrink-0 tabular-nums ${
              allowRepeat
                ? 'border-amber-500 bg-amber-400 text-[#090D16] shadow-[0_0_20px_rgba(245,185,66,0.45)] hover:bg-amber-300 dark:border-[#FFF24D] dark:bg-[#FFE600] dark:text-black'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/12 dark:bg-white/[0.05] dark:text-slate-200 dark:hover:bg-white/[0.1]'
            }`}
          >
            <Repeat className="h-3.5 w-3.5 shrink-0" />
            {allowRepeat ? `Repeatable ON · ${excludedCount} excluded` : 'No Repeat'}
          </button>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 whitespace-nowrap shrink-0 dark:border-white/12 dark:bg-white/[0.05] dark:text-white dark:hover:bg-white/[0.1]"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          </button>
        </div>
      </header>

      {/* Main Full-Viewport Draw Stage */}
      <main
        id="stage"
        className="print:hidden relative z-10 mx-auto flex w-full max-w-[1360px] flex-1 flex-col items-center justify-center px-4 py-6 sm:px-8 sm:py-8"
      >
        {/* Subtle transient toast notification */}
        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="fixed top-20 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-amber-400/50 bg-white/95 px-4 py-2 text-xs font-semibold text-amber-900 shadow-xl backdrop-blur-md animate-fade-in dark:border-amber-300/30 dark:bg-[#121A2B]/95 dark:text-amber-100"
          >
            {notice}
          </div>
        )}

        {/* Headline + Unboxed Pool Summary */}
        <div className="mb-6 flex w-full flex-col items-center text-center">
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 [text-wrap:balance] dark:text-white">
            Live Random Draw
          </h1>
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-sm text-slate-600 tabular-nums dark:text-slate-400">
            <span className="font-semibold text-amber-700 dark:text-amber-300">{eligibleEntries.length} eligible</span>
            <span aria-hidden="true">·</span>
            <span>{history.length} drawn</span>
            <span aria-hidden="true">·</span>
            <span className={allowRepeat ? 'font-bold text-slate-950 dark:text-[#FFE600]' : ''}>
              {excludedCount} excluded
            </span>
            <span aria-hidden="true">·</span>
            <span>{entries.length} total</span>
            {allowRepeat && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-[#FFE600]">
                  <Repeat className="h-3.5 w-3.5" />
                  Repeatable ON
                </span>
              </>
            )}
            {range.enabled && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="font-mono text-xs font-semibold text-amber-700 hover:text-amber-800 underline decoration-amber-500/50 underline-offset-4 dark:text-amber-200 dark:hover:text-amber-100 dark:decoration-amber-300/40"
                >
                  Range #{Math.min(range.min, range.max)}–#{Math.max(range.min, range.max)}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Full-Width Focal Stage Animation Arena (edge-to-edge 16:9 full-screen takeover while drawing) */}
        <div
          className={
            spinning
              ? 'stage-backdrop fixed inset-0 z-30 flex h-screen w-screen flex-col overflow-hidden p-0'
              : 'w-full'
          }
        >
          {spinning && mode !== 'knockout' && mode !== 'gridgroup' && mode !== 'wheel' && mode !== 'roulette3d' && (
            <div className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-3 backdrop-blur-sm dark:border-white/[0.06] dark:bg-[#080C15]/85">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-display text-xs sm:text-sm font-bold text-amber-700 truncate dark:text-amber-300">
                  {modeLabel[mode]}
                </span>
                <span className="text-[11px] font-mono font-semibold text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-400">
                  {eligibleEntries.length}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {interactiveMode && (
                  <button
                    type="button"
                    onClick={triggerInteractiveSpace}
                    className="inline-flex h-7 items-center gap-1.5 rounded-md bg-amber-400 px-3 font-display text-[11px] font-extrabold text-[#090D16] shadow-[0_0_16px_rgba(245,185,66,0.45)] hover:bg-amber-300 animate-pulse whitespace-nowrap mr-1"
                  >
                    <span className="rounded bg-[#090D16]/15 px-1 py-0.5 font-mono text-[9px] font-black leading-none">
                      SPACE
                    </span>
                    Stop &amp; Select
                  </button>
                )}
                <button
                  type="button"
                  onClick={toggleTheme}
                  title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                  aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.12]"
                >
                  {theme === 'dark' ? <Sun className="h-3.5 w-3.5 text-amber-300" /> : <Moon className="h-3.5 w-3.5 text-slate-700" />}
                </button>
                <button
                  type="button"
                  onClick={() => setSoundEnabled((s) => !s)}
                  title={soundEnabled ? 'Mute' : 'Unmute'}
                  aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.12]"
                >
                  {soundEnabled ? <Volume2 className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" /> : <VolumeX className="h-3.5 w-3.5 text-slate-400" />}
                </button>
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.12]"
                >
                  {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={cancelDraw}
                  title="Exit draw"
                  aria-label="Exit draw"
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-slate-100 text-slate-700 hover:bg-rose-100 hover:border-rose-400 hover:text-rose-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-rose-500/25 dark:hover:border-rose-400/40 dark:hover:text-rose-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          <div className={spinning ? 'flex flex-1 flex-col items-center justify-center w-full h-full min-h-0 overflow-hidden' : 'w-full'}>
            {mode === 'reel' && (
              <SpotlightReel
                eligible={eligibleEntries}
                spinning={spinning}
                winner={pendingWinner ?? lastHighlighted}
                durationMs={activeDurationMs}
                spinNonce={spinNonce}
                interactive={interactiveMode}
                spaceNonce={spaceNonce}
                onSpinComplete={handleSpinComplete}
              />
            )}
            {mode === 'wheel' && (
              <RouletteWheel
                eligible={eligibleEntries}
                spinning={spinning}
                winner={pendingWinner}
                durationMs={activeDurationMs}
                spinNonce={spinNonce}
                interactive={interactiveMode}
                spaceNonce={spaceNonce}
                onRequestSpace={triggerInteractiveSpace}
                onSpinComplete={handleSpinComplete}
                stageControls={
                  <>
                    <button
                      type="button"
                      onClick={toggleTheme}
                      title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.12]"
                    >
                      {theme === 'dark' ? <Sun className="h-3.5 w-3.5 text-amber-300" /> : <Moon className="h-3.5 w-3.5 text-slate-700" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSoundEnabled((s) => !s)}
                      title={soundEnabled ? 'Mute' : 'Unmute'}
                      aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.12]"
                    >
                      {soundEnabled ? <Volume2 className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" /> : <VolumeX className="h-3.5 w-3.5 text-slate-400" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleFullscreen()}
                      title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                      aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.12]"
                    >
                      {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={cancelDraw}
                      title="Exit draw"
                      aria-label="Exit draw"
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-slate-100 text-slate-700 hover:bg-rose-100 hover:border-rose-400 hover:text-rose-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-rose-500/25 dark:hover:border-rose-400/40 dark:hover:text-rose-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </>
                }
              />
            )}
            {mode === 'roulette3d' && (
              <Roulette3D
                eligible={eligibleEntries}
                spinning={spinning}
                winner={pendingWinner}
                durationMs={DURATION_MS[duration].roulette3d}
                spinNonce={spinNonce}
                theme={theme}
                interactive={interactiveMode}
                spaceNonce={spaceNonce}
                onRequestSpace={triggerInteractiveSpace}
                onSpinComplete={handleSpinComplete}
                stageControls={
                  <>
                    <button
                      type="button"
                      onClick={toggleTheme}
                      title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                      className="flex h-[16px] w-[16px] items-center justify-center rounded-[4px] border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/[0.14]"
                    >
                      {theme === 'dark' ? <Sun className="h-2.5 w-2.5 text-amber-300" /> : <Moon className="h-2.5 w-2.5 text-slate-700" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSoundEnabled((s) => !s)}
                      title={soundEnabled ? 'Mute' : 'Unmute'}
                      aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                      className="flex h-[16px] w-[16px] items-center justify-center rounded-[4px] border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/[0.14]"
                    >
                      {soundEnabled ? <Volume2 className="h-2.5 w-2.5 text-amber-600 dark:text-amber-300" /> : <VolumeX className="h-2.5 w-2.5 text-slate-400" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleFullscreen()}
                      title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                      aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                      className="flex h-[16px] w-[16px] items-center justify-center rounded-[4px] border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/[0.14]"
                    >
                      {isFullscreen ? <Minimize2 className="h-2.5 w-2.5" /> : <Maximize2 className="h-2.5 w-2.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={cancelDraw}
                      title="Exit draw"
                      aria-label="Exit draw"
                      className="flex h-[16px] w-[16px] items-center justify-center rounded-[4px] border border-slate-300 bg-slate-100 text-slate-700 hover:bg-rose-100 hover:border-rose-400 hover:text-rose-700 dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-rose-500/25 dark:hover:border-rose-400/40 dark:hover:text-rose-200"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </>
                }
              />
            )}
            {mode === 'grid' && (
              <GridSweep
                eligible={eligibleEntries}
                spinning={spinning}
                winner={pendingWinner ?? lastHighlighted}
                durationMs={activeDurationMs}
                spinNonce={spinNonce}
                interactive={interactiveMode}
                spaceNonce={spaceNonce}
                onSpinComplete={handleSpinComplete}
              />
            )}
            {mode === 'gridgroup' && (
              <GridGroupSweep
                eligible={eligibleEntries}
                spinning={spinning}
                winner={pendingWinner}
                totalDurationMs={DURATION_MS[duration].gridgroupTotal}
                spinNonce={spinNonce}
                interactive={interactiveMode}
                spaceNonce={spaceNonce}
                onRequestSpace={triggerInteractiveSpace}
                onSpinComplete={handleSpinComplete}
                stageControls={
                  <>
                    <button
                      type="button"
                      onClick={toggleTheme}
                      title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.12]"
                    >
                      {theme === 'dark' ? <Sun className="h-3.5 w-3.5 text-amber-300" /> : <Moon className="h-3.5 w-3.5 text-slate-700" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSoundEnabled((s) => !s)}
                      title={soundEnabled ? 'Mute' : 'Unmute'}
                      aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.12]"
                    >
                      {soundEnabled ? <Volume2 className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" /> : <VolumeX className="h-3.5 w-3.5 text-slate-400" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleFullscreen()}
                      title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                      aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.12]"
                    >
                      {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={cancelDraw}
                      title="Exit draw"
                      aria-label="Exit draw"
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-slate-100 text-slate-700 hover:bg-rose-100 hover:border-rose-400 hover:text-rose-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-rose-500/25 dark:hover:border-rose-400/40 dark:hover:text-rose-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </>
                }
              />
            )}
            {mode === 'knockout' && (
              <GroupKnockout
                eligible={eligibleEntries}
                spinning={spinning}
                winner={pendingWinner}
                totalDurationMs={DURATION_MS[duration].knockoutTotal}
                spinNonce={spinNonce}
                interactive={interactiveMode}
                spaceNonce={spaceNonce}
                onRequestSpace={triggerInteractiveSpace}
                onSpinComplete={handleSpinComplete}
                stageControls={
                  <>
                    <button
                      type="button"
                      onClick={toggleTheme}
                      title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.12]"
                    >
                      {theme === 'dark' ? <Sun className="h-3.5 w-3.5 text-amber-300" /> : <Moon className="h-3.5 w-3.5 text-slate-700" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSoundEnabled((s) => !s)}
                      title={soundEnabled ? 'Mute' : 'Unmute'}
                      aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.12]"
                    >
                      {soundEnabled ? <Volume2 className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" /> : <VolumeX className="h-3.5 w-3.5 text-slate-400" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleFullscreen()}
                      title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                      aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.12]"
                    >
                      {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={cancelDraw}
                      title="Exit draw"
                      aria-label="Exit draw"
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-slate-100 text-slate-700 hover:bg-rose-100 hover:border-rose-400 hover:text-rose-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-rose-500/25 dark:hover:border-rose-400/40 dark:hover:text-rose-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </>
                }
              />
            )}
          </div>
        </div>

        {/* Primary Draw Control Dock */}
        <div className="mt-7 flex w-full flex-col items-center gap-5">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={spinning || eligibleEntries.length === 0}
              onClick={() => startDraw()}
              className="inline-flex min-h-[54px] min-w-[216px] items-center justify-center gap-2.5 rounded-2xl bg-amber-400 px-8 py-3 font-display text-lg font-bold tracking-tight text-[#090D16] shadow-[0_14px_40px_-10px_rgba(245,185,66,0.55)] transition-[transform,background-color,box-shadow] duration-150 hover:bg-amber-300 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 whitespace-nowrap shrink-0"
            >
              <Dices className="h-5 w-5" />
              {spinning ? 'Drawing...' : 'Draw Winner'}
            </button>

            {history.length > 0 && !spinning && (
              <button
                type="button"
                onClick={() => setHistoryOpen(true)}
                className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-white/12 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.09]"
              >
                <RotateCcw className="h-4 w-4" />
                History ({history.length})
              </button>
            )}
          </div>

          {/* Stage Mode, Speed, Sound & Theme Toolbar */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            {/* Animation style selector */}
            <div
              role="tablist"
              aria-label="Draw animation style"
              className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white/90 p-1 shadow-xs dark:border-white/[0.08] dark:bg-[#101726]/90 dark:shadow-none"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'reel'}
                disabled={spinning}
                onClick={() => setMode('reel')}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'reel'
                    ? 'bg-amber-200/80 text-amber-900 dark:bg-amber-400/18 dark:text-amber-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Spotlight Reel
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'wheel'}
                disabled={spinning}
                onClick={() => setMode('wheel')}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'wheel'
                    ? 'bg-amber-200/80 text-amber-900 dark:bg-amber-400/18 dark:text-amber-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Dices className="h-3.5 w-3.5" />
                3D Wheel
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'roulette3d'}
                disabled={spinning}
                onClick={() => setMode('roulette3d')}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'roulette3d'
                    ? 'bg-amber-200/80 text-amber-900 dark:bg-amber-400/18 dark:text-amber-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <CircleDot className="h-3.5 w-3.5" />
                3D Roulette
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'grid'}
                disabled={spinning}
                onClick={() => setMode('grid')}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'grid'
                    ? 'bg-amber-200/80 text-amber-900 dark:bg-amber-400/18 dark:text-amber-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Grid Sweep
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'gridgroup'}
                disabled={spinning}
                onClick={() => setMode('gridgroup')}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'gridgroup'
                    ? 'bg-amber-200/80 text-amber-900 dark:bg-amber-400/18 dark:text-amber-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                Grid-Group Sweep
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'knockout'}
                disabled={spinning}
                onClick={() => setMode('knockout')}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'knockout'
                    ? 'bg-amber-200/80 text-amber-900 dark:bg-amber-400/18 dark:text-amber-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Trophy className="h-3.5 w-3.5" />
                Groups (20→4→4→1)
              </button>
            </div>

            {/* Max draw duration / Interactive (Space) control */}
            <div
              role="group"
              aria-label="Draw timing or interactive mode"
              className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white/90 p-1 shadow-xs dark:border-white/[0.08] dark:bg-[#101726]/90 dark:shadow-none"
            >
              {(['10s', '15s', '20s'] as DrawDuration[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={spinning}
                  onClick={() => {
                    setInteractiveMode(false);
                    setDuration(d);
                  }}
                  className={`h-9 rounded-lg px-3 font-mono text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    !interactiveMode && duration === d
                      ? 'bg-slate-200 text-amber-900 dark:bg-white/[0.12] dark:text-amber-200'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {DURATION_MS[d].label}
                </button>
              ))}
              <button
                type="button"
                disabled={spinning}
                aria-pressed={interactiveMode}
                onClick={() => setInteractiveMode((prev) => !prev)}
                className={`h-9 rounded-lg px-3 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  interactiveMode
                    ? 'bg-amber-400 text-[#090D16] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Interactive
              </button>
            </div>

            {/* Sound toggle */}
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              className={`inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white/90 px-3.5 text-xs font-medium shadow-xs transition-colors whitespace-nowrap shrink-0 dark:border-white/[0.08] dark:bg-[#101726]/90 dark:shadow-none ${
                soundEnabled ? 'text-amber-700 hover:bg-slate-100 dark:text-amber-300 dark:hover:bg-white/[0.06]' : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              {soundEnabled ? 'Sound On' : 'Muted'}
            </button>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white/90 px-3.5 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 dark:border-white/[0.08] dark:bg-[#101726]/90 dark:text-slate-200 dark:shadow-none dark:hover:bg-white/[0.06]"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4 text-slate-700" />}
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
          </div>

          {/* Mobile quick access links (since center nav hides on narrow screens) */}
          <div className="flex sm:hidden flex-wrap justify-center items-center gap-3 text-xs font-medium text-slate-600 dark:text-slate-300">
            <button type="button" onClick={() => setRosterOpen(true)} className="hover:text-slate-900 dark:hover:text-white">
              Roster
            </button>
            <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">·</span>
            <button type="button" onClick={() => setHistoryOpen(true)} className="hover:text-slate-900 dark:hover:text-white">
              History
            </button>
            <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">·</span>
            <button type="button" onClick={() => setPrintOpen(true)} className="hover:text-slate-900 dark:hover:text-white">
              Print A4
            </button>
            <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">·</span>
            <button type="button" onClick={() => setSettingsOpen(true)} className="font-semibold text-amber-700 dark:text-amber-300">
              Settings
            </button>
          </div>

          {/* Quiet shortcut line */}
          <p className="hidden sm:block text-xs text-slate-500">
            {interactiveMode
              ? 'Interactive: press Space to start, then Space at each stage to select · F for fullscreen · M to mute'
              : 'Press Space to draw · F for fullscreen · M to mute'}
          </p>
        </div>

        {/* Quiet recent winners strip */}
        {recentWinners.length > 0 && (
          <section
            aria-label="Recent winners"
            className="mt-8 w-full max-w-4xl border-t border-slate-200 pt-5 dark:border-white/[0.07]"
          >
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium text-slate-800 dark:text-slate-300">Recent winners</span>
              <button
                type="button"
                onClick={() => setHistoryOpen(true)}
                className="font-semibold text-amber-700 hover:text-amber-800 whitespace-nowrap dark:text-amber-300 dark:hover:text-amber-200"
              >
                View all
              </button>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {recentWinners.map((rec) => (
                <div
                  key={rec.id}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white/85 px-3 py-2.5 shadow-xs dark:border-white/[0.06] dark:bg-[#101726]/70 dark:shadow-none"
                >
                  <span className="text-xl select-none" aria-hidden="true">
                    {rec.entryIcon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {rec.entryName}
                    </div>
                    <div className="text-[11px] font-medium text-slate-600 tabular-nums dark:text-slate-400">
                      Round {rec.round} · <span className="font-mono font-bold text-slate-800 dark:text-slate-200">#{String(rec.entryNumber).padStart(3, '0')}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Modals & Drawers */}
      <WinnerModal
        winner={revealedWinner}
        round={revealedRound}
        remainingCount={eligibleEntries.length}
        onClose={() => setRevealedWinner(null)}
        onDrawNext={() => startDraw()}
        onReturnToPool={handleReturnCurrentWinner}
        onExcludeAndRedraw={handleExcludeAndRedraw}
      />

      <RosterDrawer
        open={rosterOpen}
        entries={entries}
        drawnEntryIds={drawnEntryIds}
        range={range}
        onClose={() => setRosterOpen(false)}
        onToggleExclude={handleToggleExclude}
        onRestoreDrawn={handleRestoreDrawn}
        onUpdateEntry={handleUpdateEntry}
        onDeleteEntry={handleDeleteEntry}
        onOpenAddModal={() => setAddModalOpen(true)}
        onResetDefaults={handleResetDefaults}
        onIncludeAll={handleIncludeAll}
      />

      <HistoryDrawer
        open={historyOpen}
        history={history}
        onClose={() => setHistoryOpen(false)}
        onRestoreRecord={(record) => handleRestoreDrawn(record.entryId)}
        onResetHistory={handleResetHistory}
      />

      <AddEntriesModal
        open={addModalOpen}
        nextNumber={nextNumber}
        existingNames={existingNames}
        onClose={() => setAddModalOpen(false)}
        onAddEntries={handleAddEntries}
      />

      <SettingsModal
        open={settingsOpen}
        entries={entries}
        range={range}
        theme={theme}
        onClose={() => setSettingsOpen(false)}
        onChangeRange={setRange}
        onChangeTheme={setTheme}
        onApplyExclusionsToEntries={handleApplyExclusionsToEntries}
        onOpenPrint={() => setPrintOpen(true)}
      />

      <PrintSheetView
        open={printOpen}
        entries={entries}
        eligibleIds={eligibleEntryIds}
        range={range}
        onClose={() => setPrintOpen(false)}
      />
    </div>
  );
}
