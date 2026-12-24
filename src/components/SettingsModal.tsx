import { useMemo } from 'react';
import { Moon, Printer, RotateCcw, Sliders, Sun, X } from 'lucide-react';
import type { Entry, RangeConfig, ThemeMode } from '../types/draw';

interface SettingsModalProps {
  open: boolean;
  entries: Entry[];
  range: RangeConfig;
  theme: ThemeMode;
  onClose: () => void;
  onChangeRange: (next: RangeConfig) => void;
  onChangeTheme: (next: ThemeMode) => void;
  onApplyExclusionsToEntries: (min: number, max: number) => void;
  onOpenPrint: () => void;
}

export function SettingsModal({
  open,
  entries,
  range,
  theme,
  onClose,
  onChangeRange,
  onChangeTheme,
  onApplyExclusionsToEntries,
  onOpenPrint,
}: SettingsModalProps) {
  const maxEntryNumber = useMemo(
    () => entries.reduce((max, e) => Math.max(max, e.number), 130),
    [entries]
  );

  const stats = useMemo(() => {
    const minVal = Math.min(range.min, range.max);
    const maxVal = Math.max(range.min, range.max);
    let inside = 0;
    let outside = 0;
    for (const e of entries) {
      if (e.number >= minVal && e.number <= maxVal) inside += 1;
      else outside += 1;
    }
    return { minVal, maxVal, inside, outside };
  }, [entries, range.min, range.max]);

  if (!open) return null;

  const setPreset = (min: number, max: number, enabled = true) => {
    onChangeRange({ enabled, min, max });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Draw settings"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs animate-fade-in dark:bg-black/70"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#0F1625]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <Sliders className="h-4.5 w-4.5 text-amber-600 dark:text-amber-300" />
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Settings</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6 px-6 py-5">
          {/* Theme Mode Section */}
          <section className="flex items-center justify-between gap-4 border-b border-slate-200 pb-5 dark:border-white/[0.08]">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Theme</h3>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Choose bright daylight or dark stage look.
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-white/10 dark:bg-[#0A0F1A]">
              <button
                type="button"
                onClick={() => onChangeTheme('dark')}
                aria-pressed={theme === 'dark'}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                  theme === 'dark'
                    ? 'bg-amber-400 text-[#090D16] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                Dark
              </button>
              <button
                type="button"
                onClick={() => onChangeTheme('light')}
                aria-pressed={theme === 'light'}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                  theme === 'light'
                    ? 'bg-amber-400 text-[#090D16] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                Light
              </button>
            </div>
          </section>

          {/* Active Number Range Section */}
          <section className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Active Number Range</h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  Keep only entries inside your chosen range and automatically exclude the rest from every draw.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={range.enabled}
                onClick={() => onChangeRange({ ...range, enabled: !range.enabled })}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                  range.enabled ? 'bg-amber-500 dark:bg-amber-400' : 'bg-slate-300 dark:bg-white/15'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    range.enabled ? 'left-[22px]' : 'left-0.5'
                  }`}
                />
              </button>
            </div>

            {/* Min / Max numeric controls */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="range-min" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  From (#)
                </label>
                <input
                  id="range-min"
                  type="number"
                  min={0}
                  max={Math.max(maxEntryNumber, 999)}
                  value={range.min}
                  onChange={(e) =>
                    onChangeRange({
                      ...range,
                      enabled: true,
                      min: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 font-mono text-base font-semibold text-slate-900 tabular-nums focus:border-amber-500 focus:outline-none dark:border-white/12 dark:bg-[#0A0F1A] dark:text-white dark:focus:border-amber-400"
                />
              </div>
              <div>
                <label htmlFor="range-max" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  To (#)
                </label>
                <input
                  id="range-max"
                  type="number"
                  min={0}
                  max={Math.max(maxEntryNumber, 999)}
                  value={range.max}
                  onChange={(e) =>
                    onChangeRange({
                      ...range,
                      enabled: true,
                      max: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 font-mono text-base font-semibold text-slate-900 tabular-nums focus:border-amber-500 focus:outline-none dark:border-white/12 dark:bg-[#0A0F1A] dark:text-white dark:focus:border-amber-400"
                />
              </div>
            </div>

            {/* Quick range presets */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500 mr-1">Presets:</span>
              <button
                type="button"
                onClick={() => setPreset(0, 80, true)}
                className={`h-8 rounded-lg border px-3 font-mono text-xs font-medium transition-colors tabular-nums ${
                  range.enabled && stats.minVal === 0 && stats.maxVal === 80
                    ? 'border-amber-500/70 bg-amber-100 text-amber-900 dark:border-amber-300/60 dark:bg-amber-400/18 dark:text-amber-200'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300 dark:hover:bg-white/[0.08]'
                }`}
              >
                0–80
              </button>
              <button
                type="button"
                onClick={() => setPreset(0, 100, true)}
                className={`h-8 rounded-lg border px-3 font-mono text-xs font-medium transition-colors tabular-nums ${
                  range.enabled && stats.minVal === 0 && stats.maxVal === 100
                    ? 'border-amber-500/70 bg-amber-100 text-amber-900 dark:border-amber-300/60 dark:bg-amber-400/18 dark:text-amber-200'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300 dark:hover:bg-white/[0.08]'
                }`}
              >
                0–100
              </button>
              <button
                type="button"
                onClick={() => setPreset(0, 130, true)}
                className={`h-8 rounded-lg border px-3 font-mono text-xs font-medium transition-colors tabular-nums ${
                  range.enabled && stats.minVal === 0 && stats.maxVal === 130
                    ? 'border-amber-500/70 bg-amber-100 text-amber-900 dark:border-amber-300/60 dark:bg-amber-400/18 dark:text-amber-200'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300 dark:hover:bg-white/[0.08]'
                }`}
              >
                0–130
              </button>
              <button
                type="button"
                onClick={() => setPreset(0, maxEntryNumber, false)}
                className={`h-8 rounded-lg border px-3 text-xs font-medium transition-colors ${
                  !range.enabled
                    ? 'border-amber-500/70 bg-amber-100 text-amber-900 dark:border-amber-300/60 dark:bg-amber-400/18 dark:text-amber-200'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300 dark:hover:bg-white/[0.08]'
                }`}
              >
                All ({entries.length})
              </button>
            </div>

            {/* Live impact summary */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs tabular-nums dark:border-white/[0.08] dark:bg-[#0A0F1A]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-700 dark:text-slate-300">
                  {range.enabled ? (
                    <>
                      Range <strong className="font-mono text-amber-700 dark:text-amber-300">#{stats.minVal}–#{stats.maxVal}</strong> active
                    </>
                  ) : (
                    'Range limit off — all entries active'
                  )}
                </span>
                <span className="text-slate-600 dark:text-slate-400">
                  <strong className="text-emerald-700 dark:text-emerald-300">{stats.inside}</strong> in range ·{' '}
                  <strong className="text-rose-700 dark:text-rose-300">{stats.outside}</strong> outside
                </span>
              </div>

              {range.enabled && stats.outside > 0 && (
                <button
                  type="button"
                  onClick={() => onApplyExclusionsToEntries(stats.minVal, stats.maxVal)}
                  className="mt-2.5 inline-flex items-center gap-1.5 font-semibold text-amber-700 hover:text-amber-800 dark:text-amber-300 dark:hover:text-amber-200"
                >
                  Apply as per-entry Exclude flags in Roster
                </button>
              )}
            </div>
          </section>

          {/* Quick shortcut to A4 print */}
          <section className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5 dark:border-white/[0.08]">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Printable A4 Cards</h3>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Print 4 × 4 (16 cards per A4 page) with scissor cut guides.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPrint();
              }}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-300 bg-slate-100 px-4 text-xs font-semibold text-slate-900 hover:bg-slate-200 whitespace-nowrap dark:border-white/12 dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12]"
            >
              <Printer className="h-4 w-4 text-amber-600 dark:text-amber-300" />
              Open Print A4
            </button>
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 px-6 py-3.5 dark:border-white/[0.08]">
          <button
            type="button"
            onClick={() => setPreset(0, maxEntryNumber, false)}
            className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset range
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center rounded-xl bg-amber-400 px-5 text-xs font-semibold text-[#090D16] hover:bg-amber-300"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
