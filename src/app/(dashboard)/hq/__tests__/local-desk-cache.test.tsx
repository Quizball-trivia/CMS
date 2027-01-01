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
    await waitFor(() => expect(apiMocks.localDesk).toHaveBeenLastCalledWith('ge', 'open', 'moneyDrop', {}));
    await waitFor(() => expect((screen.getByRole('button', { name: /^approve for georgia$/i }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: /^approve for georgia$/i }));
    await waitFor(() => expect(screen.getByText('Nothing left in Money Drop for Georgia.')).not.toBeNull());
    expect(screen.queryByText('TR Card One: FC Mirek 2005')).toBeNull();
    expect(screen.getByRole('button', { name: 'Undo last decision' })).toBeTruthy();
    expect(apiMocks.localDesk.mock.calls.slice(1).every(([c]) => c === 'ge')).toBe(true);
  });

  describe('a list of more than one page', () => {
    // As the server does: each list in its order, by the question that is asked for.
    type Look = { at?: string; step?: string; find?: string };
    let lists: Record<string, ReviewItem[]>;
    const card = (list: string, n: number): ReviewItem => ({ ...makeCard(`${list}-${n}`, 'ge', `${list} question ${n}`), key: String(n + 100), textHash: 'a'.repeat(32), ...(list === 'out' ? { against: [{ id: `no-${n}`, at: 'then', by: 'Tarn Editor', note: '', change: false, since: false }] } : {}) });
    const answer = (filter: string, look: Look = {}): LocalDeskData => {
      const list = lists[filter] ?? [];
      const found = list.findIndex((x) => x.id === look.find);
      const before = look.at ? list.filter((x) => x.key! < look.at!).length : 0;
      const at = found >= 0 ? found : look.step === 'previous' ? before - 1 : look.step === 'next' && list[before]?.key === look.at ? before + 1 : before;
      const place = Math.max(0, Math.min(at, list.length - 1));
      const from = Math.floor(place / 20) * 20;
      return { ...buildResponse('ge'), filter: filter as 'open', gate: 'spot_check', live: { total: lists.seen!.length, seen: lists.seen!.length, out: lists.out!.length, held: 0 }, from, index: place - from, missing: Boolean(look.find) && found < 0, reviewTotal: list.length, reviewQueue: list.slice(from, from + 20) };
    };
    const isOff = (name: string) => (screen.getByRole('button', { name }) as HTMLButtonElement).disabled;
    const place = async (words: string, question: string) => waitFor(() => { expect(screen.getByTestId('place').textContent).toBe(words); expect(screen.getByText(question)).not.toBeNull(); expect(isOff('Previous') && isOff('Next')).toBe(false); });
    const openList = async (name: RegExp) => {
      renderPage();
      await waitFor(() => expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(false));
      fireEvent.click(screen.getByRole('button', { name }));
    };
    const next = (times = 1) => { for (let i = 0; i < times; i += 1) fireEvent.keyDown(window, { key: 'ArrowRight' }); };
    const settled = () => new Promise((r) => setTimeout(r, 450));
    const gone = (id: string) => { for (const key of Object.keys(lists)) lists[key] = lists[key]!.filter((i) => i.id !== id); };
    const takeOut = () => { fireEvent.keyDown(window, { key: 'r' }); fireEvent.keyDown(window, { key: '1' }); };
    beforeEach(() => {
      lists = { open: [], seen: Array.from({ length: 41 }, (_, i) => card('seen', i + 1)), out: Array.from({ length: 22 }, (_, i) => card('out', i + 1)) };
      apiMocks.localDesk.mockImplementation(async (_c?: string, filter = 'open', _g?: string, look: Look = {}) => answer(filter, look));
      const taken: Array<{ key: string; item: ReviewItem }> = [];
      apiMocks.localDeskReview.mockImplementation(async (id: string) => { const key = Object.keys(lists).find((k) => lists[k]!.some((i) => i.id === id))!; taken.push({ key, item: lists[key]!.find((i) => i.id === id)! }); gone(id); return { decisionId: 'd1', itemId: id, market: 'ge', hardStop: false, reportedToCheckLine: false, desk: answer('open') }; });
      apiMocks.localDeskUndoDecision.mockImplementation(async () => { const { key, item } = taken.pop()!; lists[key] = [...lists[key]!, item].sort((a, b) => (a.key! < b.key! ? -1 : 1)); return { itemId: item.id, desk: answer('open') }; });
      apiMocks.localDeskBringBack.mockImplementation(async (id: string) => { gone(id); return { left: 0, desk: answer('out') }; });
    });

    it('is looked through over its pages with the keys and the buttons, and nothing is said of any question', async () => {
      await openList(/^looked at \(41\)$/i);
      await place('1 of 41', 'seen question 1');
      next(19);
      await place('20 of 41', 'seen question 20');
      const asked = apiMocks.localDesk.mock.calls.length;
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      await place('21 of 41', 'seen question 21');
      // Over the edge it is the question on screen that says which is the next one.
      expect(apiMocks.localDesk.mock.calls.slice(asked)).toEqual([['ge', 'seen', undefined, { at: '120', step: 'next' }]]);
      fireEvent.keyDown(window, { key: 'ArrowLeft' });
      await place('20 of 41', 'seen question 20');
      expect(apiMocks.localDeskReview).not.toHaveBeenCalled();
      // Another list starts at its beginning.
      fireEvent.click(screen.getByRole('button', { name: /^taken out \(22\)$/i }));
      await place('1 of 22', 'out question 1');
    });

    it('another editor takes one out behind the reader and one comes in, in front of all: none is left out, none comes twice', async () => {
      await openList(/^looked at \(41\)$/i);
      await place('1 of 41', 'seen question 1');
      next(19);
      await place('20 of 41', 'seen question 20');
      gone('seen-5'); gone('seen-6');
      next();
      await place('19 of 39', 'seen question 21');
      lists.seen = [{ ...card('seen', 0), key: '099' }, ...lists.seen!];
      next();
      await place('20 of 39', 'seen question 22');
      next();
      await place('22 of 40', 'seen question 23');
    });

    it('after an action the next one stands there, and undone the same one again, wherever it stands by then', async () => {
      await openList(/^looked at \(41\)$/i);
      await place('1 of 41', 'seen question 1');
      next(2);
      await place('3 of 41', 'seen question 3');
      await settled();
      takeOut();
      await place('3 of 40', 'seen question 4');
      expect(apiMocks.localDeskReview.mock.calls.map(([id]) => id)).toEqual(['seen-3']);
      next();
      await place('4 of 40', 'seen question 5');
      gone('seen-1');
      fireEvent.click(screen.getByRole('button', { name: 'Undo last decision' }));
      await place('2 of 40', 'seen question 3');
    });

    it('a click on the list or the country that is open already changes nothing: the next one is still the next one', async () => {
      await openList(/^looked at \(41\)$/i);
      await place('1 of 41', 'seen question 1');
      next(4);
      await place('5 of 41', 'seen question 5');
      const asked = apiMocks.localDesk.mock.calls.length;
      fireEvent.click(screen.getByRole('button', { name: /^looked at \(41\)$/i }));
      fireEvent.click(screen.getByRole('tab', { name: /georgia/i }));
      await settled();
      expect(apiMocks.localDesk.mock.calls.length).toBe(asked);
      takeOut();
      await place('5 of 40', 'seen question 6');
    });

    it('undone in another list, it is said that the question is not in this one', async () => {
      await openList(/^looked at \(41\)$/i);
      await place('1 of 41', 'seen question 1');
      await settled();
      takeOut();
      await place('1 of 40', 'seen question 2');
      fireEvent.click(screen.getByRole('button', { name: /^taken out \(22\)$/i }));
      await place('1 of 22', 'out question 1');
      next();
      fireEvent.click(screen.getByRole('button', { name: 'Undo last decision' }));
      await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Undone. The question is not in this list now.'));
      await place('2 of 22', 'out question 2');
    });

    it('the last one, alone on its page, brought back: the one before it stands there', async () => {
      lists.out = lists.out!.slice(0, 21);
      await openList(/^taken out \(21\)$/i);
      await place('1 of 21', 'out question 1');
      next(19);
      await place('20 of 21', 'out question 20');
      next();
      await place('21 of 21', 'out question 21');
      await settled();
      fireEvent.click(screen.getByRole('button', { name: 'Bring it back' }));
      await place('20 of 20', 'out question 20');
      fireEvent.keyDown(window, { key: 'ArrowLeft' });
      await place('19 of 20', 'out question 19');
    });

    it('brought back while somebody else said no: it stays on screen, wherever it stands now', async () => {
      apiMocks.localDeskBringBack.mockImplementation(async (id: string) => { const item = lists.out!.find((i) => i.id === id)!; gone(id); lists.out = [{ ...item, key: '050', against: [{ ...item.against![0]!, id: 'later', by: 'Orvel Editor' }] }, ...lists.out!]; return { left: 1, desk: answer('out') }; });
      await openList(/^taken out \(22\)$/i);
      await place('1 of 22', 'out question 1');
      next(2);
      await place('3 of 22', 'out question 3');
      await settled();
      fireEvent.click(screen.getByRole('button', { name: 'Bring it back' }));
      await place('1 of 22', 'out question 3');
      expect(screen.getByRole('alert').textContent).toMatch(/said no/);
      expect(screen.getByTestId('taken-out').textContent).toContain('Orvel Editor');
    });

    it('refused because the text is another one by now: the new text comes, and the page says that it is new', async () => {
      await openList(/^taken out \(22\)$/i);
      await place('1 of 22', 'out question 1');
      next();
      await settled();
      lists.out = lists.out!.map((i) => (i.id === 'out-2' ? { ...i, textHash: 'b'.repeat(32), previewEn: { ...i.previewEn, prompt: 'out question 2, corrected' } } : i));
      apiMocks.localDeskBringBack.mockRejectedValueOnce(Object.assign(new Error('changed'), { status: 409 }));
      fireEvent.click(screen.getByRole('button', { name: 'Bring it back' }));
      await place('2 of 22', 'out question 2, corrected');
      expect(screen.getByRole('alert').textContent).toMatch(/changed meanwhile/);
      expect(screen.getByTestId('text-is-new')).not.toBeNull();
    });
  });
});
