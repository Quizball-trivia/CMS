'use client';

import Link from 'next/link';
import { useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, ChevronDown, Loader2, Pause, Play, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useCreateHarnessIdea, useGoalBoards, useQuestionChecker, useHarnessGameLines, useHarnessMade, useHarnessOverview, useHqClock, useSetHarnessPolicy, useUpdateHarnessSettings } from '@/hooks';
import { cn } from '@/lib/utils';
import type { HarnessMarket, HarnessOverview, HarnessReleaseStatus } from '@/types';
import { errorMessage, LoadErrorState, Panel, RefreshErrorBanner } from '../hq-ui';
import { AgentsList, WHO } from './agents-list';
import { AnswerChecks } from './answer-checks';
import { AnswerTesterPage } from './answer-tester';
import { AskHq } from './ask';
import { AskForContent, type AskStart } from './ask-content';
import { Countries } from './countries';
import { AllGames } from './all-games';
import { DayBuilder } from './day-builder';
import { DaysReady } from './days-ready';
import { useOtherGames } from './filled';
import { Fold } from './fold';
import { FactsPrograms, FootballClubs, FootballTop } from './football-page';
import { GameMap } from './game-map';
import { GoalsPage } from './goals';
import { EMPTY_IDEA, Ideas, waitingByMarket, waitingIdeas, type IdeaComposer, type IdeaDraft } from './ideas';
import { dayName, FILTERS, MadeFilters, MadeList, MadeOverview, stuckByAge, todayInGeorgia, type MadeFilter } from './made';
import { inScope, isMarket, MarketNote, MarketSwitcher, type MarketScope } from './markets';
import { Now } from './now';
import { GamePage } from './one-game';
import { n as num, overviewTotal, some, takenIn, writtenTitle } from './numbers';
import { playName } from './play';
import { twoNumbers } from './way-plan';
import { addressOf, FOOTBALL_VIEWS, HAS_MARKET, MAIN_PAGES, isDay, MORE_PAGES, pageLabel, pageOf, PICTURES, type PageKey } from './pages';
import { stuckCount } from './plain';
import { Events, NewCategories } from './plans';
import { DoubtCheckerPage } from './doubt-checker';
import { QuestionCheckerPage } from './question-checker';
import { NeedsYou } from './questions';
import { RankedRunway } from './ranked-runway';
import { Refused } from './refused';
import { KickOffCopies } from './kick-off-copies';
import { OldMistakes } from './old-mistakes';
import { StandsStill } from './stands-still';
import { LiveCheck } from './live-check';
import { LimitsTop, Seats } from './seats';
import { SecondReader } from './second-reader';
import { Show } from './show';
import { CategoryBoard, Orders, QuietCategories } from './steering';
import { PageTop } from './top';
import { Transfers } from './transfers';
import { useDesk } from './use-desk';

// HQ → Content, for the content team: what the agents do now and what they made (Now, Questions), every game, every
// country and the football data. All the rest is under More.

function releaseStatus(o: HarnessOverview): HarnessReleaseStatus {
  return o.policies.find((p) => p.key === 'classic.release_status')?.value === 'published' ? 'published' : 'draft';
}

function PauseAll({ data }: { data: HarnessOverview }) {
  const [asking, setAsking] = useState(false);
  const update = useUpdateHarnessSettings();
  const paused = data.settings.paused;
  const set = (pause: boolean) =>
    update.mutate(
      { paused: pause, pausedReason: pause ? 'Paused from the CMS' : null },
      {
        onSuccess: () => toast.success(pause ? 'Agents paused' : 'Agents switched on'),
        onError: (e) => toast.error(errorMessage(e, 'Could not change the pause switch')),
      }
    );
  return (
    <>
      <Button aria-label={paused ? 'Start all agents' : 'Pause agents'} variant={paused ? 'default' : 'outline'} onClick={() => (paused ? set(false) : setAsking(true))} disabled={update.isPending}>
        {update.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : paused ? <Play className="h-4 w-4 max-sm:hidden" /> : <Pause className="h-4 w-4 max-sm:hidden lg:max-[88rem]:hidden" />}
        {paused ? <span>Start all<span className="max-sm:hidden"> agents</span></span> : 'Pause agents'}
      </Button>
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pause all agents?</DialogTitle>
            <DialogDescription>What they are on now is finished first, then no agent starts anything new, in any game. Players keep every game with what is in it now. The programs that fill the football database go on. Each agent keeps its own switch as it is.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAsking(false)}>Let them work</Button>
            <Button onClick={() => { setAsking(false); set(true); }}>Pause all</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function WhereNewGo({ data }: { data: HarnessOverview }) {
  const setPolicy = useSetHarnessPolicy();
  return (
    <div className="flex items-center gap-2 text-[13px] text-slate-600">
      After the checks, a new question goes
      <Select
        value={releaseStatus(data)}
        onValueChange={(v) =>
          setPolicy.mutate(
            { key: 'classic.release_status', value: v },
            {
              onSuccess: () => toast.success(v === 'published' ? 'New questions now go straight into the games' : 'New questions now wait for a person'),
              onError: (e) => toast.error(errorMessage(e, 'Could not change where new questions go')),
            }
          )
        }
        disabled={setPolicy.isPending}
      >
        <SelectTrigger id="harness-release-status" className="h-9 w-[200px]" aria-label="Where new questions go">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="published">straight into the games</SelectItem>
          <SelectItem value="draft">to a waiting list</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

const LINK = 'rounded-lg px-2.5 py-2 text-[13px] sm:px-2 sm:text-sm min-[88rem]:px-3 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brand';

/** The one window to order new content in, from any page. */
function AskWindow({ start, onClose }: { start: AskStart; onClose: () => void }) {
  const { data: desk, error, refetch } = useDesk();
  if (desk) return <AskForContent desk={desk} start={start} onClose={onClose} onReadAgain={error ? () => void refetch() : undefined} />;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Ask for content</DialogTitle><DialogDescription>{error ? 'What can be asked for could not be loaded.' : 'Loading what can be asked for…'}</DialogDescription></DialogHeader>
        {error && <DialogFooter><Button variant="outline" onClick={() => void refetch()}>Try again</Button></DialogFooter>}
      </DialogContent>
    </Dialog>
  );
}
/** `start`: the game or country of the page it is pressed on. */
function AskButton({ start }: { start: AskStart }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Button aria-label="Ask for content" onClick={() => setAsking(true)}><Plus className="h-4 w-4 max-sm:hidden lg:max-[88rem]:hidden" aria-hidden />Ask for content</Button>
      {asking && <AskWindow start={start} onClose={() => setAsking(false)} />}
    </>
  );
}

/** The page of switches is the list of agents now. */
const mainOf = (page: PageKey): PageKey => (page === 'makers' ? 'agents' : page);
function PageRow({ page, onPage, badges }: { page: PageKey; onPage: (page: PageKey) => void; badges: Partial<Record<PageKey, number>> }) {
  const active = mainOf(page);
  const inMore = MORE_PAGES.some((g) => g.pages.some((p) => p.key === active));
  const item = (p: { key: PageKey; label: string; note?: string }, className?: string) => (
    <DropdownMenuItem key={p.key} onSelect={() => onPage(p.key)} className={cn('flex-col items-start gap-0 rounded-md', active === p.key && 'bg-slate-100', className)}>
      <span className="flex items-center gap-1.5 text-sm font-medium text-slate-950">{p.label}{(badges[p.key] ?? 0) > 0 && <span className="rounded-full bg-slate-950 px-1.5 text-[11px] font-semibold leading-4 text-white">{badges[p.key]}</span>}</span>
      {p.note && <span className="text-[12px] leading-snug text-slate-600">{p.note}</span>}
    </DropdownMenuItem>
  );
  return (
    <nav aria-label="Content pages" className="min-w-0">
      <div className="sm:hidden">
        <select
          aria-label="Section"
          value={active}
          onChange={(e) => {
            if (e.target.value === '__old') window.location.assign('/hq/content/old');
            else onPage(e.target.value as PageKey);
          }}
          className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-950 focus-visible:outline-2 focus-visible:outline-brand"
        >
          {MAIN_PAGES.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
          {MORE_PAGES.map((g) => (
            <optgroup key={g.title} label={g.title}>
              {g.pages.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
              {g.title === 'Behind it' && <option value="__old">Old view</option>}
            </optgroup>
          ))}
        </select>
      </div>
      <div className="hidden min-w-0 flex-wrap items-center gap-1 sm:flex">
        {MAIN_PAGES.map((p) => (
          <button key={p.key} type="button" aria-current={active === p.key ? 'page' : undefined} onClick={() => onPage(p.key)} className={cn(LINK, 'shrink-0 whitespace-nowrap', active === p.key ? 'bg-slate-950 text-white' : 'text-slate-700 hover:bg-slate-200/70 hover:text-slate-950')}>
            {p.label}
          </button>
        ))}
        <DropdownMenu>
          <DropdownMenuTrigger aria-current={inMore ? 'page' : undefined} className={cn(LINK, 'inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap', inMore ? 'bg-slate-950 text-white' : 'text-slate-700 hover:bg-slate-200/70 hover:text-slate-950')}>
            <span>{inMore ? pageLabel(active) : 'More'}</span><ChevronDown className="h-4 w-4" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center" collisionPadding={16} className="max-h-[min(40rem,82dvh)] w-[min(60rem,calc(100vw-2rem))] overflow-y-auto p-2">
            <div className="grid gap-x-2 sm:grid-cols-2 sm:gap-y-2 lg:grid-cols-4">
              {MORE_PAGES.map((g) => (
                <div key={g.title}>
                  <DropdownMenuLabel className="text-[12px] font-medium text-slate-500">{g.title}</DropdownMenuLabel>
                  {g.pages.map((p) => item(p))}
                  {g.title === 'Behind it' && (
                    <DropdownMenuItem asChild className="flex-col items-start gap-0 rounded-md">
                      <Link href="/hq/content/old"><span className="text-sm font-medium text-slate-950">Old view</span><span className="text-[12px] leading-snug text-slate-600">The Content page as it was before</span></Link>
                    </DropdownMenuItem>
                  )}
                </div>
              ))}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </nav>
  );
}

const STATES = FILTERS.flatMap((f) => f.key ?? []);
function Questions({ data, filter: asked, every, onFilter, onOver, onGameDay, onGame, onGoals, onDecide }: { /** To the questions the Question Checker leaves to a person. */ onDecide: () => void; /** A day, game by game. */ onOver: (day?: string) => void; /** The questions of one game of that day. */ onGameDay: (f: MadeFilter) => void; data: HarnessOverview; filter: MadeFilter; /** "All" was pressed. */ every: boolean; onFilter: (next: MadeFilter) => void; onGame: (game: string) => void; onGoals: () => void }) {
  const checker = useQuestionChecker().data;
  const now = useHqClock(10_000).getTime();
  const today = todayInGeorgia(now);
  const day = asked.day ?? today;
  // What is finished comes first; a day without any shows what is on its way.
  const [none, setNone] = useState<string | null>(null);
  const place = `${day}:${asked.game ?? ''}`;
  // Without a game or a filter: the day, game by game.
  const over = !asked.game && !asked.state && !every;
  const filter: MadeFilter = over || asked.state || every || none === place ? asked : { ...asked, state: 'live' };
  const list = useHarnessMade(filter);
  const made = list.data?.pages[0];
  if (made && !list.isPlaceholderData && made.counts.live === 0 && none !== place && !asked.state && !every && !over) setNone(place);
  const stuck = stuckCount(data);
  const linesQuery = useHarnessGameLines();
  const lines = linesQuery.data?.games;
  const others = useOtherGames(made);
  const goalsQuery = useGoalBoards();
  const goals = goalsQuery.data ? goalsQuery.data.cards.filter((c) => c.state === 'waiting').length : goalsQuery.error ? null : undefined;
  // The game's own page counts what came in today, this one what was started: beside each other they need a word.
  const line = lines?.find((g) => g.key === asked.game);
  const mine = made?.games.find((g) => g.key === asked.game);
  const why = line && mine && day === today ? twoNumbers(line, mine.live, takenIn(mine)) : undefined;
  // What passed the checks, as on How it works. What came into a game that day stands on the game's own page.
  const visibleSum = made ? overviewTotal(made.games, null) : null;
  const stuckAges = made ? stuckByAge(made.days, today) : [];
  const whenLower = dayName(day, today).toLowerCase();
  const whenPhrase = /^\w{3} \d/.test(whenLower) ? `on ${whenLower}` : whenLower;
  const hasMixedUnits = Boolean(made?.games.some((g) => g.key === 'pistas' || g.key === 'minuto' || g.key === 'guess-the-goal'));
  const unitWord = (v: number) => (hasMixedUnits ? (v === 1 ? 'item' : 'items') : (v === 1 ? 'question' : 'questions'));
  const overTitle = made
    ? made.counts.all === 0 && others.filled.length === 0
      ? writtenTitle(made.counts, whenLower, false)
      : visibleSum === 0
        ? `Nothing written ${whenPhrase} has passed the checks.`
        : day === today
          ? `${num(visibleSum!)} ${unitWord(visibleSum!)} written today have passed the first checks.`
          : `${num(visibleSum!)} ${unitWord(visibleSum!)} written ${whenPhrase} passed the checks.`
    : 'What the agents made';
  const needsOwnerNotes = [
    goals && goals > 0 ? `${num(goals)} ${goals === 1 ? 'goal needs' : 'goals need'} approval` : '',
    stuckAges.length > 0 ? `Stuck: ${stuckAges.map((s) => s.label).join(', ')}` : '',
  ].filter(Boolean);
  const overAbout = needsOwnerNotes.length > 0 ? `${needsOwnerNotes.join('. ')}.` : '';
  const topTone = stuck > 0 ? 'bad' : !made || list.error || linesQuery.error || goalsQuery.error ? 'off' : stuckAges.length > 0 || (goals ?? 0) > 0 ? 'none' : 'good';
  return (
    <div className="space-y-6">
      {linesQuery.error && <RefreshErrorBanner>Could not load every game’s live counts just now.</RefreshErrorBanner>}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <PageTop
          tone={topTone}
          title={over ? overTitle : made ? `${filter.game ? `${playName({ key: filter.game, name: made.games.find((g) => g.key === filter.game)?.name ?? filter.game.replaceAll('-', ' ') })}: ` : ''}${writtenTitle(made.counts, whenLower, Boolean(filter.game))}` : 'What the agents made'}
          about={over ? overAbout : filter.game ? '' : 'Press a question to read its checks and answer.'}
          note={why}
          todo={stuck > 0 && `decide on ${some(stuck, 'question', 'questions')} that could not be checked.`}
        />
      </div>
      {stuck > 0 && (filter.state === 'person' ? <NeedsYou items={data.needsYou} total={stuck} /> : (
        <button type="button" onClick={() => onFilter({ state: 'person' })} className="flex w-full items-center gap-3 rounded-xl border border-red-200 bg-red-50/60 px-4 py-3 text-left text-sm text-slate-950 hover:border-red-400 focus-visible:outline-2 focus-visible:outline-brand">
          <span className="min-w-0 flex-1"><b className="font-semibold">{stuck.toLocaleString('en-US')} {stuck === 1 ? 'question was' : 'questions were'} not checked,</b> from any day. The checking program broke off. {data.settings.paused ? 'HQ is paused, so it does not try again now.' : 'HQ tries up to three times, then a person decides.'}</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
        </button>
      ))}
      <SecondReader reader={data.secondReader} />
      <section aria-labelledby="made-day" className="space-y-3">
        {!(over && !asked.day) && <button type="button" onClick={() => onOver(over ? undefined : asked.day)} className="flex min-h-9 items-center gap-1.5 rounded text-[13px] font-medium text-slate-700 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-brand"><ArrowLeft className="h-4 w-4" aria-hidden />{over ? 'Today' : `${dayName(day, today)}, game by game`}</button>}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
          <h3 id="made-day" className="font-display text-lg font-semibold text-slate-950">{dayName(day, today)}</h3>
          <MadeFilters data={made} filter={filter} over={over} onFilter={onFilter} />
        </div>
        {over && made ? <MadeOverview data={made} today={today} goals={goals} decide={checker?.counts.person ?? 0} onDecide={onDecide} onGoals={onGoals} onRetryGoals={() => void goalsQuery.refetch()} onFilter={(f) => (f.game ? onGameDay(f) : onOver(f.day))} /> : <MadeList filter={filter} onFilter={onFilter} now={now} onGame={onGame} />}
      </section>
      <Panel className="overflow-hidden"><Fold title="Where a new question goes" says={releaseStatus(data) === 'published' ? 'Into the games once every check passed. Kick Off gives each one a last test first, and new goals need approval' : 'To a waiting list, where a person reads it first'}><WhereNewGo data={data} /></Fold></Panel>
      <KickOffCopies />
    </div>
  );
}

export default function HqContentPage() {
  const { data, error, isLoading, refetch } = useHarnessOverview();
  const clock = useHqClock(60_000).getTime();
  const pathname = usePathname();
  const params = useSearchParams();
  const { page, view } = pageOf(params);
  const marketFromUrl = params.get('market');
  const market: HarnessMarket = isMarket(marketFromUrl) ? marketFromUrl : 'all';
  const [withEveryone, setWithEveryone] = useState(false);
  // Kept here, not on the Ideas page: an idea half written survives a look at another page.
  // Sending lives here too: the page knows one is on its way (no second send), and clears the draft when it lands.
  const [ideaDraft, setIdeaDraft] = useState<IdeaDraft>(EMPTY_IDEA);
  const createIdea = useCreateHarnessIdea();
  const composer: IdeaComposer = {
    draft: ideaDraft,
    onDraft: setIdeaDraft,
    sending: createIdea.isPending,
    onSend: (body) =>
      createIdea.mutate(body, {
        onSuccess: () => {
          setIdeaDraft(EMPTY_IDEA);
          toast.success('Sent: the HQ Assistant comes back with a plan');
        },
        onError: (e) => toast.error(errorMessage(e, 'Could not send the idea')),
      }),
  };
  // Once opened these two stay mounted (only hidden), so a message being written there survives a look at another page.
  const [opened, setOpened] = useState<ReadonlySet<PageKey>>(new Set([page]));
  if (!opened.has(page)) setOpened(new Set([...opened, page]));
  const scope: MarketScope = { market, withEveryone };
  // The address changes in the browser alone: no trip to the server between two pages. `over`: opened over the page.
  const go = (next: PageKey, more: Record<string, string | null | undefined> = {}, { over = false, replace = false } = {}) => {
    window.history[replace ? 'replaceState' : 'pushState'](null, '', addressOf(pathname, next, more));
    if (!over) window.scrollTo?.({ top: 0 });
  };
  const keep = Object.fromEntries(['view', 'game', 'club', 'state', 'day', 'market', 'agent', 'country'].map((k) => [k, params.get(k)]));
  const goPage = (next: PageKey, more?: Record<string, string>) => go(next, more);
  const setScope = (next: MarketScope) => {
    setWithEveryone(next.withEveryone);
    if (next.market !== market) go(page, { ...keep, market: next.market === 'all' ? null : next.market }, { over: true, replace: true });
  };
  // Closing a panel is no page of its own; opening one is, so "back" closes it.
  const openOver = (name: 'agent' | 'game') => (id: string | null) => go(page, { ...keep, [name]: id }, { over: true, replace: id === null });

  const picture = PICTURES.find((p) => p.key === view)?.key ?? 'steps';
  const part = FOOTBALL_VIEWS.find((p) => p.key === view)?.key ?? 'clubs';
  const state = STATES.find((s) => s === params.get('state'));
  const every = params.get('state') === 'all';
  const day = isDay(params.get('day')) ? params.get('day')! : undefined;

  return (
    <div className="hq-content mx-auto w-full max-w-[88rem] space-y-6 pb-16">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 min-[88rem]:gap-x-6">
        <h1 className="font-display text-[26px] font-semibold tracking-tight text-slate-950">Content</h1>
        <div className="order-last w-full min-w-0 lg:order-none lg:w-auto lg:flex-1">
          <PageRow page={page} onPage={goPage} badges={data ? { ideas: waitingIdeas(data.ideas, { market: 'all', withEveryone: true }).length, orders: data.asks.filter((a) => a.status === 'answered').length, show: Number(data.show?.pack?.status === 'ready') } : {}} />
        </div>
        {data && (
          <div className="ml-auto flex gap-2">
            {/* The page of one game or country is already chosen in the window. */}
            <AskButton key={`${page}:${params.get('game')}:${params.get('country')}`} start={{ ...((page === 'games' || page === 'countries') && params.get('game') && { game: params.get('game')! }), ...(page === 'countries' && params.get('country') && { market: params.get('country')! }) }} />
          </div>
        )}
      </header>

      {error && !data ? (
        <LoadErrorState error={error} fallback="Could not load the content agents" onRetry={() => void refetch()} />
      ) : isLoading || !data ? (
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : (
        <>
          {/* A failed refresh keeps the last data on screen; say so, so nobody acts on stale numbers. */}
          {error && <RefreshErrorBanner />}
          {data.settings.paused && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-900">
              <p className="min-w-0 flex-1"><b>All agents are paused.</b> {data.settings.pausedReason ?? ''} Nothing new starts until somebody starts them.</p>
              <PauseAll data={data} />
            </div>
          )}
          {/* Markets belong to the question bank's categories: the games and their days are the same for everyone. */}
          {HAS_MARKET.has(page) && <MarketSwitcher scope={scope} onChange={setScope} counts={waitingByMarket(data.ideas)} />}

          {page === 'days' && <StandsStill only={/^(today|hole|list):/} />}
          {(page === 'now' || page === 'how') && <Now key={page} data={data} diagram={page === 'how'} picture={picture} onPicture={(p) => go('how', { view: p === 'steps' ? null : p }, { over: true, replace: true })} agent={params.get('agent')} onAgent={openOver('agent')} onPage={goPage} />}
          {page === 'questions' && <Questions data={data} filter={{ day, state, game: params.get('game') ?? undefined }} every={every} onFilter={(f) => go('questions', { day: f.day, state: f.state ?? 'all', game: f.game }, { over: true, replace: true })} onOver={(d) => go('questions', { day: d })} onGameDay={(f) => go('questions', { day: f.day, game: f.game, state: 'all' })} onGame={(game) => go('games', { game })} onGoals={() => go('goals')} onDecide={() => go('checker')} />}
          {page === 'games' && (params.get('game')
            ? <GamePage key={params.get('game')} data={data} game={params.get('game')!} agent={params.get('agent')} onAgent={openOver('agent')} onBack={() => go('games')} onQuestions={(game) => go('questions', { game, state: 'live' })} />
            : <AllGames now={clock} onOpen={(game) => go('games', { game })} onGoals={() => go('goals')} />)}
          {page === 'countries' && <Countries askAbove code={params.get('country')} game={params.get('game')} onOpen={(country, game) => go('countries', { country, game }, { over: true })} />}
          {page === 'football' && (
            <>
              {!params.get('club') && <FootballTop data={data} onYes={() => go('agents', { state: 'yes' })} onBack={part === 'clubs' ? undefined : () => go('football')} onSources={part === 'programs' ? undefined : () => go('football', { view: 'programs' }, { over: true })} />}
              {part === 'clubs' && <FootballClubs data={data} club={params.get('club')} onClub={(club) => go('football', { club })} onPrograms={() => go('football', { view: 'programs' }, { over: true })} onTransfers={() => go('football', { view: 'transfers' }, { over: true })} />}
              {part === 'transfers' && <Transfers />}
              {part === 'programs' && <FactsPrograms data={data} />}
            </>
          )}
          {page === 'judging' && <LiveCheck data={data} />}
          {page === 'refused' && <Refused overview={data} />}
          {page === 'checker' && <QuestionCheckerPage />}
          {page === 'doubts' && <DoubtCheckerPage />}
          {page === 'tester' && <AnswerTesterPage />}
          {page === 'goals' && <GoalsPage />}
          {page === 'judging' && <AnswerChecks game={params.get('game')} />}
          {(page === 'agents' || page === 'makers') && <AgentsList data={data} who={WHO.find((w) => w.key === params.get('state'))?.key ?? 'all'} onWho={(who) => go('agents', { game: params.get('game'), state: who === 'all' ? null : who }, { over: true, replace: true })} open={params.get('agent')} onOpen={openOver('agent')} game={params.get('game')} onGame={openOver('game')} />}
          {page === 'engine' && (
            <>
              <LimitsTop data={data} now={clock} onAgents={(state) => goPage('agents', { state })} />
              <Panel className="overflow-hidden">
                <Seats data={data} folded />
                {!data.settings.paused && <Fold title="Pause agents" says="Stop all of them at once"><div className="flex flex-wrap items-center gap-4"><p className="min-w-0 flex-1 text-sm text-slate-700">They finish what they are on, and start nothing new. Players keep every game.</p><PauseAll data={data} /></div></Fold>}
              </Panel>
            </>
          )}
          {opened.has('orders') && (
            <div hidden={page !== 'orders'} className="space-y-9">
              <AskHq asks={data.asks} paused={data.settings.paused} />
              <MarketNote market={market} />
              {/* The same scope for what can be ordered as for what is listed: an order never lands out of sight. */}
              <Orders requests={data.requests.filter((r) => inScope(scope, r.market))} categories={data.allCategories.filter((c) => inScope(scope, c.market))} market={market} />
              <Events events={data.contentEvents.filter((e) => inScope(scope, e.market))} categories={data.allCategories} market={market} />
              <NewCategories proposals={data.proposals.filter((p) => inScope(scope, p.market))} market={market} />
            </div>
          )}
          {page === 'ideas' && (
            <>
              <MarketNote market={market} />
              <Ideas ideas={data.ideas} scope={scope} scouting={data.scouting} paused={data.settings.paused} composer={composer} />
            </>
          )}
          {opened.has('days') && (
            <div hidden={page !== 'days'} className="space-y-9">
              <DaysReady rows={data.runway} onOpen={(game) => go('games', { game })}>
                <Fold title="Old mistakes" says="Stored days that today’s football facts say are wrong, with Make again and Undo"><OldMistakes /></Fold>
                <Fold title="Puzzles for the next days" says="What the Day Builder makes now, and which puzzles are ready to go into a day"><DayBuilder allPaused={data.settings.paused} /></Fold>
                <Fold title="Every date, game by game" says="The full table, also with games that are closed or not open yet"><GameMap onOpenTab={goPage} /></Fold>
              </DaysReady>
            </div>
          )}
          {page === 'library' && (
            <>
              <RankedRunway />
              <MarketNote market={market} />
              <CategoryBoard
                categories={data.classic.categories.filter((c) => inScope(scope, c.market))}
                direction={data.direction}
                market={market}
                hasCategories={data.allCategories.some((c) => inScope(scope, c.market))}
                onSuggest={() => go('ideas', { market: market === 'all' ? null : market })}
              />
              <QuietCategories categories={data.allCategories.filter((c) => inScope(scope, c.market) && !data.classic.categories.some((h) => h.categoryId === c.id))} market={market} />
            </>
          )}
          {page === 'show' && (data.show ? <Show show={data.show} paused={data.settings.paused} /> : <p className="text-sm text-slate-600">The Monday show is not available yet.</p>)}
        </>
      )}
      {page === 'now' && <p className="border-t border-slate-200 pt-4 text-[13px] text-slate-600"><Link href="/hq/content/old" className="rounded font-medium text-slate-950 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Old view</Link></p>}
    </div>
  );
}
