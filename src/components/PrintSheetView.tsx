import { useEffect, useMemo, useState } from 'react';
import { Printer, X } from 'lucide-react';
import { type Entry, type RangeConfig } from '../types/draw';

interface PrintSheetViewProps {
  open: boolean;
  entries: Entry[];
  eligibleIds: Set<string>;
  range: RangeConfig;
  onClose: () => void;
}

type PrintScope = 'range' | 'eligible' | 'all' | 'custom';
type CardStyle = 'bright' | 'clean';
type PageOrientation = 'portrait' | 'landscape';

const CARDS_PER_PAGE = 16; // Exact 4 x 4 grid per A4 sheet

// Cheerful bright print-safe card colors with high contrast for #020617 black ink
const BRIGHT_CARD_PALETTE: string[] = [
  '#FFE169', // Sunny Yellow
  '#7CE0FF', // Bright Sky
  '#8CF2B5', // Fresh Mint
  '#FFB3C6', // Vivid Pink
  '#FFBC7D', // Warm Tangerine
  '#C9B6FF', // Bright Lavender
  '#7CF0E2', // Aqua Pop
  '#D4F76A', // Electric Lime
  '#FF9E9E', // Coral Punch
  '#9EC5FF', // Periwinkle Blue
  '#FFD059', // Marigold Gold
  '#A6F0C6', // Bright Sage
];

function getBrightCardBg(entryNumber: number, indexFallback: number): string {
  const idx = Math.abs(entryNumber * 5 + indexFallback) % BRIGHT_CARD_PALETTE.length;
  return BRIGHT_CARD_PALETTE[idx];
}

export function PrintSheetView({
  open,
  entries,
  eligibleIds,
  range,
  onClose,
}: PrintSheetViewProps) {
  const [scope, setScope] = useState<PrintScope>(range.enabled ? 'range' : 'all');
  const [customMin, setCustomMin] = useState<number>(range.enabled ? range.min : 0);
  const [customMax, setCustomMax] = useState<number>(range.enabled ? range.max : 80);
  const [orientation, setOrientation] = useState<PageOrientation>('portrait');
  const [cardStyle, setCardStyle] = useState<CardStyle>('bright');
  const [showNumber, setShowNumber] = useState(true);
  const [showCutLines, setShowCutLines] = useState(true);

  useEffect(() => {
    if (!open) return;
    if (range.enabled) {
      setScope('range');
      setCustomMin(Math.min(range.min, range.max));
      setCustomMax(Math.max(range.min, range.max));
    }
  }, [open, range.enabled, range.min, range.max]);

  const selectedEntries = useMemo(() => {
    const sorted = [...entries].sort((a, b) => a.number - b.number);
    if (scope === 'eligible') return sorted.filter((e) => eligibleIds.has(e.id));
    if (scope === 'range') {
      if (!range.enabled) return sorted;
      const min = Math.min(range.min, range.max);
      const max = Math.max(range.min, range.max);
      return sorted.filter((e) => e.number >= min && e.number <= max);
    }
    if (scope === 'custom') {
      const min = Math.min(customMin, customMax);
      const max = Math.max(customMin, customMax);
      return sorted.filter((e) => e.number >= min && e.number <= max);
    }
    return sorted;
  }, [entries, eligibleIds, range, scope, customMin, customMax]);

  const pages = useMemo(() => {
    const chunks: Entry[][] = [];
    for (let i = 0; i < selectedEntries.length; i += CARDS_PER_PAGE) {
      chunks.push(selectedEntries.slice(i, i + CARDS_PER_PAGE));
    }
    return chunks;
  }, [selectedEntries]);

  if (!open) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="print-only-root fixed inset-0 z-50 flex flex-col bg-slate-200 text-slate-900 dark:bg-[#1E2430] dark:text-slate-100">
      {/* Dynamic @page orientation for crisp A4 output */}
      <style>{`@media print { @page { size: A4 ${orientation}; margin: 0; } }`}</style>

      {/* Slim Control Toolbar (completely hidden during printing) */}
      <header className="print:hidden flex flex-wrap items-center justify-between gap-3 border-b border-slate-300 bg-white px-4 py-3 sm:px-6 dark:border-white/10 dark:bg-[#0B101B]">
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="font-display text-lg font-bold text-slate-900 whitespace-nowrap dark:text-white">
            Print A4 Cards (4 × 4)
          </h2>
          <span className="text-xs font-semibold text-amber-700 tabular-nums whitespace-nowrap dark:text-amber-300">
            {selectedEntries.length} cards · {pages.length} {pages.length === 1 ? 'sheet' : 'sheets'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Scope selector */}
          <select
            aria-label="Cards to print"
            value={scope}
            onChange={(e) => setScope(e.target.value as PrintScope)}
            className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-900 focus:border-amber-500 focus:outline-none dark:border-white/12 dark:bg-[#141D2E] dark:text-slate-100 dark:focus:border-amber-400"
          >
            <option value="range">
              {range.enabled ? `Active Range (#${Math.min(range.min, range.max)}–#${Math.max(range.min, range.max)})` : 'All Entries (Range off)'}
            </option>
            <option value="eligible">Eligible Only ({eligibleIds.size})</option>
            <option value="all">All Entries ({entries.length})</option>
            <option value="custom">Custom # Range</option>
          </select>

          {scope === 'custom' && (
            <div className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="number"
                min={0}
                value={customMin}
                onChange={(e) => setCustomMin(Math.max(0, Number(e.target.value) || 0))}
                aria-label="Print from number"
                className="h-9 w-16 rounded-lg border border-slate-300 bg-slate-50 px-2 text-center font-mono text-xs text-slate-900 tabular-nums dark:border-white/12 dark:bg-[#141D2E] dark:text-white"
              />
              <span>–</span>
              <input
                type="number"
                min={0}
                value={customMax}
                onChange={(e) => setCustomMax(Math.max(0, Number(e.target.value) || 0))}
                aria-label="Print to number"
                className="h-9 w-16 rounded-lg border border-slate-300 bg-slate-50 px-2 text-center font-mono text-xs text-slate-900 tabular-nums dark:border-white/12 dark:bg-[#141D2E] dark:text-white"
              />
            </div>
          )}

          {/* Orientation */}
          <div className="flex items-center rounded-lg border border-slate-300 bg-slate-100 p-0.5 text-xs dark:border-white/10 dark:bg-[#141D2E]">
            <button
              type="button"
              onClick={() => setOrientation('portrait')}
              className={`h-8 rounded-md px-2.5 font-medium ${
                orientation === 'portrait' ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white dark:shadow-none' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Portrait
            </button>
            <button
              type="button"
              onClick={() => setOrientation('landscape')}
              className={`h-8 rounded-md px-2.5 font-medium ${
                orientation === 'landscape' ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white dark:shadow-none' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Landscape
            </button>
          </div>

          {/* Style */}
          <div className="flex items-center rounded-lg border border-slate-300 bg-slate-100 p-0.5 text-xs dark:border-white/10 dark:bg-[#141D2E]">
            <button
              type="button"
              onClick={() => setCardStyle('bright')}
              className={`h-8 rounded-md px-2.5 font-medium ${
                cardStyle === 'bright' ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white dark:shadow-none' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Bright
            </button>
            <button
              type="button"
              onClick={() => setCardStyle('clean')}
              className={`h-8 rounded-md px-2.5 font-medium ${
                cardStyle === 'clean' ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white dark:shadow-none' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Ink-Saver
            </button>
          </div>

          {/* Print toggles */}
          <div className="hidden lg:flex items-center gap-3 px-2 text-xs text-slate-700 dark:text-slate-300">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showNumber}
                onChange={(e) => setShowNumber(e.target.checked)}
                className="accent-amber-500 dark:accent-amber-400"
              />
              #Num
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showCutLines}
                onChange={(e) => setShowCutLines(e.target.checked)}
                className="accent-amber-500 dark:accent-amber-400"
              />
              Cut lines
            </label>
          </div>

          <button
            type="button"
            onClick={handlePrint}
            disabled={selectedEntries.length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-400 px-4 text-xs font-semibold text-[#090D16] hover:bg-amber-300 disabled:opacity-40 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            Print A4
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close print preview"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Scrollable Preview Desk showing real A4 4x4 sheets */}
      <div className="print-only-root flex-1 overflow-auto p-6 sm:p-10 print:p-0 print:overflow-visible">
        {pages.length === 0 ? (
          <div className="flex h-64 flex-col items-center justify-center text-center text-slate-700 dark:text-slate-300">
            <p className="font-display text-xl font-bold">No cards match this filter</p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Adjust the range or choose &ldquo;All Entries&rdquo; above.</p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-8 print:block print:gap-0">
            {pages.map((pageCards, pageIdx) => (
              <div
                key={pageIdx}
                className="flex flex-col items-center print:block"
              >
                <div className="print:hidden mb-2 w-full max-w-[210mm] flex items-center justify-between text-xs font-medium text-slate-600 tabular-nums dark:text-slate-400">
                  <span>A4 Sheet {pageIdx + 1} of {pages.length}</span>
                  <span>{pageCards.length} / 16 cards</span>
                </div>

                {/* Actual A4 Page */}
                <div
                  className={`a4-sheet ${
                    orientation === 'portrait' ? 'a4-sheet-portrait' : 'a4-sheet-landscape'
                  } shadow-2xl rounded-sm print:shadow-none`}
                >
                  <div className="grid h-full w-full grid-cols-4 grid-rows-4 gap-0">
                    {Array.from({ length: CARDS_PER_PAGE }).map((_, cellIdx) => {
                      const entry = pageCards[cellIdx];
                      const cutBorder = showCutLines
                        ? 'border border-dashed border-slate-400'
                        : 'border border-slate-200';

                      if (!entry) {
                        return (
                          <div
                            key={`empty-${cellIdx}`}
                            className={`print-card-cell h-full w-full ${
                              showCutLines ? 'border border-dashed border-slate-200' : ''
                            }`}
                          />
                        );
                      }

                      const brightBg = getBrightCardBg(entry.number, cellIdx);
                      const isBright = cardStyle === 'bright';
                      const isPortrait = orientation === 'portrait';
                      const nameLen = entry.name.length;
                      const nameFontSize = isPortrait
                        ? nameLen > 18
                          ? '10.5pt'
                          : nameLen > 12
                            ? '12.5pt'
                            : nameLen > 8
                              ? '14.5pt'
                              : '16.5pt'
                        : nameLen > 18
                          ? '10pt'
                          : nameLen > 12
                            ? '11.5pt'
                            : nameLen > 8
                              ? '13.5pt'
                              : '15.5pt';

                      return (
                        <div
                          key={entry.id}
                          style={{
                            backgroundColor: isBright ? brightBg : '#ffffff',
                          }}
                          className={`print-card-cell relative flex h-full w-full items-center justify-center text-center overflow-hidden p-0 ${cutBorder}`}
                        >
                          {/* Full-bleed giant icon filling ~95% of the card block */}
                          <div
                            className="absolute inset-0 flex items-center justify-center select-none pointer-events-none"
                            style={{
                              fontSize: isPortrait
                                ? showNumber
                                  ? '82pt'
                                  : '94pt'
                                : showNumber
                                  ? '62pt'
                                  : '74pt',
                              lineHeight: 1,
                            }}
                          >
                            {entry.icon}
                          </div>

                          {/* Extra-big bold #000 number */}
                          {showNumber ? (
                            <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-center leading-none bg-white/75 pt-[0.5mm] pb-[0.3mm]">
                              <span
                                className="font-mono font-black text-slate-950 tabular-nums tracking-tight"
                                style={{
                                  fontSize: isPortrait ? '22pt' : '18pt',
                                  lineHeight: 0.95,
                                  fontWeight: 900,
                                  WebkitTextStroke: '0.55px #020617',
                                }}
                              >
                                #{String(entry.number).padStart(3, '0')}
                              </span>
                            </div>
                          ) : null}

                          {/* Bigger, thicker entry name */}
                          <div
                            className={`absolute inset-x-0 bottom-0 z-10 flex w-full items-center justify-center bg-white/80 px-[0.8mm] ${
                              isPortrait ? 'min-h-[10.5mm] py-[0.6mm]' : 'min-h-[8mm] py-[0.4mm]'
                            }`}
                          >
                            <span
                              className="font-display font-black uppercase leading-[1.02] tracking-tight text-slate-950 break-words"
                              style={{
                                fontSize: nameFontSize,
                                fontWeight: 900,
                                WebkitTextStroke: '0.35px #020617',
                              }}
                            >
                              {entry.name}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
