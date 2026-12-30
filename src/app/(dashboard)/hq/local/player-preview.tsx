'use client';

import { Shirt } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { DeskLang, ReviewItem } from './local-desk.types';
import { COPY, GAME_TASK, LEVEL_LABELS, missingPlace } from './local-desk.copy';

const isMissing = (slot: string) => slot.startsWith('???');

/** The rows of a line-up, attack first as in the game. Null when the card does not say the formation: then none is drawn. */
export function lineUpRows(slots: readonly string[], subheading?: string): string[][] | null {
  const said = subheading?.match(/\b(\d(?:-\d){1,5})\b/)?.[1]?.split('-').map(Number);
  if (!said || said.some((n) => n < 1) || 1 + said.reduce((a, b) => a + b, 0) !== slots.length) return null;
  let from = 0;
  return [1, ...said].map((count) => slots.slice(from, (from += count))).reverse();
}

/** The team that is asked for stands first: "FC Orvel 2-1 Tarnwick", "FC Orvel v Tarnwick". */
export const teamOf = (heading: string): string => heading.split(/\s+(?:vs?\.?|\d+\s*[-–:]\s*\d+)\s+/i)[0]!.trim();

/** `prompt` and `heading` as the player reads them. Older Countdown cards have the question in the heading. */
export function questionOf(item: ReviewItem, lang: DeskLang) {
  const view = lang === 'ka' ? item.previewKa : item.previewEn;
  // All eleven names are there and none is marked: in the game the shirts are empty and every one is asked. The team comes first.
  if (item.game === 'missingXi' && view.slots?.length && !view.slots.some(isMissing)) {
    return { view, heading: view.heading, prompt: COPY[lang].elevenAsk(teamOf(view.heading)), answers: view.slots };
  }
  const oldCountdown = item.game === 'countdown' && !view.prompt;
  return { view, heading: oldCountdown ? null : view.heading, prompt: oldCountdown ? view.heading : view.prompt, answers: item.game === 'countdown' && view.listSample?.length ? view.listSample : null };
}

/** What the player sees, and nothing the player does not see: the answer stands below, apart. */
export function PlayerPreviewCard({ item, uiLang, lang, onLang }: { item: ReviewItem; uiLang: DeskLang; lang: DeskLang; onLang: (lang: DeskLang) => void }) {
  const t = COPY[uiLang];
  const { view, heading, prompt, answers } = questionOf(item, lang);
  const gameTitle = uiLang === 'ka' ? item.gameNameKa : item.gameName;
  const wholeEleven = item.game === 'missingXi' && answers !== null;
  const levelKnown = item.checks.some((ck) => ck.key === 'e' && ck.state === 'passed');
  const slots = wholeEleven ? view.slots!.map((s) => /^([A-Z]{1,3}) · /.exec(s)?.[1] ?? '') : view.slots;
  const rows = item.game === 'missingXi' && slots ? lineUpRows(slots, view.subheading) : null;
  const slotLook = (slot: string) => (isMissing(slot) ? 'border border-amber-400 bg-amber-400/20 font-semibold text-amber-100' : 'bg-white/10 text-white/90');
  const slotText = (slot: string) => {
    if (isMissing(slot)) return missingPlace(item.previewEn.prompt, lang);
    // Four in a row on a phone have no room for "D. Kapanadze": the surname alone, where it is the only one.
    const [, first, last] = /^(\S\.)\s+(.+)$/.exec(slot) ?? [];
    return last && slots!.filter((s) => s.endsWith(last)).length === 1 ? <><span className="hidden whitespace-pre sm:inline">{first}{' '}</span>{last}</> : slot;
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h2 className="min-w-0 text-sm font-semibold text-slate-950">{gameTitle}</h2>
        <LangSwitch label={t.questionLang} lang={lang} onLang={onLang} />
      </div>
      <p className="text-xs text-slate-600">{LEVEL_LABELS[item.level][uiLang]}{levelKnown ? '' : ` (${t.guess})`} · {wholeEleven ? t.elevenTask : GAME_TASK[item.game][uiLang]}</p>

      <div className="mt-2.5 rounded-xl bg-slate-950 p-3 text-white sm:p-4" data-testid="player-view">
        {heading && heading !== gameTitle && <p className="text-xs font-semibold text-white/75">{heading}</p>}
        {view.subheading && item.game !== 'countdown' && <p className="mt-0.5 text-xs text-white/75">{view.subheading}</p>}
        {prompt && <p className="mt-2 text-base font-medium leading-snug first:mt-0">{prompt}</p>}

        {item.game === 'missingXi' && slots && (rows ? (
          <div className="mt-3 space-y-1.5 rounded-lg border border-white/10 bg-emerald-950/60 p-1.5 sm:space-y-2 sm:p-3">
            {rows.map((row, r) => (
              <div key={r} data-testid="line-up-row" className="mx-auto grid gap-1 sm:max-w-lg sm:gap-1.5" style={{ gridTemplateColumns: `repeat(${row.length}, minmax(0, ${row.length < 3 ? '9rem' : '1fr'}))`, justifyContent: 'center' }}>
                {row.map((slot, i) => (
                  <span key={`${i}-${slot}`} className={cn('flex min-h-8 items-center justify-center rounded-md px-1 py-0.5 text-center text-[11px] font-medium leading-tight [overflow-wrap:anywhere] sm:text-xs', slotLook(slot))}>
                    {slot ? slotText(slot) : <Shirt className="h-5 w-5 text-white/60" strokeWidth={1.5} aria-hidden />}
                  </span>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <ul className={cn('mt-3 gap-1.5', wholeEleven ? 'flex flex-wrap' : 'grid grid-cols-2 sm:grid-cols-3')}>
            {slots.map((slot, i) => (wholeEleven ? <li key={i}>{slot ? <span className="inline-flex min-h-7 items-center rounded-md bg-white/10 px-2 text-xs font-medium text-white/90">{slot}</span> : <Shirt className="h-7 w-7 text-white/60" strokeWidth={1.5} aria-hidden />}</li> : (
              <li key={`${i}-${slot}`} className={cn('rounded-md px-2.5 py-1.5 text-xs font-medium', slotLook(slot))}>{slotText(slot)}</li>
            )))}
          </ul>
        ))}

        {item.game === 'moneyDrop' && view.options && (
          <ul className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2 sm:gap-2">
            {view.options.map((opt, i) => (
              <li key={`${i}-${opt}`} className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white/90">{opt}</li>
            ))}
          </ul>
        )}

        {/* Numbered keys: a footballer can come back to a former club. */}
        {item.game === 'careerPath' && view.steps && (
          <ol className="mt-3 space-y-1.5">
            {view.steps.map((step, i) => (
              <li key={`${i}-${step}`} className="flex items-center gap-2.5 rounded-lg bg-white/8 px-3 py-1.5 text-[13px] text-white/90">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-[11px] font-semibold tabular-nums">{i + 1}</span>
                <span className="min-w-0">{step}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

export function LangSwitch({ label, lang, onLang, disabled }: { label: string; lang: DeskLang; onLang: (lang: DeskLang) => void; disabled?: boolean }) {
  return (
    <div role="group" aria-label={label} className="flex shrink-0 items-center gap-1.5 text-xs font-medium">
      <span className="text-slate-600">{label}:</span>
      <span className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
        {(['en', 'ka'] as const).map((code) => (
          <button
            key={code}
            type="button"
            aria-pressed={lang === code}
            aria-label={code === 'en' ? 'English' : 'ქართული'}
            disabled={disabled}
            onClick={() => onLang(code)}
            className={cn('min-h-8 rounded-md px-2 transition-colors focus-visible:outline-2 focus-visible:outline-brand', lang === code ? 'bg-slate-950 text-white' : 'text-slate-600 hover:text-slate-950')}
          >
            {code === 'en' ? 'EN' : 'ქარ'}
          </button>
        ))}
      </span>
    </div>
  );
}
