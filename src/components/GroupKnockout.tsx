import { Fragment, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Check, FastForward, Pause, Play, Trophy } from 'lucide-react';
import { CATEGORY_STYLE, type Entry } from '../types/draw';
import { soundEngine } from '../utils/sound';
import { randomFinalExtraSteps } from '../utils/random';

interface GroupKnockoutProps {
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

interface TournamentGroup {
  id: string;
  letter: string;
  label: string;
  entries: Entry[];
  winners: Entry[];
}

interface TournamentPlan {
  groups: TournamentGroup[];
  qualifiers: Entry[];
  finalists: Entry[];
  eliminationOrder: Entry[];
  champion: Entry;
}

type StagePhase =
  | 'idle'
  | 'stage1_groups'
  | 'stage2_pick'
  | 'stage3_knockout'
  | 'stage3_duel'
  | 'stage3_winner';

function shuffleArray<T>(input: T[]): T[] {
  const arr = [...input];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function groupLetter(index: number): string {
  const base = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if (index < base.length) return base[index];
  return `G${index + 1}`;
}

function buildTournamentPlan(eligible: Entry[], winner: Entry): TournamentPlan {
  const shuffled = shuffleArray(eligible);
  const groupSize = 20;
  const groupsRaw: Entry[][] = [];

  for (let i = 0; i < shuffled.length; i += groupSize) {
    groupsRaw.push(shuffled.slice(i, i + groupSize));
  }

  const groups: TournamentGroup[] = [];
  const qualifiers: Entry[] = [];

  groupsRaw.forEach((groupEntries, idx) => {
    const pickCount = Math.min(4, groupEntries.length);
    const hasChampion = groupEntries.some((e) => e.id === winner.id);
    let chosen: Entry[];

    if (hasChampion) {
      const others = shuffleArray(groupEntries.filter((e) => e.id !== winner.id));
      chosen = shuffleArray([winner, ...others.slice(0, pickCount - 1)]);
    } else {
      chosen = shuffleArray(groupEntries).slice(0, pickCount);
    }

    const letter = groupLetter(idx);
    groups.push({
      id: `grp-${idx}`,
      letter,
      label: `Group ${letter}`,
      entries: groupEntries,
      winners: chosen,
    });
    qualifiers.push(...chosen);
  });

  const finalistTarget = Math.min(4, qualifiers.length);
  const otherQualifiers = shuffleArray(qualifiers.filter((e) => e.id !== winner.id));
  const finalists = shuffleArray([winner, ...otherQualifiers.slice(0, finalistTarget - 1)]);
  const eliminationOrder = shuffleArray(finalists.filter((e) => e.id !== winner.id));

  return {
    groups,
    qualifiers,
    finalists,
    eliminationOrder,
    champion: winner,
  };
}

/** Picks clean column & row counts tuned for a 16:9 viewport so all items fit with zero scroll */
function compute16x9Grid(count: number): { cols: number; rows: number } {
  if (count <= 0) return { cols: 1, rows: 1 };
  if (count === 1) return { cols: 1, rows: 1 };
  if (count === 2) return { cols: 2, rows: 1 };
  if (count <= 4) return { cols: 2, rows: 2 };
  if (count <= 6) return { cols: 3, rows: 2 };
  if (count <= 8) return { cols: 4, rows: 2 };
  if (count <= 10) return { cols: 5, rows: 2 };
  if (count <= 12) return { cols: 4, rows: 3 };
  if (count <= 15) return { cols: 5, rows: 3 };
  if (count <= 18) return { cols: 6, rows: 3 };
  if (count <= 20) return { cols: 5, rows: 4 };
  if (count <= 28) return { cols: 7, rows: 4 };
  if (count <= 32) return { cols: 8, rows: 4 };
  if (count <= 40) return { cols: 8, rows: 5 };
  const cols = Math.ceil(Math.sqrt(count * (16 / 9)));
  const rows = Math.ceil(count / cols);
  return { cols, rows };
}

export function GroupKnockout({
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
}: GroupKnockoutProps) {
  const [phase, setPhase] = useState<StagePhase>('idle');
  const [plan, setPlan] = useState<TournamentPlan | null>(null);
  const [spotlightIds, setSpotlightIds] = useState<Set<string>>(new Set());
  const [pickedGroupWinnerIds, setPickedGroupWinnerIds] = useState<Set<string>>(new Set());
  const [stage1Wave, setStage1Wave] = useState(0);
  const [pickedFinalistIds, setPickedFinalistIds] = useState<string[]>([]);
  const [eliminatedIds, setEliminatedIds] = useState<string[]>([]);
  const [duelActiveId, setDuelActiveId] = useState<string | null>(null);
  const [championLocked, setChampionLocked] = useState(false);
  const [paused, setPaused] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [spacePrompt, setSpacePrompt] = useState<string | null>(null);

  const pausedRef = useRef(false);
  const skipSignalRef = useRef<(() => void) | null>(null);
  const cancelledRef = useRef(false);
  const spaceResolverRef = useRef<(() => void) | null>(null);
  const prevSpaceNonceRef = useRef<number>(spaceNonce);
  const duelActiveIdRef = useRef<string | null>(null);
  const finalActiveIdRef = useRef<string | null>(null);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    duelActiveIdRef.current = duelActiveId;
  }, [duelActiveId]);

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
    if (!spinning || phase === 'idle') {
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
  }, [spinning, phase === 'idle', totalDurationMs, interactive]);

  const previewStats = useMemo(() => {
    const total = eligible.length;
    const groupCount = Math.ceil(total / 20);
    let qualifiers = 0;
    for (let i = 0; i < total; i += 20) {
      const size = Math.min(20, total - i);
      qualifiers += Math.min(4, size);
    }
    const finalists = Math.min(4, qualifiers);
    return { total, groupCount, qualifiers, finalists };
  }, [eligible.length]);

  useEffect(() => {
    if (!spinning || eligible.length === 0) {
      if (!spinning) {
        setPhase('idle');
        setChampionLocked(false);
        setElapsedMs(0);
        setSpacePrompt(null);
        spaceResolverRef.current = null;
      }
      return;
    }
    if (!interactive && !winner) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setSpotlightIds(new Set());
    setPickedGroupWinnerIds(new Set());
    setStage1Wave(0);
    setPickedFinalistIds([]);
    setEliminatedIds([]);
    setDuelActiveId(null);
    setChampionLocked(false);
    setPaused(false);
    setElapsedMs(0);
    setSpacePrompt(null);
    spaceResolverRef.current = null;
    cancelledRef.current = false;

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

    // INTERACTIVE MODE: every stage loops continuously until Space is pressed
    if (interactive) {
      const shuffled = shuffleArray(eligible);
      const groups: TournamentGroup[] = [];
      for (let i = 0; i < shuffled.length; i += 20) {
        const entriesSlice = shuffled.slice(i, i + 20);
        const idx = groups.length;
        const letter = groupLetter(idx);
        groups.push({
          id: `grp-${idx}`,
          letter,
          label: `Group ${letter}`,
          entries: entriesSlice,
          winners: [],
        });
      }

      const initialPlan: TournamentPlan = {
        groups,
        qualifiers: [],
        finalists: [],
        eliminationOrder: [],
        champion: shuffled[0],
      };
      setPlan(initialPlan);

      const runInteractive = async () => {
        if (eligible.length === 1) {
          const solo = eligible[0];
          setPlan({ ...initialPlan, finalists: [solo], champion: solo });
          setPhase('stage3_winner');
          setChampionLocked(true);
          await sleepPlain(900);
          if (!cancelledRef.current) onSpinComplete(solo);
          return;
        }

        const hasStage1 = eligible.length > 4;
        let qualifiers: Entry[] = [...eligible];

        // STAGE 1: ALL GROUPS CYCLE LIVE UNTIL SPACE
        if (hasStage1) {
          setPhase('stage1_groups');
          soundEngine.playStageTransition();

          let running = true;
          const intervalId = prefersReduced
            ? 0
            : window.setInterval(() => {
                if (!running || cancelledRef.current) {
                  window.clearInterval(intervalId);
                  return;
                }
                const nextSpot = new Set<string>();
                for (const grp of groups) {
                  if (grp.entries.length > 0) {
                    nextSpot.add(grp.entries[Math.floor(Math.random() * grp.entries.length)].id);
                  }
                }
                setSpotlightIds(nextSpot);
                soundEngine.playTick(0.65);
              }, 115);

          await waitForSpace('Pick 4 / group');
          running = false;
          if (intervalId) window.clearInterval(intervalId);
          if (cancelledRef.current) return;

          // Fair unbiased pick of 4 per group right when Space is pressed
          qualifiers = [];
          const lockedIds = new Set<string>();
          const updatedGroups = groups.map((grp) => {
            const pickCount = Math.min(4, grp.entries.length);
            const chosen = shuffleArray(grp.entries).slice(0, pickCount);
            chosen.forEach((e) => {
              qualifiers.push(e);
              lockedIds.add(e.id);
            });
            return { ...grp, winners: chosen };
          });

          setPlan({
            groups: updatedGroups,
            qualifiers,
            finalists: [],
            eliminationOrder: [],
            champion: qualifiers[0],
          });
          setSpotlightIds(new Set());
          setPickedGroupWinnerIds(lockedIds);
          soundEngine.playLock(2);
          await sleepPlain(1050);
          if (cancelledRef.current) return;
        }

        const hasStage2 = hasStage1 && qualifiers.length > 4;
        let finalists: Entry[] = shuffleArray(qualifiers).slice(0, Math.min(4, qualifiers.length));

        // STAGE 2: QUALIFIERS CYCLE LIVE UNTIL SPACE
        if (hasStage2) {
          setPlan((prev) =>
            prev
              ? { ...prev, qualifiers }
              : { groups, qualifiers, finalists: [], eliminationOrder: [], champion: qualifiers[0] }
          );
          setPhase('stage2_pick');
          setSpotlightIds(new Set());
          soundEngine.playStageTransition();

          let running = true;
          const intervalId = prefersReduced
            ? 0
            : window.setInterval(() => {
                if (!running || cancelledRef.current) {
                  window.clearInterval(intervalId);
                  return;
                }
                const nextSpot = new Set<string>();
                const sampleSize = Math.min(3, qualifiers.length);
                const picks = shuffleArray(qualifiers).slice(0, sampleSize);
                picks.forEach((p) => nextSpot.add(p.id));
                setSpotlightIds(nextSpot);
                soundEngine.playTick(0.6);
              }, 95);

          await waitForSpace(`Pick Final ${Math.min(4, qualifiers.length)}`);
          running = false;
          if (intervalId) window.clearInterval(intervalId);
          if (cancelledRef.current) return;

          finalists = shuffleArray(qualifiers).slice(0, Math.min(4, qualifiers.length));
          setPlan((prev) =>
            prev
              ? { ...prev, qualifiers, finalists }
              : { groups, qualifiers, finalists, eliminationOrder: [], champion: finalists[0] }
          );
          setPickedFinalistIds(finalists.map((f) => f.id));
          setSpotlightIds(new Set(finalists.map((f) => f.id)));
          soundEngine.playLock(4);
          await sleepPlain(1050);
          if (cancelledRef.current) return;
        } else {
          setPlan((prev) =>
            prev
              ? { ...prev, qualifiers, finalists }
              : { groups, qualifiers, finalists, eliminationOrder: [], champion: finalists[0] }
          );
          setPickedFinalistIds(finalists.map((f) => f.id));
        }

        // STAGE 3: FINAL 4 -> 1 CHAMPION (cycles across the 4 icons until Space)
        setSpotlightIds(new Set());
        setEliminatedIds([]);
        setPhase('stage3_knockout');
        soundEngine.playStageTransition();

        let beat = 0;
        const firstPick = finalists[0];
        finalActiveIdRef.current = firstPick.id;
        setSpotlightIds(new Set([firstPick.id]));

        let running = true;
        const finalInterval = prefersReduced
          ? 0
          : window.setInterval(() => {
              if (!running || cancelledRef.current) {
                window.clearInterval(finalInterval);
                return;
              }
              beat += 1;
              const active = finalists[beat % finalists.length];
              finalActiveIdRef.current = active.id;
              setSpotlightIds(new Set([active.id]));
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
            const active = finalists[beat % finalists.length];
            finalActiveIdRef.current = active.id;
            setSpotlightIds(new Set([active.id]));
            soundEngine.playDuelTick(beat % 2 === 1);
            const delay = Math.round(75 + Math.pow(i / Math.max(1, extraSteps - 1), 2.0) * 290);
            await sleepPlain(delay);
          }
          if (cancelledRef.current) return;
        }

        const chosenChampion =
          finalists.find((f) => f.id === finalActiveIdRef.current) ?? firstPick;
        const losers = finalists.filter((f) => f.id !== chosenChampion.id);
        setSpotlightIds(new Set([chosenChampion.id]));
        setEliminatedIds(losers.map((l) => l.id));
        soundEngine.playEliminate();
        await sleepPlain(650);
        if (cancelledRef.current) return;

        setPlan((prev) =>
          prev
            ? { ...prev, champion: chosenChampion, eliminationOrder: losers }
            : { groups, qualifiers, finalists, eliminationOrder: losers, champion: chosenChampion }
        );
        setPhase('stage3_winner');
        setChampionLocked(true);
        await sleepPlain(1250);
        if (!cancelledRef.current) {
          onSpinComplete(chosenChampion);
        }
      };

      void runInteractive();

      return () => {
        cancelledRef.current = true;
        spaceResolverRef.current = null;
      };
    }

    // AUTO-TIMED MODE
    if (!winner) return;
    const newPlan = buildTournamentPlan(eligible, winner);
    setPlan(newPlan);

    if (prefersReduced) {
      setPhase('stage3_winner');
      setChampionLocked(true);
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

    const runSequence = async () => {
      const hasStage1 = eligible.length > 4;
      const hasStage2 = hasStage1 && newPlan.qualifiers.length > 4;

      const stage1Budget = hasStage1 ? (hasStage2 ? totalDurationMs * 0.36 : totalDurationMs * 0.44) : 0;
      const stage2Budget = hasStage2 ? totalDurationMs * 0.24 : 0;
      const stage3Budget = totalDurationMs - stage1Budget - stage2Budget;

      // STAGE 1: ALL GROUPS SIMULTANEOUSLY (20 -> 4 each)
      if (hasStage1) {
        skipCurrentStage = false;
        setPhase('stage1_groups');
        soundEngine.playStageTransition();

        const maxWaves = Math.max(...newPlan.groups.map((g) => g.winners.length));
        const lockedAll = new Set<string>();
        const summaryHold = stage1Budget * 0.16;
        const perWaveBudget = (stage1Budget - summaryHold) / Math.max(1, maxWaves);

        for (let w = 0; w < maxWaves; w++) {
          if (cancelledRef.current || skipCurrentStage) break;
          setStage1Wave(w + 1);

          const hops = 4;
          const hopDelay = (perWaveBudget * 0.62) / hops;

          for (let h = 0; h < hops; h++) {
            if (cancelledRef.current || skipCurrentStage) break;
            const nextSpot = new Set<string>();
            for (const grp of newPlan.groups) {
              if (w >= grp.winners.length) continue;
              const candidates = grp.entries.filter((e) => !lockedAll.has(e.id));
              if (candidates.length > 0) {
                nextSpot.add(candidates[Math.floor(Math.random() * candidates.length)].id);
              }
            }
            setSpotlightIds(nextSpot);
            soundEngine.playTick(0.7 - h * 0.12);
            await sleep(hopDelay);
          }

          if (cancelledRef.current || skipCurrentStage) break;

          const waveLocks = new Set<string>();
          for (const grp of newPlan.groups) {
            const pick = grp.winners[w];
            if (pick) {
              lockedAll.add(pick.id);
              waveLocks.add(pick.id);
            }
          }
          setSpotlightIds(waveLocks);
          setPickedGroupWinnerIds(new Set(lockedAll));
          soundEngine.playLock(w * 2);
          await sleep(perWaveBudget * 0.38);
        }

        if (!cancelledRef.current) {
          setPickedGroupWinnerIds(new Set(newPlan.qualifiers.map((q) => q.id)));
          setSpotlightIds(new Set());
          if (!skipCurrentStage) await sleep(summaryHold);
        }
      }

      if (cancelledRef.current) return;

      // STAGE 2: QUALIFIERS -> FINAL 4
      if (hasStage2) {
        skipCurrentStage = false;
        setPhase('stage2_pick');
        setSpotlightIds(new Set());
        soundEngine.playStageTransition();

        const lockedFinalists: string[] = [];
        const lockedSet = new Set<string>();
        const holdEnd = stage2Budget * 0.1;
        const perPick = (stage2Budget - holdEnd) / Math.max(1, newPlan.finalists.length);

        for (let fIdx = 0; fIdx < newPlan.finalists.length; fIdx++) {
          if (cancelledRef.current || skipCurrentStage) break;
          const target = newPlan.finalists[fIdx];
          const remaining = newPlan.qualifiers.filter((e) => !lockedSet.has(e.id));
          const hops = 3;
          const hopDelay = (perPick * 0.56) / hops;

          for (let h = 0; h < hops; h++) {
            if (cancelledRef.current || skipCurrentStage) break;
            const hopItem = remaining[Math.floor(Math.random() * remaining.length)];
            setSpotlightIds(new Set([hopItem.id]));
            soundEngine.playTick(0.75 - h * 0.18);
            await sleep(hopDelay);
          }

          if (cancelledRef.current || skipCurrentStage) break;

          lockedFinalists.push(target.id);
          lockedSet.add(target.id);
          setSpotlightIds(new Set([target.id]));
          setPickedFinalistIds([...lockedFinalists]);
          soundEngine.playLock(fIdx);
          await sleep(perPick * 0.44);
        }

        if (!cancelledRef.current) {
          setPickedFinalistIds(newPlan.finalists.map((f) => f.id));
          if (!skipCurrentStage) await sleep(holdEnd);
        }
      } else {
        setPickedFinalistIds(newPlan.finalists.map((f) => f.id));
      }

      if (cancelledRef.current) return;

      // STAGE 3: FINAL 4 -> 1 CHAMPION DIRECTLY
      skipCurrentStage = false;
      setSpotlightIds(new Set());
      setEliminatedIds([]);
      setPhase('stage3_knockout');
      soundEngine.playStageTransition();

      const finalists = newPlan.finalists;
      const championIdx = Math.max(
        0,
        finalists.findIndex((f) => f.id === newPlan.champion.id)
      );
      const winnerFreezeMs = Math.min(1400, stage3Budget * 0.2);
      const lockRevealMs = Math.min(700, stage3Budget * 0.14);
      const spinBudget = Math.max(600, stage3Budget - winnerFreezeMs - lockRevealMs);

      const totalBeats = finalists.length > 1 ? Math.max(14, finalists.length * 4) : 1;
      const weights = Array.from(
        { length: totalBeats },
        (_, i) => 1 + Math.pow(i / Math.max(1, totalBeats - 1), 2.1) * 4.2
      );
      const weightSum = weights.reduce((a, b) => a + b, 0);

      for (let b = 0; b < totalBeats; b++) {
        if (cancelledRef.current || skipCurrentStage) break;
        const idx =
          b === totalBeats - 1
            ? championIdx
            : (championIdx + totalBeats - 1 - b) % Math.max(1, finalists.length);
        setSpotlightIds(new Set([finalists[idx].id]));
        soundEngine.playDuelTick(idx % 2 === 1);
        await sleep((weights[b] / weightSum) * spinBudget);
      }

      if (cancelledRef.current) return;

      const loserIds = finalists
        .filter((f) => f.id !== newPlan.champion.id)
        .map((f) => f.id);
      setSpotlightIds(new Set([newPlan.champion.id]));
      setEliminatedIds(loserIds);
      soundEngine.playEliminate();
      await sleep(lockRevealMs);

      if (cancelledRef.current) return;

      setPhase('stage3_winner');
      setChampionLocked(true);
      await sleep(winnerFreezeMs);
      if (!cancelledRef.current) {
        onSpinComplete(winner);
      }
    };

    void runSequence();

    return () => {
      cancelledRef.current = true;
    };
  }, [spinning, spinNonce, winner, eligible, totalDurationMs, interactive, onSpinComplete]);

  if (eligible.length === 0) {
    return (
      <div className="flex h-[320px] w-full flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white/90 px-6 text-center shadow-sm dark:border-white/10 dark:bg-[#0F1624]/80 dark:shadow-none">
        <span className="text-5xl" aria-hidden="true">🏆</span>
        <h2 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">No entries left</h2>
        <p className="mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
          Restore drawn winners or add more entries to run a new tournament draw.
        </p>
      </div>
    );
  }

  // Idle preview card before draw starts
  if (phase === 'idle' || !plan) {
    return (
      <div className="relative flex min-h-[340px] w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white/95 px-6 py-10 text-center shadow-[0_24px_60px_-30px_rgba(15,23,42,0.16)] dark:border-white/[0.08] dark:bg-[#0C121E]/90 dark:shadow-[0_32px_90px_-35px_rgba(0,0,0,0.85)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 50% 70% at 50% 35%, rgba(245, 185, 66, 0.14), transparent 70%)',
          }}
        />
        <span className="relative text-5xl" aria-hidden="true">🏟️</span>
        <h2 className="relative mt-4 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Group Knockout
        </h2>
        <p className="relative mt-2 max-w-lg text-sm text-slate-600 dark:text-slate-400">
          All groups live at once → 4 per group → Final {previewStats.finalists} → pick 1 champion directly.
        </p>

        <div className="relative mt-7 grid w-full max-w-3xl grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/90 px-4 py-4 dark:border-white/[0.07] dark:bg-[#11192A]/85">
            <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">Stage 1</div>
            <div className="mt-1 font-display text-xl font-bold text-slate-900 tabular-nums dark:text-white">
              {previewStats.groupCount} × 20 → 4
            </div>
            <div className="mt-1 text-xs text-slate-600 tabular-nums dark:text-slate-400">
              {previewStats.qualifiers} advance together
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/90 px-4 py-4 dark:border-white/[0.07] dark:bg-[#11192A]/85">
            <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">Stage 2</div>
            <div className="mt-1 font-display text-xl font-bold text-slate-900 tabular-nums dark:text-white">
              Final {previewStats.finalists}
            </div>
            <div className="mt-1 text-xs text-slate-600 tabular-nums dark:text-slate-400">
              From {previewStats.qualifiers} qualifiers
            </div>
          </div>
          <div className="rounded-xl border border-amber-400/50 bg-amber-50 px-4 py-4 dark:border-amber-300/30 dark:bg-amber-400/[0.08]">
            <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">Stage 3</div>
            <div className="mt-1 font-display text-xl font-bold text-slate-900 tabular-nums dark:text-white">
              {interactive
                ? `${previewStats.finalists} → 1 (Space)`
                : `${previewStats.finalists} → 1 (${Math.round(totalDurationMs / 1000)}s)`}
            </div>
            <div className="mt-1 text-xs text-slate-700 dark:text-slate-300">
              {interactive ? 'Press Space to stop each stage' : 'Pick 1 winner from the final 4'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const progressPct = Math.min(100, (elapsedMs / Math.max(1, totalDurationMs)) * 100);
  const finalistsAlive = plan.finalists.filter((f) => !eliminatedIds.includes(f.id));
  const duelPair =
    phase === 'stage3_duel'
      ? plan.finalists.filter((f) => !eliminatedIds.includes(f.id)).slice(0, 2)
      : [];

  const stageLabel =
    phase === 'stage1_groups'
      ? `1/3 · Groups (${pickedGroupWinnerIds.size}/${plan.qualifiers.length})`
      : phase === 'stage2_pick'
        ? `2/3 · Final ${plan.finalists.length} (${pickedFinalistIds.length}/${plan.finalists.length})`
        : phase === 'stage3_knockout'
          ? `3/3 · Final ${finalistsAlive.length}`
          : phase === 'stage3_duel'
            ? '3/3 · Final 2'
            : 'Winner';

  // Exact 16:9 matrix geometry for every phase
  const groupLayout = compute16x9Grid(plan.groups.length);
  const stage2Layout = compute16x9Grid(plan.qualifiers.length);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden min-h-0">
      {/* Razor-thin single top strip (40px max) with integrated 2px progress line */}
      <div className="relative flex h-10 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-3 backdrop-blur-sm dark:border-white/[0.06] dark:bg-[#080C15]/85">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-display text-xs sm:text-sm font-bold text-amber-700 truncate tabular-nums dark:text-amber-300">
            {stageLabel}
          </span>
          {!interactive && phase === 'stage1_groups' && (
            <span className="hidden sm:inline text-[11px] font-medium text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-400">
              Wave {Math.min(4, stage1Wave)}/4
            </span>
          )}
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

        {/* Integrated 2px golden progress bar (pulses full in interactive mode) */}
        <div className="absolute inset-x-0 bottom-0 h-[2px] bg-slate-200 dark:bg-white/[0.06]">
          <div
            className={`h-full bg-amber-500 dark:bg-amber-400 ${
              interactive ? 'w-full opacity-75' : 'transition-[width] duration-75'
            }`}
            style={interactive ? undefined : { width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Edge-to-edge full-screen icon arena */}
      <div className="flex flex-1 flex-col min-h-0 w-full p-1.5 sm:p-2 overflow-hidden">
        {/* STAGE 1: ALL GROUPS FILLING 100% OF 16:9 VIEWPORT */}
        {phase === 'stage1_groups' && (
          <div
            className="grid h-full w-full gap-1.5 min-h-0"
            style={{
              gridTemplateColumns: `repeat(${groupLayout.cols}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${groupLayout.rows}, minmax(0, 1fr))`,
            }}
          >
            {plan.groups.map((grp) => {
              const pickedInGroup = grp.entries.filter((e) => pickedGroupWinnerIds.has(e.id)).length;
              const grpComplete = pickedInGroup >= grp.winners.length;
              return (
                <div
                  key={grp.id}
                  className={`flex h-full w-full flex-col overflow-hidden rounded-lg border p-1.5 min-h-0 transition-colors duration-200 ${
                    grpComplete
                      ? 'border-amber-500/60 bg-amber-50/70 dark:border-amber-300/45 dark:bg-[#101A2B]/95'
                      : 'border-slate-200 bg-white/95 dark:border-white/[0.09] dark:bg-[#0D1422]/92'
                  }`}
                >
                  {/* Tiny compact group label */}
                  <div className="mb-1 flex h-4 shrink-0 items-center justify-between px-0.5 text-[10px] leading-none">
                    <span className="font-display font-bold text-slate-800 dark:text-slate-200">
                      {grp.letter}
                    </span>
                    <span className="font-mono font-bold text-amber-700 tabular-nums dark:text-amber-300">
                      {pickedInGroup}/{grp.winners.length}
                    </span>
                  </div>

                  {/* 5x4 zero-padding icon tiles filling the entire group card height */}
                  <div
                    className="grid flex-1 gap-0.5 min-h-0"
                    style={{
                      gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
                      gridTemplateRows: `repeat(${Math.max(1, Math.ceil(grp.entries.length / 5))}, minmax(0, 1fr))`,
                    }}
                  >
                    {grp.entries.map((entry) => {
                      const isPicked = pickedGroupWinnerIds.has(entry.id);
                      const isSpot = spotlightIds.has(entry.id);
                      return (
                        <div
                          key={entry.id}
                          title={`#${String(entry.number).padStart(3, '0')} ${entry.name}`}
                          style={{ containerType: 'size' }}
                          className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-md border p-0 min-h-0 opacity-100 transition-[transform,background-color,border-color,box-shadow] duration-100 ${
                            isPicked
                              ? 'z-10 scale-[1.06] border-black bg-black shadow-[0_0_24px_rgba(0,0,0,0.72)] dark:border-[#FFF24D] dark:bg-[#FFE600] dark:shadow-[0_0_24px_rgba(255,230,0,0.75)]'
                              : isSpot
                                ? 'z-10 scale-[1.08] border-black bg-black shadow-[0_0_20px_rgba(0,0,0,0.68)] dark:border-[#FFF24D] dark:bg-[#FFE600] dark:shadow-[0_0_22px_rgba(255,230,0,0.7)]'
                                : 'border-slate-200 bg-white dark:border-white/[0.08] dark:bg-[#0D1422]'
                          }`}
                        >
                          <span
                            className="absolute inset-0 flex items-center justify-center leading-none select-none pointer-events-none opacity-100"
                            style={{ fontSize: 'min(92cqw, 92cqh)' }}
                          >
                            {entry.icon}
                          </span>
                          {isPicked && (
                            <span className="absolute right-0.5 top-0.5 z-10 flex h-3 w-3 items-center justify-center rounded-full bg-white text-black shadow-sm dark:bg-black dark:text-[#FFE600]">
                              <Check className="h-2 w-2 stroke-[3.5]" />
                            </span>
                          )}
                          <span
                            className={`absolute left-0.5 top-0.5 z-10 rounded px-0.5 font-mono text-[8px] sm:text-[9px] font-black leading-none tabular-nums ${
                              isPicked || isSpot
                                ? 'bg-white/95 text-black dark:bg-black/90 dark:text-[#FFE600]'
                                : 'bg-white/85 text-slate-950 dark:bg-slate-950/78 dark:text-amber-200'
                            }`}
                          >
                            #{entry.number}
                          </span>
                          <span
                            className={`absolute inset-x-0 bottom-0 z-10 truncate px-0.5 py-[1px] text-center text-[6.5px] sm:text-[7.5px] font-extrabold leading-none ${
                              isPicked || isSpot
                                ? 'bg-white/95 text-black dark:bg-black/90 dark:text-white'
                                : 'bg-white/85 text-slate-900 dark:bg-slate-950/75 dark:text-white'
                            }`}
                          >
                            {entry.name}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* STAGE 2: ALL QUALIFIERS FILLING 16:9 + SLIM 4-SLOT FINALIST BAR */}
        {phase === 'stage2_pick' && (
          <div className="flex h-full w-full flex-col gap-1.5 min-h-0">
            <div
              className="grid flex-1 gap-1 min-h-0"
              style={{
                gridTemplateColumns: `repeat(${stage2Layout.cols}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${stage2Layout.rows}, minmax(0, 1fr))`,
              }}
            >
              {plan.qualifiers.map((entry) => {
                const isFinalist = pickedFinalistIds.includes(entry.id);
                const isSpot = spotlightIds.has(entry.id);
                const catStyle = CATEGORY_STYLE[entry.category];
                return (
                  <div
                    key={entry.id}
                    style={{
                      containerType: 'size',
                      backgroundColor: isFinalist || isSpot ? undefined : catStyle.softBg,
                    }}
                    className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-xl border p-0 text-center min-h-0 opacity-100 transition-[transform,background-color,border-color,box-shadow] duration-150 ${
                      isFinalist
                        ? 'z-10 scale-[1.03] border-black bg-black shadow-[0_0_32px_rgba(0,0,0,0.75)] dark:border-[#FFF24D] dark:bg-[#FFE600] dark:shadow-[0_0_34px_rgba(255,230,0,0.75)]'
                        : isSpot
                          ? 'z-10 scale-[1.05] border-black bg-black shadow-[0_0_28px_rgba(0,0,0,0.72)] dark:border-[#FFF24D] dark:bg-[#FFE600] dark:shadow-[0_0_30px_rgba(255,230,0,0.72)]'
                          : 'border-slate-200 dark:border-white/[0.1]'
                    }`}
                  >
                    <span
                      className="absolute inset-0 flex items-center justify-center leading-none select-none pointer-events-none opacity-100"
                      style={{ fontSize: 'min(92cqw, 92cqh)' }}
                    >
                      {entry.icon}
                    </span>
                    {isFinalist && (
                      <span className="absolute right-1 top-1 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-white text-black shadow-sm dark:bg-black dark:text-[#FFE600]">
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                    )}
                    <span
                      className={`absolute left-1 top-1 z-10 rounded px-1 py-0.5 font-mono text-[11px] sm:text-xs font-black leading-none tabular-nums ${
                        isFinalist || isSpot
                          ? 'bg-white/95 text-black dark:bg-black/90 dark:text-[#FFE600]'
                          : 'bg-white/88 text-slate-950 dark:bg-slate-950/78 dark:text-amber-300'
                      }`}
                    >
                      #{String(entry.number).padStart(3, '0')}
                    </span>
                    <span
                      className={`absolute inset-x-0 bottom-0 z-10 truncate px-1 py-0.5 text-[10px] sm:text-xs font-extrabold leading-tight ${
                        isFinalist || isSpot
                          ? 'bg-white/95 text-black dark:bg-black/90 dark:text-white'
                          : 'bg-white/88 text-slate-950 dark:bg-slate-950/78 dark:text-white'
                      }`}
                    >
                      {entry.name}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Compact 4-slot Final 4 dock */}
            <div className="grid h-14 shrink-0 grid-cols-4 gap-1.5">
              {Array.from({ length: Math.min(4, plan.finalists.length || 4) }).map((_, idx) => {
                const fid = pickedFinalistIds[idx];
                const entry = fid ? plan.qualifiers.find((e) => e.id === fid) : null;
                return (
                  <div
                    key={idx}
                    className={`flex h-full items-center justify-center gap-2 overflow-hidden rounded-lg border px-2 ${
                      entry
                        ? 'border-amber-500/80 bg-amber-100 animate-winner-rise dark:border-amber-300/70 dark:bg-amber-400/18'
                        : 'border-dashed border-slate-300 bg-slate-100/70 dark:border-white/15 dark:bg-white/[0.02]'
                    }`}
                  >
                    {entry ? (
                      <>
                        <span className="text-3xl sm:text-4xl leading-none select-none shrink-0">
                          {entry.icon}
                        </span>
                        <div className="flex flex-col min-w-0 leading-tight">
                          <span className="font-mono text-xs sm:text-sm font-black text-amber-800 tabular-nums dark:text-amber-300">
                            #{String(entry.number).padStart(3, '0')}
                          </span>
                          <span className="truncate text-[10px] sm:text-xs font-extrabold text-slate-900 dark:text-amber-100">
                            {entry.name}
                          </span>
                        </div>
                      </>
                    ) : (
                      <span className="font-mono text-xs sm:text-sm font-bold text-slate-500">
                        Final #{idx + 1}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* STAGE 3: FINAL 4 ARENA — COLOSSAL 2×2 16:9 WALL */}
        {phase === 'stage3_knockout' && (
          <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-2 sm:gap-3 min-h-0">
            {plan.finalists.map((entry) => {
              const isOut = eliminatedIds.includes(entry.id);
              const isSpot = spotlightIds.has(entry.id) && !isOut;
              const catStyle = CATEGORY_STYLE[entry.category];
              return (
                <div
                  key={entry.id}
                  style={{
                    containerType: 'size',
                    backgroundColor: isSpot ? undefined : catStyle.softBg,
                  }}
                  className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-2xl border-4 p-0 text-center min-h-0 opacity-100 transition-[transform,background-color,border-color,box-shadow] duration-150 ${
                    isSpot
                      ? 'z-10 scale-[1.02] border-black bg-black shadow-[0_0_48px_rgba(0,0,0,0.8)] dark:border-[#FFF24D] dark:bg-[#FFE600] dark:shadow-[0_0_52px_rgba(255,230,0,0.82)]'
                      : 'border-slate-200 shadow-sm dark:border-white/14 dark:shadow-none'
                  }`}
                >
                  <span
                    className="absolute inset-0 flex items-center justify-center leading-none select-none pointer-events-none opacity-100"
                    style={{ fontSize: 'min(92cqw, 92cqh)' }}
                  >
                    {entry.icon}
                  </span>
                  <div
                    className={`absolute left-2.5 top-2 z-10 rounded-lg px-2.5 py-0.5 font-mono font-black tracking-tight tabular-nums leading-none shadow-sm ${
                      isOut
                        ? 'bg-white/92 text-xl sm:text-2xl text-rose-600 dark:bg-slate-950/88 dark:text-rose-400'
                        : isSpot
                          ? 'bg-white/95 text-2xl sm:text-4xl text-black dark:bg-black/90 dark:text-[#FFE600]'
                          : 'bg-white/88 text-2xl sm:text-4xl text-slate-950 dark:bg-slate-950/80 dark:text-amber-300'
                    }`}
                  >
                    {isOut ? 'OUT' : `#${String(entry.number).padStart(3, '0')}`}
                  </div>
                  <div
                    className={`absolute inset-x-0 bottom-0 z-10 truncate px-3 py-1 font-display text-xl sm:text-3xl xl:text-4xl font-extrabold ${
                      isSpot
                        ? 'bg-white/95 text-black dark:bg-black/90 dark:text-white'
                        : 'bg-white/86 text-slate-950 dark:bg-slate-950/80 dark:text-white'
                    }`}
                  >
                    {entry.name}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* STAGE 3: FINAL 2 COLOSSAL 16:9 SHOWDOWN */}
        {phase === 'stage3_duel' && duelPair.length === 2 && (
          <div className="grid h-full w-full grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-stretch gap-3 sm:gap-4 min-h-0 p-1">
            {duelPair.map((entry, idx) => {
              const isActive = duelActiveId === entry.id;
              const catStyle = CATEGORY_STYLE[entry.category];
              return (
                <Fragment key={entry.id}>
                  <div
                    style={{
                      containerType: 'size',
                      backgroundColor: isActive ? undefined : catStyle.softBg,
                    }}
                    className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-3xl border-4 p-0 text-center min-h-0 opacity-100 transition-[transform,border-color,background-color,box-shadow] duration-150 ${
                      isActive
                        ? 'scale-[1.015] border-black bg-black shadow-[0_0_80px_rgba(0,0,0,0.8)] dark:border-[#FFF24D] dark:bg-[#FFE600] dark:shadow-[0_0_90px_rgba(255,230,0,0.8)]'
                        : 'scale-[0.98] border-slate-200 dark:border-white/12'
                    }`}
                  >
                    <span
                      className="absolute inset-0 flex items-center justify-center leading-none select-none pointer-events-none opacity-100"
                      style={{ fontSize: 'min(92cqw, 92cqh)' }}
                    >
                      {entry.icon}
                    </span>
                    <span
                      className={`absolute top-3 left-1/2 -translate-x-1/2 z-10 rounded-xl px-3 py-1 font-mono text-3xl sm:text-5xl font-black tracking-tight tabular-nums shadow-sm ${
                        isActive
                          ? 'bg-white/95 text-black dark:bg-black/90 dark:text-[#FFE600]'
                          : 'bg-white/90 text-slate-950 dark:bg-slate-950/82 dark:text-amber-300'
                      }`}
                    >
                      #{String(entry.number).padStart(3, '0')}
                    </span>
                    <h3
                      className={`absolute inset-x-0 bottom-0 z-10 truncate px-4 py-2 font-display text-3xl sm:text-5xl xl:text-6xl font-extrabold tracking-tight ${
                        isActive
                          ? 'bg-white/95 text-black dark:bg-black/90 dark:text-white'
                          : 'bg-white/90 text-slate-950 dark:bg-slate-950/82 dark:text-white'
                      }`}
                    >
                      {entry.name}
                    </h3>
                  </div>
                  {idx === 0 && (
                    <div className="flex items-center justify-center font-display text-3xl sm:text-5xl font-extrabold text-amber-600 dark:text-amber-300/85">
                      VS
                    </div>
                  )}
                </Fragment>
              );
            })}
          </div>
        )}

        {/* STAGE 3: GRAND CHAMPION FULL-SCREEN FREEZE */}
        {phase === 'stage3_winner' && championLocked && (
          <div
            style={{ containerType: 'size' }}
            className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-3xl border-4 border-black bg-black text-center shadow-[0_0_90px_rgba(0,0,0,0.75)] dark:border-[#FFF24D] dark:bg-[#FFE600] dark:shadow-[0_0_100px_rgba(255,230,0,0.75)] animate-winner-rise"
          >
            <span
              className="relative z-0 flex items-center justify-center leading-none select-none pointer-events-none opacity-100"
              style={{ fontSize: 'min(90cqw, 88cqh)' }}
            >
              {plan.champion.icon}
            </span>
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-3 rounded-2xl bg-white/95 px-5 py-1.5 shadow-sm dark:bg-black/90">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-black dark:text-[#FFE600]">
                <Trophy className="h-4 w-4" />
                Champion
              </span>
              <span className="font-mono text-3xl sm:text-5xl font-black tracking-tight text-black tabular-nums dark:text-[#FFE600]">
                #{String(plan.champion.number).padStart(3, '0')}
              </span>
            </div>
            <h2 className="absolute inset-x-0 bottom-0 z-10 truncate bg-white/95 px-6 py-2.5 font-display text-4xl sm:text-6xl xl:text-7xl font-extrabold tracking-tight text-black dark:bg-black/90 dark:text-white">
              {plan.champion.name}
            </h2>
          </div>
        )}
      </div>
    </div>
  );
}
