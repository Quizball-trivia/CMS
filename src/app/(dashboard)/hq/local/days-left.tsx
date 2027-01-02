import { cn } from '@/lib/utils';
import { Panel } from '../hq-ui';
import { GAME_LABELS, countryName } from './local-desk.copy';
import type { DeskLang, LocalDeskData, RefillLine } from './local-desk.types';

const COPY = {
  en: {
    title: 'Days left',
    about: (n: number) => `For how many more days somebody who plays every day gets a new question about this country. We count up to ${n}.`,
    days: (n: number) => (n === 1 ? '1 day' : `${n} days`),
    none: 'This country is switched off, or not counted yet.',
    short: 'Under the goal',
    allFull: (n: number) => `Every country that is on has ${n} days in every game.`,
    off: 'HQ does not order new ones by itself: that is switched off.',
    ordered: (r: RefillLine) => [`HQ ordered ${r.ordered} in 30 days`, r.live && `${r.live} came in`, r.checking && `${r.checking} being checked`, r.waiting && `${r.waiting} not written yet`, r.refused && `${r.refused} refused`].filter(Boolean).join(', '),
    nothing: (why: string) => `Nothing new could be made: ${why}`,
  },
  ka: {
    title: 'დარჩენილი დღეები',
    about: (n: number) => `კიდევ რამდენი დღე მიიღებს ამ ქვეყნის ახალ კითხვას ის, ვინც ყოველდღე თამაშობს. ვითვლით ${n} დღემდე.`,
    days: (n: number) => `${n} დღე`,
    none: 'ეს ქვეყანა გამორთულია, ან ჯერ არ დათვლილა.',
    short: 'მიზანზე ნაკლები',
    allFull: (n: number) => `ყველა ჩართულ ქვეყანას ყველა თამაშში ${n} დღე აქვს.`,
    off: 'HQ ახლებს თავისით არ უკვეთავს: ეს გამორთულია.',
    ordered: (r: RefillLine) => [`HQ-მ 30 დღეში შეუკვეთა ${r.ordered}`, r.live && `შემოვიდა ${r.live}`, r.checking && `მოწმდება ${r.checking}`, r.waiting && `ჯერ არ დაწერილა ${r.waiting}`, r.refused && `უარი ${r.refused}`].filter(Boolean).join(', '),
    nothing: (why: string) => `ახლის გაკეთება ვერ მოხერხდა: ${why}`,
  },
} satisfies Record<DeskLang, unknown>;

/** The one number of the countries' own questions: how long they last, what is short anywhere, and what HQ did about it by itself. */
export function DaysLeft({ data, lang }: { data: LocalDeskData; lang: DeskLang }) {
  const t = COPY[lang];
  if (!data.daysLeft) return null;
  const goal = data.targetDays;
  const here = data.daysLeft.filter((l) => l.country === data.selectedCountry);
  const nameOf = (code: string) => { const c = data.countries.find((x) => x.code === code); return c ? countryName(c, lang) : code.toUpperCase(); };
  const short = data.daysLeft.filter((l) => l.days < goal).sort((a, b) => a.days - b.days);
  const refillOf = (game: string) => data.refill?.lines.find((r) => r.market === data.selectedCountry && r.game === game);
  return (
    <Panel className="p-4">
      <section aria-labelledby="days-left">
        <h2 id="days-left" className="text-sm font-semibold text-slate-950">{t.title}</h2>
        <p className="mt-0.5 text-[13px] text-slate-700">{t.about(goal)}</p>
        {here.length === 0 ? <p className="mt-2 text-sm text-slate-600">{t.none}</p> : (
          <ul className="mt-2 divide-y divide-slate-100">
            {here.map((l) => {
              const r = refillOf(l.game);
              return (
                <li key={l.game} className="py-2">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 font-medium text-slate-900">{GAME_LABELS[l.game][lang]}</span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span aria-hidden className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100 sm:w-32"><span className={cn('block h-full rounded-full', l.low ? 'bg-rose-600' : l.days < goal ? 'bg-amber-500' : 'bg-emerald-600')} style={{ width: `${Math.min(100, (l.days / goal) * 100)}%` }} /></span>
                      <span className="w-16 text-right tabular-nums text-slate-900">{t.days(l.days)}</span>
                    </span>
                  </div>
                  {r && (!r.nothing || r.live + r.checking + r.waiting + r.refused > 0) && <p className="mt-0.5 text-[13px] text-slate-600">{t.ordered(r)}</p>}
                  {r?.nothing && <p className="mt-0.5 text-[13px] text-slate-600">{t.nothing(r.nothing)}</p>}
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-2 border-t border-slate-200 pt-2 text-[13px] text-slate-700">
          {short.length === 0 ? t.allFull(goal) : `${t.short}: ${short.map((l) => `${nameOf(l.country)}, ${GAME_LABELS[l.game][lang]} (${l.days})`).join('; ')}`}
        </p>
        {data.refill && !data.refill.on && <p className="mt-1 text-[13px] text-slate-600">{t.off}</p>}
      </section>
    </Panel>
  );
}
