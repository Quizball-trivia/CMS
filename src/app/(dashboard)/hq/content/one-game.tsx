'use client';

import { useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, ChevronDown, ChevronRight, Loader2, Search } from 'lucide-react';
import { useHarnessGameItems, useHarnessGameLine, useHarnessGameLines } from '@/hooks';
import { formatRelative } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessGameLineDetail, HarnessOverview, HarnessShelf } from '@/types';
import { Button } from '@/components/ui/button';
import { EmptyState, LoadErrorState, Panel, RefreshErrorBanner } from '../hq-ui';
import { AgentPanel } from './agent-panel';
import { everybody } from './agents-team';
import { agentName, boardOf, firstGroup, HowMade, isCalendar, isJudged, Lane, MadeChart, sizeOf } from './each-game';
import { Fold } from './fold';
import { GameSwitches } from './game-switches';
import { TeamMarks } from './marks';
import { fillWord, daysOf, inGame, n, newLately, newToday, some, type Days } from './numbers';
import { listed, playName } from './play';
import { QualityPanel, shareText } from './quality';
import { useSwitches } from './switches';
import { PageTop, type Tone, type TitlePart } from './top';
import { isKickOffCopy } from './take-out';
import { useFillNow } from './use-desk';
import { useHq } from './use-hq';
import { useWay } from './use-way';
import { Way, WorkWindow, type Work } from './way';
import { firstStep, type WayKey } from './way-plan';

// HQ → Content → Games → one game: its way from source to player, then what is in it, and the rest closed below.

const upper = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

const FIELD = 'h-10 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand';
const ROWS = 10;

interface Pick { shelf: string; group: string | null; /** Asked for again: the list starts anew, whatever was chosen in it since. */ press?: number }
function InTheGame({ game, pick, onPick }: { game: HarnessGameLineDetail; pick: Pick | null; onPick: (p: Pick) => void }) {
  const at = pick?.shelf;
  // What the editor said is opened from "How good they are".
  const shelves = game.shelves.filter((s) => !isJudged(s) || s.key === at);
  const shelf = game.shelves.find((s) => s.key === at) ?? game.shelves[0];
  if (!shelf) return <EmptyState>HQ cannot show what is in this game.</EmptyState>;
  return (
    <div className="space-y-3">
      {shelves.length > 1 && (
        <div role="group" aria-label="What to look at" className="flex flex-wrap gap-1.5">
          {shelves.map((s) => (
            <button key={s.key} type="button" aria-pressed={shelf.key === s.key} onClick={() => onPick({ shelf: s.key, group: null })} className={cn('min-h-9 rounded-lg border px-3 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-brand', shelf.key === s.key ? 'border-slate-950 bg-slate-950 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-slate-500')}>
              {s.title} <span className="ml-1 tabular-nums opacity-70">{n(isJudged(s) || isCalendar(s) ? sizeOf(s) : s.groups.reduce((t, g) => t + g.live, 0))}</span>
            </button>
          ))}
        </div>
      )}
      <Items key={`${shelf.key}:${pick?.group ?? ''}:${pick?.press ?? 0}`} game={game} shelf={shelf} start={pick?.group ?? null} />
    </div>
  );
}

function Items({ game, shelf, start }: { game: HarnessGameLineDetail; shelf: HarnessShelf; /** The group to open with. */ start: string | null }) {
  const [group, setGroup] = useState(() => start ?? firstGroup(shelf));
  const [text, setText] = useState('');
  const [most, setMost] = useState(ROWS);
  const [open, setOpen] = useState<number | null>(null);
  const q = text.trim().length >= 3 ? text.trim() : undefined;
  const first = game.first?.shelf === shelf.key && game.first.group === group && !q ? { ...game.first, at: game.at } : undefined;
  const items = useHarnessGameItems(game.key, shelf.key, { group: group || undefined, q }, first);
  const calendar = isCalendar(shelf);
  const [live, off] = shelf.groups.reduce(([a, b], g) => [a + g.live, b + g.off], [0, 0]);
  // A calendar holds only its days; what the editor said is about all of them.
  const mixed = off > 0 && !calendar && !isJudged(shelf);
  const [removed, setRemoved] = useState(false);
  const onlyLive = mixed && !removed;
  const list = (items.data?.pages.flatMap((p) => p.items) ?? []).filter((i) => !onlyLive || i.live);
  const chosen = shelf.groups.find((g) => g.key === group);
  // How many of a search are taken out is not told.
  const total = onlyLive && !q ? (chosen ? chosen.live : live) : items.data?.pages[0]?.total ?? 0;
  const counted = !onlyLive || !q;
  const show = (i: number) => { setOpen(i); if (i >= list.length - 2 && items.hasNextPage && !items.isFetchingNextPage) void items.fetchNextPage(); };
  const at = open === null ? undefined : list[open];
  const work: Work | null = at ? { id: at.id, at: at.madeAt ?? '', title: at.title, verdict: at.live ? `${playName(game)}: in the game` : `${playName(game)}: removed from the game`, tone: 'plain', why: '', item: at, game: game.key, shelf: at.shelf ?? shelf.key, by: at.madeBy || game.makers.map((m) => m.name).join(', '), word: boardOf(at) ? 'board' : shelf.item[0] === 'part' ? 'puzzle' : shelf.item[0] } : null;
  const more = () => { if (most >= list.length && items.hasNextPage) void items.fetchNextPage(); setMost((m) => m + 20); };
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {shelf.groups.length > 1 && (
          <select aria-label={upper(shelf.group[0])} value={group} onChange={(e) => { setGroup(e.target.value); setMost(ROWS); }} className={cn(FIELD, 'max-w-full px-3 max-sm:w-full')}>
            {!calendar && !isJudged(shelf) && <option value="">All {n(shelf.groups.length)} {shelf.group[1]}</option>}
            {shelf.groups.map((g) => <option key={g.key} value={g.key}>{upper(g.name)}{calendar ? (g.note ? ` (${g.note})` : '') : ` (${n(removed ? g.live + g.off : g.live)})`}</option>)}
          </select>
        )}
        {shelf.search && (
          <label className="relative block max-sm:w-full sm:w-60">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" aria-hidden />
            <input type="search" value={text} onChange={(e) => { setText(e.target.value); setMost(ROWS); }} placeholder={`Search ${shelf.item[1]}`} aria-label={`Search ${shelf.item[1]}`} className={cn(FIELD, 'w-full pl-9 pr-3 placeholder:text-slate-500')} />
          </label>
        )}
        {items.data && counted && (q || group || shelf.groups.length < 2) && <span role="status" className="text-[13px] tabular-nums text-slate-600">{n(total)} {shelf.item[total === 1 ? 0 : 1]}{onlyLive ? ' in the game' : ''}</span>}
        {mixed && (
          <label className="flex min-h-9 items-center gap-2 text-[13px] text-slate-700 sm:ml-3">
            <input type="checkbox" checked={removed} onChange={(e) => { setRemoved(e.target.checked); setOpen(null); }} className="h-4 w-4 accent-slate-950" />Include {n(off)} removed
          </label>
        )}
        {shelf.href && <Button asChild size="sm" variant="outline" className="ml-auto h-9"><Link href={shelf.href}>Add or edit</Link></Button>}
      </div>
      {items.isPending ? <Panel className="flex min-h-[36rem] items-start gap-2 px-4 py-5 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />Loading…</Panel>
        : items.isError && list.length === 0 ? <LoadErrorState error={items.error} fallback="These could not be loaded" onRetry={() => void items.refetch()} />
        : list.length === 0 ? <EmptyState>{q ? `Nothing with “${q}”.` : 'Nothing here.'}</EmptyState>
        : (
          <Panel className="overflow-hidden">
            <ul className="divide-y divide-slate-100">
              {list.slice(0, most).map((i, k) => {
                const right = i.lines.filter((l) => l.mark === 'right');
                const answer = right.length === 1 || (right.length > 0 && i.lines.some((l) => l.mark === 'wrong'));
                const board = boardOf(i);
                const says = board ? <><span className="text-slate-500">Columns: </span>{board.across.join(', ')}</> : answer ? right.map((l) => l.text).join(', ') : i.lines[0]?.text;
                return (
                  <li key={`${i.shelf ?? ''}:${i.id}`} className="relative flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                    <div className="min-w-0 flex-1">
                      <button type="button" onClick={() => show(k)} className={cn(board && 'line-clamp-3', 'rounded text-left text-sm font-medium leading-snug text-slate-950 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand')}>{board ? <><span className="font-normal text-slate-500">Rows: </span>{board.down.map((d) => d.name).join(', ')}</> : i.title}</button>
                      {!i.live && <p className="text-[13px] font-medium text-slate-600">Removed from the game</p>}
                      {says && <p className={cn('text-[13px]', !board && 'truncate', answer && !board ? 'text-emerald-800' : 'text-slate-600')}>{says}</p>}
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                  </li>
                );
              })}
            </ul>
            {(most < list.length || items.hasNextPage) && <button type="button" disabled={items.isFetchingNextPage} onClick={more} className="flex min-h-11 w-full items-center gap-1.5 border-t border-slate-100 px-4 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-950 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">{items.isFetchingNextPage ? 'Loading…' : 'Show more'}<ChevronDown className="h-4 w-4" aria-hidden /></button>}
          </Panel>
        )}
      {items.isError && list.length > 0 && <RefreshErrorBanner />}
      <WorkWindow work={work} place={open === null ? undefined : counted ? `${n(open + 1)} of ${n(total)}` : n(open + 1)} onBack={open ? () => show(open - 1) : undefined} onNext={open !== null && open < list.length - 1 ? () => show(open + 1) : undefined} onClose={() => { setOpen(null); if (at && isKickOffCopy(at.id)) void items.refetch(); }} />
    </>
  );
}

/** Pure: is one game all right, with the number it rests on, and what a person has to do about it. */
export function gameTop({ name, unit, live, today, days, missing = 0, broken }: { name: string; unit: readonly [string, string]; live: number | null; today: number; days: Days | null; /** Right answers it still refuses. */ missing?: number; /** The step that is broken. */ broken: string | null }): { tone: Tone; title: TitlePart[]; todo: string | null; note: string | null } {
  const empty = days ? days.left < 0 : live === 0;
  const holds = days ? `${days.left < 0 ? 'no day is ready' : `${some(days.left, 'day')} ready`}${days.to && days.left > 0 ? `, to ${days.to}` : ''}` : live === null ? 'we do not know how much is ready' : `${n(live)} live ${unit[live === 1 ? 0 : 1]}`;
  const lone = days !== null && days.urgent && !days.filling;
  const bad = empty || lone || broken !== null;
  const unknown = !days && live === null;
  return {
    tone: bad ? 'bad' : missing > 0 ? 'soon' : unknown ? 'off' : days?.short ? 'none' : 'good',
    title: [{ text: bad ? `${name} needs you:` : missing > 0 ? `${name} has` : `${name} ·` }, { text: `${holds}${!days && today > 0 ? ` (${n(today)} added today)` : ''}`, bad: empty || lone }, ...(missing > 0 ? [{ text: `${n(missing)} right answers are missing.` }] : []), ...(broken ? [{ text: `“${broken}” is broken.`, bad: true }] : [])],
    todo: empty || lone ? 'press “Ask for content”: nobody adds days by itself.' : broken ? 'open the red step and read why.' : null,
    note: bad ? null : days?.short ? (days.filling ? `${fillWord(days)}.` : 'Nothing adds days by itself.') : missing > 0 ? 'A player who types a missing answer can be told it is wrong.' : null,
  };
}

export interface GamePageProps { data: HarnessOverview; game: string; agent: string | null; onAgent: (id: string | null) => void; onBack: () => void; onQuestions: (game: string) => void }

export function GamePage({ data, game: key, agent, onAgent, onBack, onQuestions }: GamePageProps) {
  const one = useHarnessGameLine(key);
  const { error, refetch } = one;
  // The list of games is there at once. What a game holds can take long, so the page stands before it arrives.
  const known = useHarnessGameLines().data;
  const line = known?.games.find((g) => g.key === key);
  const waiting = !one.data || one.isPlaceholderData;
  // The two answers are read at different moments. The list has the numbers, so every page says the same.
  const game: HarnessGameLineDetail | undefined = one.data ? (line ? { ...one.data, daysLeft: line.daysLeft, storedThrough: line.storedThrough, stock: line.stock, playable: line.playable, made: line.made } : one.data) : (line && known ? { ...line, at: known.at, shelves: [], problems: [], recipe: null, first: null } : undefined);
  const back = <button type="button" onClick={onBack} className="flex min-h-9 items-center gap-1.5 rounded text-[13px] font-medium text-slate-700 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"><ArrowLeft className="h-4 w-4" aria-hidden />All games</button>;
  if (!game) return <div className="space-y-4">{back}{error ? <LoadErrorState error={error} fallback="This game could not be loaded" onRetry={() => void refetch()} /> : <p className="flex min-h-[60vh] items-start gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />Loading…</p>}</div>;
  return <>{error && one.data && <RefreshErrorBanner className="mb-4" />}<OneGame data={data} game={game} waiting={waiting} failed={waiting && error ? <LoadErrorState error={error} fallback="What is in this game could not be loaded" onRetry={() => void refetch()} /> : null} back={back} agent={agent} onAgent={onAgent} onQuestions={() => onQuestions(key)} /></>;
}

function OneGame({ data, game, waiting, failed: missing, back, agent, onAgent, onQuestions }: { data: HarnessOverview; game: HarnessGameLineDetail; /** Its questions are still on their way. */ waiting: boolean; failed: ReactNode; back: ReactNode; agent: string | null; onAgent: (id: string | null) => void; onQuestions: () => void }) {
  const all = useHq(data);
  const { team, games, now, pending } = all;
  const { desk, steps, missing: refuses } = useWay(all, game);
  const { switches, dialog } = useSwitches(games);
  const fill = useFillNow();
  // Chosen once, so the picture does not move when somebody starts to work.
  const [step, setStep] = useState<WayKey | null | undefined>(undefined);
  if (step === undefined && !pending) setStep(firstStep(steps));
  const [pick, setPick] = useState<Pick | null>(null);
  const [why, setWhy] = useState(false);
  const reading = useRef<HTMLElement>(null);
  const judged = game.shelves.find(isJudged);
  const lately = newLately(game);
  const days = daysOf(game, desk);
  const { live } = inGame(game);
  const failed = game.problems.reduce((t, p) => t + p.n, 0);
  const top = gameTop({ name: playName(game), unit: game.unit, live, today: newToday(game).n, days, missing: refuses, broken: steps.find((s) => s.light === 'needs')?.title ?? null });
  const q = game.quality;
  const told = game.makers.some((m) => m.steps.some((s) => s.does)) || Boolean(game.recipe?.rules || game.recipe?.mix);
  return (
    <div className="space-y-7">
      <div>
        {back}
        <div className="mt-1 flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
          <PageTop tone={failed > 0 && top.tone === 'good' ? 'none' : top.tone} title={top.title} todo={top.todo} note={[top.note, q && `An AI reader has read ${n(q.read)} of them: ${shareText(q.good, q.read)} good, ${shareText(q.bad, q.read)} weak, the rest in between.`].filter(Boolean).join(' ') || null} act={q && q.bad > 0 && judged && !waiting ? { label: q.bad === 1 ? 'Read the weak one' : `Read the ${n(q.bad)} weak ones`, onClick: () => { setPick((was) => ({ shelf: judged.key, group: 'bad', press: (was?.press ?? 0) + 1 })); reading.current?.scrollIntoView({ block: 'start' }); } } : undefined}>
            <p className="mt-1 flex flex-wrap gap-x-5 xl:hidden">{([['more-about', 'More about this game'], ['how-made', `How a ${game.unit[0] === 'board' ? 'board' : 'question'} is made`]] as const).filter(([id]) => id !== 'more-about' || !waiting).map(([id, label]) => <button key={id} type="button" onClick={() => document.getElementById(id)?.scrollIntoView({ block: 'start' })} className="min-h-9 rounded text-[13px] font-medium text-slate-700 underline decoration-slate-300 underline-offset-4 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-brand">{label}</button>)}</p>
          </PageTop>
          {days?.short && days.filling && <Button variant="outline" className="h-9" disabled={fill.isPending} onClick={() => fill.mutate({ key: game.key, name: playName(game) })}>{fill.isPending && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />}Add days sooner</Button>}
        </div>
        {failed > 0 && <p className="mt-3 flex flex-wrap items-center gap-x-3 rounded-xl border border-slate-200 bg-white px-4 py-2 text-[13px] text-slate-800"><span><b className="font-semibold text-slate-950">{failed >= 500 ? '500 or more agent tasks' : some(failed, 'agent task')} failed</b> in the last 24 hours.{` It was: ${listed([...new Set(game.problems.map((p) => p.step.toLowerCase()))])}.`}{days ? ` Days ready for players: ${n(days.left)}.` : live ? ` Players still have ${n(live)} ${game.unit[live === 1 ? 0 : 1]}.` : ''}</span><button type="button" onClick={() => { setWhy(true); document.getElementById('what-failed')?.scrollIntoView({ block: 'center' }); }} className="min-h-8 rounded font-medium text-slate-950 underline decoration-slate-400 underline-offset-4 hover:decoration-slate-950 focus-visible:outline-2 focus-visible:outline-brand">See what failed</button></p>}
      </div>

      <section ref={reading} aria-label={days ? 'What players get' : `The ${game.unit[1]} in the game`} className="scroll-mt-4 space-y-3">
        {missing ?? (waiting ? <Panel className="flex min-h-[36rem] items-start gap-2 px-4 py-5 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />Loading the {game.unit[1]}. All the rest of this page is here already.</Panel> : <InTheGame game={game} pick={pick} onPick={setPick} />)}
      </section>

      {!waiting && (
        <section aria-labelledby="more-about" className="space-y-3">
          <h2 id="more-about" className="font-display text-lg font-semibold text-slate-950">More about this game</h2>
          <Panel className="overflow-hidden">
            <Fold title={`New ${game.unit[1]}`} says={lately === null ? `${some(newToday(game).n, game.unit[0], game.unit[1])} today` : lately ? `${some(lately, game.unit[0], game.unit[1])} in the last 14 days` : game.lastMadeAt ? `None in the last 14 days. The last came ${formatRelative(game.lastMadeAt, now)}` : 'None in the last 14 days'}>{lately === null ? <p className="text-sm text-slate-700">The whole list was loaded anew not long ago, so every {game.unit[0]} carries the date of that day. {n(inGame(game).live ?? game.stock)} {game.unit[1]} are in the game now.</p> : <Panel className="p-4"><MadeChart game={game} /></Panel>}</Fold>
            {failed > 0 && (
              <div id="what-failed"><Fold open={why} onOpen={setWhy} title="What failed" says={`${some(failed, 'agent task')} in 24 hours`}>
                <ul className="space-y-1.5 text-[13px] text-slate-800">{game.problems.map((p) => <li key={`${p.step}${p.agentName}${p.why}`}><b className="font-semibold">{p.step}, {agentName(p.agentName)}, {some(p.n, 'time')}:</b> {p.why}</li>)}</ul>
              </Fold></div>
            )}
            {q && <Fold title="How good they are" says={`The Quality Reader, an AI agent, read ${n(q.read)}: ${shareText(q.good, q.read)} good, ${shareText(q.bad, q.read)} weak, the rest in between`}><QualityPanel quality={q} unit={game.unit} now={now} onOpen={judged && ((group) => { setPick((was) => ({ shelf: judged.key, group, press: (was?.press ?? 0) + 1 })); reading.current?.scrollIntoView({ block: 'start' }); })} /></Fold>}
            <Fold title="Who makes and checks them" says={game.makers.length === 1 ? 'The whole way, step by step' : `${game.makers.length} different ways, step by step`}>
              <p className="mb-3 text-sm text-slate-700">The numbers say how often each one worked in the last 24 hours. One time can bring many questions.</p>
              <div className="hq-flow space-y-6 px-5 py-5">{game.makers.map((m) => <Lane key={m.key} maker={m} game={game} now={now} brief />)}</div>
              
            </Fold>
            {told && <Fold title="Rules" says="What each agent is told to do, and what makes a question good enough"><HowMade makers={game.makers} recipe={game.recipe} /></Fold>}
            <Fold title="What the team said" says="Good and bad marks of the team, with the reasons"><TeamMarks game={game.key} /></Fold>
          </Panel>
        </section>
      )}
      <section aria-labelledby="how-made" className="space-y-3">
        <h2 id="how-made" className="font-display text-lg font-semibold text-slate-950">How a {game.unit[0] === 'board' ? 'board' : 'question'} is made</h2>
        {pending ? <div className="hq-flow flex min-h-[17rem] items-center justify-center text-sm text-white/75"><Loader2 className="mr-2 h-4 w-4 motion-safe:animate-spin" aria-hidden />Loading…</div>
          : <Way steps={steps} game={game} open={step ?? null} onStep={setStep} games={games} now={now} onWorker={onAgent} onQuestions={onQuestions} />}
        {!waiting && <GameSwitches game={game.key} />}
      </section>

      <AgentPanel switches={switches} worker={[...everybody(team.agents), ...everybody(team.programs)].find((w) => w.id === agent) ?? null} games={games} now={now} onClose={() => onAgent(null)} />
      {dialog}
    </div>
  );
}
