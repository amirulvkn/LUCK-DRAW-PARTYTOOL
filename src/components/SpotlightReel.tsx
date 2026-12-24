import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORY_STYLE, type Entry } from '../types/draw';
import { soundEngine } from '../utils/sound';
import { randomFinalExtraSteps } from '../utils/random';

interface SpotlightReelProps {
  eligible: Entry[];
  spinning: boolean;
  winner: Entry | null;
  durationMs: number;
  spinNonce: number;
  interactive?: boolean;
  spaceNonce?: number;
  onSpinComplete: (selected?: Entry) => void;
}

const CARD_WIDTH = 228;
const CARD_GAP = 16;
const STEP_PX = CARD_WIDTH + CARD_GAP;
const TOTAL_STRIP_ITEMS = 68;
const WINNER_INDEX = 56;

function shuffleSample(pool: Entry[], count: number): Entry[] {
  const result: Entry[] = [];
  if (pool.length === 0) return result;
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    result.push(pool[idx]);
  }
  return result;
}

function easeOutQuint(t: number): number {
  return 1 - Math.pow(1 - t, 5);
}

export function SpotlightReel({
  eligible,
  spinning,
  winner,
  durationMs,
  spinNonce,
  interactive = false,
  spaceNonce = 0,
  onSpinComplete,
}: SpotlightReelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [strip, setStrip] = useState<Entry[]>(() => shuffleSample(eligible, 19));
  const [focusedIndex, setFocusedIndex] = useState<number>(9);
  const [locked, setLocked] = useState(false);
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

  // Keep idle strip synced gently with eligible pool updates
  const idleSignature = useMemo(() => eligible.map((e) => e.id).join(','), [eligible]);
  useEffect(() => {
    if (spinning) return;
    if (eligible.length === 0) {
      setStrip([]);
      return;
    }
    const base = shuffleSample(eligible, Math.min(21, Math.max(15, eligible.length)));
    if (winner && eligible.some((e) => e.id === winner.id)) {
      const mid = Math.floor(base.length / 2);
      base[mid] = winner;
      setFocusedIndex(mid);
    } else {
      setFocusedIndex(Math.floor(base.length / 2));
    }
    setStrip(base);
    setLocked(false);

    const centerTrack = () => {
      const track = trackRef.current;
      const container = containerRef.current;
      if (!track || !container) return;
      const mid = Math.floor(base.length / 2);
      const centerOffset = container.clientWidth / 2 - CARD_WIDTH / 2;
      track.style.transform = `translate3d(${centerOffset - mid * STEP_PX}px, 0, 0)`;
    };

    requestAnimationFrame(centerTrack);
    window.addEventListener('resize', centerTrack);
    return () => window.removeEventListener('resize', centerTrack);
  }, [idleSignature, spinning, eligible, winner]);

  useEffect(() => {
    if (!spinning || eligible.length === 0) return;
    if (!interactive && !winner) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (interactive) {
      // Seamless looping deck for infinite continuous spinning until Space is pressed
      const basePool = [...eligible].sort(() => Math.random() - 0.5);
      const loopItems: Entry[] = [...basePool];
      while (loopItems.length < 36) {
        loopItems.push(...[...eligible].sort(() => Math.random() - 0.5));
      }
      const pad = 6;
      const paddedStrip = [
        ...loopItems.slice(-pad),
        ...loopItems,
        ...loopItems.slice(0, pad),
      ];
      setStrip(paddedStrip);
      setLocked(false);

      if (prefersReduced) {
        const idx = pad;
        setFocusedIndex(idx);
        stopTriggerRef.current = () => {
          stopTriggerRef.current = null;
          setLocked(true);
          window.setTimeout(() => onSpinComplete(paddedStrip[idx]), 260);
        };
        return () => {
          stopTriggerRef.current = null;
        };
      }

      const cycleLen = loopItems.length;
      const cyclePx = cycleLen * STEP_PX;
      const startOffsetPx = pad * STEP_PX;
      let pos = 0; // relative to loopItems[0]
      let lastTime = performance.now();
      let lastTickIdx = -1;
      let rafId = 0;
      let cancelled = false;
      let stopping = false;
      let stopStartPos = 0;
      let stopTargetPos = 0;
      let stopStartTime = 0;
      let stopDurationMs = 1400;
      const cruiseSpeedPxPerSec = 1080;

      stopTriggerRef.current = () => {
        if (stopping) return;
        stopping = true;
        stopStartPos = pos;
        stopStartTime = performance.now();
        const extraCards = randomFinalExtraSteps();
        stopDurationMs = 950 + extraCards * 110;
        const targetAbsIdx = Math.ceil(pos / STEP_PX) + extraCards;
        stopTargetPos = targetAbsIdx * STEP_PX;
      };

      const renderAtPos = (absPos: number, isFinal: boolean) => {
        const wrappedPos = ((absPos % cyclePx) + cyclePx) % cyclePx;
        const track = trackRef.current;
        const container = containerRef.current;
        if (track && container) {
          const centerOffset = container.clientWidth / 2 - CARD_WIDTH / 2;
          track.style.transform = `translate3d(${centerOffset - (startOffsetPx + wrappedPos)}px, 0, 0)`;
        }
        const wrappedIdx = ((Math.round(absPos / STEP_PX) % cycleLen) + cycleLen) % cycleLen;
        const visualIdx = pad + wrappedIdx;
        if (visualIdx !== lastTickIdx || isFinal) {
          lastTickIdx = visualIdx;
          setFocusedIndex(visualIdx);
          if (!isFinal) {
            soundEngine.playTick(stopping ? Math.max(0, 1 - (performance.now() - stopStartTime) / stopDurationMs) : 0.85);
          }
        }
        return wrappedIdx;
      };

      const animate = (now: number) => {
        if (cancelled) return;
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        if (!stopping) {
          pos += cruiseSpeedPxPerSec * dt;
          renderAtPos(pos, false);
          rafId = requestAnimationFrame(animate);
        } else {
          const p = Math.min(1, (now - stopStartTime) / stopDurationMs);
          // Smooth cubic ease-out starting close to cruise velocity
          const eased = 1 - Math.pow(1 - p, 3);
          const cur = stopStartPos + (stopTargetPos - stopStartPos) * eased;
          const wrappedIdx = renderAtPos(cur, p >= 1);

          if (p < 1) {
            rafId = requestAnimationFrame(animate);
          } else {
            const landedEntry = loopItems[wrappedIdx];
            setLocked(true);
            stopTriggerRef.current = null;
            window.setTimeout(() => {
              if (!cancelled) onSpinComplete(landedEntry);
            }, 320);
          }
        }
      };

      rafId = requestAnimationFrame(animate);
      return () => {
        cancelled = true;
        stopTriggerRef.current = null;
        cancelAnimationFrame(rafId);
      };
    }

    if (!winner) return;

    const nextStrip = shuffleSample(eligible, TOTAL_STRIP_ITEMS);
    // Ensure winner doesn't accidentally appear immediately adjacent twice for cleaner visual drama
    nextStrip[WINNER_INDEX] = winner;
    if (eligible.length > 1) {
      if (nextStrip[WINNER_INDEX - 1]?.id === winner.id) {
        nextStrip[WINNER_INDEX - 1] = eligible.find((e) => e.id !== winner.id) ?? winner;
      }
      if (nextStrip[WINNER_INDEX + 1]?.id === winner.id) {
        nextStrip[WINNER_INDEX + 1] = eligible.find((e) => e.id !== winner.id) ?? winner;
      }
    }

    setStrip(nextStrip);
    setLocked(false);

    if (prefersReduced) {
      setFocusedIndex(WINNER_INDEX);
      requestAnimationFrame(() => {
        const track = trackRef.current;
        const container = containerRef.current;
        if (track && container) {
          const centerOffset = container.clientWidth / 2 - CARD_WIDTH / 2;
          track.style.transform = `translate3d(${centerOffset - WINNER_INDEX * STEP_PX}px, 0, 0)`;
        }
      });
      setLocked(true);
      const timer = window.setTimeout(() => onSpinComplete(winner), 300);
      return () => window.clearTimeout(timer);
    }

    let rafId = 0;
    const startIndex = 4;
    const startX = startIndex * STEP_PX;
    const targetX = WINNER_INDEX * STEP_PX;
    const startTime = performance.now();
    let lastTickIndex = startIndex;

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = easeOutQuint(progress);
      const currentPos = startX + (targetX - startX) * eased;

      const track = trackRef.current;
      const container = containerRef.current;
      if (track && container) {
        const centerOffset = container.clientWidth / 2 - CARD_WIDTH / 2;
        track.style.transform = `translate3d(${centerOffset - currentPos}px, 0, 0)`;
      }

      const currentIdx = Math.round(currentPos / STEP_PX);
      if (currentIdx !== lastTickIndex) {
        lastTickIndex = currentIdx;
        setFocusedIndex(currentIdx);
        const speedRemaining = Math.max(0, 1 - progress);
        soundEngine.playTick(speedRemaining);
      }

      if (progress < 1) {
        rafId = requestAnimationFrame(animate);
      } else {
        setFocusedIndex(WINNER_INDEX);
        setLocked(true);
        window.setTimeout(() => onSpinComplete(winner), 260);
      }
    };

    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, [spinning, spinNonce, winner, eligible, durationMs, interactive, onSpinComplete]);

  if (eligible.length === 0) {
    return (
      <div className="flex h-[320px] sm:h-[360px] w-full flex-col items-center justify-center rounded-2xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0F1624]/80 px-6 text-center">
        <span className="text-5xl" aria-hidden="true">🎯</span>
        <h2 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">All eligible entries drawn</h2>
        <p className="mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
          Open History to reset the draw pool or add more names in the Roster to keep going.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`relative flex w-full items-center overflow-hidden ${
        spinning
          ? 'h-full flex-1 bg-transparent'
          : 'h-[330px] sm:h-[380px] rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white/85 dark:bg-[#0C121E]/90 shadow-[0_24px_60px_-28px_rgba(15,23,42,0.2)] dark:shadow-[0_32px_90px_-35px_rgba(0,0,0,0.85)]'
      }`}
    >
      {/* Subtle overhead beam lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 40% 92% at 50% 50%, rgba(245, 185, 66, 0.14), transparent 72%)',
        }}
      />

      {/* Side edge vignettes (light/dark paired) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 z-20 w-24 sm:w-52 bg-gradient-to-r from-slate-50 via-slate-50/75 to-transparent dark:from-[#090D16] dark:via-[#090D16]/75 dark:to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 z-20 w-24 sm:w-52 bg-gradient-to-l from-slate-50 via-slate-50/75 to-transparent dark:from-[#090D16] dark:via-[#090D16]/75 dark:to-transparent"
      />

      {/* Center golden selection frame & vertical needles */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 z-30 -translate-x-1/2 -translate-y-1/2"
      >
        <div
          className={`w-[244px] rounded-2xl border-2 transition-transform duration-300 ${
            spinning ? 'h-[66vh] min-h-[340px] max-h-[560px]' : 'h-[282px] sm:h-[312px]'
          } ${
            locked
              ? 'scale-[1.04] border-amber-500 dark:border-amber-300 shadow-[0_0_65px_rgba(245,185,66,0.48)]'
              : spinning
                ? 'border-amber-500/90 dark:border-amber-400/90 shadow-[0_0_36px_rgba(245,185,66,0.26)]'
                : 'border-amber-500/65 dark:border-amber-400/55'
          }`}
        />
        <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 h-0 w-0 border-x-[10px] border-t-[12px] border-x-transparent border-t-amber-500 dark:border-t-amber-400" />
        <div className="absolute -bottom-3.5 left-1/2 -translate-x-1/2 h-0 w-0 border-x-[10px] border-b-[12px] border-x-transparent border-b-amber-500 dark:border-b-amber-400" />
      </div>

      {/* Moving horizontal track */}
      <div
        ref={trackRef}
        className="flex items-center will-change-transform"
        style={{ gap: `${CARD_GAP}px` }}
      >
        {strip.map((entry, idx) => {
          const isCenter = idx === focusedIndex;
          const catStyle = CATEGORY_STYLE[entry.category];
          return (
            <div
              key={`${entry.id}-${idx}`}
              style={{
                width: `${CARD_WIDTH}px`,
                containerType: 'size',
                backgroundColor: isCenter ? undefined : catStyle.softBg,
              }}
              className={`relative shrink-0 flex items-center justify-center overflow-hidden rounded-2xl border p-0 text-center opacity-100 transition-[transform,background-color,border-color,box-shadow] duration-150 ${
                spinning ? 'h-[62vh] min-h-[310px] max-h-[520px]' : 'h-[270px] sm:h-[296px]'
              } ${
                isCenter
                  ? locked
                    ? 'border-black bg-black shadow-[0_0_46px_rgba(0,0,0,0.82)] dark:border-[#FFF24D] dark:bg-[#FFE600] dark:shadow-[0_0_52px_rgba(255,230,0,0.82)] scale-[1.03]'
                    : 'border-black bg-black shadow-[0_0_32px_rgba(0,0,0,0.7)] dark:border-[#FFF24D] dark:bg-[#FFE600] dark:shadow-[0_0_34px_rgba(255,230,0,0.72)]'
                  : 'border-slate-200 dark:border-white/[0.08] scale-[0.93]'
              }`}
            >
              <span
                className="absolute inset-0 flex items-center justify-center leading-none select-none pointer-events-none opacity-100"
                style={{ fontSize: 'min(92cqw, 86cqh)' }}
              >
                {entry.icon}
              </span>

              {/* BIG BOLD NUMBER */}
              <div
                className={`absolute top-2 left-1/2 -translate-x-1/2 z-10 rounded-lg px-2.5 py-0.5 font-mono font-black tracking-tight tabular-nums leading-none shadow-sm ${
                  spinning ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl'
                } ${
                  isCenter
                    ? 'bg-white/95 text-black dark:bg-black/90 dark:text-[#FFE600]'
                    : 'bg-white/88 text-slate-900 dark:bg-slate-950/82 dark:text-slate-200'
                }`}
              >
                #{String(entry.number).padStart(3, '0')}
              </div>

              <div
                className={`absolute inset-x-0 bottom-0 z-10 w-full truncate px-2 py-1.5 font-display font-extrabold leading-tight tracking-tight ${
                  spinning ? 'text-xl sm:text-2xl' : 'text-lg'
                } ${
                  isCenter
                    ? 'bg-white/95 text-black dark:bg-black/90 dark:text-white'
                    : 'bg-white/88 text-slate-900 dark:bg-slate-950/82 dark:text-slate-100'
                }`}
                title={entry.name}
              >
                {entry.name}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
