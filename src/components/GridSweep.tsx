import { useEffect, useRef, useState } from 'react';
import { CATEGORY_STYLE, type Entry } from '../types/draw';
import { soundEngine } from '../utils/sound';
import { randomFinalExtraSteps, randomIntInclusive } from '../utils/random';

interface GridSweepProps {
  eligible: Entry[];
  spinning: boolean;
  winner: Entry | null;
  durationMs: number;
  spinNonce: number;
  interactive?: boolean;
  spaceNonce?: number;
  onSpinComplete: (selected?: Entry) => void;
}

export function GridSweep({
  eligible,
  spinning,
  winner,
  durationMs,
  spinNonce,
  interactive = false,
  spaceNonce = 0,
  onSpinComplete,
}: GridSweepProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [trailIds, setTrailIds] = useState<string[]>([]);
  const [lockedId, setLockedId] = useState<string | null>(null);
  const stopTriggerRef = useRef<(() => void) | null>(null);
  const prevSpaceNonceRef = useRef<number>(spaceNonce);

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

  useEffect(() => {
    if (!spinning || eligible.length === 0) {
      if (!spinning && winner) {
        setActiveId(winner.id);
        setLockedId(winner.id);
      } else if (!spinning) {
        setActiveId(null);
        setLockedId(null);
        setTrailIds([]);
      }
      return;
    }

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (interactive) {
      setLockedId(null);
      let cancelled = false;
      let timerId = 0;
      let stopping = false;
      let slowStep = 0;
      let slowDelays: number[] = [];
      let lastEntry: Entry = eligible[randomIntInclusive(0, eligible.length - 1)];

      stopTriggerRef.current = () => {
        if (stopping) return;
        stopping = true;
        slowStep = 0;
        const count = randomFinalExtraSteps();
        slowDelays = Array.from({ length: count }, (_, i) =>
          Math.round(75 + Math.pow(i / Math.max(1, count - 1), 2.1) * 310)
        );
      };

      if (prefersReduced) {
        setActiveId(lastEntry.id);
        stopTriggerRef.current = () => {
          stopTriggerRef.current = null;
          setLockedId(lastEntry.id);
          window.setTimeout(() => onSpinComplete(lastEntry), 260);
        };
        return () => {
          stopTriggerRef.current = null;
        };
      }

      const hop = () => {
        if (cancelled) return;
        const startPick = randomIntInclusive(0, eligible.length - 1);
        let nextEntry = eligible[startPick];
        if (eligible.length > 1 && nextEntry.id === lastEntry.id) {
          nextEntry = eligible[(startPick + 1) % eligible.length];
        }
        lastEntry = nextEntry;
        setTrailIds((prev) => [nextEntry.id, ...prev.slice(0, 4)]);
        setActiveId(nextEntry.id);

        if (!stopping) {
          soundEngine.playHop(0.2);
          timerId = window.setTimeout(hop, 72);
        } else if (slowStep < slowDelays.length) {
          const prog = (slowStep + 1) / slowDelays.length;
          soundEngine.playHop(prog);
          const delay = slowDelays[slowStep++];
          timerId = window.setTimeout(hop, delay);
        } else {
          setLockedId(lastEntry.id);
          setTrailIds([]);
          stopTriggerRef.current = null;
          timerId = window.setTimeout(() => {
            if (!cancelled) onSpinComplete(lastEntry);
          }, 360);
        }
      };

      hop();

      return () => {
        cancelled = true;
        stopTriggerRef.current = null;
        window.clearTimeout(timerId);
      };
    }

    if (!winner) return;

    if (prefersReduced) {
      setActiveId(winner.id);
      setLockedId(winner.id);
      const t = window.setTimeout(() => onSpinComplete(winner), 280);
      return () => window.clearTimeout(t);
    }

    setLockedId(null);
    let cancelled = false;
    let timerId = 0;

    // Build progressive deceleration schedule totaling roughly durationMs
    const startTime = performance.now();
    let lastPickedId: string | null = null;

    const hop = () => {
      if (cancelled) return;
      const elapsed = performance.now() - startTime;
      const progress = Math.min(1, elapsed / durationMs);

      if (progress >= 1) {
        setActiveId(winner.id);
        setLockedId(winner.id);
        setTrailIds([]);
        timerId = window.setTimeout(() => {
          if (!cancelled) onSpinComplete(winner);
        }, 360);
        return;
      }

      // Pick random entry different from previous for crisp jumping energy
      const startPick = Math.floor(Math.random() * eligible.length);
      let nextEntry = eligible[startPick];
      if (eligible.length > 1 && nextEntry.id === lastPickedId) {
        nextEntry = eligible[(startPick + 1) % eligible.length];
      }
      lastPickedId = nextEntry.id;

      setTrailIds((prev) => [nextEntry.id, ...prev.slice(0, 4)]);
      setActiveId(nextEntry.id);
      soundEngine.playHop(progress);

      // Speed starts snappy (52ms) and slows dramatically near end (342ms)
      const nextDelay = 52 + Math.pow(progress, 2.6) * 290;
      timerId = window.setTimeout(hop, nextDelay);
    };

    hop();

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spinning, spinNonce, winner, durationMs, eligible, interactive, onSpinComplete]);

  if (eligible.length === 0) {
    return (
      <div className="flex h-[320px] w-full flex-col items-center justify-center rounded-2xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0F1624]/80 px-6 text-center">
        <span className="text-5xl" aria-hidden="true">🗂️</span>
        <h2 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">No entries remaining</h2>
        <p className="mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
          Reset draw history or add new names to light up the grid again.
        </p>
      </div>
    );
  }

  const count = eligible.length;
  const fsCols = count <= 8 ? Math.min(4, count) : Math.ceil(Math.sqrt(count * (16 / 9)));
  const fsRows = Math.max(1, Math.ceil(count / fsCols));

  if (spinning) {
    return (
      <div
        className="grid h-full w-full gap-0.5 p-1 min-h-0 overflow-hidden"
        style={{
          gridTemplateColumns: `repeat(${fsCols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${fsRows}, minmax(0, 1fr))`,
        }}
      >
        {eligible.map((entry) => {
          const isLocked = lockedId === entry.id;
          const isActive = activeId === entry.id;
          const trailPos = trailIds.indexOf(entry.id);
          const inTrail = trailPos > 0;
          const catStyle = CATEGORY_STYLE[entry.category];

          return (
            <div
              key={entry.id}
              title={`#${String(entry.number).padStart(3, '0')} ${entry.name}`}
              style={{ containerType: 'size' }}
              className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-lg border p-0 min-h-0 opacity-100 transition-[transform,background-color,border-color,box-shadow] duration-100 ${
                isLocked
                  ? 'z-20 scale-[1.16] border-black bg-black shadow-[0_0_32px_rgba(0,0,0,0.82)] dark:border-[#FFF24D] dark:bg-[#FFE600] dark:shadow-[0_0_34px_rgba(255,230,0,0.82)]'
                  : isActive
                    ? 'z-10 scale-[1.12] border-black bg-black shadow-[0_0_26px_rgba(0,0,0,0.75)] dark:border-[#FFF24D] dark:bg-[#FFE600] dark:shadow-[0_0_28px_rgba(255,230,0,0.78)]'
                    : inTrail
                      ? 'border-slate-400 bg-slate-200 dark:border-[#FFE600]/60 dark:bg-[#1B253A]'
                      : 'border-slate-200 dark:border-white/[0.06] bg-white dark:bg-[#0D1422]'
              }`}
            >
              <span
                className="absolute inset-0 flex items-center justify-center leading-none select-none pointer-events-none opacity-100"
                style={{ fontSize: 'min(92cqw, 92cqh)' }}
              >
                {entry.icon}
              </span>
              <span
                className={`absolute left-0.5 top-0.5 z-10 rounded px-0.5 font-mono font-black leading-none tabular-nums ${
                  count > 80 ? 'text-[8px] sm:text-[9px]' : 'text-[10px] sm:text-xs'
                } ${
                  isLocked || isActive
                    ? 'bg-white/95 text-black dark:bg-black/90 dark:text-[#FFE600]'
                    : 'bg-white/85 text-slate-900 dark:bg-slate-950/78 dark:text-slate-200'
                }`}
              >
                #{entry.number}
              </span>
              <span
                className={`absolute inset-x-0 bottom-0 z-10 truncate px-0.5 py-[1px] text-center leading-none font-extrabold ${
                  count > 80 ? 'text-[7px]' : 'text-[9px]'
                } ${
                  isLocked || isActive
                    ? 'bg-white/95 text-black dark:bg-black/90 dark:text-white'
                    : 'bg-white/85 text-slate-900 dark:bg-slate-950/75 dark:text-slate-100'
                }`}
              >
                {entry.name}
              </span>
              <span className="sr-only">{catStyle.accent}</span>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="relative max-h-[58vh] min-h-[320px] w-full overflow-y-auto rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white/85 dark:bg-[#0C121E]/90 p-2 sm:p-3 shadow-[0_24px_60px_-28px_rgba(15,23,42,0.18)] dark:shadow-[0_32px_90px_-35px_rgba(0,0,0,0.85)]">
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-10">
        {eligible.map((entry) => {
          const isLocked = lockedId === entry.id;
          const isActive = activeId === entry.id;
          const trailPos = trailIds.indexOf(entry.id);
          const inTrail = trailPos > 0;
          const catStyle = CATEGORY_STYLE[entry.category];

          return (
            <div
              key={entry.id}
              style={{
                containerType: 'size',
                backgroundColor: isLocked || isActive || inTrail ? undefined : catStyle.softBg,
              }}
              className={`relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border p-0 text-center opacity-100 transition-[transform,background-color,border-color,box-shadow] duration-150 ${
                isLocked
                  ? 'z-20 scale-[1.1] border-black bg-black shadow-[0_0_30px_rgba(0,0,0,0.8)] dark:border-[#FFF24D] dark:bg-[#FFE600] dark:shadow-[0_0_32px_rgba(255,230,0,0.8)]'
                  : isActive
                    ? 'z-10 scale-[1.06] border-black bg-black shadow-[0_0_24px_rgba(0,0,0,0.72)] dark:border-[#FFF24D] dark:bg-[#FFE600] dark:shadow-[0_0_26px_rgba(255,230,0,0.75)]'
                    : inTrail
                      ? 'border-slate-400 bg-slate-200 dark:border-[#FFE600]/60 dark:bg-[#1B253A]'
                      : 'border-slate-200 dark:border-white/[0.08]'
              }`}
            >
              <span
                className="absolute inset-0 flex items-center justify-center leading-none select-none pointer-events-none opacity-100"
                style={{ fontSize: 'min(92cqw, 92cqh)' }}
              >
                {entry.icon}
              </span>
              <span
                className={`absolute left-0.5 top-0.5 z-10 rounded px-1 py-0.5 font-mono text-[10px] sm:text-xs font-black leading-none tabular-nums ${
                  isLocked || isActive
                    ? 'bg-white/95 text-black dark:bg-black/90 dark:text-[#FFE600]'
                    : 'bg-white/85 text-slate-950 dark:bg-slate-950/78 dark:text-amber-200'
                }`}
              >
                #{entry.number}
              </span>
              <span
                className={`absolute inset-x-0 bottom-0 z-10 truncate px-1 py-0.5 text-[9px] font-extrabold leading-none ${
                  isLocked || isActive
                    ? 'bg-white/95 text-black dark:bg-black/90 dark:text-white'
                    : 'bg-white/85 text-slate-900 dark:bg-slate-950/78 dark:text-slate-100'
                }`}
                title={entry.name}
              >
                {entry.name}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
