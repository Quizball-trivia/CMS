'use client';

import Link from 'next/link';
import { useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { ArrowRight, ChevronDown, Loader2, Pause, Play } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useCreateHarnessIdea, useHarnessMade, useHarnessOverview, useHqClock, useSetHarnessPolicy, useUpdateHarnessSettings } from '@/hooks';
import { departmentOfAgent } from '@/lib/hq-agents';
import { cn } from '@/lib/utils';
import type { HarnessMarket, HarnessOverview, HarnessReleaseStatus } from '@/types';
import { errorMessage, LoadErrorState, Panel, RefreshErrorBanner } from '../hq-ui';
import { NOT_CONTENT } from './agents-plan';
import { AgentsView, FactsPrograms } from './agents-view';
import { AnswerChecks } from './answer-checks';
import { AnswerTesterPage } from './answer-tester';
import { AskHq } from './ask';
import { Countries } from './countries';
import { DayBuilder } from './day-builder';
import { EachGame } from './each-game';
import { EngineRoom } from './engine';
import { Football } from './football';
import { GameMap } from './game-map';
import { GoalsPage } from './goals';
import { EMPTY_IDEA, Ideas, waitingByMarket, waitingIdeas, type IdeaComposer, type IdeaDraft } from './ideas';
import { DayBars, dayName, FILTERS, MadeFilters, MadeList, todayInGeorgia, type MadeFilter } from './made';
import { Makers } from './makers';
import { inScope, isMarket, MarketNote, MarketSwitcher, type MarketScope } from './markets';
import { Now } from './now';
import { addressOf, AGENT_PAGES, FOOTBALL_VIEWS, HAS_MARKET, MAIN_PAGES, isDay, MORE_PAGES, pageLabel, pageOf, PICTURES, type PageKey } from './pages';
import { stuckCount } from './plain';
import { Events, NewCategories } from './plans';
import { DoubtCheckerPage } from './doubt-checker';
import { QuestionCheckerPage } from './question-checker';
import { NeedsYou } from './questions';
import { RankedRunway } from './ranked-runway';
import { PlayerReports } from './player-reports';
import { Refused } from './refused';
import { CameOut } from './came-out';
import { OldMistakes } from './old-mistakes';
import { WasRead } from './was-read';
import { StandsStill } from './stands-still';
import { Runway } from './runway';
import { LiveCheck } from './live-check';
import { Seats } from './seats';
import { Show } from './show';
import { CategoryBoard, Orders, QuietCategories } from './steering';
import { Transfers } from './transfers';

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
      <Button variant={paused ? 'default' : 'outline'} onClick={() => (paused ? set(false) : setAsking(true))} disabled={update.isPending}>
        {update.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
        {paused ? 'Start all agents' : 'Pause all'}
      </Button>
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pause all agents?</DialogTitle>
            <DialogDescription>What they are on now is finished first, then nothing new starts. The programs that fill the football database go on. Each agent keeps its own switch as it is.</DialogDescription>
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
      New questions go
      <Select
        value={releaseStatus(data)}
        onValueChange={(v) =>
          setPolicy.mutate(
            { key: 'classic.release_status', value: v },
            {
              onSuccess: () => toast.success(v === 'published' ? 'New questions now go straight into the games' : 'New questions now wait in the draft queue'),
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
          <SelectItem value="draft">to the draft queue</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

const LINK = 'rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brand';

/** All switches is a part of Agents. */
const mainOf = (page: PageKey): PageKey => (page === 'makers' ? 'agents' : page);
function PageRow({ page, onPage, badges }: { page: PageKey; onPage: (page: PageKey) => void; badges: Partial<Record<PageKey, number>> }) {
  const inMore = MORE_PAGES.some((g) => g.pages.some((p) => p.key === page));
  return (
    <nav aria-label="Content pages" className="-mx-1 flex min-w-0 flex-1 flex-wrap items-center gap-1 px-1">
      {MAIN_PAGES.map((p) => (
        <button key={p.key} type="button" aria-current={mainOf(page) === p.key ? 'page' : undefined} onClick={() => onPage(p.key)} className={cn(LINK, 'shrink-0', mainOf(page) === p.key ? 'bg-slate-950 text-white' : 'text-slate-700 hover:bg-slate-200/70 hover:text-slate-950')}>
          {p.label}
        </button>
      ))}
      <DropdownMenu>
        <DropdownMenuTrigger aria-current={inMore ? 'page' : undefined} className={cn(LINK, 'inline-flex shrink-0 items-center gap-1', inMore ? 'bg-slate-950 text-white' : 'text-slate-700 hover:bg-slate-200/70 hover:text-slate-950')}>
          {inMore ? pageLabel(page) : 'More'}<ChevronDown className="h-4 w-4" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[min(46rem,calc(100vw-2rem))] p-2">
          <div className="grid gap-2 sm:grid-cols-3">
            {MORE_PAGES.map((g) => (
              <div key={g.title}>
                <DropdownMenuLabel className="text-[12px] font-medium text-slate-500">{g.title}</DropdownMenuLabel>
                {g.pages.map((p) => (
                  <DropdownMenuItem key={p.key} onSelect={() => onPage(p.key)} className={cn('flex-col items-start gap-0 rounded-md', page === p.key && 'bg-slate-100')}>
                    <span className="flex items-center gap-1.5 text-sm font-medium text-slate-950">{p.label}{(badges[p.key] ?? 0) > 0 && <span className="rounded-full bg-amber-100 px-1.5 text-[11px] font-semibold leading-4 text-amber-900">{badges[p.key]}</span>}</span>
                    <span className="text-[12px] leading-snug text-slate-600">{p.note}</span>
                  </DropdownMenuItem>
                ))}
              </div>
            ))}
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
      <Link href="/hq/content/old" className={cn(LINK, 'shrink-0 text-slate-700 underline decoration-slate-300 underline-offset-4 hover:bg-slate-200/70 hover:text-slate-950')}>Old view</Link>
    </nav>
  );
}

function Parts<K extends string>({ parts, on, onPick, label }: { parts: ReadonlyArray<{ key: K; label: string }>; on: K; onPick: (key: K) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex w-fit flex-wrap gap-0.5 rounded-lg bg-slate-200/70 p-0.5">
      {parts.map((p) => (
        <button key={p.key} type="button" aria-pressed={on === p.key} onClick={() => onPick(p.key)} className={cn('h-8 rounded-md px-3 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-brand', on === p.key ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-950')}>{p.label}</button>
      ))}
    </div>
  );
}

const STATES = FILTERS.flatMap((f) => f.key ?? []);
function Questions({ data, filter, onFilter, onGame }: { data: HarnessOverview; filter: MadeFilter; onFilter: (next: MadeFilter) => void; onGame: (game: string) => void }) {
  const now = useHqClock(10_000).getTime();
  const today = todayInGeorgia(now);
  const day = filter.day ?? today;
  const list = useHarnessMade({ ...filter, day: filter.day });
  const made = list.data?.pages[0];
  const stuck = stuckCount(data);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-950">What the agents wrote</h2>
          <p className="mt-0.5 text-sm text-slate-600">Click a day, then a question, to see its answer and everyone who worked on it.</p>
        </div>
        <WhereNewGo data={data} />
      </div>
      <Panel className="px-3 pb-3 pt-3.5">
        {made ? <DayBars days={made.days} day={day} today={today} onDay={(d) => onFilter({ ...filter, day: d === today ? undefined : d })} /> : <p className="flex h-32 items-center justify-center text-sm text-slate-600">{list.error ? 'The days could not be loaded.' : 'Loading…'}</p>}
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 px-1 text-[12px] text-slate-600">
          {([['bg-emerald-600', 'in a game'], ['bg-sky-400', 'on its way'], ['bg-red-400', 'thrown out']] as const).map(([dot, text]) => <span key={text} className="flex items-center gap-1.5"><span className={cn('h-2.5 w-2.5 rounded-sm', dot)} aria-hidden />{text}</span>)}
        </p>
      </Panel>
      {stuck > 0 && (filter.state === 'person' ? <NeedsYou items={data.needsYou} total={stuck} /> : (
        <button type="button" onClick={() => onFilter({ state: 'person' })} className="flex w-full items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm text-amber-950 hover:border-amber-400 focus-visible:outline-2 focus-visible:outline-brand">
          <span className="min-w-0 flex-1"><b className="font-semibold">{stuck.toLocaleString('en-US')} {stuck === 1 ? 'question was' : 'questions were'} not checked,</b> from any day. The checking program broke off. {data.settings.paused ? 'HQ is paused, so it does not try again now.' : 'HQ tries up to three times, then a person decides.'}</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
        </button>
      ))}
      <section aria-labelledby="made-day" className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
          <h3 id="made-day" className="font-display text-lg font-semibold text-slate-950">{dayName(day, today)}</h3>
          <MadeFilters data={made} filter={filter} onFilter={onFilter} />
        </div>
        <MadeList filter={filter} onFilter={onFilter} now={now} onGame={onGame} />
      </section>
    </div>
  );
}

export default function HqContentPage() {
  const { data, error, isLoading, refetch } = useHarnessOverview();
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
  const day = isDay(params.get('day')) ? params.get('day')! : undefined;

  return (
    <div className="hq-content mx-auto w-full max-w-[88rem] space-y-6 pb-16">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <h1 className="font-display text-[26px] font-semibold tracking-tight text-slate-950">Content</h1>
        <div className="order-last w-full min-w-0 lg:order-none lg:w-auto lg:flex-1">
          <PageRow page={page} onPage={goPage} badges={data ? { ideas: waitingIdeas(data.ideas, { market: 'all', withEveryone: true }).length, orders: data.asks.filter((a) => a.status === 'answered').length, show: Number(data.show?.pack?.status === 'ready') } : {}} />
        </div>
        {data && (
          <div className="ml-auto flex gap-2">
            {page !== 'orders' && page !== 'countries' && page !== 'games' && <Button variant="outline" className="max-sm:px-3 sm:max-[86rem]:hidden" onClick={() => goPage('orders')}><span>Ask<span className="max-sm:sr-only"> for questions</span></span></Button>}
            <PauseAll data={data} />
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
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <b>All agents are paused.</b> {data.settings.pausedReason ?? ''} Nothing new starts until someone presses Start.
            </div>
          )}
          {/* Markets belong to the question bank's categories: the games and their days are the same for everyone. */}
          {HAS_MARKET.has(page) && <MarketSwitcher scope={scope} onChange={setScope} counts={waitingByMarket(data.ideas)} />}

          {(page === 'now' || page === 'days') && <StandsStill />}
          {page === 'now' && <Now data={data} picture={picture} onPicture={(p) => go('now', { view: p === 'steps' ? null : p }, { over: true, replace: true })} agent={params.get('agent')} onAgent={openOver('agent')} onPage={goPage} />}
          {page === 'questions' && <Questions data={data} filter={{ day, state, game: params.get('game') ?? undefined }} onFilter={(f) => go('questions', { day: f.day, state: f.state, game: f.game }, { over: true, replace: true })} onGame={(game) => go('games', { game })} />}
          {page === 'games' && <EachGame game={params.get('game')} onGame={(game) => go('games', { game })} />}
          {page === 'countries' && <Countries code={params.get('country')} game={params.get('game')} onOpen={(country, game) => go('countries', { country, game }, { over: true })} />}
          {page === 'football' && (
            <>
              <Parts parts={FOOTBALL_VIEWS} on={part} label="Football data" onPick={(v) => go('football', { view: v === 'clubs' ? null : v }, { over: true })} />
              {part === 'clubs' && <Football club={params.get('club')} onClub={(club) => go('football', { club })} onPrograms={() => go('football', { view: 'programs' }, { over: true })} />}
              {part === 'transfers' && <Transfers />}
              {part === 'programs' && <FactsPrograms data={data} agent={params.get('agent')} onAgent={openOver('agent')} />}
            </>
          )}
          {(page === 'refused' || page === 'judging') && <LiveCheck data={data} />}
          {page === 'refused' && <PlayerReports />}
          {page === 'refused' && <Refused />}
          {page === 'checker' && <QuestionCheckerPage />}
          {page === 'doubts' && <DoubtCheckerPage />}
          {page === 'tester' && <AnswerTesterPage />}
          {page === 'goals' && <GoalsPage />}
          {page === 'judging' && <AnswerChecks game={params.get('game')} />}
          {(page === 'agents' || page === 'makers') && <Parts parts={AGENT_PAGES} on={page} label="Agents" onPick={(key) => go(key, {}, { over: true })} />}
          {page === 'agents' && <AgentsView data={data} open={params.get('agent')} onOpen={openOver('agent')} game={params.get('game')} onGame={openOver('game')} />}
          {page === 'makers' && <Makers agents={data.agents.filter((a) => departmentOfAgent(a.slug) === 'content' && !NOT_CONTENT.test(a.slug))} allPaused={data.settings.paused} />}
          {page === 'engine' && (
            <>
              <LiveCheck data={data} />
              <Seats data={data} />
              <p className="text-sm text-slate-600">
                For whoever looks after the system: {data.today.runs} runs today{data.today.failed ? `, ${data.today.failed} failed` : ''}.
              </p>
              <EngineRoom data={data} />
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
              <Runway rows={data.runway} expanded />
              <CameOut />
              <WasRead />
              <OldMistakes />
              <DayBuilder allPaused={data.settings.paused} />
              <GameMap onOpenTab={goPage} />
              <p className="text-sm text-slate-600">
                Sky Shot is written and checked on its own page:{' '}
                <Link href="/hq/content/sky-shot" className="font-medium text-slate-950 underline underline-offset-2">Sky Shot questions</Link>.
              </p>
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
    </div>
  );
}
