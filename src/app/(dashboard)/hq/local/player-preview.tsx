'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import type { DeskLang, ReviewItem } from './local-desk.types';
import { COPY, LEVEL_LABELS } from './local-desk.copy';

/** Splits 11 Missing XI slots into rows matching the formation string (e.g. "4-2-3-1" -> [1,4,2,3,1]), defaulting to 1-4-3-3. */
function missingXiRows(slots: readonly string[], subheading?: string): string[][] {
  const m = subheading?.match(/\b(\d(?:-\d){2,3})\b/);
  const parsed = m ? m[1]!.split('-').map((n) => Number.parseInt(n, 10)) : null;
  const counts =
    parsed && parsed.every((n) => n > 0) && 1 + parsed.reduce((a, b) => a + b, 0) === slots.length
      ? [1, ...parsed]
      : [1, 4, 3, 3];
  const rows: string[][] = [];
  let offset = 0;
  for (const count of counts) {
    const slice = slots.slice(offset, offset + count);
    if (slice.length > 0) rows.push(slice);
    offset += count;
  }
  if (offset < slots.length) rows.push(slots.slice(offset));
  return rows;
}

/** Renders a finished local item as the player sees it in the game, with an EN/KA preview switch that tracks page language. */
export function PlayerPreviewCard({
  item,
  uiLang,
  countryLabel,
}: {
  item: ReviewItem;
  uiLang: DeskLang;
  countryLabel: string;
}) {
  const [itemLang, setItemLang] = useState<DeskLang>(uiLang);

  // Sync card language whenever the user switches the page language (English / ქართული)
  useEffect(() => {
    setItemLang(uiLang);
  }, [uiLang]);

  const t = COPY[uiLang];
  const view = itemLang === 'ka' ? item.previewKa : item.previewEn;
  const gameTitle = uiLang === 'ka' ? item.gameNameKa : item.gameName;
  const whereText = uiLang === 'ka' ? item.whereKa : item.where;
  const levelText = LEVEL_LABELS[item.level][uiLang];

  // Backward-compatible: older stored Countdown cards placed the question in `heading` with no `prompt`.
  const isLegacyCountdownHeading = item.game === 'countdown' && !view.prompt && Boolean(view.heading);
  const displayHeading = isLegacyCountdownHeading ? gameTitle : view.heading;
  const displayPrompt = isLegacyCountdownHeading ? view.heading : view.prompt;

  // Hide redundant bottom "Answer:" footer when the answer is already shown inline (Money Drop green option, Missing XI pitch, Countdown list).
  const hideRedundantExpected =
    (item.game === 'moneyDrop' && Boolean(view.options?.length) && view.options!.includes(view.expected)) ||
    (item.game === 'missingXi' && Boolean(view.slots?.length)) ||
    (item.game === 'countdown' && Boolean(view.listSample?.length));

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5 sm:pb-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-600">
            {gameTitle} · {countryLabel} · <span className="text-slate-900">{levelText}</span>
          </p>
          <p className="mt-0.5 hidden text-xs text-slate-600 sm:block">{whereText}</p>
        </div>
        <div role="group" aria-label="Preview item language" className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium">
          {(['en', 'ka'] as const).map((code) => (
            <button
              key={code}
              type="button"
              aria-pressed={itemLang === code}
              onClick={() => setItemLang(code)}
              className={cn(
                'rounded-md px-2 py-1 transition-colors focus-visible:outline-2 focus-visible:outline-brand',
                itemLang === code ? 'bg-slate-950 text-white' : 'text-slate-600 hover:text-slate-950',
              )}
            >
              {code === 'en' ? 'EN' : 'ქარ'}
            </button>
          ))}
        </div>
      </div>

      {/* Simulated in-game surface — clean, flat dark-slate phone card mirroring Season 3 */}
      <div className="mt-2.5 rounded-xl bg-slate-950 p-3.5 text-white sm:mt-3 sm:p-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-white/60">{displayHeading}</p>
        {view.subheading && <p className="mt-0.5 text-xs text-white/75">{view.subheading}</p>}
        {displayPrompt && <p className="mt-2.5 text-[15px] font-medium leading-snug text-white">{displayPrompt}</p>}

        {/* Missing XI: formation-aware pitch rows */}
        {item.game === 'missingXi' && view.slots && (
          <div className="mt-3 space-y-2 rounded-lg border border-white/10 bg-emerald-950/60 p-3">
            {missingXiRows(view.slots, view.subheading).map((row, rowIdx) => (
              <div key={rowIdx} className="flex flex-wrap justify-center gap-1.5">
                {row.map((slot, slotIdx) => {
                  const missing = slot.startsWith('???');
                  return (
                    <span
                      key={`${rowIdx}-${slotIdx}-${slot}`}
                      className={cn(
                        'rounded-md px-2 py-1 text-xs font-medium',
                        missing
                          ? 'border border-amber-400 bg-amber-400/20 font-semibold text-amber-200'
                          : 'bg-white/10 text-white/90',
                      )}
                    >
                      {slot}
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
        )}

        {/* Money Drop: 4 answer tiles */}
        {item.game === 'moneyDrop' && view.options && (
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {view.options.map((opt, idx) => {
              const isExpected = opt === view.expected;
              return (
                <div
                  key={`${idx}-${opt}`}
                  className={cn(
                    'flex items-center gap-2 rounded-lg border px-3 py-2 text-sm',
                    isExpected
                      ? 'border-emerald-400/70 bg-emerald-500/15 font-medium text-emerald-100'
                      : 'border-white/15 bg-white/5 text-white/85',
                  )}
                >
                  <span className="text-xs font-semibold text-white/50">{String.fromCharCode(65 + idx)}</span>
                  <span className="min-w-0 flex-1">{opt}</span>
                </div>
              );
            })}
          </div>
        )}

        {/* Career Path: ordered club history (indexed keys because players can return to a former club) */}
        {item.game === 'careerPath' && view.steps && (
          <ol className="mt-3 space-y-1.5">
            {view.steps.map((step, i) => (
              <li key={`${i}-${step}`} className="flex items-center gap-2.5 rounded-lg bg-white/8 px-3 py-1.5 text-[13px] text-white/90">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-[11px] font-semibold tabular-nums">
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        )}

        {/* Countdown: ALL accepted answers numbered in a 2-column grid (never silently cut off at 6) */}
        {item.game === 'countdown' && view.listSample && (
          <ol className="mt-3 grid max-h-96 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
            {view.listSample.map((entry, idx) => (
              <li key={`${idx}-${entry}`} className="flex items-center gap-2 rounded-lg bg-white/8 px-3 py-1.5 text-[13px] text-white/90">
                <span className="w-5 shrink-0 text-right text-[11px] font-semibold tabular-nums text-white/45">
                  {idx + 1}.
                </span>
                <span className="min-w-0 flex-1">{entry}</span>
              </li>
            ))}
          </ol>
        )}

        {!hideRedundantExpected && view.expected && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-xs">
            <span className="text-white/60">{t.expectedLabel}:</span>
            <span className="font-semibold text-emerald-300">{view.expected}</span>
          </div>
        )}
      </div>
    </div>
  );
}
