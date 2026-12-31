import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HqLocalDeskPage from '../local/page';
import type {
  LocalDeskCancelOrderResult,
  LocalDeskData,
  LocalDeskOrder,
  LocalDeskReviewPayload,
  LocalDeskReviewResult,
  LocalDeskUndoResult,
  LocalNeed,
  ReviewItem,
} from '../local/local-desk.types';

const apiMocks = vi.hoisted(() => ({
  localDesk: vi.fn(),
  localDeskReview: vi.fn(),
  localDeskUndoDecision: vi.fn(),
  localDeskBringBack: vi.fn(),
  localDeskCreateOrder: vi.fn(),
  localDeskCancelOrder: vi.fn(),
  localDeskPress: vi.fn(),
  localDeskGiveUpPress: vi.fn(),
  localDeskConfirmIdea: vi.fn(),
  localDeskDeclineIdea: vi.fn(),
}));

vi.mock('@/lib/harness-api', () => ({
  harnessApi: apiMocks,
}));

function makeCard(id: string, country: string, prompt: string): ReviewItem {
  return {
    id,
    country,
    game: 'moneyDrop',
    gameName: 'Money Drop',
    gameNameKa: 'ფულის წვეთი',
    level: 'easy',
    where: `1 of 5 questions in ${country.toUpperCase()}`,
    whereKa: '5 კითხვიდან 1',
    madeBy: 'HQ local pipeline',
    madeAt: '1 h ago',
    madeAtKa: '1 სთ წინ',
    previewEn: { heading: 'Money Drop', prompt, options: ['FC Tarnwick', 'FC Orvel'], expected: 'FC Tarnwick' },
    previewKa: { heading: 'ფულის წვეთი', prompt, options: ['ფკ ტარნვიკი', 'ფკ ორველი'], expected: 'ფკ ტარნვიკი' },
    proof: { quote: 'Invented match note', sourceTitle: 'Local record', sourceUrl: '' },
    checks: [{ key: 'b', state: 'passed', detail: 'Passed' }],
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('HqLocalDeskPage stateless server-driven view (local-desk-4.md cases 1-3 + delayed answers)', () => {
  const G1 = makeCard('11111111-1111-4111-8111-111111111111', 'ge', 'GE Card One: FC Tarnwick 1998');
  const T1 = makeCard('33333333-3333-4333-8333-333333333333', 'tr', 'TR Card One: FC Mirek 2005');

  let queues: Record<string, ReviewItem[]>;
  let geEasyStock: number;
  let reviewedToday: number;
  let orders: LocalDeskOrder[];
  let decisions: Map<string, { item: ReviewItem; market: string; hardStop: boolean }>;
  let seq: number;

  function counts(): Record<string, number> {
    return {
      ge: queues.ge!.length,
      tr: queues.tr!.length,
      es: 0,
      it: 0,
      uk: 0,
      fr: 0,
      de: 0,
      br: 0,
    };
  }

  function buildNeeds(): LocalNeed[] {
    const missing = Math.max(0, 30 - geEasyStock);
    if (missing === 0) return [];
    return [
      {
        id: 'need-ge-moneyDrop',
        country: 'ge',
        game: 'moneyDrop',
        gameName: 'Money Drop',
        gameNameKa: 'ფულის წვეთი',
        count: missing,
        orderBatchMax: Math.min(missing, 5),
        unit: 'questions',
        unitKa: 'კითხვა',
        have: geEasyStock,
        target: 30,
        places: 1,
        level: 'Easy & medium',
        levelKa: 'მარტივი და საშუალო',
        why: `Georgia has ${geEasyStock} questions in Money Drop, 30 are needed for 30 days.`,
        whyKa: `საქართველოს ${geEasyStock} კითხვა აქვს.`,
        where: "1 of 5 questions in Georgia's daily Money Drop.",
        whereKa: '5 კითხვიდან 1.',
        readyTime: 'Ready tomorrow morning',
        readyTimeKa: 'მზად იქნება ხვალ დილით',
        makerAvailable: true,
        makerNote: null,
        makerNoteKa: null,
        ownerLive: false,
        priority: 1,
      },
    ];
  }

  function buildResponse(country?: string): LocalDeskData {
    const selected = country ?? 'ge';
    const c = counts();
    const needs = buildNeeds();
    return {
      takenAt: new Date().toISOString(),
      targetDays: 30,
      alarmDays: 10,
      canOrder: true,
      makers: ['moneyDrop'],
      ideas: [],
      selectedCountry: selected,
      pageSize: 20,
      reviewTotal: c[selected] ?? 0,
      hasMore: false,
      reviewCountsByCountry: c,
      reviewedToday,
      agent: {
        name: "Tato's Scout",
        seatConnected: false,
        seatLabel: 'Your agent has no AI account yet',
        isOn: false,
        status: 'unconnected',
        weeklyUsed: null,
        weeklyLimit: null,
        resetsAt: null,
      },
      countries: [
        { code: 'ge', name: 'Georgia', nameKa: 'საქართველო', flag: '🇬🇪', ownerLive: false, shortGames: needs.length, firstWave: true, reviewCount: c.ge! },
        { code: 'tr', name: 'Turkey', nameKa: 'თურქეთი', flag: '🇹🇷', ownerLive: false, shortGames: 0, firstWave: true, reviewCount: c.tr! },
      ],
      needs,
      reviewQueue: [...(queues[selected] ?? [])],
      orders: [...orders],
      nightlyCap: { nightDay: '2026-12-29', maxTotal: 20, usedTotal: 0, remainingTotal: 20, maxPerGameCountry: 5, usedByGameCountry: {} },
      madeSummary: { liveDays: 0, builtSwitchedOffDays: 0, openQuestions: geEasyStock, failedQuestions: 0 },
      madeBatches: [],
    };
  }

  function commitReview(itemId: string, body: LocalDeskReviewPayload): LocalDeskReviewResult {
    const list = queues[body.market] ?? [];
    const found = list.find((i) => i.id === itemId);
    if (!found) throw Object.assign(new Error('Already done.'), { status: 409 });
    queues[body.market] = list.filter((i) => i.id !== itemId);
    const hardStop = body.action === 'not_good' && body.reason === 'fact_wrong';
    if (hardStop && body.market === 'ge') geEasyStock = Math.max(0, geEasyStock - 1);
    reviewedToday += 1;
    const decisionId = `dec-${++seq}`;
    decisions.set(decisionId, { item: found, market: body.market, hardStop });
    const desk = buildResponse(body.market);
    return {
      decisionId,
      itemId,
      game: body.game,
      market: body.market,
      action: body.action,
      mark: body.action === 'good' ? 'good' : 'bad',
      hardStop,
      removedMarkets: hardStop ? [body.market] : [],
      reportedToCheckLine: false,
      reportId: null,
      by: 'Tato',
      reviewTotal: desk.reviewTotal,
      reviewCountsByCountry: desk.reviewCountsByCountry,
      reviewedToday: desk.reviewedToday,
      desk,
    };
  }

  function commitUndo(decisionId: string): LocalDeskUndoResult {
    const rec = decisions.get(decisionId);
    if (!rec) throw Object.assign(new Error('Changed since, not undone.'), { status: 409 });
    decisions.delete(decisionId);
    queues[rec.market] = [rec.item, ...(queues[rec.market] ?? [])];
    if (rec.hardStop && rec.market === 'ge') geEasyStock += 1;
    reviewedToday = Math.max(0, reviewedToday - 1);
    const desk = buildResponse(rec.market);
    return {
      decisionId,
      itemId: rec.item.id,
      game: rec.item.game,
      market: rec.market,
      country: rec.market,
      undone: true,
      restoredMarkets: rec.hardStop ? [rec.market] : [],
      reviewTotal: desk.reviewTotal,
      reviewCountsByCountry: desk.reviewCountsByCountry,
      reviewedToday: desk.reviewedToday,
      desk,
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    queues = { ge: [G1], tr: [T1] };
    geEasyStock = 30;
    reviewedToday = 0;
    orders = [];
    decisions = new Map();
    seq = 0;

    apiMocks.localDesk.mockImplementation(async (country?: string) => buildResponse(country));
    apiMocks.localDeskReview.mockImplementation(async (itemId: string, body: LocalDeskReviewPayload) => commitReview(itemId, body));
    apiMocks.localDeskUndoDecision.mockImplementation(async (decisionId: string) => commitUndo(decisionId));
    apiMocks.localDeskCancelOrder.mockImplementation(async (orderId: string): Promise<LocalDeskCancelOrderResult> => {
      orders = orders.map((o) => (o.id === orderId ? { ...o, stage: 'cancelled' as const, canCancel: false } : o));
      return { id: orderId, state: 'cancelled', market: 'ge', desk: buildResponse('ge') };
    });
  });

  afterEach(cleanup);

  function renderPage() {
    // Global QueryClient has production 30 s staleTime — the desk query overrides it with staleTime: 0, gcTime: 0.
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { staleTime: 30_000, retry: false },
      },
    });
    return render(
      <QueryClientProvider client={queryClient}>
        <HqLocalDeskPage />
      </QueryClientProvider>,
    );
  }

  it('Blocker 1: Visit Turkey -> return to Georgia -> finish Georgia -> revisit Turkey within 30s NEVER restores old Georgia badge or old daily total', async () => {
    renderPage();

    await waitFor(() => expect(screen.getByText('GE Card One: FC Tarnwick 1998')).not.toBeNull());
    // Visit Turkey first (would have been cached for 30s with ge: 1, today: 0 before this fix)
    fireEvent.click(screen.getByRole('tab', { name: /turkey/i }));
    await waitFor(() => expect(screen.getByText('TR Card One: FC Mirek 2005')).not.toBeNull());
    expect(screen.getByRole('tab', { name: /georgia/i }).textContent).toContain('1');
    expect(screen.getByTestId('left-today-line').textContent).toContain('1 to check · 0 done today');

    // Return to Georgia and finish Georgia's final card
    fireEvent.click(screen.getByRole('tab', { name: /georgia/i }));
    await waitFor(() => expect(screen.getByText('GE Card One: FC Tarnwick 1998')).not.toBeNull());
    // Another card has just taken the place of the last one: its first moment belongs to nobody.
    await new Promise((r) => { setTimeout(r, 450); });
    fireEvent.click(screen.getByRole('button', { name: /^approve for/i }));
    await waitFor(() => expect(screen.getByText(/nothing left to check/i)).not.toBeNull());
    expect(screen.getByRole('tab', { name: /georgia/i }).textContent).toContain('0');
    expect(screen.getByTestId('left-today-line').textContent).toContain('0 to check · 1 done today');

    // Revisit Turkey immediately -> MUST fetch fresh (staleTime 0, gcTime 0) and show Georgia 0 + 1 done today!
    fireEvent.click(screen.getByRole('tab', { name: /turkey/i }));
    await waitFor(() => expect(screen.getByText('TR Card One: FC Mirek 2005')).not.toBeNull());
    expect(screen.getByRole('tab', { name: /georgia/i }).textContent).toContain('0');
    expect(screen.getByTestId('left-today-line').textContent).toContain('1 to check · 1 done today');
  });

  it('Blocker 2: Delayed Undo locks all country & review buttons while running, AND a mismatched-country mutation desk is discarded and re-reads the open country', async () => {
    // 2a: Delayed Undo in Georgia locks country buttons so Tato cannot switch mid-Undo
    const undoGate = deferred<LocalDeskUndoResult>();
    apiMocks.localDeskUndoDecision.mockImplementationOnce(() => undoGate.promise);

    renderPage();
    await waitFor(() => expect(screen.getByText('GE Card One: FC Tarnwick 1998')).not.toBeNull());

    fireEvent.click(screen.getByRole('button', { name: /^approve for/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: /^undo last decision$/i })).not.toBeNull());

    // Start delayed Undo
    fireEvent.click(screen.getByRole('button', { name: /^undo last decision$/i }));
    await waitFor(() => expect((screen.getByRole('tab', { name: /turkey/i }) as HTMLButtonElement).disabled).toBe(true));
    expect((screen.getByRole('tab', { name: /georgia/i }) as HTMLButtonElement).disabled).toBe(true);

    // Resolve delayed Undo -> Georgia card returns cleanly, tabs re-enable
    undoGate.resolve(commitUndo('dec-1'));
    await waitFor(() => expect(screen.getByText('GE Card One: FC Tarnwick 1998')).not.toBeNull());
    expect((screen.getByRole('tab', { name: /turkey/i }) as HTMLButtonElement).disabled).toBe(false);

    // 2b: Cross-country mutation response (cancelling a GE order while TR is open) discards GE desk and re-reads TR!
    orders = [
      {
        id: 'ord-ge-1',
        game: 'moneyDrop',
        market: 'ge',
        wanted: 5,
        difficulty: 'easy',
        topic: '',
        note: '',
        stage: 'waiting',
        ready: 0,
        refused: {},
        endedBy: null,
        waitsFor: null,
        canCancel: true,
        by: 'Tato',
        createdAt: '2026-12-29T18:00:00Z',
      },
    ];
    fireEvent.click(screen.getByRole('tab', { name: /turkey/i }));
    await waitFor(() => expect(screen.getByText('TR Card One: FC Mirek 2005')).not.toBeNull());

    // With Turkey open, cancel the Georgian order (whose server response returns desk for 'ge')
    const cancelGate = deferred<LocalDeskCancelOrderResult>();
    apiMocks.localDeskCancelOrder.mockImplementationOnce(() => cancelGate.promise);
    fireEvent.click(screen.getByRole('tab', { name: /ideas and orders/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: /^cancel$/i })).not.toBeNull());
    fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }));

    // While cancel is in flight, the page cannot be left for the questions
    await waitFor(() => expect((screen.getByRole('tab', { name: /questions to check/i }) as HTMLButtonElement).disabled).toBe(true));

    const trReadsBefore = apiMocks.localDesk.mock.calls.filter(([c]) => c === 'tr').length;
    orders = orders.map((o) => ({ ...o, stage: 'cancelled' as const, canCancel: false }));
    cancelGate.resolve({ id: 'ord-ge-1', state: 'cancelled', market: 'ge', desk: buildResponse('ge') });

    // Mismatched GE desk MUST be discarded -> TR card stays shown (NEVER GE card!), and TR is re-read fresh!
    await waitFor(() => expect(apiMocks.localDesk.mock.calls.filter(([c]) => c === 'tr').length).toBeGreaterThan(trReadsBefore));
    await waitFor(() => expect((screen.getByRole('tab', { name: /questions to check/i }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('tab', { name: /questions to check/i }));
    expect(screen.getByText('TR Card One: FC Mirek 2005')).not.toBeNull();
    expect(screen.queryByText('GE Card One: FC Tarnwick 1998')).toBeNull();
  });

  it('Blocker 3: Withdrawing a wrong fact (delayed response) immediately refreshes purchasing shortages from 0 to 1, and Undo immediately refreshes back to 0', async () => {
    const fwGate = deferred<LocalDeskReviewResult>();
    apiMocks.localDeskReview.mockImplementationOnce(() => fwGate.promise);

    renderPage();
    await waitFor(() => expect(screen.getByText('GE Card One: FC Tarnwick 1998')).not.toBeNull());

    // 30 easy questions: nothing is said to be missing
    const orders = () => fireEvent.click(screen.getByRole('tab', { name: /ideas and orders/i }));
    const check = () => fireEvent.click(screen.getByRole('tab', { name: /questions to check/i }));
    orders();
    expect(screen.queryByText(/are needed/i)).toBeNull();
    check();

    // "Wrong fact" asks first -> delayed server response returns fresh desk with shortage = 1 (29 of 30)
    fireEvent.click(screen.getByRole('button', { name: /^wrong fact/i }));
    expect(apiMocks.localDeskReview).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /^yes, remove/i }));
    // The page behind the window that asked is out of reach of roles until it closes.
    await waitFor(() => expect((screen.getByRole('tab', { name: /turkey/i, hidden: true }) as HTMLButtonElement).disabled).toBe(true));

    fwGate.resolve(
      commitReview(G1.id, { game: 'moneyDrop', market: 'ge', action: 'not_good', reason: 'fact_wrong', note: 'Wrong year' }),
    );

    // The shortage is there at once (no extra click or reload!)
    await waitFor(() => expect(screen.getByRole('button', { name: /^undo last decision$/i })).not.toBeNull());
    orders();
    expect(screen.getByText(/There are 29 now, 30 are needed/i)).not.toBeNull();
    check();

    // Undo immediately removes the shortage back to 0
    fireEvent.click(screen.getByRole('button', { name: /^undo last decision$/i }));
    await waitFor(() => expect(screen.getByText('GE Card One: FC Tarnwick 1998')).not.toBeNull());
    orders();
    expect(screen.queryByText(/are needed/i)).toBeNull();
  });

  it('Post-commit refresh failure: decision saved with desk=null shows "Saved" and reads again, NEVER "failed"', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText('GE Card One: FC Tarnwick 1998')).not.toBeNull());

    const readsBefore = apiMocks.localDesk.mock.calls.length;
    apiMocks.localDeskReview.mockImplementationOnce(async (itemId: string, body: LocalDeskReviewPayload) => {
      const committed = commitReview(itemId, body);
      // Simulate post-commit refresh failure: decision IS saved, server returns desk: null, refreshFailed: true
      return {
        ...committed,
        reviewTotal: null,
        reviewCountsByCountry: null,
        reviewedToday: null,
        desk: null,
        refreshFailed: true,
      };
    });

    fireEvent.click(screen.getByRole('button', { name: /^approve for/i }));

    // Page MUST say "Saved" (Undo banner shows saved label, NEVER "Could not save decision") AND re-read fresh view!
    await waitFor(() => expect(screen.getByText(/question is approved for/i)).not.toBeNull());
    expect(screen.queryByText(/could not save/i)).toBeNull();
    await waitFor(() => expect(apiMocks.localDesk.mock.calls.length).toBeGreaterThan(readsBefore));
    await waitFor(() => expect(screen.getByText(/nothing left to check/i)).not.toBeNull());
  });

  it('keeps the buttons shut from a failed reload until the retry has really brought the new list', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText('GE Card One: FC Tarnwick 1998')).not.toBeNull());
    const read = apiMocks.localDesk.getMockImplementation()!;
    let bring: () => void = () => {};
    apiMocks.localDeskReview.mockImplementationOnce(async (itemId: string, body: LocalDeskReviewPayload) => ({ ...commitReview(itemId, body), desk: null, refreshFailed: true }));
    // The page tries a second time by itself.
    apiMocks.localDesk.mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(screen.getByRole('button', { name: /^approve for/i }));
    await waitFor(() => expect(screen.getByText(/the newest list could not be loaded/i)).not.toBeNull(), { timeout: 4000 });
    expect(screen.getByText(/question is approved for/i)).not.toBeNull();
    const good = () => screen.getByRole('button', { name: /^approve for/i }) as HTMLButtonElement;
    expect(good().disabled).toBe(true);
    apiMocks.localDesk.mockImplementationOnce((...args: unknown[]) => new Promise((done) => { bring = () => done((read as (...a: unknown[]) => unknown)(...args)); }));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    // Still on its way: the old card may not be decided on again.
    await waitFor(() => expect(bring.toString()).toContain('done'));
    expect(good().disabled).toBe(true);
    fireEvent.keyDown(window, { key: 'g' });
    expect(apiMocks.localDeskReview).toHaveBeenCalledTimes(1);
    bring();
    await waitFor(() => expect(screen.getByText(/nothing left to check/i)).not.toBeNull());
  });

  it('after a failed reload it is asked again by itself, also with no order on its way, and then the buttons are back', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderPage();
      await waitFor(() => expect(screen.getByText('GE Card One: FC Tarnwick 1998')).not.toBeNull());
      // Nothing is being made: a list that came is not asked for again.
      const reads = apiMocks.localDesk.mock.calls.length;
      await vi.advanceTimersByTimeAsync(65_000);
      expect(apiMocks.localDesk).toHaveBeenCalledTimes(reads);

      apiMocks.localDeskReview.mockRejectedValueOnce(new Error('offline'));
      const read = apiMocks.localDesk.getMockImplementation()!;
      apiMocks.localDesk.mockRejectedValue(new Error('offline'));
      fireEvent.click(screen.getByRole('button', { name: /^approve for/i }));
      await vi.advanceTimersByTimeAsync(5_000);
      await waitFor(() => expect(screen.getByText(/the newest list could not be loaded/i)).not.toBeNull());
      const good = () => screen.getByRole('button', { name: /^approve for/i }) as HTMLButtonElement;
      expect(good().disabled).toBe(true);
      // Still gone, and asked again all the same.
      await vi.advanceTimersByTimeAsync(40_000);
      expect(screen.getByText(/the newest list could not be loaded/i)).not.toBeNull();
      apiMocks.localDesk.mockImplementation(read);
      await vi.advanceTimersByTimeAsync(40_000);
      await waitFor(() => expect(screen.queryByText(/the newest list could not be loaded/i)).toBeNull());
      expect(good().disabled).toBe(false);
    } finally { vi.useRealTimers(); }
  });

  it('the last question of a chosen game: the page stays in its country, with the way back', async () => {
    const other = { ...G1, id: '22222222-1111-4111-8111-111111111111', game: 'careerPath' as const };
    queues.ge = [G1, other];
    // As the server does: without a country the first that has something, and only that game.
    apiMocks.localDesk.mockImplementation(async (country?: string, _filter?: string, game?: string) => {
      const of = (c: string) => (queues[c] ?? []).filter((q) => !game || q.game === game);
      const chosen = country ?? ['ge', 'tr'].find((c) => of(c).length) ?? 'ge';
      return { ...buildResponse(chosen), reviewQueue: of(chosen), selectedGame: game ?? null, openCountsByGame: { moneyDrop: queues[chosen]!.filter((q) => q.game === 'moneyDrop').length, careerPath: queues[chosen]!.filter((q) => q.game === 'careerPath').length } };
    });
    renderPage();
    await waitFor(() => expect(screen.getByText('GE Card One: FC Tarnwick 1998')).not.toBeNull());
    fireEvent.change(screen.getByLabelText('Game filter'), { target: { value: 'moneyDrop' } });
    await waitFor(() => expect(apiMocks.localDesk).toHaveBeenLastCalledWith('ge', 'open', 'moneyDrop', 0));
    await waitFor(() => expect((screen.getByRole('button', { name: /^approve for georgia$/i }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: /^approve for georgia$/i }));
    await waitFor(() => expect(screen.getByText('Nothing left in Money Drop for Georgia.')).not.toBeNull());
    expect(screen.queryByText('TR Card One: FC Mirek 2005')).toBeNull();
    expect(screen.getByRole('button', { name: 'Undo last decision' })).toBeTruthy();
    expect(apiMocks.localDesk.mock.calls.slice(1).every(([c]) => c === 'ge')).toBe(true);
  });

  describe('a list of more than one page', () => {
    // As the server does: what is live, what is out, and the page with the asked place on it.
    let lists: Record<string, ReviewItem[]>;
    const card = (list: string, n: number) => ({ ...makeCard(`${list}-${n}`, 'ge', `${list} question ${n}`), ...(list === 'out' ? { against: [{ id: `no-${n}`, at: 'then', by: 'Tarn Editor', note: '', change: false, since: false }] } : {}) });
    const answer = (filter: string, place: number): LocalDeskData => {
      const list = lists[filter] ?? [];
      const from = Math.floor(Math.min(place, Math.max(0, list.length - 1)) / 20) * 20;
      return { ...buildResponse('ge'), filter: filter as 'open', gate: 'spot_check', live: { total: lists.seen!.length, seen: lists.seen!.length, out: lists.out!.length, held: 0 }, from, reviewTotal: list.length, reviewQueue: list.slice(from, from + 20) };
    };
    const place = async (words: string, question: string) => waitFor(() => { expect(screen.getByTestId('place').textContent).toBe(words); expect(screen.getByText(question)).not.toBeNull(); expect((screen.getByRole('button', { name: 'Previous' }) as HTMLButtonElement).disabled && (screen.getByRole('button', { name: 'Next' }) as HTMLButtonElement).disabled).toBe(false); });
    const openList = async (name: RegExp) => {
      renderPage();
      await waitFor(() => expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(false));
      fireEvent.click(screen.getByRole('button', { name }));
    };
    const settled = () => new Promise((r) => setTimeout(r, 450));
    beforeEach(() => {
      lists = { open: [], seen: Array.from({ length: 41 }, (_, i) => card('seen', i + 1)), out: Array.from({ length: 22 }, (_, i) => card('out', i + 1)) };
      apiMocks.localDesk.mockImplementation(async (_c?: string, filter = 'open', _g?: string, at = 0) => answer(filter, at));
      const gone = (id: string) => { for (const key of Object.keys(lists)) lists[key] = lists[key]!.filter((i) => i.id !== id); };
      const taken: Array<{ id: string; list: ReviewItem[]; key: string }> = [];
      apiMocks.localDeskReview.mockImplementation(async (id: string) => { const key = Object.keys(lists).find((k) => lists[k]!.some((i) => i.id === id))!; taken.push({ id, key, list: lists[key]! }); gone(id); return { decisionId: 'd1', itemId: id, market: 'ge', hardStop: false, reportedToCheckLine: false, desk: answer('open', 0) }; });
      apiMocks.localDeskUndoDecision.mockImplementation(async () => { const last = taken.pop()!; lists[last.key] = last.list; return { desk: answer('open', 0) }; });
      apiMocks.localDeskBringBack.mockImplementation(async (id: string) => { gone(id); return { left: 0, desk: answer('open', 0) }; });
    });

    it('is looked through over its pages with the keys and the buttons, and nothing is said of any question', async () => {
      await openList(/^looked at \(41\)$/i);
      await place('1 of 41', 'seen question 1');
      for (let n = 2; n <= 20; n += 1) fireEvent.keyDown(window, { key: 'ArrowRight' });
      await place('20 of 41', 'seen question 20');
      const asked = apiMocks.localDesk.mock.calls.length;
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      await place('21 of 41', 'seen question 21');
      // One page is one question to the server.
      expect(apiMocks.localDesk.mock.calls.slice(asked)).toEqual([['ge', 'seen', undefined, 20]]);
      fireEvent.keyDown(window, { key: 'ArrowLeft' });
      await place('20 of 41', 'seen question 20');
      expect(apiMocks.localDeskReview).not.toHaveBeenCalled();
      // Another list starts at its beginning.
      fireEvent.click(screen.getByRole('button', { name: /^taken out \(22\)$/i }));
      await place('1 of 22', 'out question 1');
    });

    it('after an action the next one stands there, and undone the same one again', async () => {
      await openList(/^looked at \(41\)$/i);
      await place('1 of 41', 'seen question 1');
      fireEvent.keyDown(window, { key: 'ArrowRight' }); fireEvent.keyDown(window, { key: 'ArrowRight' });
      await place('3 of 41', 'seen question 3');
      await settled();
      fireEvent.keyDown(window, { key: 'r' }); fireEvent.keyDown(window, { key: '1' });
      await place('3 of 40', 'seen question 4');
      expect(apiMocks.localDeskReview.mock.calls.map(([id]) => id)).toEqual(['seen-3']);
      fireEvent.keyDown(window, { key: 'ArrowRight' });
      await place('4 of 40', 'seen question 5');
      fireEvent.click(screen.getByRole('button', { name: 'Undo last decision' }));
      await place('3 of 41', 'seen question 3');
    });

    it('the last one, alone on its page, brought back: the one before it stands there', async () => {
      lists.out = lists.out!.slice(0, 21);
      await openList(/^taken out \(21\)$/i);
      await place('1 of 21', 'out question 1');
      for (let n = 2; n <= 21; n += 1) fireEvent.keyDown(window, { key: 'ArrowRight' });
      await place('21 of 21', 'out question 21');
      await settled();
      fireEvent.click(screen.getByRole('button', { name: 'Bring it back' }));
      await place('20 of 20', 'out question 20');
      fireEvent.keyDown(window, { key: 'ArrowLeft' });
      await place('19 of 20', 'out question 19');
    });
  });
});
