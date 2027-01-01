import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allowanceRows } from '../content/plain';
import { Seats } from '../content/seats';
import { goTo } from './address';
import type { HarnessOverview, HarnessShowPack, HarnessShowQuestion } from '@/types';

const h = vi.hoisted(() => ({
  data: undefined as unknown,
  itemMutate: vi.fn(),
  applyAskMutate: vi.fn(),
  swapShowMutate: vi.fn(),
  checkShowMutate: vi.fn(),
  approveShowMutate: vi.fn(),
  showChanging: false,
  showEmail: undefined as unknown,
  sendEmailMutate: vi.fn(),
  seatEmailMutate: vi.fn(),
  refreshAccountsMutate: vi.fn(),
}));
vi.mock('next/navigation', () => import('./address'));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('../content/ranked-runway', () => ({ RankedRunway: () => null }));
vi.mock('@/hooks', () => ({
  useShowEmail: () => ({ data: h.showEmail, isLoading: false }),
  useQuestionChecker: () => ({ data: undefined }), useGoalBoards: () => ({ data: undefined, error: null, isLoading: false, refetch: vi.fn() }),
  useTestShowEmail: () => ({ mutate: vi.fn(), isPending: false }),
  useSendShowEmail: () => ({ mutate: h.sendEmailMutate, isPending: false }),
  useHarnessDays: () => ({ data: { games: [] }, error: null }),
  useHarnessContentMap: () => ({ data: undefined, error: null }),
  useHarnessContentDay: () => ({ data: undefined, error: null, isLoading: false }),
  useHarnessDayRounds: () => ({ data: [], error: null, isLoading: false }),
  useBuildDays: () => ({ mutate: vi.fn(), isPending: false }),
  useHarnessOverview: () => ({ data: h.data, error: null, isLoading: false, refetch: vi.fn() }),
  useUpdateHarnessSettings: () => ({ mutate: vi.fn(), isPending: false }),
  useSetHarnessPolicy: () => ({ mutate: vi.fn(), isPending: false }),
  useSetHarnessSteering: () => ({ mutate: vi.fn(), isPending: false }),
  useSetHarnessDirection: () => ({ mutate: vi.fn(), isPending: false }),
  useCreateHarnessRequest: () => ({ mutate: vi.fn(), isPending: false }),
  useCancelHarnessRequest: () => ({ mutate: vi.fn(), isPending: false }),
  useHarnessItemAction: () => ({ mutate: h.itemMutate, isPending: false }),
  useCreateHarnessEvent: () => ({ mutate: vi.fn(), isPending: false }),
  useCancelHarnessEvent: () => ({ mutate: vi.fn(), isPending: false }),
  useCreateHarnessProposal: () => ({ mutate: vi.fn(), isPending: false }),
  useHarnessProposalGoLive: () => ({ mutate: vi.fn(), isPending: false }),
  useCancelHarnessProposal: () => ({ mutate: vi.fn(), isPending: false }),
  useCreateHarnessAsk: () => ({ mutate: vi.fn(), isPending: false }),
  useApplyHarnessAsk: () => ({ mutate: h.applyAskMutate, isPending: false }),
  useDismissHarnessAsk: () => ({ mutate: vi.fn(), isPending: false }),
  useSwapShowQuestion: () => ({ mutate: h.swapShowMutate, isPending: false }),
  useNewShowPack: () => ({ mutate: vi.fn(), isPending: false }),
  useCheckShowPack: () => ({ mutate: h.checkShowMutate, isPending: false }),
  useApproveShowPack: () => ({ mutate: h.approveShowMutate, isPending: false }),
  useShowPackChanging: () => h.showChanging,
  useCreateHarnessIdea: () => ({ mutate: vi.fn(), isPending: false }),
  useHarnessMade: () => ({ data: undefined, error: null }),
  // (An older server: it does not know these copies.)
  useKickOffCopies: () => ({ data: undefined, error: Object.assign(new Error('no'), { status: 404 }) }),
  useHarnessGameLines: () => ({ data: undefined, error: null }),
  useHqClock: () => new Date('2026-11-26T18:00:00Z'),
  useSetSeatEmail: () => ({ mutate: h.seatEmailMutate, isPending: false }),
  useRefreshAccounts: () => ({ mutate: h.refreshAccountsMutate, isPending: false }),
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

/** Opens one of the pages of Content. */
const open = (tab: string) => act(() => goTo(`?tab=${tab}`));

beforeEach(() => {
  h.data = overview();
  goTo('?tab=orders');
  for (const f of Object.values(h)) if (typeof f === 'function' && 'mockReset' in f) (f as ReturnType<typeof vi.fn>).mockReset();
});
afterEach(cleanup);

it('approves a stuck question at the version on screen', () => {
  goTo('?tab=questions&state=person');
  render(<HqContentPage />);
  expect(screen.getByText('the year is wrong')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /approve/i }));
  expect(h.itemMutate).toHaveBeenCalledWith({ itemId: 'i9', version: 6, action: 'approve', note: '' }, expect.anything());
  fireEvent.click(screen.getByRole('button', { name: /check again/i }));
  expect(h.itemMutate).toHaveBeenLastCalledWith({ itemId: 'i9', version: 6, action: 'again', note: '' }, expect.anything());
});

it('says what broke off in words, and keeps the words of the program behind a click', async () => {
  const { whyStuck } = await vi.importActual<typeof import('../content/questions')>('../content/questions');
  expect(whyStuck('locale_check: codex exit 137: <HR noshade size="1px">')).toEqual({ text: 'The language check broke off. The question was not judged.', raw: 'locale_check: codex exit 137: <HR noshade size="1px">' });
  expect(whyStuck('fact_check: timeout after 240000 ms').text).toBe('The fact check took too long and was stopped.');
  expect(whyStuck('no JSON in the answer').text).toBe('The check broke off. The question was not judged.');
  expect(whyStuck('two answers are right')).toEqual({ text: 'two answers are right', raw: null });
});

it('asks before it pauses everybody', () => {
  goTo('?tab=engine');
  render(<HqContentPage />);
  fireEvent.click(screen.getByRole('button', { name: /^Pause agents ?Stop/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Pause agents' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Pause all agents?' }));
  fireEvent.click(dialog.getByRole('button', { name: 'Let them work' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('lets the team apply only the Assistant proposals they tick', () => {
  render(<HqContentPage />);
  expect(screen.getByText('Boosting Real Madrid and ordering El Clásico questions.')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Order 10 medium questions for Real Madrid: El Clásico history'));
  fireEvent.click(screen.getByRole('button', { name: /apply 1 selected/i }));
  expect(h.applyAskMutate).toHaveBeenCalledWith({ id: 'a1', indexes: [0] }, expect.anything());
});

it('keeps a new category from going live until Kickoff can use it', () => {
  const base = overview();
  h.data = overview({ proposals: [{ ...base.proposals[0], clueChain: 0 }] });
  render(<HqContentPage />);
  open('orders');
  expect(screen.getByText('Still needs a clue-chain question')).toBeTruthy();
  expect((screen.getByRole('button', { name: /go live/i }) as HTMLButtonElement).disabled).toBe(true);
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

it('shows a ready pack question by question and lets a person swap one and approve', () => {
  h.data = withShow(showPack('ready', [showQ(0), showQ(1, { check: 'flagged', note: 'The record was broken in 2025.' }), showQ(2, { check: 'skipped', note: 'The checker could not run.' })]));
  render(<HqContentPage />);
  open('show');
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
  open('show');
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
  open('show');
  expect((screen.getByRole('button', { name: 'Send to 10 Georgian players' }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText(/only production sends email/)).toBeTruthy();
  h.showEmail = undefined;
});

it('closes the approval question when the pack changes underneath it', () => {
  h.data = withShow(showPack('ready', [showQ(0)]));
  const view = render(<HqContentPage />);
  open('show');
  fireEvent.click(screen.getByRole('button', { name: 'Approve and load for the show' }));
  expect(screen.getByRole('button', { name: 'Approve and load' })).toBeTruthy();
  h.data = withShow({ ...showPack('ready', [showQ(0, { prompt: { ka: 'სხვა კითხვა' } })]), updatedAt: '2026-11-26T10:05:00Z' });
  view.rerender(<HqContentPage />);
  expect(screen.queryByRole('button', { name: 'Approve and load' })).toBeNull();
});

it('does not let anyone approve while the checker is still working, nor change a question while flagged ones are swapped', () => {
  h.data = withShow(showPack('checking', [showQ(0), showQ(1, { check: 'unchecked' })]));
  render(<HqContentPage />);
  open('show');
  expect(screen.getByRole('status').textContent).toMatch(/The checker is verifying 1 of 2 questions/);
  expect((screen.getByRole('button', { name: 'Approve and load for the show' }) as HTMLButtonElement).disabled).toBe(true);
  // Another question can be changed meanwhile; only saving waits for the checker.
  expect(screen.getByRole('button', { name: 'Change question 1' })).toBeTruthy();
  expect(within(screen.getByRole('article', { name: 'Question 2' })).getByText('Being checked')).toBeTruthy();
  cleanup();
  h.data = withShow(showPack('flagged', [showQ(0), showQ(1, { check: 'flagged' })]));
  render(<HqContentPage />);
  open('show');
  expect(screen.queryByRole('button', { name: /Change question/ })).toBeNull();
});

it('keeps changed questions unchecked until the person presses Check, and does not let the pack be approved before', () => {
  h.data = withShow(showPack('ready', [showQ(0), showQ(1, { check: 'unchecked' }), showQ(2, { check: 'unchecked' })]));
  render(<HqContentPage />);
  open('show');
  expect(screen.getByRole('status').textContent).toMatch(/2 changed questions have not been checked yet\. Change any others you want, then press Check\./);
  expect(within(screen.getByRole('article', { name: 'Question 2' })).getByText('New, not checked yet')).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Approve and load for the show' }) as HTMLButtonElement).disabled).toBe(true);
  // Still choosing: every question can be changed again, the unchecked ones too.
  expect(screen.getByRole('button', { name: 'Change question 1' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Change question 3' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Check 2 changed questions' }));
  expect(h.checkShowMutate).toHaveBeenCalledWith('sp1', expect.anything());
});

it('locks every show pack button while a change is on its way, and still opens when the backend has no show yet', () => {
  h.showChanging = true;
  h.data = withShow(showPack('ready', [showQ(0)]));
  render(<HqContentPage />);
  open('show');
  expect((screen.getByRole('button', { name: 'Approve and load for the show' }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole('button', { name: /New pack/ }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.queryByRole('button', { name: /Change question/ })).toBeNull();
  h.showChanging = false;
  cleanup();
  h.data = { ...overview(), show: undefined };
  render(<HqContentPage />);
  open('show');
  expect(screen.getByText('The Monday show is not available yet.')).toBeTruthy();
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
    expect(rows[0]).toMatchObject({ used: null, left: null, resets: null, note: 'not used yet since it began again' });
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
});

describe('subscription cards', () => {
  const seat = (over: Partial<HarnessOverview['accounts'][number]>) =>
    ({ id: 'claude-premium-1', provider: 'claude', label: 'Claude Premium 1', secretRef: 'X', status: 'active', reservedForPeople: false, softPct: 90, state: 'ok', blockedUntil: null, windows: {}, lastError: null, ...over }) as HarnessOverview['accounts'][number];
  const show = (accounts: HarnessOverview['accounts']) => render(<Seats data={{ accounts } as HarnessOverview} />);

  it('says until when each limit is hit, session and weekly', () => {
    show([seat({ windows: { five_hour: { status: 'rejected', utilization: null, resets_at: '2026-11-26T20:00:00Z' }, seven_day: { status: 'allowed', utilization: 0.92, resets_at: '2026-11-28T20:00:00Z' } } })]);
    expect(screen.getByText('Used up until Fri 27 Nov 00:00')).toBeTruthy();
    expect(screen.getByText('Our agents start nothing new here above 90%: the rest is for people. They come back Sun 29 Nov 00:00')).toBeTruthy();
    expect(screen.getByText('Used up until Sun 29 Nov 00:00')).toBeTruthy();
  });

  it('shows the login and lets the team set it, with the weekly reset to match the account by', () => {
    show([seat({ email: 'a@quizball.io' }), seat({ id: 'claude-premium-2', label: 'Claude Premium 2', email: null, windows: { seven_day: { status: 'allowed', utilization: 0.1, resets_at: '2026-11-28T20:00:00Z' } } })]);
    expect(screen.getByText('a@quizball.io')).toBeTruthy();
    const second = screen.getByRole('article', { name: 'Claude Premium 2' });
    fireEvent.click(within(second).getByRole('button', { name: 'Note it' }));
    expect(within(second).getByText(/If its weekly limit resets Sun 29 Nov 00:00, it is this one/)).toBeTruthy();
    fireEvent.change(within(second).getByLabelText('Login of Claude Premium 2'), { target: { value: ' b@quizball.io ' } });
    fireEvent.click(within(second).getByRole('button', { name: 'Save' }));
    expect(h.seatEmailMutate).toHaveBeenCalledWith({ id: 'claude-premium-2', email: 'b@quizball.io' }, expect.anything());
  });

  it('does not offer a guessed weekly reset to match the account by', () => {
    show([seat({ email: null, windows: { seven_day: { status: 'rejected', utilization: null, resets_at: '2026-11-26T18:15:00.000Z', seen_at: '2026-11-26T18:00:00.000Z' } } })]);
    fireEvent.click(screen.getByRole('button', { name: 'Note it' }));
    expect(screen.getByText(/no weekly reset time yet/)).toBeTruthy();
  });

  it('says what has used its share of the GPT week, and how many questions a second Claude read instead', () => {
    show([seat({ id: 'gpt', provider: 'codex', label: 'GPT', windows: { seven_day: { status: 'allowed', utilization: 0.48, resets_at: '2026-11-28T20:00:00Z', waits: ['rest', 'stored'] } }, gap: { instead: 312, again: 16, objected: 1, checks: 120, oneMaker: 84 } })]);
    expect(screen.getByText(/48% used/)).toBeTruthy();
    expect(screen.getByText('Over their share for now, so they wait or go to Claude: other work, second readings.')).toBeTruthy();
    expect(screen.getByText('No second maker for 84 of 120 checks in 24 hours: a Claude checked what a Claude wrote.')).toBeTruthy();
    expect(screen.getByText('In 7 days a second Claude read 312 questions instead of GPT. GPT read 16 of them again and objected to 1.')).toBeTruthy();
  });

  it('shows no login line when the backend does not send one yet', () => {
    show([seat({})]);
    expect(screen.queryByText('Email not noted yet')).toBeNull();
  });

  it('shows personal accounts separately, keeps personal reset dates above softPct, catches partial staleness, rejects future clock skew, and triggers Refresh limits', () => {
    h.refreshAccountsMutate.mockReset();
    show([
      seat({
        id: 'claude-premium-1',
        label: 'Claude Premium 1',
        windows: {
          five_hour: { status: 'allowed', utilization: 0.2, resets_at: '2026-11-26T22:00:00Z', seen_at: '2026-11-26T17:50:00Z' },
          seven_day: { status: 'allowed', utilization: 0.4, resets_at: '2026-12-01T20:00:00Z', seen_at: '2026-11-26T17:50:00Z' },
        },
      }),
      seat({
        id: 'claude-nika',
        label: 'Nika Mac',
        email: 'nika@quizball.io',
        status: 'disabled',
        reservedForPeople: true,
        windows: {
          // Fresh 5-hour reading must NOT mask a 2-day-old weekly reading, and >=90% personal seat must still show reset times.
          five_hour: { status: 'allowed', utilization: 0.92, resets_at: '2026-11-26T20:00:00Z', seen_at: '2026-11-26T17:59:00Z' },
          seven_day: { status: 'allowed', utilization: 0.96, resets_at: '2026-12-01T20:00:00Z', seen_at: '2026-11-24T18:00:00Z' },
        },
      }),
      seat({
        id: 'claude-skew',
        label: 'Clock Skew Seat',
        windows: {
          five_hour: { status: 'allowed', utilization: 0.1, resets_at: '2026-11-26T22:00:00Z', seen_at: '2026-11-27T18:00:00Z' },
        },
      }),
    ]);

    expect(screen.getByText('Team & personal accounts')).toBeTruthy();
    const personalCard = screen.getByRole('article', { name: 'Nika Mac' });
    expect(within(personalCard).getByText('Personal · agents never use')).toBeTruthy();
    expect(within(personalCard).getByText('nika@quizball.io')).toBeTruthy();
    expect(within(personalCard).getByText('Weekly reading 2 d ago')).toBeTruthy();
    // Both personal reset times remain visible even above softPct (90%)
    expect(within(personalCard).getByText(/92% used, begins again Fri 27 Nov 00:00/)).toBeTruthy();
    expect(within(personalCard).getByText(/96% used, begins again Wed 2 Dec 00:00/)).toBeTruthy();

    const agentCard = screen.getByRole('article', { name: 'Claude Premium 1' });
    expect(within(agentCard).getByText('Updated 10 min ago')).toBeTruthy();

    const skewCard = screen.getByRole('article', { name: 'Clock Skew Seat' });
    expect(within(skewCard).getByText('Not checked yet')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Refresh limits' }));
    expect(h.refreshAccountsMutate).toHaveBeenCalledTimes(1);
  });

  it('handles personal-only accounts cleanly and shows active provider limit blocks on personal seats', () => {
    show([
      seat({
        id: 'claude-nika',
        label: 'Nika Mac',
        status: 'disabled',
        reservedForPeople: true,
        state: 'limit',
        blockedUntil: '2026-11-26T20:00:00Z',
        windows: {
          five_hour: { status: 'allowed', utilization: 0.1, resets_at: '2026-11-26T22:00:00Z', seen_at: '2026-11-26T17:55:00Z' },
          seven_day: { status: 'allowed', utilization: 0.5, resets_at: '2026-12-01T20:00:00Z', seen_at: '2026-11-27T18:00:00Z' },
        },
      }),
    ]);
    expect(screen.getByText(/No agent accounts · 1 personal/)).toBeTruthy();
    const card = screen.getByRole('article', { name: 'Nika Mac' });
    expect(within(card).getByText('Limit hit until Fri 27 Nov 00:00')).toBeTruthy();
    // Skewed weekly reading must prevent the card from claiming "Updated 5 min ago"
    expect(within(card).getByText('Not checked yet')).toBeTruthy();
  });
});
