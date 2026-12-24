import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Trophy } from 'lucide-react';
import { CATEGORY_STYLE, type Entry } from '../types/draw';
import { soundEngine } from '../utils/sound';
import { randomFinalExtraSteps } from '../utils/random';

interface RouletteWheelProps {
  eligible: Entry[];
  spinning: boolean;
  winner: Entry | null;
  durationMs: number;
  spinNonce: number;
  interactive?: boolean;
  spaceNonce?: number;
  onRequestSpace?: () => void;
  onSpinComplete: (selected?: Entry) => void;
  stageControls?: ReactNode;
}

type WheelPhase = 'idle' | 'stage1_two_rows' | 'stage2_one_row' | 'stage3_winner';

const STEP_DEG = 20;
const VISIBLE_PER_ROW = 5;
const OFFSETS_5 = [-2, -1, 0, 1, 2];

function mod(n: number, m: number): number {
  if (m <= 0) return 0;
  return ((n % m) + m) % m;
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function splitTwoRows(pool: Entry[]): { top: Entry[]; bot: Entry[] } {
  const half = Math.ceil(pool.length / 2);
  return {
    top: pool.slice(0, half),
    bot: pool.slice(half),
  };
}

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export function RouletteWheel({
  eligible,
  spinning,
  winner,
  durationMs,
  spinNonce,
  interactive = false,
  spaceNonce = 0,
  onRequestSpace,
  onSpinComplete,
  stageControls,
}: RouletteWheelProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [boxSize, setBoxSize] = useState<{ w: number; h: number }>({ w: 1200, h: 640 });

  const [phase, setPhase] = useState<WheelPhase>('idle');

  // Stage 1: 2 rows (5 icons visible per row)
  const [topPool, setTopPool] = useState<Entry[]>([]);
  const [botPool, setBotPool] = useState<Entry[]>([]);
  const [topPos, setTopPos] = useState<number>(0);
  const [botPos, setBotPos] = useState<number>(0);
  const [s1Locked, setS1Locked] = useState<boolean>(false);

  // Stage 2: 1 giant row (5 icons visible at once)
  const [s2Pool, setS2Pool] = useState<Entry[]>([]);
  const [s2Pos, setS2Pos] = useState<number>(0);
  const [s2Locked, setS2Locked] = useState<boolean>(false);

  const [championEntry, setChampionEntry] = useState<Entry | null>(null);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [spacePrompt, setSpacePrompt] = useState<string | null>(null);

  const cancelledRef = useRef<boolean>(false);
  const stopTriggerRef = useRef<(() => void) | null>(null);
  const prevSpaceNonceRef = useRef<number>(spaceNonce);
  const idleTopRef = useRef<number>(0);
  const idleBotRef = useRef<number>(0);

  // Measure available stage size for exact 3D cylinder curvature
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setBoxSize({ w: rect.width, h: rect.height });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [spinning, phase]);

  // Idle preview gently drifts both 3D rows (5 icons per row)
  const eligibleSig = useMemo(() => eligible.map((e) => e.id).join(','), [eligible]);
  useEffect(() => {
    if (spinning) return;
    const { top, bot } = splitTwoRows(eligible);
    setTopPool(top.length > 0 ? top : eligible);
    setBotPool(bot.length > 0 ? bot : eligible);
    setPhase('idle');
    setS1Locked(false);
    setS2Locked(false);
    setS2Pool([]);
    setChampionEntry(null);
    setSpacePrompt(null);
    setElapsedMs(0);

    if (eligible.length === 0) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    let last = performance.now();
    const drift = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      idleTopRef.current += dt * 0.28;
      idleBotRef.current -= dt * 0.24;
      setTopPos(idleTopRef.current);
      setBotPos(idleBotRef.current);
      rafId = requestAnimationFrame(drift);
    };
    rafId = requestAnimationFrame(drift);
    return () => cancelAnimationFrame(rafId);
  }, [eligibleSig, spinning, eligible]);

  // Space press trigger for Interactive mode
  useEffect(() => {
    if (!spinning || !interactive) {
      prevSpaceNonceRef.current = spaceNonce;
      return;
    }
    if (spaceNonce !== prevSpaceNonceRef.current) {
      prevSpaceNonceRef.current = spaceNonce;
      stopTriggerRef.current?.();
    }
  }, [spaceNonce, spinning, interactive]);

  // Elapsed timer for top progress strip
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
      setElapsedMs((prev) => (interactive ? prev + dt : Math.min(durationMs, prev + dt)));
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [spinning, phase === 'idle', durationMs, interactive]);

  // Main 2-Stage (2 rows x 5 -> 1 row x 5 -> 1 winner) runner
  useEffect(() => {
    if (!spinning || eligible.length === 0) return;
    if (!interactive && !winner) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    cancelledRef.current = false;
    stopTriggerRef.current = null;
    setS1Locked(false);
    setS2Locked(false);
    setChampionEntry(null);
    setSpacePrompt(null);
    setElapsedMs(0);

    const sleepPlain = (ms: number) =>
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, ms);
      });

    const waitForStop = (label: string, onStop: () => void) => {
      setSpacePrompt(label);
      stopTriggerRef.current = () => {
        stopTriggerRef.current = null;
        setSpacePrompt(null);
        onStop();
      };
    };

    const runStage2Interactive = (rowPool: Entry[]) =>
      new Promise<Entry>((resolve) => {
        const n = rowPool.length;
        setS2Pool(rowPool);
        setS2Pos(0);
        setS2Locked(false);
        setPhase('stage2_one_row');
        soundEngine.playStageTransition();

        if (n === 1 || prefersReduced) {
          setS2Pos(0);
          waitForStop('Crown Winner', () => {
            setS2Locked(true);
            soundEngine.playLock(4);
            resolve(rowPool[0]);
          });
          return;
        }

        let pos = 0;
        let lastTick = -1;
        let lastTime = performance.now();
        let rafId = 0;
        let stopping = false;
        let stopStart = 0;
        let stopTarget = 0;
        let stopStartTime = 0;
        let stopDuration = 1400;
        const cruiseSpeed = 8.2; // icons/sec

        waitForStop('Crown Winner', () => {
          if (stopping) return;
          stopping = true;
          stopStart = pos;
          stopStartTime = performance.now();
          const extra = randomFinalExtraSteps();
          stopDuration = 1000 + extra * 110;
          stopTarget = Math.ceil(pos) + extra;
        });

        const frame = (now: number) => {
          if (cancelledRef.current) return;
          const dt = Math.min(0.05, (now - lastTime) / 1000);
          lastTime = now;

          if (!stopping) {
            pos += cruiseSpeed * dt;
            setS2Pos(pos);
            const cur = Math.round(pos);
            if (cur !== lastTick) {
              lastTick = cur;
              soundEngine.playDuelTick(mod(cur, 2) === 1);
            }
            rafId = requestAnimationFrame(frame);
          } else {
            const p = Math.min(1, (now - stopStartTime) / stopDuration);
            const eased = easeOutCubic(p);
            const curPos = stopStart + (stopTarget - stopStart) * eased;
            setS2Pos(curPos);
            const cur = Math.round(curPos);
            if (cur !== lastTick) {
              lastTick = cur;
              if (p < 1) soundEngine.playDuelTick(mod(cur, 2) === 1);
            }
            if (p < 1) {
              rafId = requestAnimationFrame(frame);
            } else {
              cancelAnimationFrame(rafId);
              setS2Pos(stopTarget);
              setS2Locked(true);
              soundEngine.playLock(4);
              resolve(rowPool[mod(stopTarget, n)]);
            }
          }
        };

        rafId = requestAnimationFrame(frame);
      });

    const runStage2Timed = (rowPool: Entry[], winEntry: Entry, budgetMs: number) =>
      new Promise<void>((resolve) => {
        const n = rowPool.length;
        const winIdx = Math.max(
          0,
          rowPool.findIndex((e) => e.id === winEntry.id)
        );
        setS2Pool(rowPool);
        setS2Pos(0);
        setS2Locked(false);
        setPhase('stage2_one_row');
        soundEngine.playStageTransition();

        if (n === 1 || prefersReduced) {
          setS2Pos(winIdx);
          setS2Locked(true);
          window.setTimeout(resolve, 350);
          return;
        }

        const minSteps = Math.max(26, n * 3);
        const targetSnap = Math.ceil(minSteps / n) * n + winIdx;
        const startTime = performance.now();
        let lastTick = -1;
        let rafId = 0;

        const frame = (now: number) => {
          if (cancelledRef.current) return;
          const p = Math.min(1, (now - startTime) / Math.max(900, budgetMs));
          const eased = easeOutQuart(p);
          const curPos = targetSnap * eased;
          setS2Pos(curPos);
          const cur = Math.round(curPos);
          if (cur !== lastTick) {
            lastTick = cur;
            if (p < 1) soundEngine.playDuelTick(mod(cur, 2) === 1);
          }
          if (p < 1) {
            rafId = requestAnimationFrame(frame);
          } else {
            cancelAnimationFrame(rafId);
            setS2Pos(targetSnap);
            setS2Locked(true);
            soundEngine.playLock(4);
            resolve();
          }
        };

        rafId = requestAnimationFrame(frame);
      });

    const runInteractiveSequence = async () => {
      if (eligible.length === 1) {
        const solo = eligible[0];
        setS2Pool([solo]);
        setChampionEntry(solo);
        setPhase('stage3_winner');
        await sleepPlain(900);
        if (!cancelledRef.current) onSpinComplete(solo);
        return;
      }

      const shuffled = shuffleArray(eligible);
      const hasStage1 = shuffled.length > 10;
      let finalRow: Entry[];

      if (!hasStage1) {
        finalRow = shuffled;
      } else {
        const { top, bot } = splitTwoRows(shuffled);
        setTopPool(top);
        setBotPool(bot);
        setS1Locked(false);
        setPhase('stage1_two_rows');
        soundEngine.playStageTransition();

        const { snapTop, snapBot } = await new Promise<{ snapTop: number; snapBot: number }>((resolve) => {
          if (prefersReduced) {
            setTopPos(0);
            setBotPos(0);
            waitForStop('Lock 2 Rows (10)', () => resolve({ snapTop: 0, snapBot: 0 }));
            return;
          }

          let pTop = 0;
          let pBot = 0;
          let lastTick = -1;
          let lastTime = performance.now();
          let rafId = 0;
          let stopping = false;
          let startTop = 0;
          let startBot = 0;
          let targetTop = 0;
          let targetBot = 0;
          let stopStartTime = 0;
          const stopDuration = 1250;
          const speedTop = 9.8; // icons/sec forward
          const speedBot = -8.6; // icons/sec counter-rotating

          waitForStop('Lock 2 Rows (10)', () => {
            if (stopping) return;
            stopping = true;
            startTop = pTop;
            startBot = pBot;
            stopStartTime = performance.now();
            const extraTop = 5 + Math.floor(Math.random() * 4);
            const extraBot = 5 + Math.floor(Math.random() * 4);
            targetTop = Math.ceil(pTop) + extraTop;
            targetBot = Math.floor(pBot) - extraBot;
          });

          const frame = (now: number) => {
            if (cancelledRef.current) return;
            const dt = Math.min(0.05, (now - lastTime) / 1000);
            lastTime = now;

            if (!stopping) {
              pTop += speedTop * dt;
              pBot += speedBot * dt;
              setTopPos(pTop);
              setBotPos(pBot);
              const cur = Math.floor(pTop);
              if (cur !== lastTick) {
                lastTick = cur;
                soundEngine.playTick(0.8);
              }
              rafId = requestAnimationFrame(frame);
            } else {
              const p = Math.min(1, (now - stopStartTime) / stopDuration);
              const eased = easeOutCubic(p);
              const cTop = startTop + (targetTop - startTop) * eased;
              const cBot = startBot + (targetBot - startBot) * eased;
              setTopPos(cTop);
              setBotPos(cBot);
              const cur = Math.floor(cTop);
              if (cur !== lastTick) {
                lastTick = cur;
                if (p < 1) soundEngine.playTick(Math.max(0.15, 1 - p));
              }
              if (p < 1) {
                rafId = requestAnimationFrame(frame);
              } else {
                cancelAnimationFrame(rafId);
                resolve({ snapTop: targetTop, snapBot: targetBot });
              }
            }
          };

          rafId = requestAnimationFrame(frame);
        });

        if (cancelledRef.current) return;
        setTopPos(snapTop);
        setBotPos(snapBot);
        setS1Locked(true);
        soundEngine.playLock(2);
        const topFive = OFFSETS_5.map((off) => top[mod(snapTop + off, top.length)]);
        const botFive = OFFSETS_5.map((off) => bot[mod(snapBot + off, bot.length)]);
        finalRow = shuffleArray([...topFive, ...botFive]);
        await sleepPlain(950);
        if (cancelledRef.current) return;
      }

      const chosen = await runStage2Interactive(finalRow);
      if (cancelledRef.current) return;
      await sleepPlain(850);
      if (cancelledRef.current) return;

      setChampionEntry(chosen);
      setPhase('stage3_winner');
      await sleepPlain(1250);
      if (!cancelledRef.current) onSpinComplete(chosen);
    };

    const runTimedSequence = async () => {
      if (!winner) return;
      const shuffled = shuffleArray(eligible);
      const hasStage1 = shuffled.length > 10;

      const stage1Budget = hasStage1 ? durationMs * 0.44 : 0;
      const stage1HoldMs = hasStage1 ? Math.min(900, durationMs * 0.1) : 0;
      const winnerFreezeMs = Math.min(1250, durationMs * 0.14);
      const stage2HoldMs = Math.min(700, durationMs * 0.08);
      const stage2Budget = Math.max(1200, durationMs - stage1Budget - stage1HoldMs - stage2HoldMs - winnerFreezeMs);

      let finalRow: Entry[];

      if (!hasStage1) {
        finalRow = shuffled;
      } else {
        const { top, bot } = splitTwoRows(shuffled);
        const winnerInTop = top.some((e) => e.id === winner.id);

        const winTopOffset = OFFSETS_5[Math.floor(Math.random() * OFFSETS_5.length)];
        const winBotOffset = OFFSETS_5[Math.floor(Math.random() * OFFSETS_5.length)];

        const winIdxTop = top.findIndex((e) => e.id === winner.id);
        const winIdxBot = bot.findIndex((e) => e.id === winner.id);

        const baseTopTarget = winnerInTop
          ? mod(winIdxTop - winTopOffset, top.length)
          : Math.floor(Math.random() * top.length);
        const baseBotTarget = !winnerInTop
          ? mod(winIdxBot - winBotOffset, bot.length)
          : Math.floor(Math.random() * bot.length);

        const minTopSteps = Math.max(22, top.length);
        const minBotSteps = Math.max(20, bot.length);
        const targetTop = Math.ceil(minTopSteps / top.length) * top.length + baseTopTarget;
        // Counter-rotate bottom row cleanly to exact target mod bot.length
        const targetBot = -(Math.ceil(minBotSteps / bot.length) * bot.length) + baseBotTarget;

        setTopPool(top);
        setBotPool(bot);
        setS1Locked(false);
        setPhase('stage1_two_rows');
        soundEngine.playStageTransition();

        if (!prefersReduced) {
          await new Promise<void>((resolve) => {
            const startTime = performance.now();
            let lastTick = -1;
            let rafId = 0;

            const frame = (now: number) => {
              if (cancelledRef.current) return;
              const p = Math.min(1, (now - startTime) / Math.max(900, stage1Budget));
              const eased = easeOutQuart(p);
              const cTop = targetTop * eased;
              const cBot = targetBot * eased;
              setTopPos(cTop);
              setBotPos(cBot);
              const cur = Math.floor(cTop);
              if (cur !== lastTick) {
                lastTick = cur;
                if (p < 1) soundEngine.playTick(Math.max(0.12, 1 - p));
              }
              if (p < 1) {
                rafId = requestAnimationFrame(frame);
              } else {
                cancelAnimationFrame(rafId);
                resolve();
              }
            };

            rafId = requestAnimationFrame(frame);
          });
        }

        if (cancelledRef.current) return;
        setTopPos(targetTop);
        setBotPos(targetBot);
        setS1Locked(true);
        soundEngine.playLock(2);
        const topFive = OFFSETS_5.map((off) => top[mod(targetTop + off, top.length)]);
        const botFive = OFFSETS_5.map((off) => bot[mod(targetBot + off, bot.length)]);
        finalRow = shuffleArray([...topFive, ...botFive]);
        await sleepPlain(stage1HoldMs);
        if (cancelledRef.current) return;
      }

      await runStage2Timed(finalRow, winner, stage2Budget);
      if (cancelledRef.current) return;
      await sleepPlain(stage2HoldMs);
      if (cancelledRef.current) return;

      setChampionEntry(winner);
      setPhase('stage3_winner');
      await sleepPlain(winnerFreezeMs);
      if (!cancelledRef.current) onSpinComplete(winner);
    };

    if (interactive) {
      void runInteractiveSequence();
    } else {
      void runTimedSequence();
    }

    return () => {
      cancelledRef.current = true;
      stopTriggerRef.current = null;
    };
  }, [spinning, spinNonce, winner, eligible, durationMs, interactive, onSpinComplete]);

  if (eligible.length === 0) {
    return (
      <div className="flex h-[320px] w-full flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white/90 px-6 text-center shadow-sm dark:border-white/10 dark:bg-[#0F1624]/80">
        <span className="text-5xl" aria-hidden="true">🎡</span>
        <h2 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">No entries remaining</h2>
        <p className="mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
          Reset draw history or add new entries to spin the 3D wheel again.
        </p>
      </div>
    );
  }

  /** Renders one curved horizontal 3D drum row displaying exactly 5 giant icons symmetrically */
  const render3DRow = (
    pool: Entry[],
    currentPos: number,
    options: {
      rowHeight: number;
      isIdle?: boolean;
      highlightAllFive?: boolean;
      highlightCenterOnly?: boolean;
      lockedCenter?: boolean;
    }
  ) => {
    const n = pool.length;
    if (n === 0) return null;

    const { rowHeight, isIdle = false, highlightAllFive = false, highlightCenterOnly = false, lockedCenter = false } = options;

    // Fit 5 curved faces cleanly across the 16:9 width
    const faceW = Math.max(96, Math.min(310, (boxSize.w - 36) / 4.55));
    const faceH = Math.max(110, Math.min(540, rowHeight));
    const radius = Math.max(320, (faceW + 14) / (2 * Math.sin((STEP_DEG * Math.PI) / 360)));

    const base = Math.round(currentPos);
    const frac = currentPos - base; // ∈ [-0.5, +0.5]
    const span = Math.min(3, Math.floor((Math.max(VISIBLE_PER_ROW, n) - 1) / 2));

    const items = [];
    for (let k = -span; k <= span; k++) {
      // Avoid duplicating entries when tiny pools have < 5 entries
      if (n < 5 && Math.abs(k) > Math.floor(n / 2)) continue;
      if (n % 2 === 0 && n < 7 && k === -Math.floor(n / 2)) continue;

      const idx = mod(base + k, n);
      const entry = pool[idx];
      const rel = k - frac; // -2, -1, 0, +1, +2 symmetrically when frac === 0
      const angle = rel * STEP_DEG;
      if (Math.abs(angle) > 76) continue;

      const isInFive = Math.abs(rel) <= 2.15;
      const isCenter = Math.abs(rel) <= 0.45;
      const isInverted = (highlightAllFive && isInFive) || (highlightCenterOnly && isCenter);
      const zIndex = Math.round(Math.cos((angle * Math.PI) / 180) * 100);
      const catStyle = CATEGORY_STYLE[entry.category];

      items.push(
        <div
          key={`${k}`}
          style={{
            width: `${faceW}px`,
            height: `${faceH}px`,
            transform: `translate(-50%, -50%) rotateY(${angle}deg) translateZ(${radius}px)`,
            zIndex,
            containerType: 'size',
            backgroundColor: isInverted ? undefined : catStyle.softBg,
            backfaceVisibility: 'hidden',
          }}
          className={`absolute left-1/2 top-1/2 flex items-center justify-center overflow-hidden rounded-2xl border-2 p-0 opacity-100 select-none ${
            isInverted
              ? lockedCenter
                ? 'border-black bg-black shadow-[0_0_54px_rgba(0,0,0,0.86)] dark:border-[#FFF24D] dark:bg-[#FFE600] dark:shadow-[0_0_60px_rgba(255,230,0,0.86)]'
                : 'border-black bg-black shadow-[0_0_32px_rgba(0,0,0,0.75)] dark:border-[#FFF24D] dark:bg-[#FFE600] dark:shadow-[0_0_36px_rgba(255,230,0,0.78)]'
              : 'border-slate-300/90 dark:border-white/15'
          }`}
        >
          <span
            className="absolute inset-0 flex items-center justify-center leading-none pointer-events-none opacity-100"
            style={{ fontSize: 'min(92cqw, 88cqh)' }}
          >
            {entry.icon}
          </span>
          <span
            className={`absolute top-1.5 left-1/2 -translate-x-1/2 z-10 rounded-lg px-2 py-0.5 font-mono font-black leading-none tabular-nums shadow-sm ${
              isIdle
                ? 'text-xs sm:text-sm'
                : highlightCenterOnly
                  ? 'text-xl sm:text-3xl'
                  : 'text-base sm:text-xl'
            } ${
              isInverted
                ? 'bg-white/95 text-black dark:bg-black/90 dark:text-[#FFE600]'
                : 'bg-white/88 text-slate-950 dark:bg-slate-950/82 dark:text-amber-300'
            }`}
          >
            #{String(entry.number).padStart(3, '0')}
          </span>
          <span
            className={`absolute inset-x-0 bottom-0 z-10 truncate px-1.5 py-0.5 text-center font-display font-extrabold leading-tight ${
              isIdle
                ? 'text-[9px] sm:text-[11px]'
                : highlightCenterOnly
                  ? 'text-base sm:text-2xl py-1'
                  : 'text-xs sm:text-base'
            } ${
              isInverted
                ? 'bg-white/95 text-black dark:bg-black/90 dark:text-white'
                : 'bg-white/88 text-slate-950 dark:bg-slate-950/82 dark:text-white'
            }`}
          >
            {entry.name}
          </span>
        </div>
      );
    }

    return (
      <div
        className="relative flex-1 h-full w-full min-h-0 overflow-hidden"
        style={{ perspective: isIdle ? '1200px' : '1500px' }}
      >
        <div
          className="relative h-full w-full"
          style={{
            transformStyle: 'preserve-3d',
            transform: `translateZ(-${radius}px)`,
          }}
        >
          {items}
        </div>
      </div>
    );
  };

  // IDLE 2-ROW (5 PER ROW) 3D WHEEL PREVIEW
  if (!spinning || phase === 'idle') {
    const previewRowH = Math.max(120, (boxSize.h - 46) / 2);
    return (
      <div
        ref={stageRef}
        className="relative grid h-[340px] sm:h-[400px] w-full grid-rows-2 gap-2 overflow-hidden rounded-2xl border border-slate-200 bg-white/90 p-2 shadow-[0_24px_60px_-28px_rgba(15,23,42,0.18)] dark:border-white/[0.08] dark:bg-[#0C121E]/90 dark:shadow-[0_32px_90px_-35px_rgba(0,0,0,0.85)]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 55% 75% at 50% 50%, rgba(245, 185, 66, 0.14), transparent 72%)',
          }}
        />
        <div className="relative h-full w-full min-h-0 overflow-hidden">
          {render3DRow(topPool, topPos, { rowHeight: previewRowH, isIdle: true })}
        </div>
        <div className="relative h-full w-full min-h-0 overflow-hidden">
          {render3DRow(botPool, botPos, { rowHeight: previewRowH, isIdle: true })}
        </div>
        <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 rounded-xl border border-slate-200 bg-white/92 px-4 py-1 text-xs font-bold text-slate-800 shadow-sm backdrop-blur-sm dark:border-white/10 dark:bg-slate-950/88 dark:text-amber-300">
          3D Wheel · 2 rows (5 each) → 1 row (5 shown) → 1 winner
        </div>
      </div>
    );
  }

  const progressPct = Math.min(100, (elapsedMs / Math.max(1, durationMs)) * 100);
  const stageLabel =
    phase === 'stage1_two_rows'
      ? s1Locked
        ? '1/2 · 10 Finalists Locked (5 + 5)!'
        : `1/2 · 2 Rows × 5 (${eligible.length} icons)`
      : phase === 'stage2_one_row'
        ? s2Locked
          ? 'Winner Locked!'
          : `2/2 · Final Row (5 shown · ${s2Pool.length} left)`
        : 'Winner';

  const s2ActiveIdx = s2Pool.length > 0 ? mod(Math.round(s2Pos), s2Pool.length) : 0;
  const twoRowH = Math.max(150, (boxSize.h - 28) / 2);
  const oneRowH = Math.max(220, boxSize.h - 116);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden min-h-0">
      {/* Minimal razor-thin h-10 top bar */}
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
            <span className="font-mono text-[11px] font-semibold text-slate-700 tabular-nums mr-1 dark:text-slate-300">
              {(elapsedMs / 1000).toFixed(1)}s/{Math.round(durationMs / 1000)}s
            </span>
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

      {/* Full-screen 16:9 3D Wheel arena */}
      <div
        ref={stageRef}
        className="relative flex flex-1 flex-col min-h-0 w-full overflow-hidden p-1.5 sm:p-2"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 50% 80% at 50% 50%, rgba(245, 185, 66, 0.14), transparent 72%)',
          }}
        />

        {/* STAGE 1: 2 GIANT 3D ROWS, 5 ICONS EACH ROW */}
        {phase === 'stage1_two_rows' && (
          <div className="relative grid h-full w-full flex-1 grid-rows-2 gap-2 min-h-0">
            <div className="relative h-full w-full min-h-0 overflow-hidden">
              {render3DRow(topPool, topPos, {
                rowHeight: twoRowH,
                highlightAllFive: s1Locked,
                highlightCenterOnly: !s1Locked,
              })}
            </div>
            <div className="relative h-full w-full min-h-0 overflow-hidden">
              {render3DRow(botPool, botPos, {
                rowHeight: twoRowH,
                highlightAllFive: s1Locked,
                highlightCenterOnly: !s1Locked,
              })}
            </div>
          </div>
        )}

        {/* STAGE 2: 1 COLOSSAL 3D ROW SHOWING 5 ICONS AT ONCE */}
        {phase === 'stage2_one_row' && (
          <div className="relative flex h-full flex-1 flex-col gap-2 w-full min-h-0">
            <div className="relative flex flex-1 flex-col items-stretch justify-center h-full w-full min-h-0 overflow-hidden">
              {/* Golden center winner pointers */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-0.5 -translate-x-1/2 z-30 h-0 w-0 border-x-[15px] border-t-[18px] border-x-transparent border-t-amber-500 dark:border-t-[#FFE600]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 bottom-0.5 -translate-x-1/2 z-30 h-0 w-0 border-x-[15px] border-b-[18px] border-x-transparent border-b-amber-500 dark:border-b-[#FFE600]"
              />
              {render3DRow(s2Pool, s2Pos, {
                rowHeight: oneRowH,
                highlightCenterOnly: true,
                lockedCenter: s2Locked,
              })}
            </div>

            {/* Compact strip displaying all finalists in the single-row wheel */}
            <div
              className="grid h-16 sm:h-[74px] shrink-0 gap-1 px-0.5"
              style={{
                gridTemplateColumns: `repeat(${Math.max(1, s2Pool.length)}, minmax(0, 1fr))`,
              }}
            >
              {s2Pool.map((entry, idx) => {
                const isActive = idx === s2ActiveIdx;
                const catStyle = CATEGORY_STYLE[entry.category];
                return (
                  <div
                    key={entry.id}
                    style={{
                      containerType: 'size',
                      backgroundColor: isActive ? undefined : catStyle.softBg,
                    }}
                    className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-xl border-2 p-0 opacity-100 transition-[transform,background-color,border-color,box-shadow] duration-100 ${
                      isActive
                        ? 'z-10 scale-[1.06] border-black bg-black shadow-[0_0_24px_rgba(0,0,0,0.78)] dark:border-[#FFF24D] dark:bg-[#FFE600] dark:shadow-[0_0_28px_rgba(255,230,0,0.8)]'
                        : 'border-slate-200 dark:border-white/10'
                    }`}
                  >
                    <span
                      className="absolute inset-0 flex items-center justify-center leading-none pointer-events-none opacity-100"
                      style={{ fontSize: 'min(92cqw, 92cqh)' }}
                    >
                      {entry.icon}
                    </span>
                    <span
                      className={`absolute left-0.5 top-0.5 z-10 rounded px-0.5 font-mono text-[9px] sm:text-[11px] font-black leading-none tabular-nums ${
                        isActive
                          ? 'bg-white/95 text-black dark:bg-black/90 dark:text-[#FFE600]'
                          : 'bg-white/86 text-slate-950 dark:bg-slate-950/80 dark:text-amber-300'
                      }`}
                    >
                      #{entry.number}
                    </span>
                    <span
                      className={`absolute inset-x-0 bottom-0 z-10 truncate px-0.5 text-center text-[7.5px] sm:text-[9px] font-extrabold leading-tight ${
                        isActive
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
          </div>
        )}

        {/* STAGE 3: GRAND CHAMPION FULL-SCREEN FREEZE */}
        {phase === 'stage3_winner' && championEntry && (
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
        )}
      </div>
    </div>
  );
}
