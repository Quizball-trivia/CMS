'use client';

import { useDeferredValue, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ticTacToeApi, type GridBoard, type GridBoardsQuery, type GridBoardState, type GridInUse, type GridLiveChecks, type GridNight, type GridOverview, type GridRun, type GridTest, type GridUpdate } from '@/lib/tic-tac-toe-api';
import { CountPill, EmptyState, errorMessage, HQ_LABEL, HQ_PAGE, LoadErrorState, PageHeader, Panel, RefreshErrorBanner, Section, Stat } from '../../hq-ui';

// Tic Tac Toe in HQ: where the boards come from, every board with the answers of each square, and the names players
// typed that were refused.

const KEY = 'tic-tac-toe';
const PAGE_SIZE = 24;
const PACK: Record<string, string> = {
  european: 'Main game', argentina: 'Argentina', brazil: 'Brazil', england: 'England', france: 'France', georgia: 'Georgia', germany: 'Germany',
  italy: 'Italy', netherlands: 'Netherlands', spain: 'Spain', turkey: 'Turkey',
};
const STATE: Record<GridBoardState, { label: string; short: string; tone: string }> = {
  live: { label: 'In play', short: 'In play', tone: 'bg-emerald-50 text-emerald-700' },
  daily: { label: 'Kept for a daily board', short: 'Daily', tone: 'bg-sky-50 text-sky-800' },
  pointless: { label: 'Blocked: a square asks nothing', short: 'Pointless square', tone: 'bg-amber-50 text-amber-800' },
  unanswerable: { label: 'Blocked: failed the answer check', short: 'Failed the answer check', tone: 'bg-red-50 text-red-700' },
  off: { label: 'Switched off by a person', short: 'Switched off', tone: 'bg-slate-100 text-slate-700' },
};
/** A board's state in words; where the game does not use the check, a failing board is still dealt, not blocked. */
const stateLabel = (state: GridBoardState, enforced: boolean) =>
  !enforced && (state === 'pointless' || state === 'unanswerable') ? `${STATE[state].short}, still given to players here` : STATE[state].label;
const FAMILY: Record<string, string> = {
  club: 'Club', league: 'League', country: 'Country', trophy_award: 'Trophy', manager: 'Manager', teammate: 'Teammate', wildcard: 'Other',
};
const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600';
const FIELD = cn('rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900', FOCUS);
const DIFFICULTY: Record<string, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
const LANGUAGE: Record<string, string> = {
  en: 'English', ka: 'Georgian', es: 'Spanish', tr: 'Turkish', ru: 'Russian', pt: 'Portuguese', de: 'German', fr: 'French', el: 'Greek', it: 'Italian', id: 'Indonesian', ar: 'Arabic',
};
const languages = (codes: string[]) => codes.map((code) => LANGUAGE[code] ?? code).join(', ');
const DOUBTS_SHOWN = 20;
const TOO_SLOW = 'This took too long to work out. Try again in 15 minutes.';
const TABS = [['updates', 'Updates'], ['boards', 'Boards'], ['refused', 'Refused answers'], ['conditions', 'Rows and columns'], ['days', 'Daily boards']] as const;
type Tab = (typeof TABS)[number][0];

const packName = (theme: string) => PACK[theme] ?? theme;
/** A board of a retired release: no state here, but the daily game still plays it. */
const retiredDay = (day: GridOverview['days'][number]) => day.state === null && day.found === true;
const badDay = (day: GridOverview['days'][number]) => day.reserved || day.pointless || (day.state === null && !retiredDay(day)) || day.state === 'off' || day.state === 'unanswerable';
const dateText = (day: string) => new Date(`${day.slice(0, 10)}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
/** A count the data may not have: a dash, never a zero. */
const count = (n: number | null, one: string, many: string) => (n === null ? `– ${many}` : `${n.toLocaleString()} ${n === 1 ? one : many}`);
const times = (n: number) => (n === 1 ? 'once' : `${n.toLocaleString()} times`);

function Numbers({ data }: { data: GridOverview }) {
  const live = data.packs.reduce((sum, pack) => sum + pack.live, 0);
  const all = data.packs.reduce((sum, pack) => sum + pack.boards, 0);
  const typed = data.typed ? data.typed.accepted + data.typed.known + data.typed.unknown : 0;
  const daily = data.packs.reduce((sum, pack) => sum + pack.daily, 0);
  const blocked = all - live - daily;
  const enforced = data.checksEnforced !== false;
  const poor = data.days.filter(badDay).length;
  return (
    <Panel className="grid divide-y divide-slate-100 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
      <Stat label="Boards in play" value={live.toLocaleString()} hint={data.liveWithPointless > 0 ? `${data.liveWithPointless.toLocaleString()} with a pointless square` : blocked === 0 ? 'None blocked' : enforced ? `${blocked.toLocaleString()} blocked` : `${blocked.toLocaleString()} fail the check or are switched off`} tone={data.liveWithPointless > 0 ? 'attention' : 'neutral'} />
      <Stat label="Guesses right, last 24 hours" value={data.typed && typed ? `${Math.round((data.typed.accepted / typed) * 100)}%` : '–'} hint={data.typed ? `Of ${typed.toLocaleString()} names typed (not counting already played or unclear ones)` : 'Too slow to count now'} />
      <Stat label="Names we could not match" value={data.typed ? data.typed.unknown.toLocaleString() : '–'} hint={data.typed ? 'Last 24 hours: typos, made-up names and footballers we lack' : 'Too slow to count now'} />
      <Stat label="Daily boards ready until" value={data.readyUntil ? dateText(data.readyUntil) : 'None for today'} hint={poor ? `${poor} to replace` : `${count(data.days.length, 'day', 'days')} stored`} tone={!data.readyUntil || poor > 0 ? 'attention' : 'neutral'} />
    </Panel>
  );
}

const HOW = [
  ['Where the content comes from', 'Boards and answers come from public football records: Wikipedia, Wikidata and match-by-match career data. Each board is three rows and three columns, such as a club, a country, a league, a trophy, a manager or a teammate. Nobody makes new boards now.'],
  ['How an answer is checked', 'Every row and column has a list of footballers. A name is right when the footballer is on both lists. If one list misses a footballer, a right answer is refused, unless the AI check finds it in the game. A trophy needs a game he played on the way to it. Updates shows where the facts on the lists come from.'],
  ['When a board is blocked', 'With every update of the answers, each board is checked. A board fails when a square has too few answers, or when one side already says the other (La Liga winner and La Liga).'],
  ['How it gets better', 'Each morning we look at the right names the game refused in recent days. What our records prove is added. Before new answers go in, they are tried on the right names players typed: if one that was accepted would be refused, they do not go in. See Updates below.'],
  ['Every language', 'Every row, column and footballer must be written in all 12 languages of the game. Until it is, no update of the answers is switched on.'],
] as const;

function MiniBoard({ board, onOpen, enforced }: { board: GridBoard; onOpen: () => void; enforced: boolean }) {
  return (
    <button type="button" onClick={onOpen} aria-label={`Open board: ${board.rows.join(', ')} by ${board.columns.join(', ')}. ${stateLabel(board.state, enforced)}`} className={cn('hq-card flex w-full flex-col p-4 text-left transition hover:border-slate-400', FOCUS)}>
      <span className="flex w-full flex-wrap items-center justify-between gap-2 text-[12px] text-slate-600">
        <span>{packName(board.theme)} · {DIFFICULTY[board.difficulty] ?? board.difficulty}</span>
        <span className={cn('rounded-full px-2 py-0.5 font-medium', STATE[board.state].tone)}>{STATE[board.state].short}</span>
      </span>
      <span className="mt-3 grid w-full grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,1fr))] gap-1 text-[12px] leading-tight">
        <span />
        {board.columns.map((label, i) => <span key={i} className="flex items-end justify-center break-words pb-1 text-center font-medium text-slate-900">{label}</span>)}
        {board.rows.map((label, r) => (
          <span key={r} className="contents">
            <span className="flex items-center break-words pr-1 font-medium text-slate-900">{label}</span>
            {[0, 1, 2].map((c) => {
              const cell = r * 3 + c;
              return (
                <span key={c} className={cn('grid h-9 place-items-center rounded-md tabular-nums', board.pointless.includes(cell) ? 'bg-amber-100 font-semibold text-amber-900' : 'bg-slate-100 text-slate-700')}>
                  {board.cells[cell] ?? '–'}
                </span>
              );
            })}
          </span>
        ))}
      </span>
    </button>
  );
}

function TestAnswer({ boardId, cell }: { boardId: string; cell: number }) {
  const [text, setText] = useState('');
  const test = useMutation({
    mutationFn: () => ticTacToeApi.test(boardId, cell, text.trim()),
    onError: (error) => toast.error(errorMessage(error, 'Could not test that name.')),
  });
  const verdict = (r: GridTest): string => {
    if (r.accepted) return `Accepted: ${r.player}.`;
    if (r.ambiguous) return 'Several answers here share that name. The player is asked to type more.';
    if (r.player) return `Refused. ${r.player} is not on the list for ${r.lacks.join(' and ') || 'this square'}.`;
    if (r.sharedBy > 1) return `Refused. ${r.sharedBy} footballers have that name and none of them fits this square.`;
    return 'Refused. We do not know this name.';
  };
  return (
    <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); if (text.trim()) test.mutate(); }}>
      <label className={HQ_LABEL} htmlFor="ttt-test">Try a name in this square</label>
      <div className="flex gap-2">
        <input id="ttt-test" maxLength={100} className={cn(FIELD, 'min-w-0 flex-1')} value={text} onChange={(event) => { setText(event.target.value); test.reset(); }} placeholder="Type a footballer" autoComplete="off" />
        <Button size="sm" type="submit" disabled={test.isPending || !text.trim()}>{test.isPending ? <Loader2 className="size-4 animate-spin" /> : 'Check'}</Button>
      </div>
      {test.data && <p role="status" className={cn('rounded-lg px-3 py-2 text-sm', test.data.accepted ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900')}>{verdict(test.data)}</p>}
    </form>
  );
}

function BoardDetail({ id, onClose, enforced }: { id: string; onClose: () => void; enforced: boolean }) {
  const client = useQueryClient();
  const [cell, setCell] = useState(0);
  const [reason, setReason] = useState('');
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    top.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    top.current?.focus({ preventScroll: true });
  }, []);
  const query = useQuery({ queryKey: [KEY, 'board', id], queryFn: () => ticTacToeApi.board(id) });
  const board = query.data?.board;
  const flip = useMutation({
    // Keyed by board: a switch still on its way keeps the board locked even after it is closed and opened again.
    mutationKey: [KEY, 'switch', id],
    mutationFn: (target: GridBoard) => ticTacToeApi.switchBoard(target, target.state === 'off', target.state === 'off' ? 'Switched on again in HQ' : reason.trim()),
    onSuccess: async (_, target) => {
      toast.success(target.state === 'off' ? enforced ? 'Board switched back on. New games can get it again if its squares pass the checks and no day holds it.' : 'Board switched back on. New games can get it again unless a day holds it.' : target.state === 'daily' ? 'Switched off. Its day keeps it until the daily boards are filled again.' : 'New games will not get this board. A day that already holds it still plays it.');
      setReason('');
      // A read that started before the switch would bring the old state back: it is dropped, and every copy is read
      // again, open or not, before the board unlocks.
      await client.cancelQueries({ queryKey: [KEY, 'board', id] });
      await Promise.all([
        client.refetchQueries({ queryKey: [KEY, 'board', id], type: 'all' }),
        client.invalidateQueries({ predicate: (query) => query.queryKey[0] === KEY && !(query.queryKey[1] === 'board' && query.queryKey[2] === id) }),
      ]);
    },
    onError: (error) => toast.error(errorMessage(error, 'Could not change the board.')),
  });
  const switching = useIsMutating({ mutationKey: [KEY, 'switch', id] }) > 0;
  const frame = (children: React.ReactNode) => <div ref={top} tabIndex={-1} className="scroll-mt-20 outline-none">{children}</div>;
  if (query.isError && !board) return frame(<LoadErrorState error={query.error} fallback="Could not load the board." onRetry={() => void query.refetch()} />);
  if (!board) return frame(<Panel className="p-5 text-sm text-slate-600">Loading the board…</Panel>);
  const names = query.data?.squares[cell] ?? [];
  // Switching waits for the board to load again after a change, so a button never acts on an old state.
  const locked = switching || query.fetchStatus !== 'idle' || query.isError;
  return frame(
    <Panel className="p-4 sm:p-5" as="section" aria-label="Board">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
          <span className="font-semibold text-slate-950">{packName(board.theme)}</span>
          <span>· {DIFFICULTY[board.difficulty] ?? board.difficulty}</span>
          <span className={cn('rounded-full px-2 py-0.5 text-[12px] font-medium', STATE[board.state].tone)}>{stateLabel(board.state, enforced)}</span>
          {board.offReason && <span className="text-slate-600">{board.offReason}</span>}
        </div>
        <Button size="sm" variant="outline" onClick={onClose}>Close board</Button>
      </div>
      {query.isError && (
        <RefreshErrorBanner className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span>Could not refresh this board. Its state may be out of date, so it cannot be switched until it loads again.</span>
          <Button size="sm" variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>Try again</Button>
        </RefreshErrorBanner>
      )}
      {(board.blockedWhy?.length ?? 0) > 0 && (
        <ul className="mt-3 list-disc space-y-0.5 pl-5 text-sm text-red-700">{board.blockedWhy.map((why, i) => <li key={i}>{why}</li>)}</ul>
      )}
      <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid grid-cols-[minmax(0,1.1fr)_repeat(3,minmax(0,1fr))] gap-1.5 self-start text-[13px] leading-tight sm:text-sm">
          <span />
          {board.columns.map((label, i) => <span key={i} className="flex items-end justify-center break-words pb-1 text-center font-semibold text-slate-950">{label}</span>)}
          {board.rows.map((label, r) => (
            <div key={r} className="contents">
              <span className="flex items-center break-words pr-1 font-semibold text-slate-950">{label}</span>
              {[0, 1, 2].map((c) => {
                const index = r * 3 + c;
                const pointless = board.pointless.includes(index);
                return (
                  <button
                    key={c} type="button" aria-pressed={cell === index} aria-label={`${label} and ${board.columns[c]}: ${board.cells[index] === undefined ? 'answers not counted' : count(board.cells[index], 'answer', 'answers')}${pointless ? ', pointless square' : ''}`}
                    onClick={() => setCell(index)}
                    className={cn('flex min-h-20 flex-col items-center justify-center rounded-lg border px-1 py-2 transition', FOCUS,
                      pointless ? 'bg-amber-50 text-amber-900' : 'bg-slate-50 text-slate-900', cell === index ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-200 hover:border-slate-400')}
                  >
                    <span className="font-display text-xl font-semibold tabular-nums">{board.cells[index] ?? '–'}</span>
                    <span className="text-center text-[12px]">{pointless ? 'asks nothing' : board.cells[index] === 1 ? 'answer' : 'answers'}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="min-w-0 space-y-5">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-950">{board.rows[Math.floor(cell / 3)]} and {board.columns[cell % 3]}</h3>
            {board.pointless.includes(cell) && <p className="mt-1 text-sm text-amber-800">Nearly every footballer who fits one side fits the other, so the square asks nothing.</p>}
            <p className="mt-2 max-h-56 overflow-y-auto text-sm leading-relaxed text-slate-700">{names.length ? names.join(', ') : !board.judged ? 'Names are not shown: the answers do not cover this board.' : 'No answers stored for this square.'}</p>
          </div>
          {board.judged && <TestAnswer key={cell} boardId={board.id} cell={cell} />}
          <div className="space-y-2 border-t border-slate-100 pt-4">
            {board.state === 'off' ? (
              <Button size="sm" disabled={locked} onClick={() => flip.mutate(board)}>Let players get this board again</Button>
            ) : board.state === 'live' || board.state === 'daily' || !enforced ? (
              <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); if (!locked && reason.trim().length >= 3) flip.mutate(board); }}>
                <label className={HQ_LABEL} htmlFor="ttt-off">Stop giving this board to players</label>
                {board.state === 'daily' && <p className="text-sm text-slate-600">It belongs to a daily board. That day keeps it until a person fills the daily boards again.</p>}
                {(board.state === 'pointless' || board.state === 'unanswerable') && <p className="text-sm text-slate-600">It failed the check, but the game on this server still gives it to players.</p>}
                <div className="flex flex-wrap gap-2">
                  <input id="ttt-off" maxLength={500} className={cn(FIELD, 'min-w-0 flex-1')} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Say what is wrong with it" />
                  <Button size="sm" variant="outline" type="submit" disabled={locked || reason.trim().length < 3}>Switch board off</Button>
                </div>
              </form>
            ) : <p className="text-sm text-slate-600">New games do not get this board. A day that already holds it still plays it.</p>}
          </div>
        </div>
      </div>
    </Panel>,
  );
}

const share = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : '–');
const NIGHT: Record<GridNight['status'], { label: string; tone: string }> = {
  updated: { label: 'Answers updated', tone: 'bg-emerald-50 text-emerald-700' },
  nothing_new: { label: 'Nothing new to add', tone: 'bg-slate-100 text-slate-700' },
  stopped: { label: 'Stopped by a check', tone: 'bg-amber-50 text-amber-800' },
  failed: { label: 'Did not finish', tone: 'bg-red-50 text-red-700' },
};
const plus = (n: number, one: string, many: string) => `${n > 0 ? '+' : ''}${count(n, one, many)}`;
const CELL = 'px-4 py-2.5 text-right tabular-nums';

const dateTimeText = (at: string) => new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tbilisi' });

/** One morning in plain words. A night that did not finish has no numbers, never zeros. */
function morning(night: GridNight) {
  const none = night.status === 'failed';
  const added = [[night.playersAdded, 'footballer', 'footballers'], [night.factsAdded, 'fact', 'facts']] as const;
  const shown = added.filter(([n]) => n > 0).map(([n, one, many]) => count(n, one, many));
  return {
    typed: none ? '–' : night.rightTyped.toLocaleString(),
    inGame: none ? '–' : share(night.rightInGame, night.rightTyped),
    after: none ? '–' : share(night.rightAfter, night.rightTyped),
    was: !none && night.rightAfter !== night.rightBefore ? `was ${share(night.rightBefore, night.rightTyped)}` : null,
    better: !none && night.rightAfter > night.rightBefore,
    // The night does not count spellings: an update that added no footballer or fact added spellings.
    added: none ? ['–'] : shown.length ? shown : night.status === 'updated' ? ['Spellings only'] : ['Nothing'],
    waiting: none ? '–' : night.waiting.toLocaleString(),
  };
}

/** What the night read. The football records are rebuilt by hand, so their age is shown and turns amber after two weeks. */
function NightSources({ night }: { night: GridNight }) {
  const read = night.sources;
  const built = typeof read?.footballDb === 'string' && Number.isFinite(Date.parse(`${read.footballDb.slice(0, 10)}T12:00:00Z`)) ? read.footballDb.slice(0, 10) : null;
  const nights = read?.typedNights || null;
  if (!built && nights === null) return null;
  const age = built ? Math.round((Date.parse(`${night.night.slice(0, 10)}T12:00:00Z`) - Date.parse(`${built}T12:00:00Z`)) / 86_400_000) : null;
  const known = age !== null && Number.isFinite(age);
  return (
    <span className="mt-1 block max-w-72 text-[12px] text-slate-600">
      Read:{' '}
      {built && <span className={cn(known && age > 14 && 'font-medium text-amber-700')}>football records of {dateText(built)}{known && age > 0 && ` (${count(age, 'day', 'days')} old)`}</span>}
      {built && nights !== null && ' · '}
      {nights !== null && count(nights, 'day of typed names', 'days of typed names')}
    </span>
  );
}

function NightDay({ night }: { night: GridNight }) {
  return (
    <>
      <span className="block font-medium text-slate-950">{dateText(night.night)}</span>
      <span className={cn('mt-1 inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-medium', NIGHT[night.status].tone)}>{NIGHT[night.status].label}</span>
      {night.note && night.status !== 'failed' && <span className="mt-1 block max-w-72 text-[12px] text-slate-600">{night.note}</span>}
      <NightSources night={night} />
    </>
  );
}

const maybe = (n: number | null, one: string, many: string) => (n === null ? `– ${many}` : count(n, one, many));
const percent = (part: number | null, whole: number | null) => (part === null || !whole ? null : Math.round((part / whole) * 1000) / 10);
const PROOF: Record<keyof NonNullable<GridInUse['makeup']>['proofs'], string> = {
  records: 'Imported football facts', release: 'Original board lists', twin: 'Merged duplicate player records', other: 'Other',
};

function Bars({ rows, total }: { rows: Array<[string, number]>; total: number }) {
  return (
    <ul className="space-y-1.5">
      {rows.filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([label, n]) => (
        <li key={label} className="text-sm text-slate-700">
          <div className="flex justify-between gap-3"><span>{label}</span><span className="tabular-nums">{n.toLocaleString()} <span className="text-slate-500">({share(n, total)})</span></span></div>
          <div className="mt-1 h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-slate-700" style={{ width: `${total > 0 ? (n / total) * 100 : 0}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

/** The check a set passed before it went in: the same typed right names, judged by the old and by the new answers. */
function CheckLine({ check }: { check: GridRun | null }) {
  if (!check || !check.compared || check.rightTyped === null) {
    return <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">No check recorded for these answers. They were switched on by hand, or before checks were recorded.</p>;
  }
  const before = check.rightBefore ?? 0;
  const lost = check.lost ?? 0;
  if (check.rightTyped === 0) {
    return <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Checked {dateTimeText(check.ranAt)}, but no typed right name could be compared, so the check shows nothing.</p>;
  }
  return (
    <div className={cn('rounded-lg border px-4 py-3 text-sm', lost > 0 ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-900')}>
      <p className="font-medium">
        {lost > 0 ? `${count(lost, 'answer', 'answers')} accepted before failed the check.` : before > 0 ? `All ${count(before, 'answer', 'answers')} accepted before passed the check.` : 'None of these names was accepted before, so none could be lost.'}
      </p>
      <p className="mt-1">
        Before these answers went in ({dateTimeText(check.ranAt)}), {count(check.rightTyped, 'right name', 'right names')} players typed{check.typedNights ? ` over ${count(check.typedNights, 'night', 'nights')}` : ''} were judged again by the old and the new answers.
        The old ones accepted {before.toLocaleString()}; the new ones accept {(check.rightAfter ?? 0).toLocaleString()}.
        {check.skipped ? ` Another ${count(check.skipped, 'name', 'names')} could not be compared.` : ''}
      </p>
      <p className="mt-1 text-[13px] opacity-80">The check measures whether answers players had right stay accepted. It does not show that every accepted answer is right, or that every right answer is there.</p>
    </div>
  );
}

function InUse({ inUse }: { inUse: GridInUse }) {
  const rollout = inUse.rollout;
  const partial = rollout && (rollout.online < 100 || rollout.solo < 100 || rollout.daily < 100);
  return (
    <Section title="Answers in use" description="The set of answers new games are judged by, the check it went in with, and what its facts are made of. Games already running keep the set they started with.">
      <Panel className="space-y-5 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <span className="font-display text-base font-semibold text-slate-950">{inUse.activatedAt ? `Switched on ${dateTimeText(inUse.activatedAt)}` : 'In use'}</span>
          <span className="text-sm tabular-nums text-slate-700">{maybe(inUse.players, 'footballer', 'footballers')} · {maybe(inUse.facts, 'fact', 'facts')} · {maybe(inUse.names, 'spelling', 'spellings')}</span>
          <span className="w-full text-[12px] text-slate-500">{inUse.label}</span>
        </div>
        {!rollout ? <p className="text-sm text-red-700">No rollout is set: new games do not use these answers.</p>
          : rollout.online + rollout.solo + rollout.daily === 0 ? <p className="text-sm text-red-700">Rollout is 0% everywhere: new games do not use these answers.</p>
          : partial && <p className="text-sm text-amber-800">Set for part of new games only: online {rollout.online}%, solo {rollout.solo}%, daily {rollout.daily}%.</p>}
        <p className="text-[13px] text-slate-600">New games use them on boards these answers passed.</p>
        <CheckLine check={inUse.check} />
        {inUse.makeup ? (
          <div className="grid gap-6 md:grid-cols-2">
            <div><h3 className={HQ_LABEL}>How each fact got in</h3><div className="mt-2"><Bars total={inUse.makeup.total} rows={Object.entries(inUse.makeup.proofs).map(([key, n]) => [PROOF[key as keyof typeof PROOF], n])} /></div></div>
            <div><h3 className={HQ_LABEL}>What the facts are about</h3><div className="mt-2"><Bars total={inUse.makeup.total} rows={Object.entries(inUse.makeup.families).map(([key, n]) => [FAMILY[key] ?? key, n])} /></div></div>
            <p className="text-[13px] text-slate-600 md:col-span-2">Each fact (a footballer on a row or column list) is counted once, under the proof it was stored with.</p>
          </div>
        ) : <p className="text-sm text-slate-600">{TOO_SLOW}</p>}
      </Panel>
    </Section>
  );
}

function LiveChecks({ checks }: { checks: GridLiveChecks | null | undefined }) {
  const line = (label: string, value: string) => (
    <div className="flex justify-between gap-4 py-1.5 text-sm text-slate-700"><dt>{label}</dt><dd className="tabular-nums text-slate-950">{value}</dd></div>
  );
  return (
    <Section title={`AI check in games, last ${checks?.days ?? 7} days`} description="When a player types a name the answers do not hold, an AI check can accept it in the game. Ranked games accept only with a web source.">
      {!checks ? <EmptyState>Not available on this server yet.</EmptyState> : checks.total === 0 ? <EmptyState>No name was checked.</EmptyState> : (
        <Panel className="grid gap-x-8 px-5 py-3 md:grid-cols-3">
          <dl className="divide-y divide-slate-100">
            {line('Names checked', checks.total.toLocaleString())}
            {line('In ranked games', checks.ranked.toLocaleString())}
            {line('Said yes', checks.accepted.toLocaleString())}
            {line('Refused or no clear answer', (checks.refused + checks.unsure).toLocaleString())}
          </dl>
          <dl className="divide-y divide-slate-100">
            {line('Read by the AI', checks.byModel.toLocaleString())}
            {line('With a web search', checks.searched.toLocaleString())}
            {line('Decided by a checked career record', checks.byCareer.toLocaleString())}
            {checks.bySheet !== undefined && line('Decided by AI from a stored career page', checks.bySheet.toLocaleString())}
            {line('Reused an earlier decision', checks.cached.toLocaleString())}
          </dl>
          <dl className="divide-y divide-slate-100">
            {line('Still running', checks.pending.toLocaleString())}
            {line('No answer in time', checks.timeout.toLocaleString())}
            {line('Check not available', checks.unavailable.toLocaleString())}
            {line('Accepted AI yes, waiting for a person', `${checks.awaitingReview.toLocaleString()} of ${checks.modelYes.toLocaleString()}`)}
          </dl>
          {(checks.confirmed > 0 || checks.overturned > 0) && <p className={cn('pt-2 text-sm md:col-span-3', checks.overturned > 0 ? 'text-amber-800' : 'text-slate-700')}>A person confirmed {checks.confirmed.toLocaleString()} AI yes and overturned {checks.overturned.toLocaleString()}.</p>}
        </Panel>
      )}
    </Section>
  );
}

const RUN_KIND: Record<GridRun['kind'], string> = { nightly: 'Morning update', sweep: 'Big update' };

/** Only updates that went in, each measured on its own names before and after. Stopped ones stay in the run list. */
function Trend({ runs }: { runs: GridRun[] }) {
  const points = runs.filter((run) => run.compared && run.status === 'updated').reverse().map((run) => ({
    when: `${dateTimeText(run.ranAt)} · ${RUN_KIND[run.kind]}`, names: run.rightTyped,
    before: percent(run.rightBefore, run.rightTyped), after: percent(run.rightAfter, run.rightTyped), inGame: percent(run.rightInGame, run.rightTyped),
  }));
  if (points.length < 2) return null;
  return (
    <Section title="Updates that went in" description="Each point is one update. Its check judged the right names players typed again: the share accepted in the game, by the answers before the update, and after it. Each update checks its own set of names.">
      <Panel className="h-64 p-4">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey="when" tick={false} />
            <YAxis domain={['auto', 100]} unit="%" tick={{ fontSize: 12, fill: '#475569' }} width={48} />
            <Tooltip formatter={(value) => `${value}%`} labelFormatter={(label, items) => `${label} · ${Number(items?.[0]?.payload?.names ?? 0).toLocaleString()} names`} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Line type="monotone" dataKey="inGame" name="In the game" stroke="#94a3b8" strokeWidth={2} dot={{ r: 2 }} />
            <Line type="monotone" dataKey="before" name="Before the update" stroke="#475569" strokeWidth={2} dot={{ r: 2 }} />
            <Line type="monotone" dataKey="after" name="After the update" stroke="#047857" strokeWidth={2} dot={{ r: 2 }} />
          </LineChart>
        </ResponsiveContainer>
      </Panel>
    </Section>
  );
}

function Runs({ runs }: { runs: GridRun[] }) {
  return (
    <Section title="Recent update runs" description="Newest first: morning updates and big ones. A run checks its new answers on the right names players typed; only answers that pass go in. For a stopped run, the numbers are those of answers that never went in.">
      <Panel className="divide-y divide-slate-100">
        {runs.map((run) => {
          const measured = run.compared && run.rightTyped !== null;
          return (
            <div key={run.id} className="flex flex-wrap items-baseline gap-x-6 gap-y-1 px-4 py-3 text-sm text-slate-700">
              <span className="min-w-56 font-medium text-slate-950">{dateTimeText(run.ranAt)}
                <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[12px] font-medium text-slate-700">{RUN_KIND[run.kind]}</span>
                <span className={cn('ml-1 rounded-full px-2 py-0.5 text-[12px] font-medium', NIGHT[run.status].tone)}>{NIGHT[run.status].label}</span>
              </span>
              <span className="tabular-nums">{measured ? `${run.rightTyped!.toLocaleString()} right names judged again: ${share(run.rightBefore ?? 0, run.rightTyped!)} before, ${share(run.rightAfter ?? 0, run.rightTyped!)} ${run.status === 'updated' ? 'after' : 'with the stopped answers'}` : 'No new answers were compared'}</span>
              {measured && <span className={cn('tabular-nums font-medium', run.lost ? 'text-red-700' : 'text-emerald-700')}>{run.lost ? `${run.lost.toLocaleString()} lost` : '0 lost'}</span>}
              {(run.playersAdded > 0 || run.factsAdded > 0) && <span className="tabular-nums">{[[run.playersAdded, 'footballer', 'footballers'], [run.factsAdded, 'fact', 'facts']].filter(([n]) => (n as number) > 0).map(([n, one, many]) => plus(n as number, one as string, many as string)).join(', ')}{run.status === 'updated' ? '' : ' (not in use)'}</span>}
              {run.note && run.status !== 'failed' && <span className="w-full text-[12px] text-slate-600">{run.note}</span>}
            </div>
          );
        })}
      </Panel>
    </Section>
  );
}

/** A change is "the same size" only when all three counts were recorded and none moved. */
function addedText(added: NonNullable<GridUpdate['added']>): string {
  const parts = [[added.players, 'footballer', 'footballers'], [added.facts, 'fact', 'facts'], [added.names, 'spelling', 'spellings']] as const;
  const moved = parts.filter(([n]) => n !== null && n !== 0).map(([n, one, many]) => plus(n as number, one, many));
  if (moved.length > 0) return moved.join(', ');
  return parts.some(([n]) => n === null) ? 'Change not fully recorded' : 'Same size as before';
}

function Updates() {
  const query = useQuery({ queryKey: [KEY, 'updates'], queryFn: ticTacToeApi.updates });
  const data = query.data;
  if (query.isError && !data) return <LoadErrorState error={query.error} fallback="Could not load the updates." onRetry={() => void query.refetch()} />;
  if (!data) return <p className="text-sm text-slate-600">Loading…</p>;
  const runs = data.runs ?? [];
  return (
    <div className="space-y-9">
      {query.isError && <RefreshErrorBanner />}
      {data.inUse ? <InUse inUse={data.inUse} /> : data.inUse === null && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">No set of answers is switched on. Games fall back to each board&apos;s own answer list where they can.</p>}
      <Trend runs={runs} />
      {runs.length > 0 && <Runs runs={runs} />}
      {'liveChecks' in data && <LiveChecks checks={data.liveChecks} />}
      <Section title="Day by day" description="One row a day, for the answers in use at the end of it: of the right names players typed in recent nights, how many the game accepted when they were typed, and how many the answers accept after that day's update. A stopped update leaves the old answers' numbers.">
        {data.late && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">The morning check did not run.{data.lastNightlyAt ? ` The last one ran ${dateTimeText(data.lastNightlyAt)}.` : data.lastNightlyAt === undefined && data.nights[0] ? ` The last one was ${dateText(data.nights[0].night)}.` : ''}</div>}
        {data.nightly === false && data.nights.length > 0 && <p className="text-sm text-slate-600">No morning update that added answers is recorded on this server yet. Rows here may come from big updates.</p>}
        {data.nights.length === 0 ? <EmptyState>The morning check has not run yet.</EmptyState> : (
          <>
            <Panel className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200"><tr className={HQ_LABEL}><th className="px-4 py-2.5">Day</th><th className={CELL}>Right names typed</th><th className={CELL}>Accepted in the game</th><th className={CELL}>After this update</th><th className={CELL}>Added</th><th className={CELL}>Waiting for proof</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {data.nights.map((night) => {
                    const m = morning(night);
                    return (
                      <tr key={night.night} className="align-top text-slate-700">
                        <td className="px-4 py-2.5"><NightDay night={night} /></td>
                        <td className={CELL}>{m.typed}</td>
                        <td className={CELL}>{m.inGame}</td>
                        <td className={cn(CELL, 'font-semibold', m.better ? 'text-emerald-700' : 'text-slate-950')}>{m.after}{m.was && <span className="block text-[12px] font-normal text-slate-600">{m.was}</span>}</td>
                        <td className={CELL}>{m.added.map((line) => <span key={line} className="block">{line}</span>)}</td>
                        <td className={CELL}>{m.waiting}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Panel>
            <Panel className="divide-y divide-slate-100 md:hidden">
              {data.nights.map((night) => {
                const m = morning(night);
                return (
                  <div key={night.night} className="space-y-2 px-4 py-3 text-sm text-slate-700">
                    <NightDay night={night} />
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 tabular-nums">
                      <dt>Right names typed</dt><dd className="text-right">{m.typed}</dd>
                      <dt>Accepted in the game</dt><dd className="text-right">{m.inGame}</dd>
                      <dt>After this update</dt><dd className={cn('text-right font-semibold', m.better ? 'text-emerald-700' : 'text-slate-950')}>{m.after}{m.was && <span className="block text-[12px] font-normal text-slate-600">{m.was}</span>}</dd>
                      <dt>Added</dt><dd className="text-right">{m.added.join(', ')}</dd>
                      <dt>Waiting for proof</dt><dd className="text-right">{m.waiting}</dd>
                    </dl>
                  </div>
                );
              })}
            </Panel>
          </>
        )}
      </Section>
      <Section title="Recent answer sets" description="Sets of answers players were judged by, newest first, each at the time it was last switched on. A morning update only adds; an older full rebuild could also take out.">
        {data.versions.length === 0 ? <EmptyState>No set of answers has been in use yet.</EmptyState> : (
        <Panel className="divide-y divide-slate-100">
          {data.versions.map((version) => (
            <div key={version.label} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-3 text-sm text-slate-700">
              <span className="font-medium text-slate-950">{dateTimeText(version.at)} {version.active && <span className="ml-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[12px] font-medium text-emerald-700">In use</span>} {version.nightly && <span className="ml-1 rounded-full bg-sky-50 px-2 py-0.5 text-[12px] font-medium text-sky-800">Morning check</span>}</span>
              <span className="tabular-nums">{maybe(version.players, 'footballer', 'footballers')} · {maybe(version.facts, 'fact', 'facts')} · {maybe(version.names, 'spelling', 'spellings')}</span>
              {version.added && (
                <span className="w-full text-[13px] tabular-nums text-slate-600">
                  {addedText(version.added)}
                </span>
              )}
            </div>
          ))}
        </Panel>
        )}
      </Section>
    </div>
  );
}

/** The state filter: a board state, or in-play boards that have a pointless square. */
type BoardFilter = GridBoardState | 'live-pointless' | '';
const filterQuery = (filter: BoardFilter): Pick<GridBoardsQuery, 'state' | 'pointless'> =>
  filter === 'live-pointless' ? { state: 'live', pointless: true } : { state: filter || undefined };

function Boards({ overview, open, onOpen, state, setState }: { overview: GridOverview; open: string | null; onOpen: (id: string | null) => void; state: BoardFilter; setState: (state: BoardFilter) => void }) {
  const [theme, setTheme] = useState('');
  const [q, setQ] = useState('');
  const search = useDeferredValue(q);
  const [page, setPage] = useState(0);
  const filters: GridBoardsQuery = { theme: theme || undefined, ...filterQuery(state), q: search.trim() || undefined, limit: PAGE_SIZE, offset: page * PAGE_SIZE };
  const same = JSON.stringify({ ...filters, offset: 0 });
  const query = useQuery({
    queryKey: [KEY, 'boards', filters], queryFn: () => ticTacToeApi.boards(filters),
    // The last page stays on screen while the next one loads, never the results of other filters.
    placeholderData: (before, previous) => (previous && JSON.stringify({ ...(previous.queryKey[2] as GridBoardsQuery), offset: 0 }) === same ? before : undefined),
  });
  const inState = (key: GridBoardState) => (key === 'pointless' ? overview.withPointless : overview.packs.reduce((sum, pack) => sum + pack[key], 0));
  const total = query.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // A shorter list after a board is switched off: back to its last page, never an empty page with no way back.
  const settled = query.data && !query.isPlaceholderData;
  const stale = query.isPlaceholderData || q.trim() !== search.trim();
  if (settled && page >= pages) setPage(pages - 1);
  const reset = () => { setPage(0); onOpen(null); };
  return (
    <Section title="Boards" count={query.data ? total : undefined} description="The number in a square is how many footballers are right there. Open a board to see their names and to try one.">
      <div className="flex flex-wrap gap-2">
        <select aria-label="Pack" className={FIELD} value={theme} onChange={(event) => { setTheme(event.target.value); reset(); }}>
          <option value="">All packs</option>
          {overview.packs.map((pack) => <option key={pack.theme} value={pack.theme}>{packName(pack.theme)} ({pack.boards})</option>)}
        </select>
        <select aria-label="State" className={FIELD} value={state} onChange={(event) => { setState(event.target.value as BoardFilter); reset(); }}>
          <option value="">In play and blocked</option>
          {(Object.keys(STATE) as GridBoardState[]).map((key) => <option key={key} value={key}>{key === 'pointless' ? 'Has a pointless square' : stateLabel(key, overview.checksEnforced !== false)} ({inState(key)})</option>)}
          <option value="live-pointless">In play, with a pointless square ({overview.liveWithPointless})</option>
        </select>
        <input aria-label="Search rows and columns" type="search" maxLength={80} className={cn(FIELD, 'min-w-56 flex-1')} value={q} onChange={(event) => { setQ(event.target.value); reset(); }} placeholder="Search rows and columns, like Nigeria Premier League" />
      </div>
      {open && <BoardDetail key={open} id={open} enforced={overview.checksEnforced !== false} onClose={() => onOpen(null)} />}
      {query.isError && !query.data ? <LoadErrorState error={query.error} fallback="Could not load the boards." onRetry={() => void query.refetch()} />
        : !query.data ? <p className="text-sm text-slate-600">Loading…</p>
        : (
          <div className="space-y-3">
            <p role="status" className="sr-only">{stale ? 'Loading boards…' : ''}</p>
            <div aria-busy={stale} className="space-y-3">
            {query.isError && <RefreshErrorBanner />}
            {total === 0 && settled ? <EmptyState>No board matches.</EmptyState> : (
              <div inert={stale || undefined} className={cn('grid gap-3 md:grid-cols-2 2xl:grid-cols-3', stale && 'pointer-events-none opacity-60')}>
                {query.data.boards.map((board) => <MiniBoard key={board.id} board={board} enforced={overview.checksEnforced !== false} onOpen={() => onOpen(board.id)} />)}
              </div>
            )}
            {pages > 1 && (
              <div className="flex items-center justify-center gap-3 text-sm text-slate-700">
                <Button size="sm" variant="outline" disabled={stale || page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
                <span className="tabular-nums">{stale ? `Loading page ${page + 1}…` : `Page ${page + 1} of ${pages}`}</span>
                <Button size="sm" variant="outline" disabled={stale || page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</Button>
              </div>
            )}
            </div>
          </div>
        )}
    </Section>
  );
}

function Refused() {
  const query = useQuery({ queryKey: [KEY, 'refused'], queryFn: ticTacToeApi.refused });
  const [all, setAll] = useState(false);
  const data = query.data;
  if (query.isError && !data) return <LoadErrorState error={query.error} fallback="Could not load the refused answers." onRetry={() => void query.refetch()} />;
  if (!data) return <p className="text-sm text-slate-600">Loading…</p>;
  const found = data.doubts?.rows ?? [];
  const hit = found.some((row) => (row.refused ?? 0) > 0);
  const doubts = all ? found : found.slice(0, DOUBTS_SHOWN);
  return (
    <div className="space-y-9">
      {query.isError && <RefreshErrorBanner />}
      <p className="text-sm text-slate-700">The morning check adds what our records prove. Updates shows how many.</p>
      <Section title="Our lists disagree" count={data.doubts?.total} countTone={hit ? 'attention' : 'neutral'} description="These footballers are on a club’s list, and nearly everyone from that club is on the league’s list, but they are not. Some are true (no league game played). The rest are missing answers.">
        {!data.doubts ? <EmptyState>{TOO_SLOW}</EmptyState> : found.length === 0 ? <EmptyState>Nothing to check.</EmptyState> : (
          <Panel className="divide-y divide-slate-100">
            {doubts.map((row, i) => (
              <p key={`${i}-${row.player}`} className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 py-2.5 text-sm text-slate-700">
                <span><span className="font-semibold text-slate-950">{row.player}</span> is listed at {row.has} but not in {row.lacks}</span>
                {row.refused === null ? <span className="text-slate-500">refusals not counted</span> : row.refused > 0 && <span className="font-medium text-amber-800">refused {times(row.refused)} in squares that ask for {row.lacks}</span>}
              </p>
            ))}
            {found.length > DOUBTS_SHOWN && (
              <div className="px-4 py-2.5"><Button size="sm" variant="outline" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show ${found.length === data.doubts.total ? 'all' : 'the first'} ${found.length}`}</Button></div>
            )}
          </Panel>
        )}
      </Section>
      <Section title="Short names we do not accept" count={data.shortNames?.length} countTone="attention" description={`Typed and refused in the last ${data.days} days, while a footballer with that word in the name was right.`}>
        {!data.shortNames ? <EmptyState>{TOO_SLOW}</EmptyState> : data.shortNames.length === 0 ? <EmptyState>None in the last {data.days} days.</EmptyState> : (
          <Panel className="divide-y divide-slate-100">
            {data.shortNames.map((row, i) => (
              <p key={`${i}-${row.typed}`} className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 py-2.5 text-sm text-slate-700">
                <span>“<span className="font-semibold text-slate-950">{row.typed}</span>” could mean {row.player}</span><span>{times(row.times)}</span>
              </p>
            ))}
          </Panel>
        )}
      </Section>
      <Section title="Refused most" description={`Names we know that did not fit, last ${data.days} days. Most are honest mistakes. Look for one you know is right.`}>
        {!data.most ? <EmptyState>{TOO_SLOW}</EmptyState> : data.most.length === 0 ? <EmptyState>No footballer we know was refused for a missing condition in the last {data.days} days.</EmptyState> : (
          <Panel className="divide-y divide-slate-100">
            {data.most.map((row, i) => (
              <p key={`${i}-${row.player}`} className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 py-2.5 text-sm text-slate-700">
                <span><span className="font-semibold text-slate-950">{row.player}</span> is not on the list for <span className="font-medium text-slate-900">{row.lacks}</span> (with {row.withLabel})</span><span>{people(row.people)}</span>
              </p>
            ))}
          </Panel>
        )}
      </Section>
    </div>
  );
}

function Conditions({ gaps, setGaps }: { gaps: boolean; setGaps: (gaps: boolean) => void }) {
  const query = useQuery({ queryKey: [KEY, 'conditions'], queryFn: ticTacToeApi.conditions });
  const [q, setQ] = useState('');
  const [family, setFamily] = useState('');
  const unnamed = query.data?.unnamed ?? [];
  const unnamedTotal = query.data?.unnamedTotal ?? unnamed.length;
  const rows = (query.data?.conditions ?? []).filter((row) => (!gaps || row.missing.length > 0) && (!family || row.family === family) && row.label.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Section title="Rows and columns" count={query.data ? rows.length : undefined} description="Everything a board can ask, how many footballers are on its list, and how many boards use it.">
      <div className="flex flex-wrap gap-2">
        <select aria-label="Kind" className={FIELD} value={family} onChange={(event) => setFamily(event.target.value)}>
          <option value="">All kinds</option>
          {Object.entries(FAMILY).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <input aria-label="Search" type="search" className={cn(FIELD, 'min-w-56 flex-1')} value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search, like Arsenal" />
        <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={gaps} onChange={(event) => setGaps(event.target.checked)} /> Missing a language</label>
      </div>
      {query.isError && query.data && <RefreshErrorBanner />}
      {query.isError && !query.data ? <LoadErrorState error={query.error} fallback="Could not load the rows and columns." onRetry={() => void query.refetch()} />
        : !query.data ? <p className="text-sm text-slate-600">Loading…</p>
        : rows.length === 0 ? (gaps && unnamed.length > 0 ? null : <EmptyState>Nothing matches.</EmptyState>)
        : (
          <Panel className="max-h-[70vh] overflow-auto">
            <table className="w-full min-w-[440px] text-left text-sm">
              <thead className="sticky top-0 border-b border-slate-200 bg-white shadow-[0_1px_0_#e2e8f0]"><tr className={HQ_LABEL}><th className="px-4 py-2.5">Row or column</th><th className="px-4 py-2.5">Kind</th><th className="px-4 py-2.5 text-right">Footballers</th><th className="px-4 py-2.5 text-right">Boards</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="text-slate-700">
                    <td className="px-4 py-2 font-medium text-slate-950">{row.label}{row.missing.length > 0 && <span className="block text-[12px] text-amber-800">Missing in {languages(row.missing)}</span>}</td><td className="px-4 py-2">{FAMILY[row.family] ?? row.family}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{row.players === null ? <span className="text-amber-800">Not linked</span> : row.players.toLocaleString()}</td><td className="px-4 py-2 text-right tabular-nums">{row.boards.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        )}
      {gaps && unnamed.length > 0 && (
        <Panel className="divide-y divide-slate-100">
          <h3 className="px-4 py-2.5 font-display text-base font-semibold text-slate-950">Footballers missing a language{unnamedTotal > unnamed.length && <span className="ml-2 text-sm font-normal text-slate-600">the first {unnamed.length.toLocaleString()} of {unnamedTotal.toLocaleString()}</span>}</h3>
          {unnamed.map((row, i) => (
            <p key={`${i}-${row.player}`} className="flex flex-wrap justify-between gap-x-4 px-4 py-2.5 text-sm text-slate-700"><span className="font-medium text-slate-950">{row.player}</span><span>{languages(row.missing)}</span></p>
          ))}
        </Panel>
      )}
    </Section>
  );
}

function Days({ overview, onOpen }: { overview: GridOverview; onOpen: (id: string) => void }) {
  return (
    <Section title="Daily boards" count={overview.days.length} description="One board a day, the same for everyone. A person picks more with a script when these run out.">
      {overview.days.length === 0 ? <EmptyState>No daily board is stored from today on.</EmptyState> : (
        <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {overview.days.map((day) => (
            <button key={day.day} type="button" disabled={day.state === null || !day.boardId} title={retiredDay(day) ? 'A board from an older set, still played on this day' : undefined} onClick={() => day.boardId && onOpen(day.boardId)} className={cn('hq-card px-3 py-2.5 text-left text-sm text-slate-900 transition enabled:hover:border-slate-400 disabled:cursor-default disabled:opacity-60', FOCUS)}>
              <span className="font-medium">{dateText(day.day)}</span>
              {retiredDay(day) && <span className="block text-[12px] text-slate-600">From an older release, still played</span>}
              {badDay(day) && (
                <span className="block text-[12px] font-medium text-amber-800">
                  {day.reserved ? 'Held, not published: players do not get it' : day.state === null ? 'Board not found' : day.state === 'off' ? 'Switched off, still set for this day' : day.state === 'unanswerable' ? 'Failed the answer check' : 'Has a pointless square'}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </Section>
  );
}

export default function TicTacToePage() {
  const [tab, setTab] = useState<Tab>('updates');
  const [open, setOpen] = useState<string | null>(null);
  const [state, setState] = useState<BoardFilter>('');
  const [onlyGaps, setOnlyGaps] = useState(false);
  // A shortcut starts its list afresh: other filters, the search and the page go back to none.
  const [fresh, setFresh] = useState(0);
  const query = useQuery({ queryKey: [KEY, 'overview'], queryFn: ticTacToeApi.overview });
  const data = query.data;
  return (
    <div className={HQ_PAGE}>
      <PageHeader
        eyebrow={<Link href="/hq/content" className="inline-flex items-center gap-1 hover:text-white"><ArrowLeft className="size-3.5" /> Content</Link>}
        title="Tic Tac Toe"
        description={data ? `${data.players.toLocaleString()} footballers on ${data.conditions} lists.${data.answersUpdatedAt ? ` Answers last updated ${dateTimeText(data.answersUpdatedAt)}.` : ''}` : 'Every board, its answers, and what was refused.'}
      />
      {query.isError && !query.data ? (
          <>
            <LoadErrorState error={query.error} fallback="Could not load Tic Tac Toe." onRetry={() => void query.refetch()} />
            {/* The update history does not need answers in use: with none switched on, it is what shows why. */}
            <Updates />
          </>
        )
        : !data ? <p className="text-sm text-slate-600">Loading…</p>
        : (
          <>
            <Numbers data={data} />
            {data.checksEnforced === false && (
              <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                The game on this server does not use the answer check yet: boards marked as failing it or with a pointless square are still given to players. Only boards switched off are kept back.
              </div>
            )}
            {data.liveWithPointless > 0 && (
              <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <span className="min-w-0 flex-1">{count(data.liveWithPointless, 'board in play has', 'boards in play have')} a pointless square. {data.checksEnforced === false ? 'The game here still gives them to players.' : 'The next update of the answers stops them.'} You can switch one off now.</span>
                <Button size="sm" variant="outline" onClick={() => { setTab('boards'); setOpen(null); setState('live-pointless'); setFresh((n) => n + 1); }}>Show them</Button>
              </div>
            )}
            {(data.untranslated.conditions > 0 || data.untranslated.players > 0) && (
              <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <span className="min-w-0 flex-1">Not written in every language: {count(data.untranslated.conditions, 'row or column', 'rows and columns')} and {count(data.untranslated.players, 'footballer', 'footballers')}.</span>
                <Button size="sm" variant="outline" onClick={() => { setOnlyGaps(true); setTab('conditions'); setOpen(null); setFresh((n) => n + 1); }}>Show them</Button>
              </div>
            )}
            <Panel className="grid gap-5 p-5 md:grid-cols-2 xl:grid-cols-5">
              {HOW.map(([title, text]) => (
                <div key={title}><h2 className="font-display text-base font-semibold text-slate-950">{title}</h2><p className="mt-1 text-sm leading-relaxed text-slate-700">{text}{title === 'When a board is blocked' && (data.checksEnforced === false ? ' The game here still gives failing boards to players; switch one off to stop it.' : ' New games do not get a failing board.') + ' A day that already holds one still plays it; Daily boards shows which to replace.'}</p></div>
              ))}
            </Panel>
            {query.isError && <RefreshErrorBanner />}
            <div role="group" aria-label="Parts of this page" className="flex flex-wrap gap-2">
              {TABS.map(([key, label]) => (
                <button key={key} type="button" aria-pressed={tab === key} onClick={() => { setTab(key); setOpen(null); }}
                  className={cn('inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition', FOCUS, tab === key ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:ring-slate-400')}>
                  {label}{key === 'days' && data.days.some(badDay) && <CountPill n={data.days.filter(badDay).length} tone="attention" />}
                  {key === 'days' && data.days.some(badDay) && <span className="sr-only">to replace</span>}
                </button>
              ))}
            </div>
            {tab === 'updates' && <Updates />}
            {tab === 'boards' && <Boards key={fresh} overview={data} open={open} onOpen={setOpen} state={state} setState={setState} />}
            {tab === 'refused' && <Refused />}
            {tab === 'conditions' && <Conditions key={fresh} gaps={onlyGaps} setGaps={setOnlyGaps} />}
            {tab === 'days' && <Days overview={data} onOpen={(id) => { setTab('boards'); setOpen(id); }} />}
          </>
        )}
    </div>
  );
}
