import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Panel } from '../hq-ui';
import { GAME_LABELS, countryName, plainDates } from './local-desk.copy';
import type { BoardStockLine, DeskLang, LocalDeskData, RefillLine } from './local-desk.types';

type Ended = NonNullable<RefillLine['ended']>;
const list = (parts: Array<string | false | 0>) => parts.filter(Boolean).join(', ');
const COPY = {
  en: {
    title: 'Days left',
    about: (n: number) => `For how many more days somebody who plays every day gets a new question about this country. We count up to ${n}.`,
    days: (n: number) => (n === 1 ? '1 day' : `${n} days`),
    none: 'This country is switched off, or not counted yet.',
    notCounted: 'No country has been counted yet. HQ counts once an hour.',
    short: 'Under the goal',
    allFull: (n: number) => `Every game counted here lasts ${n} days in every country that is on.`,
    off: 'HQ does not order new ones by itself: that is switched off.',
    ordered: (r: RefillLine, working: boolean) => `HQ ordered ${r.ordered} in 30 days: ${list([r.live && `${r.live} came in`, r.checking && `${r.checking} ${working ? 'being checked' : 'wait, the checks stand still'}`, r.waiting && `${r.waiting} not written yet`, r.refused && `${r.refused} refused or taken out`, r.short && `${r.short} could not be made`])}`,
    ended: (e: Ended) => ({ nothing: `Nothing new could be made: ${e.reason}`, refused: 'None of the last ones is in the game: refused by a check, or taken out', expired: 'Nobody brought the last ones', cancelled: e.reason })[e.state],
    until: (day: string) => `HQ orders none before ${day}.`,
    boardsOwn: (n: number) => `${n} of the next 30 days have a board of this country. On the others its players get the world’s.`,
    boards: (b: BoardStockLine, day: string) => ({ open: `HQ ordered new boards on ${day}. They are not made yet.`, made: `HQ ordered new boards on ${day}: ${b.boards} were made.`, nothing: `No new boards could be made. ${b.reason}`, expired: 'Nobody made the last boards HQ ordered.' })[b.state!],
    boardsOff: 'HQ does not order Tic Tac Toe boards by itself: that is switched off.',
    onlyBoards: 'HQ orders new Tic Tac Toe boards by itself, but nothing for the other games: that is switched off.',
    cancel: 'Take back',
    failed: 'That did not work. Here is how it stands now.',
  },
  ka: {
    title: 'დარჩენილი დღეები',
    about: (n: number) => `კიდევ რამდენი დღე მიიღებს ამ ქვეყნის ახალ კითხვას ის, ვინც ყოველდღე თამაშობს. ვითვლით ${n} დღემდე.`,
    days: (n: number) => `${n} დღე`,
    none: 'ეს ქვეყანა გამორთულია, ან ჯერ არ დათვლილა.',
    notCounted: 'ჯერ არც ერთი ქვეყანა არ დათვლილა. HQ საათში ერთხელ ითვლის.',
    short: 'მიზანზე ნაკლები',
    allFull: (n: number) => `აქ დათვლილი ყველა თამაში ყველა ჩართულ ქვეყანაში ${n} დღეს ეყოფა.`,
    off: 'HQ ახლებს თავისით არ უკვეთავს: ეს გამორთულია.',
    ordered: (r: RefillLine, working: boolean) => `HQ-მ 30 დღეში შეუკვეთა ${r.ordered}: ${list([r.live && `შემოვიდა ${r.live}`, r.checking && (working ? `მოწმდება ${r.checking}` : `ელოდება ${r.checking}, შემოწმება გაჩერებულია`), r.waiting && `ჯერ არ დაწერილა ${r.waiting}`, r.refused && `უარი ან ამოღებული ${r.refused}`, r.short && `ვერ გაკეთდა ${r.short}`])}`,
    ended: (e: Ended) => ({ nothing: `ახლის გაკეთება ვერ მოხერხდა: ${e.reason}`, refused: 'ბოლოებიდან თამაშში არც ერთი არ არის: შემოწმებამ უარყო, ან ვინმემ ამოიღო', expired: 'ბოლოები არავინ მოიტანა', cancelled: 'ბოლო შეკვეთა გაუქმდა' })[e.state],
    until: (day: string) => `HQ ახალს ${day}-მდე არ შეუკვეთავს.`,
    boardsOwn: (n: number) => `შემდეგი 30 დღიდან ${n} დღეს ამ ქვეყნის დაფა იქნება. დანარჩენ დღეებში მოთამაშეები მსოფლიოს დაფას მიიღებენ.`,
    boards: (b: BoardStockLine, day: string) => ({ open: `HQ-მ ახალი დაფები შეუკვეთა: ${day}. ჯერ არ გაკეთებულა.`, made: `HQ-მ ახალი დაფები შეუკვეთა: ${day}. დამზადდა ${b.boards}.`, nothing: 'ახალი დაფების გაკეთება ვერ მოხერხდა: წესებს ძალიან ცოტა დაფა აკმაყოფილებს.', expired: 'HQ-ს მიერ ბოლოს შეკვეთილი დაფები არავინ დაამზადა.' })[b.state!],
    boardsOff: 'HQ „ჯვარედინის“ დაფებს თავისით არ უკვეთავს: ეს გამორთულია.',
    onlyBoards: 'HQ თავისით მხოლოდ „ჯვარედინის“ დაფებს უკვეთავს. სხვა თამაშებისთვის ეს გამორთულია.',
    cancel: 'გაუქმება',
    failed: 'ვერ შესრულდა. აი, როგორ არის ახლა.',
  },
} satisfies Record<DeskLang, unknown>;

/** The one number of the countries' own questions: how long they last, what is short anywhere, and what HQ did about it by itself. */
export function DaysLeft({ data, lang, busy = false, onBusy, onCancel, onRefresh }: {
  data: LocalDeskData; lang: DeskLang; busy?: boolean; onBusy?: (busy: boolean) => void;
  /** Missing: this person may not order, so may not take back either. */
  onCancel?: (orderId: string) => Promise<unknown>; onRefresh?: () => Promise<unknown> | void;
}) {
  const t = COPY[lang];
  const [failed, setFailed] = useState(false);
  if (!data.daysLeft) return null;
  const goal = data.targetDays;
  const here = data.daysLeft.filter((l) => l.country === data.selectedCountry);
  // The boards are counted further ahead than the goal; here they stand beside the others.
  const boardDays = (data.boardStock?.lines ?? []).flatMap((b) => (b.days === null ? [] : [{ country: b.market, game: 'ticTacToe' as const, days: Math.min(b.days, goal) }]));
  const board = data.boardStock?.lines.find((b) => b.market === data.selectedCountry);
  const hasBoards = board !== undefined && board.days !== null;
  const bar = (days: number, low: boolean) => (
    <span className="flex shrink-0 items-center gap-2">
      <span aria-hidden className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100 sm:w-32"><span className={cn('block h-full rounded-full', low ? 'bg-rose-600' : days < goal ? 'bg-amber-500' : 'bg-emerald-600')} style={{ width: `${Math.min(100, (days / goal) * 100)}%` }} /></span>
      <span className="w-16 text-right tabular-nums text-slate-900">{t.days(days)}</span>
    </span>
  );
  const nameOf = (code: string) => { const c = data.countries.find((x) => x.code === code); return c ? countryName(c, lang) : code.toUpperCase(); };
  const all = [...data.daysLeft, ...boardDays];
  const short = all.filter((l) => l.days < goal).sort((a, b) => a.days - b.days);
  const refillOf = (game: string) => data.refill?.lines.find((r) => r.market === data.selectedCountry && r.game === game);
  const takeBack = async (id: string) => {
    onBusy?.(true);
    setFailed(false);
    try { await onCancel!(id); } catch { setFailed(true); await onRefresh?.(); } finally { onBusy?.(false); }
  };
  return (
    <Panel className="p-4">
      <section aria-labelledby="days-left">
        <h2 id="days-left" className="text-sm font-semibold text-slate-950">{t.title}</h2>
        <p className="mt-0.5 text-[13px] text-slate-700">{t.about(goal)}</p>
        {here.length === 0 && !hasBoards ? <p className="mt-2 text-sm text-slate-600">{t.none}</p> : (
          <ul className="mt-2 divide-y divide-slate-100">
            {here.map((l) => {
              const r = refillOf(l.game);
              return (
                <li key={l.game} className="py-2">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 font-medium text-slate-900">{GAME_LABELS[l.game][lang]}</span>
                    {bar(l.days, l.low)}
                  </div>
                  {r && <p className="mt-0.5 text-[13px] text-slate-600">{t.ordered(r, data.refill!.working)}</p>}
                  {r?.ended && <p className="mt-0.5 text-[13px] text-slate-600">{t.ended(r.ended)}{/[.?!]$/.test(t.ended(r.ended)) ? '' : '.'} {t.until(plainDates(r.ended.until.slice(0, 10), lang))}</p>}
                  {r?.open && onCancel && <Button type="button" size="sm" variant="outline" className="mt-1.5" disabled={busy} onClick={() => void takeBack(r.open!)}>{t.cancel}</Button>}
                </li>
              );
            })}
            {hasBoards && (
              <li className="py-2">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 font-medium text-slate-900">{GAME_LABELS.ticTacToe[lang]}</span>
                  {bar(Math.min(board.days!, goal), board.low)}
                </div>
                {board.own !== null && board.own < 30 && <p className="mt-0.5 text-[13px] text-slate-600">{t.boardsOwn(board.own)}</p>}
                {board.state && <p className="mt-0.5 text-[13px] text-slate-600">{t.boards(board, plainDates((board.orderedAt ?? '').slice(0, 10), lang))}{board.until && board.days! < goal && new Date(board.until) > new Date() && ` ${t.until(plainDates(board.until.slice(0, 10), lang))}`}</p>}
              </li>
            )}
          </ul>
        )}
        {failed && <p role="alert" className="mt-1 text-[13px] text-slate-900">{t.failed}</p>}
        <p className="mt-2 border-t border-slate-200 pt-2 text-[13px] text-slate-700">
          {all.length === 0 ? t.notCounted : short.length === 0 ? t.allFull(goal) : `${t.short}: ${short.map((l) => `${nameOf(l.country)}, ${GAME_LABELS[l.game][lang]} (${l.days})`).join('; ')}`}
        </p>
        {data.refill && !data.refill.on && <p className="mt-1 text-[13px] text-slate-600">{data.boardStock?.on ? t.onlyBoards : t.off}</p>}
        {data.boardStock && !data.boardStock.on && data.refill?.on !== false && <p className="mt-1 text-[13px] text-slate-600">{t.boardsOff}</p>}
      </section>
    </Panel>
  );
}
