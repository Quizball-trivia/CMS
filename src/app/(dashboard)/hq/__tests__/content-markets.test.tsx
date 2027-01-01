import type { ReactNode } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { HarnessIdea, HarnessOverview } from '@/types';
import { goTo } from './address';

// The Content page narrowed to one market, and its Ideas.

const h = vi.hoisted(() => ({
  data: undefined as unknown,
  map: undefined as unknown,
  sending: false,
  ideaMutate: vi.fn(),
}));
const idle = (mutate: unknown = vi.fn()) => ({ mutate, isPending: false });
vi.mock('next/navigation', () => import('./address'));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('../content/ranked-runway', () => ({ RankedRunway: () => null }));
vi.mock('../content/days-ready', () => ({ DaysReady: ({ children }: { children?: ReactNode }) => children }));
vi.mock('@/hooks', () => ({
  useHarnessOutput: () => ({ data: undefined, error: null }),
  useHarnessReads: () => ({ data: undefined, error: null }),
  useHarnessHurtDays: () => ({ data: undefined, error: null }),
  useChangeHurtDay: () => ({ mutate: vi.fn(), isPending: false }),
  useHarnessDays: () => ({ data: { games: [] }, error: null }),
  useHarnessContentMap: () => ({ data: h.map, error: null }),
  useHarnessContentDay: () => ({ data: undefined, error: null, isLoading: false }),
  useHarnessDayRounds: () => ({ data: [], error: null, isLoading: false }),
  useBuildDays: () => ({ mutate: vi.fn(), isPending: false }),
  useHarnessOverview: () => ({ data: h.data, error: null, isLoading: false, refetch: vi.fn() }),
  useUpdateHarnessSettings: () => idle(),
  useSetHarnessPolicy: () => idle(),
  useSetHarnessSteering: () => idle(),
  useSetHarnessDirection: () => idle(),
  useCreateHarnessRequest: () => idle(),
  useCancelHarnessRequest: () => idle(),
  useHarnessItemAction: () => idle(),
  useCreateHarnessEvent: () => idle(),
  useCancelHarnessEvent: () => idle(),
  useCreateHarnessProposal: () => idle(),
  useHarnessProposalGoLive: () => idle(),
  useCancelHarnessProposal: () => idle(),
  useCreateHarnessAsk: () => idle(),
  useApplyHarnessAsk: () => idle(),
  useDismissHarnessAsk: () => idle(),
  useSwapShowQuestion: () => idle(),
  useNewShowPack: () => idle(),
  useCheckShowPack: () => idle(),
  useApproveShowPack: () => idle(),
  useShowPackChanging: () => false,
  useCreateHarnessIdea: () => ({ mutate: h.ideaMutate, isPending: h.sending }),
  useScoutHarnessIdeas: () => idle(),
  useAcceptHarnessIdea: () => idle(),
  useRefuseHarnessIdea: () => idle(),
  useHqClock: () => new Date('2026-11-27T10:00:00Z'),
  useSetSeatEmail: () => ({ mutate: vi.fn(), isPending: false }),
  useRefreshAccounts: () => ({ mutate: vi.fn(), isPending: false }),
}));

const { default: HqContentPage } = await import('../content/page');
const { inScope, isMarket } = await import('../content/markets');

const cat = (id: string, name: string, market: string | undefined, shortage: number) =>
  ({ categoryId: id, slug: id, name, views30d: 1000, pool: 20, inPipeline: 0, needed: 20 + shortage, shortage, priority: 'normal', direction: '', liveLast7d: 0, market }) as HarnessOverview['classic']['categories'][number];

const idea = (over: Partial<HarnessIdea> = {}): HarnessIdea => ({
  id: 'i1', number: 1, source: 'agent', agent: 'market-scout', agentName: 'Market Scout', createdBy: null, market: 'ge', kind: 'category',
  title: 'Give Georgia its first category: Dinamo Tbilisi', detail: 'Georgia has no category of its own.', sourceUrl: null, status: 'open', plan: null,
  actions: [{ valid: true, summary: 'Start a new category: Dinamo Tbilisi (30 questions first, hidden from players until you put it live)', action: {} }],
  applied: [], decidedBy: null, refuseReason: null, error: null, createdAt: '2026-11-27T08:00:00Z', updatedAt: '2026-11-27T08:00:00Z', ...over,
});

function overview(over: Partial<HarnessOverview> = {}): HarnessOverview {
  return {
    settings: { paused: false, pausedReason: null, maxConcurrentRuns: 3, dailyRunLimit: 1500, updatedAt: null },
    today: { runs: 12, costCents: 0, failed: 0, live: 7 },
    direction: '',
    show: null,
    runway: [],
    allCategories: [{ id: 'c1', name: 'Real Madrid', market: 'es' }],
    markets: [{ key: 'ge', name: 'Georgia' }, { key: 'tr', name: 'Turkey' }, { key: 'ar', name: 'Argentina' }, { key: 'uk', name: 'the UK' }, { key: 'es', name: 'Spain' }, { key: 'br', name: 'Brazil' }],
    ideas: [
      idea(),
      idea({ id: 'i2', number: 2, market: 'es', kind: 'questions', title: 'Fill Real Madrid before the Clasico', sourceUrl: 'https://example.com/fixtures', actions: [{ valid: true, summary: 'Boost: Real Madrid', action: {} }] }),
      idea({ id: 'i3', number: 3, source: 'person', agent: null, agentName: null, createdBy: 'Tato', market: 'es', kind: 'event', title: 'A Copa del Rey week', detail: 'A Copa del Rey week before the quarter-finals', status: 'planning', actions: [] }),
      idea({ id: 'i4', number: 4, market: 'all', kind: 'other', title: 'A store bundle for the final', actions: [] }),
      idea({ id: 'i5', number: 5, market: 'es', status: 'refused', title: 'An old idea', decidedBy: 'Tato', refuseReason: 'Done in October' }),
    ],
    scouting: null,
    contentEvents: [
      { id: 'e1', title: 'El Clásico', happensOn: '2026-12-14', notes: '', categories: ['Real Madrid'], perCategory: 10, difficulty: 'mixed', status: 'open', market: 'es', createdBy: 'Tato', live: 0, working: 3, dropped: 0 },
      { id: 'e2', title: 'Champions League night', happensOn: '2026-12-09', notes: '', categories: ['World Cup'], perCategory: 5, difficulty: 'mixed', status: 'open', market: 'all', createdBy: 'Tato', live: 0, working: 0, dropped: 0 },
    ],
    proposals: [],
    asks: [],
    classic: { viewCap: 100, shortCategories: 2, totalShortage: 50, categories: [cat('c1', 'Real Madrid', 'es', 40), cat('c2', 'World Cup', 'all', 0), cat('c3', 'Liverpool', 'uk', 10), cat('c4', 'Old backend row', undefined, 0)] },
    stages: [], jobs: [], accounts: [], agents: [], runs: [], events: [], policies: [], needsYou: [], recentLive: [],
    requests: [{ id: 'b1', category: 'Real Madrid', difficulty: 'hard', count: 20, topic: 'European Cup finals', deadline: null, requestedBy: 'Tato', status: 'open', market: 'es', live: 0, working: 0, dropped: 0, createdAt: null }],
    ...over,
  } as HarnessOverview;
}

const open = (query: string) => act(() => goTo(query));

beforeEach(() => {
  h.data = overview();
  h.sending = false;
  for (const f of Object.values(h)) if (typeof f === 'function') (f as ReturnType<typeof vi.fn>).mockReset();
});
afterEach(cleanup);

it('decides what shows under a market', () => {
  expect(inScope({ market: 'all', withEveryone: false }, 'ge')).toBe(true);
  expect(inScope({ market: 'ge', withEveryone: false }, 'ge')).toBe(true);
  expect(inScope({ market: 'ge', withEveryone: false }, 'all')).toBe(false);
  expect(inScope({ market: 'ge', withEveryone: true }, 'all')).toBe(true);
  expect(inScope({ market: 'ge', withEveryone: true }, 'es')).toBe(false);
  // An older backend sends no market: that is "for everyone".
  expect(inScope({ market: 'ge', withEveryone: true }, undefined)).toBe(true);
  expect(isMarket('ar')).toBe(true);
  expect(isMarket('fr')).toBe(false);
});

it('sends an idea once: the page keeps the send, and clears the draft only when it has landed', () => {
  goTo('?tab=ideas');
  const { rerender } = render(<HqContentPage />);
  fireEvent.change(screen.getByLabelText('What do you want to launch?'), { target: { value: 'A week of Copa del Rey classics' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send to the agents' }));
  // Still on its way: after a look at another tab the button stays busy and the words stay.
  h.sending = true;
  rerender(<HqContentPage />);
  open('?tab=library');
  open('?tab=ideas');
  expect((screen.getByRole('button', { name: 'Send to the agents' }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByLabelText('What do you want to launch?') as HTMLTextAreaElement).value).toBe('A week of Copa del Rey classics');
  // It landed while the person was elsewhere: the draft is cleared all the same.
  open('?tab=library');
  h.sending = false;
  (h.ideaMutate.mock.calls[0]![1] as { onSuccess: () => void }).onSuccess();
  rerender(<HqContentPage />);
  open('?tab=ideas');
  expect((screen.getByLabelText('What do you want to launch?') as HTMLTextAreaElement).value).toBe('');
});

it('keeps a request written for a game while another tab is open, and opens the other tabs for every market', () => {
  goTo('?tab=days&market=es');
  h.map = {
    today: '2026-12-03', days: ['2026-12-03'], madeInHq: 0,
    games: [{ key: 'lists', name: 'Top Lists', group: 'daily', state: 'on', ranked: false, what: '', content: 'A list a day', madeIn: 'hand', how: 'By hand', shares: [], calendar: null, pool: 'A pool', questionBank: false, canBuildDays: false }],
  };
  render(<HqContentPage />);
  fireEvent.click(screen.getByRole('button', { name: /^Every date, game by game/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Top Lists' }));
  fireEvent.change(screen.getByRole('textbox', { name: /What should be made for Top Lists/ }), { target: { value: 'Lists about African football' } });
  // The request is for everyone, so Ideas opens with no market: it is not hidden behind the one picked earlier.
  fireEvent.click(screen.getByRole('button', { name: 'See what was asked before' }));
  expect(window.location.search).toBe('?tab=ideas');
  open('?tab=days');
  expect((screen.getByRole('textbox', { name: /What should be made for Top Lists/ }) as HTMLTextAreaElement).value).toBe('Lists about African football');
  h.map = undefined;
});
