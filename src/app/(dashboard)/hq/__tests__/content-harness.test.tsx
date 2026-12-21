import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allowanceRows } from '../content/plain';
import { Seats } from '../content/seats';
import type { HarnessOverview, HarnessShowPack, HarnessShowQuestion } from '@/types';

const h = vi.hoisted(() => ({
  data: undefined as unknown,
  error: null as unknown,
  settingsMutate: vi.fn(),
  policyMutate: vi.fn(),
  steeringMutate: vi.fn(),
  directionMutate: vi.fn(),
  requestMutate: vi.fn(),
  cancelMutate: vi.fn(),
  itemMutate: vi.fn(),
  eventMutate: vi.fn(),
  cancelEventMutate: vi.fn(),
  proposalMutate: vi.fn(),
  goLiveMutate: vi.fn(),
  cancelProposalMutate: vi.fn(),
  askMutate: vi.fn(),
  applyAskMutate: vi.fn(),
  dismissAskMutate: vi.fn(),
  swapShowMutate: vi.fn(),
  checkShowMutate: vi.fn(),
  newShowMutate: vi.fn(),
  approveShowMutate: vi.fn(),
  showChanging: false,
  showEmail: undefined as unknown,
  sendEmailMutate: vi.fn(),
  seatEmailMutate: vi.fn(),
}));
vi.mock('next/navigation', () => ({ usePathname: () => '/hq/content', useRouter: () => ({ replace: vi.fn() }), useSearchParams: () => new URLSearchParams('tab=today') }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('../content/ranked-runway', () => ({ RankedRunway: () => null }));
vi.mock('@/hooks', () => ({
  useShowEmail: () => ({ data: h.showEmail, isLoading: false }),
  useTestShowEmail: () => ({ mutate: vi.fn(), isPending: false }),
  useSendShowEmail: () => ({ mutate: h.sendEmailMutate, isPending: false }),
  // The Day Builder sits on the Runway tab; these tests are about the rest of the page.
  useHarnessDays: () => ({ data: { games: [] }, error: null }),
  useHarnessContentMap: () => ({ data: undefined, error: null }),
  useHarnessContentDay: () => ({ data: undefined, error: null, isLoading: false }),
  useHarnessDayRounds: () => ({ data: [], error: null, isLoading: false }),
  useBuildDays: () => ({ mutate: vi.fn(), isPending: false }),
  useHarnessOverview: () => ({ data: h.data, error: h.error, isLoading: false, refetch: vi.fn() }),
  useUpdateHarnessSettings: () => ({ mutate: h.settingsMutate, isPending: false }),
  useSetHarnessPolicy: () => ({ mutate: h.policyMutate, isPending: false }),
  useSetHarnessSteering: () => ({ mutate: h.steeringMutate, isPending: false }),
  useSetHarnessDirection: () => ({ mutate: h.directionMutate, isPending: false }),
  useCreateHarnessRequest: () => ({ mutate: h.requestMutate, isPending: false }),
  useCancelHarnessRequest: () => ({ mutate: h.cancelMutate, isPending: false }),
  useHarnessItemAction: () => ({ mutate: h.itemMutate, isPending: false }),
  useCreateHarnessEvent: () => ({ mutate: h.eventMutate, isPending: false }),
  useCancelHarnessEvent: () => ({ mutate: h.cancelEventMutate, isPending: false }),
  useCreateHarnessProposal: () => ({ mutate: h.proposalMutate, isPending: false }),
  useHarnessProposalGoLive: () => ({ mutate: h.goLiveMutate, isPending: false }),
  useCancelHarnessProposal: () => ({ mutate: h.cancelProposalMutate, isPending: false }),
  useCreateHarnessAsk: () => ({ mutate: h.askMutate, isPending: false }),
  useApplyHarnessAsk: () => ({ mutate: h.applyAskMutate, isPending: false }),
  useDismissHarnessAsk: () => ({ mutate: h.dismissAskMutate, isPending: false }),
  useSwapShowQuestion: () => ({ mutate: h.swapShowMutate, isPending: false }),
  useNewShowPack: () => ({ mutate: h.newShowMutate, isPending: false }),
  useCheckShowPack: () => ({ mutate: h.checkShowMutate, isPending: false }),
  useApproveShowPack: () => ({ mutate: h.approveShowMutate, isPending: false }),
  useShowPackChanging: () => h.showChanging,
  useCreateHarnessIdea: () => ({ mutate: vi.fn(), isPending: false }),
  useScoutHarnessIdeas: () => ({ mutate: vi.fn(), isPending: false }),
  useAcceptHarnessIdea: () => ({ mutate: vi.fn(), isPending: false }),
  useRefuseHarnessIdea: () => ({ mutate: vi.fn(), isPending: false }),
  useHqClock: () => new Date('2026-11-26T18:00:00Z'),
  useSetSeatEmail: () => ({ mutate: h.seatEmailMutate, isPending: false }),
}));

const { default: HqContentPage } = await import('../content/page');

const q = (en: string) => ({
  prompt: { en, ka: `${en} (ka)` },
  options: [
    { text: { en: 'Leeds United' }, correct: true },
    { text: { en: 'Arsenal' }, correct: false },
  ],
  explanation: {},
});

function overview(over: Partial<HarnessOverview> = {}): HarnessOverview {
  return {
    settings: { paused: false, pausedReason: null, maxConcurrentRuns: 3, dailyRunLimit: 1500, updatedAt: null },
    today: { runs: 12, costCents: 340, failed: 1, live: 7 },
    direction: '',
    show: { eventDate: '2027-01-04', episode: 307, showAt: '2027-01-04T18:00:00.000Z', loaded: false, loadedIsThisPack: false, pack: null },
    runway: [
      { key: 'dato-falso', label: 'Dato Falso', storedThrough: '2026-12-05', calendarEnds: '2026-12-05', endsOn: '2026-12-05', daysLeft: 9, limitedBy: 'both' },
      { key: 'buscaminas', label: 'Minesweeper', storedThrough: '2027-02-22', calendarEnds: null, endsOn: '2027-02-22', daysLeft: 88, limitedBy: 'content' },
    ],
    allCategories: [{ id: 'c1', name: 'Manchester United' }, { id: 'c9', name: 'Real Madrid' }],
    contentEvents: [{ id: 'e1', title: 'El Clásico', happensOn: '2026-12-14', notes: '', categories: ['Real Madrid', 'Barcelona'], perCategory: 10, difficulty: 'mixed', status: 'open', createdBy: 'Tato', live: 5, working: 7, dropped: 0 }],
    proposals: [{ id: 'p1', name: 'Inter Miami', why: 'the Messi era', target: 30, status: 'filling', proposedBy: 'Tato', inGame: false, live: 31, working: 0, putInOrder: 1, clueChain: 1, specialsRequired: true, createdAt: null }],
    asks: [
      {
        id: 'a1', message: 'focus on Spanish clubs', askedBy: 'Tato', status: 'answered', reply: 'Boosting Real Madrid and ordering El Clásico questions.',
        actions: [
          { valid: true, summary: 'Boost: Real Madrid', action: {} },
          { valid: true, summary: 'Order 10 medium questions for Real Madrid: El Clásico history', action: {} },
          { valid: false, summary: 'An action that could not be read', action: {} },
        ],
        applied: [], error: null, appliedBy: null, createdAt: new Date().toISOString(),
      },
    ],
    classic: {
      viewCap: 100,
      shortCategories: 2,
      totalShortage: 113,
      categories: [
        { categoryId: 'c2', slug: 'world-cup', name: 'World Cup', views30d: 10046, pool: 921, inPipeline: 0, needed: 101, shortage: 0, priority: 'normal', direction: '', liveLast7d: 0 },
        { categoryId: 'c1', slug: 'manchester-united', name: 'Manchester United', views30d: 12129, pool: 19, inPipeline: 8, needed: 122, shortage: 103, priority: 'normal', direction: '', liveLast7d: 14 },
        { categoryId: 'c3', slug: 'milan', name: 'AC Milan', views30d: 3000, pool: 20, inPipeline: 0, needed: 30, shortage: 10, priority: 'boost', direction: 'more 90s', liveLast7d: 0 },
      ],
    },
    stages: [
      { mode: 'classic', stage: 'draft', count: 3 },
      { mode: 'classic', stage: 'validated', count: 56 },
      { mode: 'classic', stage: 'verified', count: 2 },
      { mode: 'classic', stage: 'localized', count: 1 },
      { mode: 'classic', stage: 'escalated', count: 41 },
    ],
    jobs: [{ kind: 'make', status: 'running', count: 2 }],
    accounts: [
      { id: 'claude-premium-1', provider: 'claude', label: 'Claude premium seat 1', secretRef: 'HARNESS_CLAUDE_PREMIUM_1_TOKEN', status: 'active', reservedForPeople: false, softPct: 90, state: 'ok', blockedUntil: null, windows: { five_hour: { status: 'allowed', utilization: 0.42, resets_at: null } }, lastError: null },
    ],
    agents: [
      { slug: 'fact-checker', name: 'Fact Checker', team: 'checking', description: 'Checks every claim.', provider: 'codex', model: 'gpt-6.1-sol', effort: 'high', primaryAccount: 'codex-1', fallbackAccounts: [], status: 'active', runsToday: 5, costCentsToday: 0, lastRunAt: null },
    ],
    runs: [],
    events: [
      { id: '1', type: 'item_stage', level: 'info', message: 'approved -> live', itemId: 'i1', category: 'Manchester United', prompt: 'Who scored in 1999?', createdAt: '2026-11-25T12:00:00Z' },
      { id: '2', type: 'worker', level: 'info', message: 'worker w1 started', itemId: null, createdAt: '2026-11-25T12:00:00Z' },
    ],
    policies: [{ key: 'classic.release_status', value: 'published', note: '', editable: true, updatedAt: null }],
    needsYou: [{ id: 'i9', version: 6, category: 'Manchester United', difficulty: 'hard', question: q('From which club did Cantona join?'), issues: ['the year is wrong'], updatedAt: null }],
    recentLive: [{ id: 'i5', version: 9, category: 'Liverpool', difficulty: 'easy', question: q('Who won in Istanbul?'), questionId: 'q5', releasedAt: null }],
    requests: [{ id: 'b1', category: 'Real Madrid', difficulty: 'hard', count: 20, topic: 'Champions League finals', deadline: '2026-12-10', requestedBy: 'Tato', status: 'open', live: 4, working: 9, dropped: 1, createdAt: null }],
    ...over,
  };
}

/** Opens one of the Content tab's sections. */
const open = (name: string) => fireEvent.click(screen.getByRole('tab', { name: new RegExp(`^${name}`) }));

beforeEach(() => {
  h.data = overview();
  h.error = null;
  for (const f of Object.values(h)) if (typeof f === 'function' && 'mockReset' in f) (f as ReturnType<typeof vi.fn>).mockReset();
});
afterEach(cleanup);

it('says in one line what happened today and what needs a person', () => {
  render(<HqContentPage />);
  expect(screen.getByText('Agents working')).toBeTruthy();
  expect(screen.getByText('new questions in Kickoff today').parentElement?.textContent).toContain('7');
  // every stuck question counts, not only the 30 listed
  expect(screen.getByText('questions need you').parentElement?.textContent).toContain('41');
});

it('shows the five steps with what is in each', () => {
  render(<HqContentPage />);
  const checking = screen.getByText('2. Checking').parentElement!;
  expect(within(checking).getByText('56', { exact: true })).toBeTruthy();
  const translating = screen.getByText('3. Translating').parentElement!;
  expect(within(translating).getByText('3', { exact: true })).toBeTruthy(); // verified + localized
});

it('lists boosted categories first, by name, with how long until full', () => {
  render(<HqContentPage />);
  open('Library');
  const table = screen.getByText('Full in').closest('table')!;
  const names = within(table).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0].textContent);
  expect(names[0]).toContain('AC Milan');
  expect(names[1]).toContain('Manchester United');
  expect(screen.getByText('About 52 days')).toBeTruthy(); // 103 not yet live at 2 a day
  expect(screen.getByText('more 90s')).toBeTruthy();
});

it('holds a category from its priority switch', () => {
  render(<HqContentPage />);
  open('Library');
  const group = screen.getByRole('group', { name: 'Priority for Manchester United' });
  fireEvent.click(within(group).getByRole('button', { name: 'Hold' }));
  expect(h.steeringMutate).toHaveBeenCalledWith({ categoryId: 'c1', priority: 'hold' }, expect.anything());
});

it('approves a stuck question at the version on screen', () => {
  render(<HqContentPage />);
  expect(screen.getByText('• the year is wrong')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /approve/i }));
  expect(h.itemMutate).toHaveBeenCalledWith({ itemId: 'i9', version: 6, action: 'approve', note: '' }, expect.anything());
});

it('needs a reason before a live question can be flagged', () => {
  render(<HqContentPage />);
  fireEvent.click(screen.getByRole('button', { name: 'Flag this question' }));
  const take = screen.getByRole('button', { name: 'Take it out' }) as HTMLButtonElement;
  expect(take.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('What is wrong'), { target: { value: 'two answers are right' } });
  fireEvent.click(take);
  expect(h.itemMutate).toHaveBeenCalledWith({ itemId: 'i5', version: 9, action: 'flag', note: 'two answers are right' }, expect.anything());
});

it('shows questions in another language', () => {
  render(<HqContentPage />);
  const live = screen.getByText('Just went live').closest('section')!;
  fireEvent.click(within(live).getByRole('button', { name: 'ka' }));
  expect(within(live).getByText('Who won in Istanbul? (ka)')).toBeTruthy();
});

it('shows orders with their progress and can cancel an open one', () => {
  render(<HqContentPage />);
  open('In progress');
  expect(screen.getByText('Champions League finals')).toBeTruthy();
  expect(screen.getByText(/needed by 2026-12-10/)).toBeTruthy();
  const orders = screen.getByText('Champions League finals').closest('section')!;
  fireEvent.click(within(orders).getByRole('button', { name: 'Cancel' }));
  expect(h.cancelMutate).toHaveBeenCalledWith('b1', expect.anything());
});

it('puts activity in plain words and hides engine noise', () => {
  render(<HqContentPage />);
  expect(screen.getByText('Manchester United: “Who scored in 1999?” — went live in Kickoff')).toBeTruthy();
  expect(screen.queryByText(/worker w1 started/)).toBeNull();
});

it('keeps the technical view in its own tab, and shows the agents as a team', () => {
  render(<HqContentPage />);
  expect(screen.queryByText('Fact Checker')).toBeNull();
  open('Agents');
  expect(screen.getByText('Fact Checker')).toBeTruthy();
  expect(screen.getByText('Checking')).toBeTruthy();
  expect(screen.getByText('Working')).toBeTruthy();
  open('Engine room');
  expect(screen.getByText('(waits, no fallback)')).toBeTruthy();
  expect(screen.getByText('five-hour 42%')).toBeTruthy();
});


it('pauses running agents with a reason', () => {
  render(<HqContentPage />);
  fireEvent.click(screen.getByRole('button', { name: /pause agents/i }));
  expect(h.settingsMutate).toHaveBeenCalledWith({ paused: true, pausedReason: 'Paused from the CMS' }, expect.anything());
});

it('shows a load error with a retry', () => {
  h.data = undefined;
  h.error = new Error('down');
  render(<HqContentPage />);
  expect(screen.getByRole('button', { name: /retry|try again/i })).toBeTruthy();
});

it('keeps the data but warns when a refresh fails', () => {
  h.error = new Error('down');
  render(<HqContentPage />);
  expect(screen.getByText(/couldn.t refresh/i)).toBeTruthy();
  open('Library');
  expect(screen.getByText('Manchester United', { selector: 'div' })).toBeTruthy();
});

it('lets the team apply only the Assistant proposals they tick', () => {
  render(<HqContentPage />);
  expect(screen.getByText('Boosting Real Madrid and ordering El Clásico questions.')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Order 10 medium questions for Real Madrid: El Clásico history'));
  fireEvent.click(screen.getByRole('button', { name: /apply 1 selected/i }));
  expect(h.applyAskMutate).toHaveBeenCalledWith({ id: 'a1', indexes: [0] }, expect.anything());
});

it('sends a message to the Assistant', () => {
  render(<HqContentPage />);
  fireEvent.change(screen.getByLabelText('Ask HQ'), { target: { value: 'more Georgian league questions' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  expect(h.askMutate).toHaveBeenCalledWith('more Georgian league questions', expect.anything());
});

it('shows events with their progress and new categories ready to go live', () => {
  render(<HqContentPage />);
  open('In progress');
  expect(screen.getByText('El Clásico')).toBeTruthy();
  expect(screen.getByText('Real Madrid, Barcelona · 10 each · by Tato')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /go live/i }));
  expect(h.goLiveMutate).toHaveBeenCalledWith('p1', expect.anything());
});

it('adds an event for the categories picked', () => {
  render(<HqContentPage />);
  open('In progress');
  fireEvent.click(screen.getByRole('button', { name: /add event/i }));
  fireEvent.change(screen.getByLabelText('Event'), { target: { value: 'El Clásico' } });
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-14' } });
  fireEvent.change(screen.getByLabelText(/^Categories/), { target: { value: 'real' } });
  fireEvent.click(screen.getByRole('button', { name: '+ Real Madrid' }));
  fireEvent.click(screen.getAllByRole('button', { name: 'Add event' }).at(-1)!);
  expect(h.eventMutate).toHaveBeenCalledWith(
    { title: 'El Clásico', happensOn: '2026-12-14', notes: '', categoryIds: ['c9'], perCategory: 10, difficulty: 'mixed', market: 'all' },
    expect.anything()
  );
});

it('keeps a new category from going live until Kickoff can use it', () => {
  const base = overview();
  h.data = overview({ proposals: [{ ...base.proposals[0], clueChain: 0 }] });
  render(<HqContentPage />);
  open('In progress');
  expect(screen.getByText('Before it can go live, add a clue-chain question under Questions.')).toBeTruthy();
  expect((screen.getByRole('button', { name: /go live/i }) as HTMLButtonElement).disabled).toBe(true);
});

it('shows the games running out of content first, and the rest on request', () => {
  render(<HqContentPage />);
  const runway = screen.getByRole('heading', { name: /^Runway/ }).closest('section')!;
  expect(within(runway).getByText('Dato Falso')).toBeTruthy();
  expect(within(runway).getByText('Running out')).toBeTruthy();
  expect(within(runway).getByText(/Needs more days and its fixed end date lifted/)).toBeTruthy();
  expect(within(runway).queryByText('Minesweeper')).toBeNull();
  fireEvent.click(within(runway).getByRole('button', { name: 'Show all 2' }));
  expect(within(runway).getByText('Minesweeper')).toBeTruthy();
});

it('counts what is urgent on the tabs and opens the full runway', () => {
  render(<HqContentPage />);
  expect(screen.getByRole('tab', { name: /^Runway/ }).textContent).toContain('1'); // one game under 14 days
  expect(screen.getByRole('tab', { name: /^In progress/ }).textContent).toContain('1'); // one open order
  open('Runway');
  expect(screen.getByText('Minesweeper')).toBeTruthy(); // every game, not only the short ones
  expect(screen.queryByText('Just went live')).toBeNull();
});

it('shows every agent as paused while the pause switch is on', () => {
  h.data = overview({ settings: { paused: true, pausedReason: 'maintenance', maxConcurrentRuns: 3, dailyRunLimit: 1500, updatedAt: null } });
  render(<HqContentPage />);
  open('Agents');
  expect(screen.queryByText('Working')).toBeNull();
  expect(screen.getByText('Paused')).toBeTruthy();
});

const showQ = (index: number, over: Partial<HarnessShowQuestion> = {}): HarnessShowQuestion => ({
  index, kind: 'true_false', check: 'ok', note: '', prompt: { ka: `კითხვა ${index}`, en: `Statement ${index}` }, image: null, options: [], answer: { ka: 'მცდარია', en: 'False' }, lines: [], ...over,
});
const showPack = (status: HarnessShowPack['status'], questions: HarnessShowQuestion[]): HarnessShowPack => ({
  id: 'sp1', status, approvedBy: status === 'approved' ? 'Tato' : null, updatedAt: '2026-11-26T10:00:00Z',
  counts: { total: questions.length, ok: questions.filter((x) => x.check === 'ok').length, flagged: questions.filter((x) => x.check === 'flagged').length, notChecked: questions.filter((x) => x.check === 'skipped').length, checking: questions.filter((x) => x.check === 'unchecked').length },
  rounds: [{ kind: 'true_false', title: 'თამაში 1 · მართალია თუ მცდარი', cut: { keep_percent: 50 }, questions }],
});
const withShow = (pack: HarnessShowPack | null, over: Partial<HarnessOverview['show']> = {}) =>
  overview({ show: { eventDate: '2027-01-04', episode: 307, showAt: '2027-01-04T18:00:00.000Z', loaded: false, loadedIsThisPack: false, pack, ...over } });

it('says on Today that the show pack is being prepared, and that paused agents prepare none', () => {
  h.data = withShow(null);
  render(<HqContentPage />);
  const card = screen.getByRole('heading', { name: /^Monday show/ }).closest('section')!;
  expect(within(card).getByText(/episode 307 · Monday, 4 January 2027/)).toBeTruthy();
  expect(within(card).getByText(/The agents are preparing one/)).toBeTruthy();
  cleanup();
  h.data = { ...withShow(null), settings: { paused: true, pausedReason: null, maxConcurrentRuns: 3, dailyRunLimit: 1500, updatedAt: null } };
  render(<HqContentPage />);
  expect(screen.getByText(/The agents are paused, so none is being prepared/)).toBeTruthy();
});

it('shows a ready pack question by question and lets a person swap one and approve', () => {
  h.data = withShow(showPack('ready', [showQ(0), showQ(1, { check: 'flagged', note: 'The record was broken in 2025.' }), showQ(2, { check: 'skipped', note: 'The checker could not run.' })]));
  render(<HqContentPage />);
  expect(screen.getByRole('tab', { name: /Monday show\s*1/ })).toBeTruthy();
  open('Monday show');
  expect(screen.getByRole('status').textContent).toMatch(/Ready for you: 3 questions, 1 checked, 1 flagged, 1 not checked/);
  expect(screen.getByText(/After this round the top 50% go through/)).toBeTruthy();
  const second = screen.getByRole('article', { name: 'Question 2' });
  expect(within(second).getByText('Flagged')).toBeTruthy();
  expect(within(second).getByText('The record was broken in 2025.')).toBeTruthy();
  expect(within(second).getByText('მცდარია')).toBeTruthy();
  fireEvent.click(within(second).getByRole('button', { name: 'Change question 2' }));
  expect(h.swapShowMutate).toHaveBeenCalledWith({ id: 'sp1', index: 1, seen: '2026-11-26T10:00:00Z' }, expect.anything());

  fireEvent.click(screen.getByRole('button', { name: 'Approve and load for the show' }));
  expect(screen.getByText(/2 questions are flagged or not checked: read them first/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Approve and load' }));
  expect(h.approveShowMutate).toHaveBeenCalledWith({ id: 'sp1', seen: '2026-11-26T10:00:00Z' }, expect.anything());
});

it('sends the reminder email it to Georgian players after a confirmation', () => {
  h.data = withShow(showPack('approved', [showQ(0)]));
  h.showEmail = {
    eventDate: '2027-01-04', blocked: null, subject: '🔴 დღეს 22:00-ზე ორშაბათობა', html: '<p>preview</p>',
    sent: 21, remaining: 7900, running: null, last: null,
  };
  render(<HqContentPage />);
  open('Monday show');
  fireEvent.click(screen.getByRole('button', { name: 'Send to 7,900 Georgian players' }));
  expect(screen.getByText(/goes to 7,900 Georgian players/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Send to 7,900 players' }));
  expect(h.sendEmailMutate).toHaveBeenCalledWith('2027-01-04', expect.anything());
  h.showEmail = undefined;
});

it('keeps the reminder button off outside a show Monday and on servers without email', () => {
  h.data = withShow(showPack('approved', [showQ(0)]));
  h.showEmail = { eventDate: '2027-01-04', blocked: 'Email is off on this server: only production sends email.', subject: 's', html: '', sent: 0, remaining: 10, running: null, last: null };
  render(<HqContentPage />);
  open('Monday show');
  expect((screen.getByRole('button', { name: 'Send to 10 Georgian players' }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText(/only production sends email/)).toBeTruthy();
  h.showEmail = undefined;
});

it('closes the approval question when the pack changes underneath it', () => {
  h.data = withShow(showPack('ready', [showQ(0)]));
  const view = render(<HqContentPage />);
  open('Monday show');
  fireEvent.click(screen.getByRole('button', { name: 'Approve and load for the show' }));
  expect(screen.getByRole('button', { name: 'Approve and load' })).toBeTruthy();
  h.data = withShow({ ...showPack('ready', [showQ(0, { prompt: { ka: 'სხვა კითხვა' } })]), updatedAt: '2026-11-26T10:05:00Z' });
  view.rerender(<HqContentPage />);
  expect(screen.queryByRole('button', { name: 'Approve and load' })).toBeNull();
});

it('does not let anyone approve while the checker is still working, nor change a question while flagged ones are swapped', () => {
  h.data = withShow(showPack('checking', [showQ(0), showQ(1, { check: 'unchecked' })]));
  render(<HqContentPage />);
  open('Monday show');
  expect(screen.getByRole('status').textContent).toMatch(/The checker is verifying 1 of 2 questions/);
  expect((screen.getByRole('button', { name: 'Approve and load for the show' }) as HTMLButtonElement).disabled).toBe(true);
  // Another question can be changed meanwhile; only saving waits for the checker.
  expect(screen.getByRole('button', { name: 'Change question 1' })).toBeTruthy();
  expect(within(screen.getByRole('article', { name: 'Question 2' })).getByText('Being checked')).toBeTruthy();
  cleanup();
  h.data = withShow(showPack('flagged', [showQ(0), showQ(1, { check: 'flagged' })]));
  render(<HqContentPage />);
  open('Monday show');
  expect(screen.queryByRole('button', { name: /Change question/ })).toBeNull();
});

it('keeps changed questions unchecked until the person presses Check, and does not let the pack be approved before', () => {
  h.data = withShow(showPack('ready', [showQ(0), showQ(1, { check: 'unchecked' }), showQ(2, { check: 'unchecked' })]));
  render(<HqContentPage />);
  open('Monday show');
  expect(screen.getByRole('status').textContent).toMatch(/2 changed questions have not been checked yet\. Change any others you want, then press Check\./);
  expect(within(screen.getByRole('article', { name: 'Question 2' })).getByText('New, not checked yet')).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Approve and load for the show' }) as HTMLButtonElement).disabled).toBe(true);
  // Still choosing: every question can be changed again, the unchecked ones too.
  expect(screen.getByRole('button', { name: 'Change question 1' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Change question 3' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Check 2 changed questions' }));
  expect(h.checkShowMutate).toHaveBeenCalledWith('sp1', expect.anything());
});

it('lets a person change a question of an approved pack, and says the show keeps the earlier version until it is saved', () => {
  h.data = withShow(showPack('approved', [showQ(0), showQ(1)]), { loaded: true, loadedIsThisPack: true });
  const view = render(<HqContentPage />);
  open('Monday show');
  fireEvent.click(screen.getByRole('button', { name: 'Change question 2' }));
  expect(h.swapShowMutate).toHaveBeenCalledWith({ id: 'sp1', index: 1, seen: '2026-11-26T10:00:00Z' }, expect.anything());
  // The changed pack comes back checked: not approved any more, the show still holding what was approved.
  h.data = withShow({ ...showPack('ready', [showQ(0), showQ(1, { prompt: { ka: 'ახალი კითხვა' } })]), updatedAt: '2026-11-26T10:05:00Z' }, { loaded: true, loadedIsThisPack: true });
  view.rerender(<HqContentPage />);
  expect(screen.getByRole('status').textContent).toMatch(/Changed but not saved: 2 questions, 2 checked\. The show still has the version approved earlier until you save this one\./);
  fireEvent.click(screen.getByRole('button', { name: 'Save and load for the show' }));
  expect(screen.getByText(/It replaces the version approved earlier/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Save and load' }));
  expect(h.approveShowMutate).toHaveBeenCalledWith({ id: 'sp1', seen: '2026-11-26T10:05:00Z' }, expect.anything());
});

it('shows an approved pack as loaded, warns when another pack was loaded by hand, and can ask for a new pack before approval', () => {
  h.data = withShow(showPack('approved', [showQ(0)]), { loaded: true, loadedIsThisPack: true });
  render(<HqContentPage />);
  open('Monday show');
  expect(screen.getByRole('status').textContent).toMatch(/Approved by Tato and loaded for the show/);
  expect(screen.queryByRole('button', { name: 'Approve and load for the show' })).toBeNull();
  expect(screen.queryByRole('button', { name: /New pack/ })).toBeNull();
  cleanup();
  h.data = withShow(showPack('approved', [showQ(0)]), { loaded: true, loadedIsThisPack: false });
  render(<HqContentPage />);
  open('Monday show');
  expect(screen.getByRole('status').textContent).toMatch(/a different one/);
  cleanup();
  h.data = withShow(showPack('ready', [showQ(0)]));
  render(<HqContentPage />);
  open('Monday show');
  fireEvent.click(screen.getByRole('button', { name: /New pack/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Build a new pack' }));
  expect(h.newShowMutate).toHaveBeenCalledWith('sp1', expect.anything());
});

it('locks every show pack button while a change is on its way, and still opens when the backend has no show yet', () => {
  h.showChanging = true;
  h.data = withShow(showPack('ready', [showQ(0)]));
  render(<HqContentPage />);
  open('Monday show');
  expect((screen.getByRole('button', { name: 'Approve and load for the show' }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole('button', { name: /New pack/ }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.queryByRole('button', { name: /Change question/ })).toBeNull();
  h.showChanging = false;
  cleanup();
  h.data = { ...overview(), show: undefined };
  render(<HqContentPage />);
  expect(screen.getByRole('heading', { name: /^Runway/ })).toBeTruthy();
  open('Monday show');
  expect(screen.getByText('The Monday show is not available yet.')).toBeTruthy();
});

const seat = (id: string, over: Partial<HarnessOverview['accounts'][number]> = {}): HarnessOverview['accounts'][number] => ({
  id, provider: 'claude', label: id, secretRef: 'X', status: 'active', reservedForPeople: false, softPct: 90, state: 'ok', blockedUntil: null, windows: {}, lastError: null, maxParallel: 2, running: 0, runsToday: 0, ...over,
});

it('shows each subscription: working, free, or used up and until when', () => {
  h.data = {
    ...overview(),
    queue: { running: 2, ready: 5, waiting: 0, nextAt: null, dailyLimitReached: false },
    accounts: [
      seat('Ultra', { running: 2, maxParallel: 3, runsToday: 40, windows: { five_hour: { status: 'allowed', utilization: 0.42, resets_at: '2026-11-26T20:00:00Z' } } }),
      seat('Premium 1', { state: 'limit', blockedUntil: '2026-11-26T20:00:00Z' }),
      seat('Premium 2'),
      seat('Codex', { provider: 'codex', state: 'auth', blockedUntil: '2026-11-26T18:20:00Z' }),
    ],
  };
  render(<HqContentPage />);
  expect(screen.getByText('Agents working')).toBeTruthy();
  expect(screen.getByText('2 running now on 1 subscription, 5 jobs next in line.')).toBeTruthy();
  open('Agents');
  const subs = screen.getByRole('heading', { name: /^Subscriptions/ }).closest('section')!;
  expect(within(subs).getByText('Working: 2 of 3 at once')).toBeTruthy();
  expect(within(subs).getByText('Used up until Fri 27 Nov 00:00')).toBeTruthy();
  expect(within(subs).getByText('Free')).toBeTruthy();
  expect(within(subs).getByText('Needs a new login')).toBeTruthy();
  expect(within(subs).getByText('42% used · 58% left · resets Fri 27 Nov 00:00')).toBeTruthy();
  expect(within(subs).getByRole('img', { name: 'Session (5 hours): 42% used, 58% left' })).toBeTruthy();
  // A Claude subscription always shows both allowances; Codex says it has no figure.
  expect(within(subs).getAllByText('no reading yet').length).toBeGreaterThan(0);
  expect(within(subs).getByText('Codex does not tell us how much of its allowance is used.')).toBeTruthy();
});

describe('a subscription\'s allowances', () => {
  const at = Date.parse('2026-11-29T12:00:00Z');
  const win = (utilization: number | null, resets_at: string | null, status = 'allowed') => ({ status, utilization, resets_at });
  it('says how much is used and left, and when it resets', () => {
    const rows = allowanceRows({ provider: 'claude', softPct: 90, windows: { five_hour: win(0.374, '2026-11-29T14:00:00Z'), seven_day: win(0.93, '2026-12-01T21:00:00Z') } }, at);
    expect(rows).toEqual([
      { key: 'five_hour', label: 'Session (5 hours)', used: 37, left: 63, resets: '2026-11-29T14:00:00Z', note: null, high: false },
      { key: 'seven_day', label: 'Weekly', used: 93, left: 7, resets: '2026-12-01T21:00:00Z', note: null, high: true, hitUntil: '2026-12-01T21:00:00Z', hitHard: false },
    ]);
  });
  it('counts a spent allowance as fully used, and gives no number for one past its reset', () => {
    const rows = allowanceRows({ provider: 'claude', softPct: 90, windows: { five_hour: win(0.6, '2026-11-29T11:00:00Z'), seven_day: win(null, '2026-12-01T21:00:00Z', 'rejected') } }, at);
    expect(rows[0]).toMatchObject({ used: null, left: null, resets: null, note: 'no run since it reset' });
    expect(rows[1]).toMatchObject({ used: 100, left: 0, resets: '2026-12-01T21:00:00Z', high: true, hitUntil: '2026-12-01T21:00:00Z', hitHard: true });
  });
  it('counts the stop share by the unrounded reading, like the router', () => {
    const rows = allowanceRows({ provider: 'claude', softPct: 90, windows: { five_hour: win(0.896, '2026-11-29T14:00:00Z'), seven_day: win(0.9, '2026-12-01T21:00:00Z') } }, at);
    expect(rows[0]).toMatchObject({ used: 90, high: false });
    expect(rows[0].hitUntil).toBeUndefined();
    expect(rows[1]).toMatchObject({ high: true, hitUntil: '2026-12-01T21:00:00Z', hitHard: false });
  });
  it('a full share Claude has not refused is the agents\' stop, not a refusal', () => {
    const rows = allowanceRows({ provider: 'claude', softPct: 90, windows: { seven_day: win(1, '2026-12-01T21:00:00Z', 'allowed_warning') } }, at);
    expect(rows[1]).toMatchObject({ used: 100, hitHard: false });
  });
  it('marks the worker\'s 15-minute retry time as a guess', () => {
    const rows = allowanceRows({ provider: 'claude', softPct: 90, windows: { seven_day: { status: 'rejected', utilization: null, resets_at: '2026-11-29T12:15:00.000Z', seen_at: '2026-11-29T12:00:00.000Z' } } }, at);
    expect(rows[1]).toMatchObject({ resetGuessed: true, hitHard: true });
  });
  it('says so when there is no reading, and never shows a number it does not have', () => {
    const rows = allowanceRows({ provider: 'claude', softPct: 90, windows: { five_hour: win(null, '2026-11-29T14:00:00Z') } }, at);
    expect(rows[0]).toMatchObject({ used: null, left: null, note: 'no reading yet', resets: '2026-11-29T14:00:00Z' });
    expect(rows[1]).toMatchObject({ key: 'seven_day', used: null, note: 'no reading yet', resets: null });
    expect(allowanceRows({ provider: 'codex', softPct: 90, windows: {} }, at)).toEqual([]);
  });
  it('keeps a share inside 0 to 100 and shows other live allowances after the two main ones', () => {
    const rows = allowanceRows({ provider: 'claude', softPct: 90, windows: { seven_day_opus: win(1.4, '2026-12-01T21:00:00Z'), old: win(0.5, '2026-11-01T00:00:00Z') } }, at);
    expect(rows.map((r) => r.key)).toEqual(['five_hour', 'seven_day', 'seven_day_opus']);
    expect(rows[2]).toMatchObject({ label: 'Weekly Opus allowance', used: 100, left: 0 });
  });
});

describe('subscription cards', () => {
  const seat = (over: Partial<HarnessOverview['accounts'][number]>) =>
    ({ id: 'claude-premium-1', provider: 'claude', label: 'Claude Premium 1', secretRef: 'X', status: 'active', reservedForPeople: false, softPct: 90, state: 'ok', blockedUntil: null, windows: {}, lastError: null, ...over }) as HarnessOverview['accounts'][number];
  const show = (accounts: HarnessOverview['accounts']) => render(<Seats data={{ accounts } as HarnessOverview} />);

  it('says until when each limit is hit, session and weekly', () => {
    show([seat({ windows: { five_hour: { status: 'rejected', utilization: null, resets_at: '2026-11-26T20:00:00Z' }, seven_day: { status: 'allowed', utilization: 0.92, resets_at: '2026-11-28T20:00:00Z' } } })]);
    expect(screen.getByText('Limit hit until Fri 27 Nov 00:00')).toBeTruthy();
    expect(screen.getByText('Limit hit (agents stop at 90%) until Sun 29 Nov 00:00')).toBeTruthy();
    expect(screen.getByText('Used up until Sun 29 Nov 00:00')).toBeTruthy();
  });

  it('shows the login and lets the team set it, with the weekly reset to match the account by', () => {
    show([seat({ email: 'a@quizball.io' }), seat({ id: 'claude-premium-2', label: 'Claude Premium 2', email: null, windows: { seven_day: { status: 'allowed', utilization: 0.1, resets_at: '2026-11-28T20:00:00Z' } } })]);
    expect(screen.getByText('a@quizball.io')).toBeTruthy();
    const second = screen.getByRole('article', { name: 'Claude Premium 2' });
    fireEvent.click(within(second).getByRole('button', { name: 'Set email' }));
    expect(within(second).getByText(/If its weekly limit resets Sun 29 Nov 00:00, it is this one/)).toBeTruthy();
    fireEvent.change(within(second).getByLabelText('Login of Claude Premium 2'), { target: { value: ' b@quizball.io ' } });
    fireEvent.click(within(second).getByRole('button', { name: 'Save' }));
    expect(h.seatEmailMutate).toHaveBeenCalledWith({ id: 'claude-premium-2', email: 'b@quizball.io' }, expect.anything());
  });

  it('does not offer a guessed weekly reset to match the account by', () => {
    show([seat({ email: null, windows: { seven_day: { status: 'rejected', utilization: null, resets_at: '2026-11-26T18:15:00.000Z', seen_at: '2026-11-26T18:00:00.000Z' } } })]);
    fireEvent.click(screen.getByRole('button', { name: 'Set email' }));
    expect(screen.getByText(/no weekly reset time yet/)).toBeTruthy();
  });

  it('shows no login line when the backend does not send one yet', () => {
    show([seat({})]);
    expect(screen.queryByText('Login not set yet')).toBeNull();
  });
});

it('says why the agents are quiet: every subscription used up, the daily limit, or nothing to do', () => {
  const used = [seat('Ultra', { state: 'limit', blockedUntil: '2026-11-27T02:00:00Z' }), seat('Premium 1', { state: 'limit', blockedUntil: '2026-11-26T20:00:00Z' })];
  h.data = { ...overview(), accounts: used, queue: { running: 0, ready: 12, waiting: 0, nextAt: null, dailyLimitReached: false } };
  render(<HqContentPage />);
  expect(screen.getByText('Agents waiting')).toBeTruthy();
  expect(screen.getByText('Every subscription is used up. The first one is back Fri 00:00. 12 jobs waiting.')).toBeTruthy();
  cleanup();
  h.data = { ...overview(), accounts: [seat('Ultra')], queue: { running: 0, ready: 12, waiting: 0, nextAt: null, dailyLimitReached: true } };
  render(<HqContentPage />);
  expect(screen.getByText('Agents stopped for today')).toBeTruthy();
  cleanup();
  h.data = { ...overview(), accounts: [seat('Ultra')], queue: { running: 0, ready: 0, waiting: 0, nextAt: null, dailyLimitReached: false } };
  render(<HqContentPage />);
  // Questions are still missing: the queue is only empty between two planning rounds.
  expect(screen.getByText('Between rounds')).toBeTruthy();
  cleanup();
  const full = overview();
  h.data = { ...full, classic: { ...full.classic, totalShortage: 0, shortCategories: 0 }, accounts: [seat('Ultra')], queue: { running: 0, ready: 0, waiting: 0, nextAt: null, dailyLimitReached: false } };
  render(<HqContentPage />);
  expect(screen.getByText('Nothing to do right now')).toBeTruthy();
});

it('lists what was taken out of the show pack and why', () => {
  h.data = withShow({ ...showPack('ready', [showQ(0)]), removed: [{ kind: 'true_false', by: 'checker', note: 'The record was broken in 2026.', text: { ka: 'ძველი კითხვა', en: 'Old statement' }, at: null }] });
  render(<HqContentPage />);
  open('Monday show');
  expect(screen.getByText('Taken out of this pack (1)')).toBeTruthy();
  expect(screen.getByText('ძველი კითხვა')).toBeTruthy();
  expect(screen.getByText('The record was broken in 2026.')).toBeTruthy();
});

it('keeps the status honest in the awkward cases: put-off jobs, logins, a limit reached mid-run, a seat that ran out while running', () => {
  const used = [seat('Ultra', { state: 'limit', blockedUntil: '2026-11-27T02:00:00Z' })];
  h.data = { ...overview(), accounts: used, queue: { running: 0, ready: 0, waiting: 9, nextAt: '2026-11-27T02:00:00Z', dailyLimitReached: false } };
  render(<HqContentPage />);
  expect(screen.getByText('Every subscription is used up. The first one is back Fri 06:00. 9 jobs waiting.')).toBeTruthy();
  cleanup();
  h.data = { ...overview(), accounts: [seat('Codex', { state: 'auth', blockedUntil: '2026-11-26T18:20:00Z' })], queue: { running: 0, ready: 4, waiting: 0, nextAt: null, dailyLimitReached: false } };
  render(<HqContentPage />);
  expect(screen.getByText('Agents cannot work')).toBeTruthy();
  expect(screen.getByText('Every subscription needs a new login on the worker. 4 jobs waiting.')).toBeTruthy();
  cleanup();
  h.data = { ...overview(), accounts: [seat('Ultra', { running: 2 })], queue: { running: 2, ready: 3, waiting: 0, nextAt: null, dailyLimitReached: true } };
  render(<HqContentPage />);
  expect(screen.getByText('Agents finishing for today')).toBeTruthy();
  cleanup();
  h.data = { ...overview(), accounts: [seat('Ultra', { running: 1, state: 'limit', blockedUntil: '2026-11-27T02:00:00Z' }), seat('Premium 1')], queue: { running: 1, ready: 0, waiting: 0, nextAt: null, dailyLimitReached: false } };
  render(<HqContentPage />);
  expect(screen.getByText('1 running now on 1 subscription.')).toBeTruthy();
  open('Agents');
  expect(screen.getByText(/1 still finishing/)).toBeTruthy();
});

it('never calls a seat with a rejected login free, and says so when no subscription is switched on', () => {
  h.data = { ...overview(), accounts: [seat('Codex', { provider: 'codex', state: 'auth', blockedUntil: null })], queue: { running: 0, ready: 4, waiting: 0, nextAt: null, dailyLimitReached: false } };
  render(<HqContentPage />);
  expect(screen.getByText('Agents cannot work')).toBeTruthy();
  open('Agents');
  expect(screen.getByText('Needs a new login')).toBeTruthy();
  cleanup();
  h.data = { ...overview(), accounts: [seat('Old', { status: 'disabled' })], queue: { running: 0, ready: 4, waiting: 0, nextAt: null, dailyLimitReached: false } };
  render(<HqContentPage />);
  expect(screen.getByText('No subscription is switched on for the agents. 4 jobs waiting.')).toBeTruthy();
});
