'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { DeskLang, ReviewItem } from './local-desk.types';
import { COPY, LEVEL_LABELS } from './local-desk.copy';

/** Renders a finished local item as the player sees it in the game, with an EN/KA preview switch. */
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
  const t = COPY[uiLang];
  const view = itemLang === 'ka' ? item.previewKa : item.previewEn;
  const gameTitle = uiLang === 'ka' ? item.gameNameKa : item.gameName;
  const whereText = uiLang === 'ka' ? item.whereKa : item.where;
  const levelText = LEVEL_LABELS[item.level][uiLang];

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-600">
            {t.playerViewLabel} · {gameTitle} · {countryLabel}
          </p>
          <p className="mt-0.5 text-[13px] text-slate-600">
            {whereText} · <span className="font-medium text-slate-800">{levelText}</span>
          </p>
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
                itemLang === code ? 'bg-slate-950 text-white' : 'text-slate-600 hover:text-slate-950'
              )}
            >
              {code === 'en' ? 'EN' : 'ქარ'}
            </button>
          ))}
        </div>
      </div>

      {/* Simulated in-game surface — clean, flat dark-slate phone card mirroring Season 3 */}
      <div className="mt-3 rounded-xl bg-slate-950 p-4 text-white">
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-white/60">{view.heading}</p>
        {view.subheading && <p className="mt-0.5 text-xs text-white/70">{view.subheading}</p>}
        {view.prompt && <p className="mt-2.5 text-[15px] font-medium leading-snug text-white">{view.prompt}</p>}

        {/* Missing XI: compact 1-4-3-3 pitch rows */}
        {item.game === 'missingXi' && view.slots && (
          <div className="mt-3 space-y-2 rounded-lg border border-white/10 bg-emerald-950/60 p-3">
            {[
              view.slots.slice(0, 1),
              view.slots.slice(1, 5),
              view.slots.slice(5, 8),
              view.slots.slice(8, 11),
            ].map((row, idx) => (
              <div key={idx} className="flex flex-wrap justify-center gap-1.5">
                {row.map((slot) => {
                  const missing = slot.startsWith('???');
                  return (
                    <span
                      key={slot}
                      className={cn(
                        'rounded-md px-2 py-1 text-xs font-medium',
                        missing
                          ? 'border border-amber-400 bg-amber-400/20 font-semibold text-amber-200'
                          : 'bg-white/10 text-white/90'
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
                  key={opt}
                  className={cn(
                    'flex items-center gap-2 rounded-lg border px-3 py-2 text-sm',
                    isExpected
                      ? 'border-emerald-400/70 bg-emerald-500/15 font-medium text-emerald-100'
                      : 'border-white/15 bg-white/5 text-white/85'
                  )}
                >
                  <span className="text-xs font-semibold text-white/50">{String.fromCharCode(65 + idx)}</span>
                  <span className="min-w-0 flex-1">{opt}</span>
                </div>
              );
            })}
          </div>
        )}

        {/* Career Path: ordered club history */}
        {item.game === 'careerPath' && view.steps && (
          <ol className="mt-3 space-y-1.5">
            {view.steps.map((step, i) => (
              <li key={step} className="flex items-center gap-2.5 rounded-lg bg-white/8 px-3 py-1.5 text-[13px] text-white/90">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-[11px] font-semibold tabular-nums">
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        )}

        {/* Countdown: full accepted answers list (L5: never truncated to 6) */}
        {item.game === 'countdown' && view.listSample && (
          <ul className="mt-3 max-h-56 space-y-1.5 overflow-y-auto pr-1">
            {view.listSample.map((entry) => (
              <li key={entry} className="rounded-lg bg-white/8 px-3 py-1.5 text-[13px] text-white/90">
                {entry}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-xs">
          <span className="text-white/60">{t.expectedLabel}:</span>
          <span className="font-semibold text-emerald-300">{view.expected}</span>
        </div>
      </div>
    </div>
  );
}
