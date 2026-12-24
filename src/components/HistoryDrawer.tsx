import { useState } from 'react';
import { Check, Copy, Download, RotateCcw, Trash2, X } from 'lucide-react';
import { CATEGORY_STYLE, type DrawRecord } from '../types/draw';

interface HistoryDrawerProps {
  open: boolean;
  history: DrawRecord[];
  onClose: () => void;
  onRestoreRecord: (record: DrawRecord) => void;
  onResetHistory: () => void;
}

export function HistoryDrawer({
  open,
  history,
  onClose,
  onRestoreRecord,
  onResetHistory,
}: HistoryDrawerProps) {
  const [copied, setCopied] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  if (!open) return null;

  const sorted = [...history].sort((a, b) => b.round - a.round);

  const handleCopy = async () => {
    const text = [...history]
      .sort((a, b) => a.round - b.round)
      .map((r) => `Round ${r.round}: #${String(r.entryNumber).padStart(3, '0')} ${r.entryIcon} ${r.entryName}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleExportCsv = () => {
    const rows = [
      ['Round', 'Entry Number', 'Name', 'Icon', 'Category', 'Drawn At'],
      ...[...history]
        .sort((a, b) => a.round - b.round)
        .map((r) => [
          String(r.round),
          String(r.entryNumber),
          `"${r.entryName.replace(/"/g, '""')}"`,
          r.entryIcon,
          r.entryCategory,
          r.drawnAt,
        ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `draw-history-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40 backdrop-blur-xs animate-fade-in dark:bg-black/60">
      <div className="flex-1" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Draw history"
        className="flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl animate-drawer-in dark:border-white/10 dark:bg-[#0C121E]"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-white/[0.08]">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Draw History</h2>
            <p className="mt-0.5 text-xs text-slate-600 tabular-nums dark:text-slate-400">
              {history.length} {history.length === 1 ? 'winner' : 'winners'} drawn · No repeats
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close history"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {history.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3 dark:border-white/[0.08]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy List'}
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08]"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>

            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap dark:text-rose-300 dark:hover:bg-rose-500/12"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Reset Draw
              </button>
            ) : (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-rose-700 dark:text-rose-300">Clear all?</span>
                <button
                  type="button"
                  onClick={() => {
                    onResetHistory();
                    setConfirmClear(false);
                  }}
                  className="font-semibold text-rose-700 hover:text-rose-800 dark:text-rose-300 dark:hover:text-rose-200"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                >
                  No
                </button>
              </div>
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-4 py-3">
          {sorted.length === 0 ? (
            <div className="flex h-60 flex-col items-center justify-center px-6 text-center">
              <span className="text-4xl" aria-hidden="true">🏆</span>
              <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">No winners drawn yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Press Draw Winner or hit Space to pick your first winner.
              </p>
            </div>
          ) : (
            <ol className="divide-y divide-slate-200/70 dark:divide-white/[0.05]">
              {sorted.map((record) => {
                const catStyle = CATEGORY_STYLE[record.entryCategory];
                const time = new Date(record.drawnAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                });
                return (
                  <li
                    key={record.id}
                    className="flex items-center gap-3 py-3 px-1.5"
                  >
                    <span className="w-11 shrink-0 font-mono text-xs font-bold text-amber-700 tabular-nums dark:text-amber-300">
                      R{String(record.round).padStart(2, '0')}
                    </span>
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xl select-none"
                      style={{ backgroundColor: catStyle.softBg }}
                    >
                      {record.entryIcon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {record.entryName}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-600 tabular-nums dark:text-slate-400">
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-300">#{String(record.entryNumber).padStart(3, '0')}</span>
                        <span aria-hidden="true">·</span>
                        <span>{record.entryCategory}</span>
                        <span aria-hidden="true">·</span>
                        <span>{time}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRestoreRecord(record)}
                      title="Return winner to eligible pool"
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-600 hover:bg-amber-100 hover:text-amber-900 whitespace-nowrap dark:text-slate-300 dark:hover:bg-amber-400/12 dark:hover:text-amber-300"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Return
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </aside>
    </div>
  );
}
