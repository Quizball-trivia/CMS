import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HqLocalDeskPage from '../local/page';
import type { LocalDeskData, LocalDeskReviewPayload, ReviewItem } from '../local/local-desk.types';

const apiMocks = vi.hoisted(() => ({
  localDesk: vi.fn(),
  localDeskReview: vi.fn(),
  localDeskUndoDecision: vi.fn(),
  localDeskCreateOrder: vi.fn(),
  localDeskCancelOrder: vi.fn(),
  localDeskCreateIdea: vi.fn(),
  localDeskConfirmIdea: vi.fn(),
  localDeskCancelIdea: vi.fn(),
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

describe('HqLocalDeskPage with real QueryClient cache (Decisions 6A, 6B, 6C)', () => {
  const G1 = makeCard('11111111-1111-4111-8111-111111111111', 'ge', 'GE Card One: FC Tarnwick 1998');
  const G2 = makeCard('22222222-2222-4222-8222-222222222222', 'ge', 'GE Card Two: FC Orvel 2001');
  const T1 = makeCard('33333333-3333-4333-8333-333333333333', 'tr', 'TR Card One: FC Mirek 2005');

  let queues: Record<string, ReviewItem[]>;
  let reviewedToday: number;
  let decisions: Map<string, { item: ReviewItem; market: string }>;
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

  function buildResponse(country?: string): LocalDeskData {
    const selected = country ?? 'ge';
    const c = counts();
    return {
      takenAt: new Date().toISOString(),
      targetDays: 30,
      alarmDays: 10,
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
        { code: 'ge', name: 'Georgia', nameKa: 'საქართველო', flag: '🇬🇪', ownerLive: false, shortGames: 1, firstWave: true, reviewCount: c.ge! },
        { code: 'tr', name: 'Turkey', nameKa: 'თურქეთი', flag: '🇹🇷', ownerLive: false, shortGames: 1, firstWave: true, reviewCount: c.tr! },
      ],
      needs: [],
      reviewQueue: [...(queues[selected] ?? [])],
      orders: [],
      nightlyCap: { nightDay: '2026-12-29', maxTotal: 20, usedTotal: 0, remainingTotal: 20, maxPerGameCountry: 5, usedByGameCountry: {} },
      madeSummary: { liveDays: 0, builtSwitchedOffDays: 0, openQuestions: 3, failedQuestions: 0 },
      madeBatches: [],
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    queues = { ge: [G1, G2], tr: [T1] };
    reviewedToday = 0;
    decisions = new Map();
    seq = 0;

    apiMocks.localDesk.mockImplementation(async (country?: string) => buildResponse(country));
    apiMocks.localDeskReview.mockImplementation(async (itemId: string, body: LocalDeskReviewPayload) => {
      const list = queues[body.market] ?? [];
      const found = list.find((i) => i.id === itemId);
      if (!found) throw Object.assign(new Error('Already done.'), { status: 409 });
      queues[body.market] = list.filter((i) => i.id !== itemId);
      reviewedToday += 1;
      const decisionId = `dec-${++seq}`;
      decisions.set(decisionId, { item: found, market: body.market });
      const c = counts();
      return {
        decisionId,
        itemId,
        game: body.game,
        market: body.market,
        action: body.action,
        mark: body.action === 'good' ? 'good' : 'bad',
        hardStop: false,
        removedMarkets: [],
        reportedToCheckLine: false,
        reportId: null,
        by: 'Tato',
        reviewTotal: c[body.market] ?? 0,
        reviewCountsByCountry: c,
        reviewedToday,
      };
    });
    apiMocks.localDeskUndoDecision.mockImplementation(async (decisionId: string) => {
      const rec = decisions.get(decisionId);
      if (!rec) throw Object.assign(new Error('Changed since, not undone.'), { status: 409 });
      decisions.delete(decisionId);
      queues[rec.market] = [rec.item, ...(queues[rec.market] ?? [])];
      reviewedToday = Math.max(0, reviewedToday - 1);
      const c = counts();
      return {
        decisionId,
        itemId: rec.item.id,
        game: rec.item.game,
        market: rec.market,
        country: rec.market,
        undone: true,
        restoredMarkets: [],
        reviewTotal: c[rec.market] ?? 0,
        reviewCountsByCountry: c,
        reviewedToday,
      };
    });
  });

  afterEach(cleanup);

  function renderPage() {
    // Real QueryClient with production 30 s staleTime so stale-cache bugs would immediately reproduce!
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { staleTime: 30_000, retry: false },
      },
    });
    return {
      queryClient,
      ...render(
        <QueryClientProvider client={queryClient}>
          <HqLocalDeskPage />
        </QueryClientProvider>,
      ),
    };
  }

  it('6A/6B/6C: drops country cache on review & undo, never resurrects reviewed cards on return, updates badge to 0, and hides Undo on country switch', async () => {
    renderPage();

    // Starts on Georgia with G1 and G2
    await waitFor(() => expect(screen.getByText('GE Card One: FC Tarnwick 1998')).not.toBeNull());
    expect(screen.getByTestId('left-today-line').textContent).toContain('2 left to look at · 0 done today');

    // Review G1 -> G2 appears, Undo bar appears, Georgia badge becomes 1
    fireEvent.click(screen.getByRole('button', { name: /^good$/i }));
    await waitFor(() => expect(screen.getByText('GE Card Two: FC Orvel 2001')).not.toBeNull());
    expect(screen.getByRole('button', { name: /^undo$/i })).not.toBeNull();
    expect(screen.getByRole('tab', { name: /georgia/i }).textContent).toContain('1');

    // Switch to Turkey -> Georgia Undo bar MUST disappear (6C), Turkey card shows
    fireEvent.click(screen.getByRole('tab', { name: /turkey/i }));
    await waitFor(() => expect(screen.getByText('TR Card One: FC Mirek 2005')).not.toBeNull());
    expect(screen.queryByRole('button', { name: /^undo$/i })).toBeNull();
    expect(screen.getByTestId('left-today-line').textContent).toContain('1 left to look at · 1 done today');

    // Switch BACK to Georgia well within 30s staleTime -> G1 MUST NOT resurrect (6A)!
    fireEvent.click(screen.getByRole('tab', { name: /georgia/i }));
    await waitFor(() => expect(screen.getByText('GE Card Two: FC Orvel 2001')).not.toBeNull());
    expect(screen.queryByText('GE Card One: FC Tarnwick 1998')).toBeNull();
    expect(screen.getByTestId('left-today-line').textContent).toContain('1 left to look at · 1 done today');

    // Review G2 (last Georgia card) -> Georgia badge MUST become 0 (6B), not stay 1!
    fireEvent.click(screen.getByRole('button', { name: /^good$/i }));
    await waitFor(() => expect(screen.getByText(/nothing left to look at/i)).not.toBeNull());
    expect(screen.getByRole('tab', { name: /georgia/i }).textContent).toContain('0');
    expect(screen.getByTestId('left-today-line').textContent).toContain('0 left to look at · 2 done today');

    // Undo G2 while still on Georgia -> G2 returns, Georgia badge returns to 1, cache dropped so return keeps G2!
    fireEvent.click(screen.getByRole('button', { name: /^undo$/i }));
    await waitFor(() => expect(screen.getByText('GE Card Two: FC Orvel 2001')).not.toBeNull());
    expect(screen.getByRole('tab', { name: /georgia/i }).textContent).toContain('1');
    expect(screen.getByTestId('left-today-line').textContent).toContain('1 left to look at · 1 done today');

    // Switch to Turkey and back to Georgia after Undo -> G2 is STILL there (undo wasn't wiped by stale empty cache!)
    fireEvent.click(screen.getByRole('tab', { name: /turkey/i }));
    await waitFor(() => expect(screen.getByText('TR Card One: FC Mirek 2005')).not.toBeNull());
    fireEvent.click(screen.getByRole('tab', { name: /georgia/i }));
    await waitFor(() => expect(screen.getByText('GE Card Two: FC Orvel 2001')).not.toBeNull());
    expect(screen.getByRole('tab', { name: /georgia/i }).textContent).toContain('1');
  });
});
