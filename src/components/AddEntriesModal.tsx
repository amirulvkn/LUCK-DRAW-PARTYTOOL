import { useMemo, useState } from 'react';
import { Plus, Upload, X } from 'lucide-react';
import { type EntryCategory } from '../types/draw';
import { ICON_PICKER_OPTIONS, parseBulkEntries } from '../data/defaultEntries';

interface AddEntriesModalProps {
  open: boolean;
  nextNumber: number;
  existingNames: Set<string>;
  onClose: () => void;
  onAddEntries: (items: Array<{ name: string; icon: string; category: EntryCategory }>) => void;
}

const CATEGORIES: EntryCategory[] = [
  'Custom',
  'Animals',
  'Dinosaurs',
  'Movies',
  'Heroes',
  'Cartoons',
  'Deep Sea',
  'Luxury',
  'Cars',
];

export function AddEntriesModal({
  open,
  nextNumber,
  existingNames,
  onClose,
  onAddEntries,
}: AddEntriesModalProps) {
  const [mode, setMode] = useState<'single' | 'bulk'>('bulk');
  const [singleName, setSingleName] = useState('');
  const [singleIcon, setSingleIcon] = useState('⭐');
  const [singleCategory, setSingleCategory] = useState<EntryCategory>('Custom');
  const [bulkText, setBulkText] = useState('');
  const [skipDuplicates, setSkipDuplicates] = useState(true);

  const parsedPreview = useMemo(() => {
    const items = parseBulkEntries(bulkText);
    if (!skipDuplicates) return items;
    return items.filter((item) => !existingNames.has(item.name.toUpperCase()));
  }, [bulkText, existingNames, skipDuplicates]);

  if (!open) return null;

  const handleAddSingle = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = singleName.trim().toUpperCase();
    if (!cleaned) return;
    onAddEntries([
      {
        name: cleaned,
        icon: singleIcon.trim() || '🎯',
        category: singleCategory,
      },
    ]);
    setSingleName('');
  };

  const handleAddBulk = () => {
    if (parsedPreview.length === 0) return;
    onAddEntries(parsedPreview);
    setBulkText('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add names to draw pool"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs animate-fade-in dark:bg-black/70"
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#0F1625]">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-white/[0.08]">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Add Names</h2>
            <p className="mt-0.5 text-xs text-slate-600 tabular-nums dark:text-slate-400">
              Starting at #{String(nextNumber).padStart(3, '0')} · Icons are auto-matched for bulk imports
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode segmented toggle */}
        <div className="px-6 pt-5">
          <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-[#162033]">
            <button
              type="button"
              onClick={() => setMode('bulk')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'bulk' ? 'bg-amber-400 text-[#090D16]' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              Bulk Paste
            </button>
            <button
              type="button"
              onClick={() => setMode('single')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'single' ? 'bg-amber-400 text-[#090D16]' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              Single Entry
            </button>
          </div>
        </div>

        {mode === 'bulk' ? (
          <div className="space-y-4 px-6 py-5">
            <div>
              <label htmlFor="bulk-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Paste names (one per line, numbered list, comma-separated, or spreadsheet/table)
              </label>
              <textarea
                id="bulk-input"
                rows={7}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={`131. MERCEDES BENZ\n132. BUGATTI\n133. ROLLS ROYCE\n134. MCLAREN\n135. ASTON MARTIN`}
                className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 p-3.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none dark:border-white/10 dark:bg-[#0A0F1A] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400/60"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <label className="inline-flex cursor-pointer items-center gap-2 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 bg-white accent-amber-500 dark:border-white/20 dark:bg-[#0A0F1A] dark:accent-amber-400"
                />
                Skip names already in roster
              </label>
              <span className="tabular-nums font-semibold text-amber-700 dark:text-amber-300">
                {parsedPreview.length} new {parsedPreview.length === 1 ? 'entry' : 'entries'} ready
              </span>
            </div>

            {parsedPreview.length > 0 && (
              <div className="max-h-28 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-white/[0.06] dark:bg-[#0A0F1A]">
                <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-800 dark:text-slate-200">
                  {parsedPreview.slice(0, 40).map((item, idx) => (
                    <span key={`${item.name}-${idx}`} className="inline-flex items-center gap-1.5">
                      <span>{item.icon}</span>
                      <span>{item.name}</span>
                    </span>
                  ))}
                  {parsedPreview.length > 40 && (
                    <span className="text-slate-500 dark:text-slate-400">+{parsedPreview.length - 40} more</span>
                  )}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] rounded-xl px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.05] dark:hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddBulk}
                disabled={parsedPreview.length === 0}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-amber-400 px-5 py-2 text-sm font-semibold text-[#090D16] transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
              >
                Add {parsedPreview.length > 0 ? parsedPreview.length : ''} to Pool
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleAddSingle} className="space-y-4 px-6 py-5">
            <div className="flex gap-3">
              <div className="w-20">
                <label htmlFor="single-icon" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Icon
                </label>
                <input
                  id="single-icon"
                  type="text"
                  value={singleIcon}
                  onChange={(e) => setSingleIcon(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-slate-50 text-center text-2xl focus:border-amber-500 focus:outline-none dark:border-white/10 dark:bg-[#0A0F1A] dark:focus:border-amber-400/60"
                />
              </div>
              <div className="flex-1">
                <label htmlFor="single-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Name
                </label>
                <input
                  id="single-name"
                  type="text"
                  value={singleName}
                  onChange={(e) => setSingleName(e.target.value)}
                  placeholder="Enter person or team name"
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none dark:border-white/10 dark:bg-[#0A0F1A] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-amber-400/60"
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="single-category" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Category
              </label>
              <select
                id="single-category"
                value={singleCategory}
                onChange={(e) => setSingleCategory(e.target.value as EntryCategory)}
                className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-amber-500 focus:outline-none dark:border-white/10 dark:bg-[#0A0F1A] dark:text-slate-100 dark:focus:border-amber-400/60"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">Quick icon picker</span>
              <div className="mt-2 grid grid-cols-8 gap-1.5 sm:grid-cols-12">
                {ICON_PICKER_OPTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setSingleIcon(emoji)}
                    className={`flex h-9 w-9 items-center justify-center rounded-lg text-lg transition-colors ${
                      singleIcon === emoji
                        ? 'bg-amber-200 ring-1 ring-amber-500 dark:bg-amber-400/25 dark:ring-amber-300'
                        : 'bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.03] dark:hover:bg-white/[0.09]'
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] rounded-xl px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.05] dark:hover:text-white"
              >
                Done
              </button>
              <button
                type="submit"
                disabled={!singleName.trim()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-400 px-5 py-2 text-sm font-semibold text-[#090D16] transition-colors hover:bg-amber-300 disabled:opacity-40 whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                Add Entry
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
