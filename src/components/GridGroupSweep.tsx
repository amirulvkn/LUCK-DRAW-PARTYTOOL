import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, FastForward, Pause, Play, Trophy } from 'lucide-react';
import { CATEGORY_STYLE, type Entry } from '../types/draw';
import { soundEngine } from '../utils/sound';
import { randomFinalExtraSteps } from '../utils/random';

interface GridGroupSweepProps {
  eligible: Entry[];
  spinning: boolean;
  winner: Entry | null;
  totalDurationMs: number;
  spinNonce: number;
  interactive?: boolean;
  spaceNonce?: number;
  onRequestSpace?: () => void;
  onSpinComplete: (selected?: Entry) => void;
  stageControls?: ReactNode;
}

type SweepStage = 'idle' | 'stage1_sweep' | 'stage2_sweep' | 'stage3_final4' | 'stage4_winner';

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function compute16x9Grid(count: number): { cols: number; rows: number } {
  if (count <= 1) return { cols: 1, rows: 1 };
  if (count === 2) return { cols: 2, rows: 1 };
  if (count <= 4) return { cols: 2, rows: 2 };
  if (count <= 6) return { cols: 3, rows: 2 };
  if (count <= 8) return { cols: 4, rows: 2 };
  if (count <= 10) return { cols: 5, rows: 2 };
  if (count <= 12) return { cols: 4, rows: 3 };
  if (count <= 15) return { cols: 5, rows: 3 };
  if (count <= 18) return { cols: 6, rows: 3 };
  if (count <= 20) return { cols: 5, rows: 4 };
  if (count <= 24) return { cols: 6, rows: 4 };
  if (count <= 28) return { cols: 7, rows: 4 };
  const cols = Math.ceil(Math.sqrt(count * (16 / 9)));
  const rows = Math.max(1, Math.ceil(count / cols));
  return { cols, rows };
}

function computeStageTargets(total: number): { stage1Target: number; finalTarget: number } {
  const finalTarget = Math.min(4, total);
  if (total <= 12) {
    return { stage1Target: total, finalTarget };
  }
  // Mirrors the 20 -> 4 ratio across one unified grid (80 -> 16, 130 -> 28, 60 -> 12, 40 -> 8)
  const raw = Math.ceil(total / 20) * 4;
  const stage1Target = Math.min(total - 1, Math.max(8, raw));
  return { stage1Target, finalTarget };
}

function pickRandomSubset<T>(pool: T[], count: number, excludeIds?: Set<string>): T[] {
  const filtered = excludeIds ? pool.filter((item) => !excludeIds.has((item as { id: string }).id)) : pool;
  if (filtered.length <= count) return [...filtered];
  return shuffleArray(filtered).slice(0, count);
}

export function GridGroupSweep({
  eligible,
  spinning,
  winner,
  totalDurationMs,
  spinNonce,
  interactive = false,
  spaceNonce = 0,
  onRequestSpace,
  onSpinComplete,
  stageControls,
}: GridGroupSweepProps) {
  const [stage, setStage] = useState<SweepStage>('idle');
  const [gridEntries, setGridEntries] = useState<Entry[]>([]);
  const [sweepIds, setSweepIds] = useState<Set<string>>(new Set());
  const [lockedIds, setLockedIds] = useState<Set<string>>(new Set());
  const [outIds, setOutIds] = useState<Set<string>>(new Set());
  const [targetCount, setTargetCount] = useState<number>(4);
  const [championEntry, setChampionEntry] = useState<Entry | null>(null);
  const [paused, setPaused] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [spacePrompt, setSpacePrompt] = useState<string | null>(null);
  const [shrinking, setShrinking] = useState(false);

  const pausedRef = useRef(false);
  const skipSignalRef = useRef<(() => void) | null>(null);
  const cancelledRef = useRef(false);
  const spaceResolverRef = useRef<(() => void) | null>(null);
  const prevSpaceNonceRef = useRef<number>(spaceNonce);
  const finalActiveIdRef = useRef<string | null>(null);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    if (!spinning || !interactive) {
      prevSpaceNonceRef.current = spaceNonce;
      return;
    }
    if (spaceNonce !== prevSpaceNonceRef.current) {
      prevSpaceNonceRef.current = spaceNonce;
      if (spaceResolverRef.current) {
        const resolve = spaceResolverRef.current;
        spaceResolverRef.current = null;
        resolve();
      }
    }
  }, [spaceNonce, spinning, interactive]);

  useEffect(() => {
    if (!spinning || stage === 'idle') {
      setElapsedMs(0);
      return;
    }
    let last = performance.now();
    let rafId = 0;
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      if (!pausedRef.current) {
        setElapsedMs((prev) => (interactive ? prev + dt : Math.min(totalDurationMs, prev + dt)));
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [spinning, stage === 'idle', totalDurationMs, interactive]);

  const previewStats = useMemo(() => {
    const total = eligible.length;
    const { stage1Target, finalTarget } = computeStageTargets(total);
    const hasStage1 = total > 12 && stage1Target < total;
    const hasStage2 = stage1Target > finalTarget;
    return { total, stage1Target, finalTarget, hasStage1, hasStage2 };
  }, [eligible.length]);

  useEffect(() => {
    if (!spinning || eligible.length === 0) {
      if (!spinning) {
        setStage('idle');
        setGridEntries([]);
        setSweepIds(new Set());
        setLockedIds(new Set());
        setOutIds(new Set());
        setChampionEntry(null);
        setElapsedMs(0);
        setSpacePrompt(null);
        setShrinking(false);
        spaceResolverRef.current = null;
      }
      return;
    }
    if (!interactive && !winner) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    cancelledRef.current = false;
    setSweepIds(new Set());
    setLockedIds(new Set());
    setOutIds(new Set());
    setChampionEntry(null);
    setPaused(false);
    setElapsedMs(0);
    setSpacePrompt(null);
    setShrinking(false);
    spaceResolverRef.current = null;

    const sleepPlain = (ms: number) =>
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, ms);
      });

    const waitForSpace = (label: string) =>
      new Promise<void>((resolve) => {
        if (cancelledRef.current) {
          resolve();
          return;
        }
        setSpacePrompt(label);
        spaceResolverRef.current = () => {
          setSpacePrompt(null);
          resolve();
        };
      });

    // INTERACTIVE MODE: multiple spotlights sweep continuously until Space locks each stage
    if (interactive) {
      const runInteractive = async () => {
        if (eligible.length === 1) {
          const solo = eligible[0];
          setGridEntries([solo]);
          setChampionEntry(solo);
          setStage('stage4_winner');
          await sleepPlain(900);
          if (!cancelledRef.current) onSpinComplete(solo);
          return;
        }

        const { stage1Target, finalTarget } = computeStageTargets(eligible.length);
        let pool = shuffleArray(eligible);
        const hasStage1 = pool.length > 12 && stage1Target < pool.length;

        // STAGE 1: FULL GRID MULTIPLE SWEEP -> STAGE 1 SURVIVORS
        if (hasStage1) {
          setGridEntries(pool);
          setTargetCount(stage1Target);
          setLockedIds(new Set());
          setOutIds(new Set());
          setStage('stage1_sweep');
          soundEngine.playStageTransition();

          const sweepBeamCount = Math.min(6, Math.max(3, Math.ceil(stage1Target / 5)));
          let running = true;
          const intervalId = prefersReduced
            ? 0
            : window.setInterval(() => {
                if (!running || cancelledRef.current) {
                  window.clearInterval(intervalId);
                  return;
                }
                const picks = pickRandomSubset(pool, sweepBeamCount);
                setSweepIds(new Set(picks.map((p) => p.id)));
                soundEngine.playHop(0.3);
              }, 95);

          await waitForSpace(`Keep ${stage1Target}`);
          running = false;
          if (intervalId) window.clearInterval(intervalId);
          if (cancelledRef.current) return;

          const survivors = shuffleArray(pool).slice(0, stage1Target);
          setSweepIds(new Set());
          setLockedIds(new Set(survivors.map((s) => s.id)));
          soundEngine.playLock(2);
          await sleepPlain(780);
          if (cancelledRef.current) return;

          setShrinking(true);
          await sleepPlain(240);
          setShrinking(false);
          if (cancelledRef.current) return;
          pool = survivors;
        }

        // STAGE 2: SHRUNK GRID MULTIPLE SWEEP -> FINAL 4
        const hasStage2 = pool.length > finalTarget;
        if (hasStage2) {
          setGridEntries(pool);
          setTargetCount(finalTarget);
          setSweepIds(new Set());
          setLockedIds(new Set());
          setOutIds(new Set());
          setStage('stage2_sweep');
          soundEngine.playStageTransition();

          const sweepBeamCount = Math.min(4, Math.max(2, Math.floor(pool.length / 5)));
          let running = true;
          const intervalId = prefersReduced
            ? 0
            : window.setInterval(() => {
                if (!running || cancelledRef.current) {
                  window.clearInterval(intervalId);
                  return;
                }
                const picks = pickRandomSubset(pool, sweepBeamCount);
                setSweepIds(new Set(picks.map((p) => p.id)));
                soundEngine.playHop(0.55);
              }, 105);

          await waitForSpace(`Pick Final ${finalTarget}`);
          running = false;
          if (intervalId) window.clearInterval(intervalId);
          if (cancelledRef.current) return;

          const finalists = shuffleArray(pool).slice(0, finalTarget);
          setSweepIds(new Set());
          setLockedIds(new Set(finalists.map((f) => f.id)));
          soundEngine.playLock(4);
          await sleepPlain(780);
          if (cancelledRef.current) return;

          setShrinking(true);
          await sleepPlain(240);
          setShrinking(false);
          if (cancelledRef.current) return;
          pool = finalists;
        }

        // STAGE 3: FINAL 4 -> 1 CHAMPION (stops literally on whichever icon is lit when Space is pressed)
        setGridEntries(pool);
        setTargetCount(1);
        setLockedIds(new Set());
        setOutIds(new Set());
        setStage('stage3_final4');
        soundEngine.playStageTransition();

        let beat = 0;
        const first = pool[0];
        finalActiveIdRef.current = first.id;
        setSweepIds(new Set([first.id]));

        let running = true;
        const finalInterval = prefersReduced
          ? 0
          : window.setInterval(() => {
              if (!running || cancelledRef.current) {
                window.clearInterval(finalInterval);
                return;
              }
              beat += 1;
              const active = pool[beat % pool.length];
              finalActiveIdRef.current = active.id;
              setSweepIds(new Set([active.id]));
              soundEngine.playDuelTick(beat % 2 === 1);
            }, 135);

        await waitForSpace('Crown Winner');
        running = false;
        if (finalInterval) window.clearInterval(finalInterval);
        if (cancelledRef.current) return;

        if (!prefersReduced) {
          const extraSteps = randomFinalExtraSteps();
          for (let i = 0; i < extraSteps; i += 1) {
            if (cancelledRef.current) return;
            beat += 1;
            const active = pool[beat % pool.length];
            finalActiveIdRef.current = active.id;
            setSweepIds(new Set([active.id]));
            soundEngine.playDuelTick(beat % 2 === 1);
            const delay = Math.round(75 + Math.pow(i / Math.max(1, extraSteps - 1), 2.0) * 290);
            await sleepPlain(delay);
          }
          if (cancelledRef.current) return;
        }

        const chosen = pool.find((e) => e.id === finalActiveIdRef.current) ?? first;
        const losers = pool.filter((e) => e.id !== chosen.id);
        setSweepIds(new Set([chosen.id]));
        setLockedIds(new Set([chosen.id]));
        setOutIds(new Set(losers.map((l) => l.id)));
        soundEngine.playEliminate();
        await sleepPlain(720);
        if (cancelledRef.current) return;

        setChampionEntry(chosen);
        setStage('stage4_winner');
        await sleepPlain(1250);
        if (!cancelledRef.current) onSpinComplete(chosen);
      };

      void runInteractive();
      return () => {
        cancelledRef.current = true;
        spaceResolverRef.current = null;
      };
    }

    // AUTO-TIMED MODE (10s / 15s / 20s)
    if (!winner) return;

    if (prefersReduced) {
      setGridEntries([winner]);
      setChampionEntry(winner);
      setStage('stage4_winner');
      const t = window.setTimeout(() => onSpinComplete(winner), 350);
      return () => {
        cancelledRef.current = true;
        window.clearTimeout(t);
      };
    }

    let skipCurrentStage = false;
    skipSignalRef.current = () => {
      skipCurrentStage = true;
    };

    const sleep = (ms: number) =>
      new Promise<void>((resolve) => {
        let remaining = Math.max(20, Math.round(ms));
        const step = () => {
          if (cancelledRef.current || skipCurrentStage) {
            resolve();
            return;
          }
          if (pausedRef.current) {
            window.setTimeout(step, 50);
            return;
          }
          const slice = Math.min(32, remaining);
          remaining -= slice;
          if (remaining <= 0) resolve();
          else window.setTimeout(step, slice);
        };
        step();
      });

    const runTimed = async () => {
      const { stage1Target, finalTarget } = computeStageTargets(eligible.length);
      const allShuffled = shuffleArray(eligible);
      const hasStage1 = allShuffled.length > 12 && stage1Target < allShuffled.length;

      // Guarantee fair path containing the pre-rolled winner
      const stage1Others = shuffleArray(allShuffled.filter((e) => e.id !== winner.id));
      const stage1Survivors = hasStage1
        ? shuffleArray([winner, ...stage1Others.slice(0, stage1Target - 1)])
        : allShuffled;

      const hasStage2 = stage1Survivors.length > finalTarget;
      const stage2Others = shuffleArray(stage1Survivors.filter((e) => e.id !== winner.id));
      const finalists = hasStage2
        ? shuffleArray([winner, ...stage2Others.slice(0, finalTarget - 1)])
        : stage1Survivors;

      const stage1Budget = hasStage1 ? (hasStage2 ? totalDurationMs * 0.38 : totalDurationMs * 0.45) : 0;
      const stage2Budget = hasStage2 ? totalDurationMs * 0.28 : 0;
      const stage3Budget = totalDurationMs - stage1Budget - stage2Budget;

      // Helper to run multi-spotlight wave locking across a grid
      const runMultiLockStage = async (
        entries: Entry[],
        survivors: Entry[],
        budgetMs: number,
        stageName: 'stage1_sweep' | 'stage2_sweep',
        beamCount: number,
        waves: number
      ) => {
        skipCurrentStage = false;
        setGridEntries(entries);
        setTargetCount(survivors.length);
        setSweepIds(new Set());
        setLockedIds(new Set());
        setOutIds(new Set());
        setStage(stageName);
        soundEngine.playStageTransition();

        const holdEnd = Math.min(680, budgetMs * 0.16);
        const perWave = (budgetMs - holdEnd) / Math.max(1, waves);
        const locked = new Set<string>();
        const waveChunks: Entry[][] = Array.from({ length: waves }, () => []);
        survivors.forEach((s, idx) => {
          waveChunks[idx % waves].push(s);
        });

        for (let w = 0; w < waves; w++) {
          if (cancelledRef.current || skipCurrentStage) break;
          const hops = 4;
          const hopDelay = (perWave * 0.62) / hops;

          for (let h = 0; h < hops; h++) {
            if (cancelledRef.current || skipCurrentStage) break;
            const picks = pickRandomSubset(entries, beamCount, locked);
            setSweepIds(new Set(picks.map((p) => p.id)));
            soundEngine.playHop(0.25 + (w / Math.max(1, waves)) * 0.45);
            await sleep(hopDelay);
          }

          if (cancelledRef.current || skipCurrentStage) break;

          const newlyLocked = waveChunks[w];
          newlyLocked.forEach((item) => locked.add(item.id));
          setSweepIds(new Set(newlyLocked.map((item) => item.id)));
          setLockedIds(new Set(locked));
          soundEngine.playLock(w * 2);
          await sleep(perWave * 0.38);
        }

        if (!cancelledRef.current) {
          setSweepIds(new Set());
          setLockedIds(new Set(survivors.map((s) => s.id)));
          if (!skipCurrentStage) await sleep(holdEnd);
          setShrinking(true);
          await sleepPlain(240);
          setShrinking(false);
        }
      };

      if (hasStage1) {
        const beamCount = Math.min(6, Math.max(3, Math.ceil(stage1Target / 5)));
        await runMultiLockStage(allShuffled, stage1Survivors, stage1Budget, 'stage1_sweep', beamCount, 4);
      }

      if (cancelledRef.current) return;

      if (hasStage2) {
        const beamCount = Math.min(4, Math.max(2, Math.floor(stage1Survivors.length / 5)));
        await runMultiLockStage(stage1Survivors, finalists, stage2Budget, 'stage2_sweep', beamCount, 3);
      }

      if (cancelledRef.current) return;

      // STAGE 3: FINAL 4 -> 1 CHAMPION DIRECTLY
      skipCurrentStage = false;
      setGridEntries(finalists);
      setTargetCount(1);
      setSweepIds(new Set());
      setLockedIds(new Set());
      setOutIds(new Set());
      setStage('stage3_final4');
      soundEngine.playStageTransition();

      const champIdx = Math.max(
        0,
        finalists.findIndex((f) => f.id === winner.id)
      );
      const winnerFreezeMs = Math.min(1350, stage3Budget * 0.22);
      const lockRevealMs = Math.min(680, stage3Budget * 0.16);
      const spinBudget = Math.max(600, stage3Budget - winnerFreezeMs - lockRevealMs);

      const n = Math.max(1, finalists.length);
      const totalBeats = n > 1 ? Math.max(14, n * 4) : 1;
      const weights = Array.from(
        { length: totalBeats },
        (_, i) => 1 + Math.pow(i / Math.max(1, totalBeats - 1), 2.1) * 4.2
      );
      const weightSum = weights.reduce((a, b) => a + b, 0);

      for (let b = 0; b < totalBeats; b++) {
        if (cancelledRef.current || skipCurrentStage) break;
        const idx = ((champIdx + b + 1 - totalBeats) % n + n) % n;
        setSweepIds(new Set([finalists[idx].id]));
        soundEngine.playDuelTick(idx % 2 === 1);
        await sleep((weights[b] / weightSum) * spinBudget);
      }

      if (cancelledRef.current) return;

      const losers = finalists.filter((f) => f.id !== winner.id);
      setSweepIds(new Set([winner.id]));
      setLockedIds(new Set([winner.id]));
      setOutIds(new Set(losers.map((l) => l.id)));
      soundEngine.playEliminate();
      await sleep(lockRevealMs);

      if (cancelledRef.current) return;

      setChampionEntry(winner);
      setStage('stage4_winner');
      await sleep(winnerFreezeMs);
      if (!cancelledRef.current) onSpinComplete(winner);
    };

    void runTimed();
    return () => {
      cancelledRef.current = true;
    };
  }, [spinning, spinNonce, winner, eligible, totalDurationMs, interactive, onSpinComplete]);

  if (eligible.length === 0) {
    return (
      <div className="flex h-[320px] w-full flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white/90 px-6 text-center shadow-sm dark:border-white/10 dark:bg-[#0F1624]/80 dark:shadow-none">
        <span className="text-5xl" aria-hidden="true">⚡</span>
        <h2 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">No entries left</h2>
        <p className="mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
          Restore drawn winners or add more entries to launch a Grid-Group Sweep.
        </p>
      </div>
    );
  }

  // Idle preview card
  if (stage === 'idle') {
    return (
      <div className="relative flex min-h-[340px] w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white/90 px-6 py-10 text-center shadow-[0_24px_60px_-28px_rgba(15,23,42,0.18)] dark:border-white/[0.08] dark:bg-[#0C121E]/90 dark:shadow-[0_32px_90px_-35px_rgba(0,0,0,0.85)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 55% 65% at 50% 0%, rgba(245, 185, 66, 0.14), transparent 72%)',
          }}
        />
        <span className="relative text-5xl" aria-hidden="true">⚡</span>
        <h2 className="relative mt-4 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Grid-Group Sweep
        </h2>
        <p className="relative mt-2 max-w-lg text-sm text-slate-600 dark:text-slate-400">
          Multiple spotlights sweep the whole grid together, then the grid shrinks each stage down to 1 winner.
        </p>

        <div className="relative mt-7 grid w-full max-w-3xl grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/90 px-4 py-4 dark:border-white/[0.07] dark:bg-[#11192A]/85">
            <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">Stage 1</div>
            <div className="mt-1 font-display text-xl font-bold text-slate-900 tabular-nums dark:text-white">
              {previewStats.total} → {previewStats.stage1Target}
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Multi-sweep full grid
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/90 px-4 py-4 dark:border-white/[0.07] dark:bg-[#11192A]/85">
            <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">Stage 2</div>
            <div className="mt-1 font-display text-xl font-bold text-slate-900 tabular-nums dark:text-white">
              {previewStats.stage1Target} → {previewStats.finalTarget}
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Grid shrinks &amp; sweeps again
            </div>
          </div>
          <div className="rounded-xl border border-amber-400/50 bg-amber-50 px-4 py-4 dark:border-amber-300/30 dark:bg-amber-400/[0.08]">
            <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">Stage 3</div>
            <div className="mt-1 font-display text-xl font-bold text-slate-900 tabular-nums dark:text-white">
              {interactive
                ? `${previewStats.finalTarget} → 1 (Space)`
                : `${previewStats.finalTarget} → 1 (${Math.round(totalDurationMs / 1000)}s)`}
            </div>
            <div className="mt-1 text-xs text-slate-700 dark:text-slate-300">
              {interactive ? 'Press Space to stop each stage' : '2×2 Final 4 showdown'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const progressPct = Math.min(100, (elapsedMs / Math.max(1, totalDurationMs)) * 100);
  const layout = stage === 'stage3_final4' ? { cols: 2, rows: 2 } : compute16x9Grid(gridEntries.length);

  const stageLabel =
    stage === 'stage1_sweep'
      ? `1/3 · Grid Sweep (${gridEntries.length} → ${targetCount} · ${lockedIds.size}/${targetCount})`
      : stage === 'stage2_sweep'
        ? `2/3 · Shrunk Sweep (${gridEntries.length} → ${targetCount} · ${lockedIds.size}/${targetCount})`
        : stage === 'stage3_final4'
          ? `3/3 · Final ${gridEntries.length} → 1`
          : 'Winner';

  const count = gridEntries.length;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden min-h-0">
      {/* Razor-thin single top strip (40px) with integrated 2px progress line */}
      <div className="relative flex h-10 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-3 backdrop-blur-sm dark:border-white/[0.06] dark:bg-[#080C15]/85">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-display text-xs sm:text-sm font-bold text-amber-700 truncate tabular-nums dark:text-amber-300">
            {stageLabel}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {interactive ? (
            <>
              <span className="hidden sm:inline font-mono text-[11px] font-semibold text-slate-600 tabular-nums mr-1 dark:text-slate-400">
                {(elapsedMs / 1000).toFixed(1)}s
              </span>
              {spacePrompt && (
                <button
                  type="button"
                  onClick={() => onRequestSpace?.()}
                  className="inline-flex h-7 items-center gap-1.5 rounded-md bg-amber-400 px-3 font-display text-[11px] font-extrabold text-[#090D16] shadow-[0_0_16px_rgba(245,185,66,0.45)] hover:bg-amber-300 animate-pulse whitespace-nowrap"
                >
                  <span className="rounded bg-[#090D16]/15 px-1 py-0.5 font-mono text-[9px] font-black leading-none">
                    SPACE
                  </span>
                  {spacePrompt}
                </button>
              )}
            </>
          ) : (
            <>
              <span className="font-mono text-[11px] font-semibold text-slate-700 tabular-nums mr-1 dark:text-slate-300">
                {(elapsedMs / 1000).toFixed(1)}s/{Math.round(totalDurationMs / 1000)}s
              </span>
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                title={paused ? 'Resume' : 'Pause'}
                aria-label={paused ? 'Resume draw' : 'Pause draw'}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.12]"
              >
                {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => skipSignalRef.current?.()}
                title="Skip stage"
                aria-label="Skip stage"
                className="flex h-7 w-7 items-center justify-center rounded-md border border-amber-400/60 bg-amber-100 text-amber-800 hover:bg-amber-200 dark:border-amber-300/30 dark:bg-amber-400/12 dark:text-amber-200 dark:hover:bg-amber-400/25"
              >
                <FastForward className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          {stageControls}
        </div>

        {/* Integrated 2px golden progress line */}
        <div className="absolute inset-x-0 bottom-0 h-[2px] bg-slate-200 dark:bg-white/[0.06]">
          <div
            className={`h-full bg-amber-500 dark:bg-amber-400 ${
              interactive ? 'w-full opacity-75' : 'transition-[width] duration-75'
            }`}
            style={interactive ? undefined : { width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Edge-to-edge full-screen shrinking grid arena */}
      <div className="flex flex-1 flex-col min-h-0 w-full p-1 sm:p-1.5 overflow-hidden">
        {stage !== 'stage4_winner' ? (
          <div
            className={`grid h-full w-full min-h-0 transition-transform duration-200 ease-in-out ${
              stage === 'stage3_final4' ? 'gap-2 sm:gap-3' : count > 40 ? 'gap-0.5' : 'gap-1'
            } ${shrinking ? 'scale-95' : 'scale-100'}`}
            style={{
              gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`,
            }}
          >
            {gridEntries.map((entry) => {
              const isLocked = lockedIds.has(entry.id);
              const isSweep = sweepIds.has(entry.id);
              const isOut = outIds.has(entry.id);
              const isHighlighted = (isLocked || isSweep) && !isOut;
              const catStyle = CATEGORY_STYLE[entry.category];

              return (
                <div
                  key={entry.id}
                  title={`#${String(entry.number).padStart(3, '0')} ${entry.name}`}
                  style={{
                    containerType: 'size',
                    backgroundColor: isHighlighted ? undefined : catStyle.softBg,
                  }}
                  className={`relative flex h-full w-full items-center justify-center overflow-hidden p-0 min-h-0 opacity-100 transition-[transform,background-color,border-color,box-shadow] duration-100 ${
                    stage === 'stage3_final4'
                      ? 'rounded-2xl border-4'
                      : count > 48
                        ? 'rounded-lg border'
                        : 'rounded-xl border-2'
                  } ${
                    isHighlighted
                      ? stage === 'stage3_final4'
                        ? 'z-20 scale-[1.02] border-black bg-black shadow-[0_0_52px_rgba(0,0,0,0.82)] dark:border-[#FFF24D] dark:bg-[#FFE600] dark:shadow-[0_0_56px_rgba(255,230,0,0.84)]'
                        : 'z-10 scale-[1.08] border-black bg-black shadow-[0_0_28px_rgba(0,0,0,0.76)] dark:border-[#FFF24D] dark:bg-[#FFE600] dark:shadow-[0_0_30px_rgba(255,230,0,0.78)]'
                      : 'border-slate-200 dark:border-white/[0.09]'
                  }`}
                >
                  <span
                    className="absolute inset-0 flex items-center justify-center leading-none select-none pointer-events-none opacity-100"
                    style={{ fontSize: 'min(92cqw, 92cqh)' }}
                  >
                    {entry.icon}
                  </span>

                  {isLocked && stage !== 'stage3_final4' && (
                    <span className="absolute right-0.5 top-0.5 z-10 flex h-3.5 w-3.5 sm:h-4 sm:w-4 items-center justify-center rounded-full bg-white text-black shadow-sm dark:bg-black dark:text-[#FFE600]">
                      <Check className="h-2.5 w-2.5 stroke-[3.5]" />
                    </span>
                  )}

                  <span
                    className={`absolute z-10 rounded font-mono font-black leading-none tabular-nums ${
                      stage === 'stage3_final4'
                        ? 'left-2.5 top-2 px-2.5 py-0.5 text-2xl sm:text-4xl'
                        : count > 64
                          ? 'left-0.5 top-0.5 px-0.5 text-[8px] sm:text-[9px]'
                          : count > 24
                            ? 'left-0.5 top-0.5 px-1 py-[1px] text-[10px] sm:text-xs'
                            : 'left-1 top-1 px-1.5 py-0.5 text-xs sm:text-sm'
                    } ${
                      isOut
                        ? 'bg-white/95 text-rose-600 dark:bg-slate-950/90 dark:text-rose-400'
                        : isHighlighted
                          ? 'bg-white/95 text-black dark:bg-black/90 dark:text-[#FFE600]'
                          : 'bg-white/86 text-slate-950 dark:bg-slate-950/80 dark:text-amber-300'
                    }`}
                  >
                    {isOut ? 'OUT' : `#${String(entry.number).padStart(3, '0')}`}
                  </span>

                  <span
                    className={`absolute inset-x-0 bottom-0 z-10 truncate text-center font-extrabold leading-tight ${
                      stage === 'stage3_final4'
                        ? 'px-3 py-1 font-display text-xl sm:text-3xl xl:text-4xl'
                        : count > 64
                          ? 'px-0.5 py-[1px] text-[7px] sm:text-[8px]'
                          : count > 24
                            ? 'px-1 py-[1px] text-[9px] sm:text-[10px]'
                            : 'px-1.5 py-0.5 text-xs sm:text-sm'
                    } ${
                      isHighlighted
                        ? 'bg-white/95 text-black dark:bg-black/90 dark:text-white'
                        : 'bg-white/86 text-slate-950 dark:bg-slate-950/80 dark:text-white'
                    }`}
                  >
                    {entry.name}
                  </span>
                </div>
              );
            })}
          </div>
        ) : championEntry ? (
          <div
            style={{ containerType: 'size' }}
            className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-3xl border-4 border-black bg-black text-center shadow-[0_0_90px_rgba(0,0,0,0.75)] dark:border-[#FFF24D] dark:bg-[#FFE600] dark:shadow-[0_0_100px_rgba(255,230,0,0.75)] animate-winner-rise"
          >
            <span
              className="relative z-0 flex items-center justify-center leading-none select-none pointer-events-none opacity-100"
              style={{ fontSize: 'min(90cqw, 88cqh)' }}
            >
              {championEntry.icon}
            </span>
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-3 rounded-2xl bg-white/95 px-5 py-1.5 shadow-sm dark:bg-black/90">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-black dark:text-[#FFE600]">
                <Trophy className="h-4 w-4" />
                Champion
              </span>
              <span className="font-mono text-3xl sm:text-5xl font-black tracking-tight text-black tabular-nums dark:text-[#FFE600]">
                #{String(championEntry.number).padStart(3, '0')}
              </span>
            </div>
            <h2 className="absolute inset-x-0 bottom-0 z-10 truncate bg-white/95 px-6 py-2.5 font-display text-4xl sm:text-6xl xl:text-7xl font-extrabold tracking-tight text-black dark:bg-black/90 dark:text-white">
              {championEntry.name}
            </h2>
          </div>
        ) : null}
      </div>
    </div>
  );
}
