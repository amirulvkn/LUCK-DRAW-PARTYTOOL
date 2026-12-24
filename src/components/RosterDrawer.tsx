import { useMemo, useState } from 'react';
import { Ban, Check, Pencil, Plus, RotateCcw, Search, Trash2, UserCheck, X } from 'lucide-react';
import {
  CATEGORY_STYLE,
  type Entry,
  type EntryCategory,
  type RangeConfig,
  type RosterFilter,
} from '../types/draw';
import { ICON_PICKER_OPTIONS } from '../data/defaultEntries';

interface RosterDrawerProps {
  open: boolean;
  entries: Entry[];
  drawnEntryIds: Set<string>;
  range: RangeConfig;
  onClose: () => void;
  onToggleExclude: (id: string) => void;
  onRestoreDrawn: (entryId: string) => void;
  onUpdateEntry: (id: string, patch: Partial<Pick<Entry, 'name' | 'icon' | 'category'>>) => void;
  onDeleteEntry: (id: string) => void;
  onOpenAddModal: () => void;
  onResetDefaults: () => void;
  onIncludeAll: () => void;
}

const ALL_CATEGORIES: Array<'All' | EntryCategory> = [
  'All',
  'Animals',
  'Dinosaurs',
  'Movies',
  'Heroes',
  'Cartoons',
  'Deep Sea',
  'Luxury',
  'Cars',
  'Custom',
];

export function RosterDrawer({
  open,
  entries,
  drawnEntryIds,
  range,
  onClose,
  onToggleExclude,
  onRestoreDrawn,
  onUpdateEntry,
  onDeleteEntry,
  onOpenAddModal,
  onResetDefaults,
  onIncludeAll,
}: RosterDrawerProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<RosterFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<'All' | EntryCategory>('All');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editIcon, setEditIcon] = useState('');
  const [editCategory, setEditCategory] = useState<EntryCategory>('Custom');
  const [confirmReset, setConfirmReset] = useState(false);

  const isOutOfRange = (entry: Entry) => {
    if (!range.enabled) return false;
    const min = Math.min(range.min, range.max);
    const max = Math.max(range.min, range.max);
    return entry.number < min || entry.number > max;
  };

  const counts = useMemo(() => {
    let drawn = 0;
    let excluded = 0;
    let eligible = 0;
    for (const e of entries) {
      if (drawnEntryIds.has(e.id)) drawn += 1;
      else if (e.excluded || isOutOfRange(e)) excluded += 1;
      else eligible += 1;
    }
    return { all: entries.length, eligible, drawn, excluded };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, drawnEntryIds, range]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      const isDrawn = drawnEntryIds.has(entry.id);
      const outOfRange = isOutOfRange(entry);
      const isExcluded = entry.excluded || outOfRange;
      if (filter === 'eligible' && (isDrawn || isExcluded)) return false;
      if (filter === 'drawn' && !isDrawn) return false;
      if (filter === 'excluded' && !isExcluded) return false;
      if (categoryFilter !== 'All' && entry.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        entry.name.toLowerCase().includes(q) ||
        String(entry.number).includes(q) ||
        entry.category.toLowerCase().includes(q)
      );
    });
  }, [entries, drawnEntryIds, filter, categoryFilter, search]);

  if (!open) return null;

  const startEdit = (entry: Entry) => {
    setEditingId(entry.id);
    setEditName(entry.name);
    setEditIcon(entry.icon);
    setEditCategory(entry.category);
  };

  const commitEdit = () => {
    if (!editingId) return;
    const trimmed = editName.trim().toUpperCase();
    if (trimmed) {
      onUpdateEntry(editingId, {
        name: trimmed,
        icon: editIcon.trim() || '🎯',
        category: editCategory,
      });
    }
    setEditingId(null);
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40 backdrop-blur-xs animate-fade-in dark:bg-black/60">
      <div
        className="flex-1"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Manage roster and exclusions"
        className="flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-2xl animate-drawer-in dark:border-white/10 dark:bg-[#0C121E]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-white/[0.08]">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Roster &amp; Exclusions</h2>
            <p className="mt-0.5 text-xs text-slate-600 tabular-nums dark:text-slate-400">
              {counts.eligible} eligible · {counts.drawn} drawn · {counts.excluded} excluded
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenAddModal}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-1.5 text-xs font-semibold text-[#090D16] transition-colors hover:bg-amber-300 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Names
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close roster"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="space-y-3 border-b border-slate-200 px-5 py-3.5 dark:border-white/[0.08]">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name or #number..."
                className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none dark:border-white/10 dark:bg-[#121B2B] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-amber-400/60"
              />
            </div>
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'All' | EntryCategory)}
              className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-800 focus:border-amber-500 focus:outline-none dark:border-white/10 dark:bg-[#121B2B] dark:text-slate-200 dark:focus:border-amber-400/60"
            >
              {ALL_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'All' ? 'All categories' : cat}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#121B2B]">
              {(['all', 'eligible', 'drawn', 'excluded'] as RosterFilter[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    filter === tab
                      ? 'bg-amber-200/80 text-amber-900 dark:bg-amber-400/18 dark:text-amber-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.charAt(0).toUpperCase() + tab.slice(1)} ({counts[tab]})
                </button>
              ))}
            </div>

            {counts.excluded > 0 && (
              <button
                type="button"
                onClick={onIncludeAll}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap dark:text-emerald-300 dark:hover:text-emerald-200"
              >
                Include all
              </button>
            )}
          </div>
        </div>

        {/* Entries list */}
        <div className="flex-1 overflow-y-auto px-3 py-2">
          {filtered.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center text-center text-sm text-slate-600 dark:text-slate-400">
              <p>No matching names found.</p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setFilter('all');
                  setCategoryFilter('All');
                }}
                className="mt-2 text-xs font-semibold text-amber-700 hover:text-amber-800 dark:text-amber-300 dark:hover:text-amber-200"
              >
                Clear filters
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200/70 dark:divide-white/[0.05]">
              {filtered.map((entry) => {
                const isDrawn = drawnEntryIds.has(entry.id);
                const catStyle = CATEGORY_STYLE[entry.category];
                const isEditing = editingId === entry.id;

                if (isEditing) {
                  return (
                    <li key={entry.id} className="rounded-xl bg-slate-100 p-3 my-1.5 space-y-2.5 dark:bg-[#141E30]">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editIcon}
                          onChange={(e) => setEditIcon(e.target.value)}
                          aria-label="Icon emoji"
                          className="h-9 w-12 rounded-lg border border-slate-300 bg-white text-center text-lg focus:border-amber-500 focus:outline-none dark:border-white/10 dark:bg-[#0C121E] dark:focus:border-amber-400"
                        />
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          aria-label="Entry name"
                          className="h-9 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-amber-500 focus:outline-none dark:border-white/10 dark:bg-[#0C121E] dark:text-white dark:focus:border-amber-400"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit();
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                        />
                        <select
                          aria-label="Category"
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value as EntryCategory)}
                          className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:border-amber-500 focus:outline-none dark:border-white/10 dark:bg-[#0C121E] dark:text-slate-200 dark:focus:border-amber-400"
                        >
                          {ALL_CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {ICON_PICKER_OPTIONS.slice(0, 16).map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => setEditIcon(emoji)}
                            className={`flex h-7 w-7 items-center justify-center rounded-md text-sm transition-colors ${
                              editIcon === emoji
                                ? 'bg-amber-200 ring-1 ring-amber-500 dark:bg-amber-400/25 dark:ring-amber-300'
                                : 'hover:bg-slate-200 dark:hover:bg-white/10'
                            }`}
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={commitEdit}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-[#090D16] hover:bg-amber-300"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Save
                        </button>
                      </div>
                    </li>
                  );
                }

                const outOfRange = isOutOfRange(entry);
                return (
                  <li
                    key={entry.id}
                    className={`flex items-center gap-3 px-2.5 py-2.5 transition-colors hover:bg-slate-50 rounded-lg dark:hover:bg-white/[0.03] ${
                      entry.excluded || outOfRange ? 'opacity-58' : ''
                    }`}
                  >
                    <span className="w-9 shrink-0 font-mono text-xs font-bold text-slate-600 tabular-nums dark:text-slate-500">
                      {String(entry.number).padStart(3, '0')}
                    </span>

                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xl select-none"
                      style={{ backgroundColor: catStyle.softBg }}
                    >
                      {entry.icon}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div
                        className={`truncate text-sm font-semibold ${
                          entry.excluded || outOfRange
                            ? 'line-through text-slate-400'
                            : isDrawn
                              ? 'text-slate-500 dark:text-slate-400'
                              : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {entry.name}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <span>{entry.category}</span>
                        {isDrawn && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-700 dark:text-amber-300/90">Drawn</span>
                          </>
                        )}
                        {entry.excluded && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-rose-700 dark:text-rose-300">Excluded</span>
                          </>
                        )}
                        {!entry.excluded && outOfRange && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-700 dark:text-amber-200/80">Out of range</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {isDrawn && (
                        <button
                          type="button"
                          onClick={() => onRestoreDrawn(entry.id)}
                          title="Return to eligible pool"
                          className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-amber-700 hover:bg-amber-100 whitespace-nowrap dark:text-amber-300 dark:hover:bg-amber-400/12"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Restore
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onToggleExclude(entry.id)}
                        title={entry.excluded ? 'Include in draw' : 'Exclude from draw'}
                        className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          entry.excluded
                            ? 'text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-500/15'
                            : 'text-slate-600 hover:bg-rose-50 hover:text-rose-700 dark:text-slate-300 dark:hover:bg-rose-500/15 dark:hover:text-rose-300'
                        }`}
                      >
                        {entry.excluded ? (
                          <>
                            <UserCheck className="h-3.5 w-3.5" />
                            Include
                          </>
                        ) : (
                          <>
                            <Ban className="h-3.5 w-3.5" />
                            Exclude
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => startEdit(entry)}
                        aria-label={`Edit ${entry.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteEntry(entry.id)}
                        aria-label={`Delete ${entry.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700 dark:text-slate-500 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs text-slate-600 dark:border-white/[0.08] dark:text-slate-400">
          <span>Changes auto-save in your browser</span>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="text-slate-600 hover:text-rose-700 whitespace-nowrap dark:text-slate-400 dark:hover:text-rose-300"
            >
              Restore default 130
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-rose-700 dark:text-rose-300">Reset all?</span>
              <button
                type="button"
                onClick={() => {
                  onResetDefaults();
                  setConfirmReset(false);
                }}
                className="font-semibold text-rose-700 hover:text-rose-800 dark:text-rose-300 dark:hover:text-rose-200"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
