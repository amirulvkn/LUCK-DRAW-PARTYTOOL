import { useEffect } from 'react';
import { Ban, RotateCcw, Sparkles, X } from 'lucide-react';
import { CATEGORY_STYLE, type Entry } from '../types/draw';
import { ConfettiCanvas } from './ConfettiCanvas';

interface WinnerModalProps {
  winner: Entry | null;
  round: number;
  remainingCount: number;
  onClose: () => void;
  onDrawNext: () => void;
  onReturnToPool: () => void;
  onExcludeAndRedraw: () => void;
}

export function WinnerModal({
  winner,
  round,
  remainingCount,
  onClose,
  onDrawNext,
  onReturnToPool,
  onExcludeAndRedraw,
}: WinnerModalProps) {
  useEffect(() => {
    if (!winner) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [winner, onClose]);

  if (!winner) return null;

  const catStyle = CATEGORY_STYLE[winner.category];

  return (
    <>
      <ConfettiCanvas active={true} accentColor={catStyle.accent} />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="winner-heading"
        className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/55 dark:bg-[#060910]/82 p-4 backdrop-blur-md animate-fade-in"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(ellipse 46% 48% at 50% 45%, ${catStyle.softBg}, rgba(245, 185, 66, 0.1) 45%, transparent 72%)`,
          }}
        />

        <div className="relative z-10 w-full max-w-2xl rounded-3xl border-2 border-amber-400/60 dark:border-amber-300/35 bg-white dark:bg-[#0F1625]/96 px-6 py-9 sm:px-12 sm:py-11 text-center shadow-[0_32px_100px_-20px_rgba(15,23,42,0.35)] dark:shadow-[0_40px_120px_-25px_rgba(0,0,0,0.9)] animate-winner-rise">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close winner reveal"
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 transition-colors hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="text-xs sm:text-sm font-semibold text-amber-700 dark:text-amber-300/90 tabular-nums">
            Round {round} Winner
          </div>

          {/* Giant bold hero #number */}
          <div className="mt-2 font-mono text-4xl sm:text-5xl font-black tracking-tight text-slate-950 dark:text-amber-300 tabular-nums leading-none">
            #{String(winner.number).padStart(3, '0')}
          </div>

          {/* Monumental framed icon medallion */}
          <div className="relative mx-auto mt-6 flex h-36 w-36 sm:h-44 sm:w-44 items-center justify-center">
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-full border-2 border-amber-500/45 dark:border-amber-300/45 animate-spotlight-ring"
            />
            <div
              className="flex h-full w-full items-center justify-center rounded-full border-2 text-7xl sm:text-8xl shadow-[0_0_50px_rgba(245,185,66,0.25)] select-none"
              style={{
                backgroundColor: catStyle.softBg,
                borderColor: 'rgba(245, 185, 66, 0.7)',
              }}
            >
              {winner.icon}
            </div>
          </div>

          <h2
            id="winner-heading"
            className="mt-7 font-display text-4xl sm:text-6xl font-extrabold leading-[1.05] tracking-tight text-slate-950 dark:text-white [text-wrap:balance]"
          >
            {winner.name}
          </h2>

          <p className="mt-4 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            Saved to history — won&apos;t repeat · {remainingCount} eligible remaining
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            {remainingCount > 0 && (
              <button
                type="button"
                onClick={onDrawNext}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-4 w-4" />
                Draw Next
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 dark:border-white/15 bg-slate-100 dark:bg-white/[0.05] px-6 py-2.5 text-sm font-semibold text-slate-900 dark:text-white transition-colors hover:bg-slate-200 dark:hover:bg-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 whitespace-nowrap shrink-0"
            >
              Done
            </button>
          </div>

          <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 border-t border-slate-200 dark:border-white/[0.08] pt-5">
            <button
              type="button"
              onClick={onExcludeAndRedraw}
              className="inline-flex min-h-[54px] flex-1 sm:flex-initial items-center justify-center gap-2.5 rounded-2xl border-2 border-rose-400/70 bg-rose-50 px-6 py-3 font-display text-base font-extrabold text-rose-800 shadow-sm transition-[transform,background-color,border-color,box-shadow] duration-150 hover:border-rose-500 hover:bg-rose-100 hover:shadow-md active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 whitespace-nowrap dark:border-rose-400/45 dark:bg-rose-500/18 dark:text-rose-100 dark:hover:border-rose-300 dark:hover:bg-rose-500/28"
            >
              <Ban className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-300" />
              Exclude Person{remainingCount > 0 ? ' & Redraw' : ''}
            </button>
            <button
              type="button"
              onClick={onReturnToPool}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-amber-700 whitespace-nowrap dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/[0.08] dark:hover:text-amber-300"
            >
              <RotateCcw className="h-4 w-4 shrink-0" />
              Return to Pool
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
