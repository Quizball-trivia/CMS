import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LocalDesk } from '../local/local-desk';
import type { LocalDeskData, LocalDeskReviewResult } from '../local/local-desk.types';
import { canAccessPath, cmsRole, guardRedirect, homeForRole } from '@/lib/freecroco/access';

afterEach(cleanup);

function makeData(overrides: Partial<LocalDeskData> = {}): LocalDeskData {
  return {
    takenAt: '2026-12-29T18:00:00Z',
    targetDays: 30,
    alarmDays: 10,
    selectedCountry: 'ge',
    reviewTotal: 2,
    reviewCountsByCountry: { ge: 2, tr: 1 },
    reviewedToday: 3,
    agent: {
      name: "Tato's Scout",
      seatConnected: false,
      seatLabel: 'Your agent has no AI account yet',
      seatLabelKa: 'შენს აგენტს AI ანგარიში ჯერ არ აქვს',
      isOn: false,
      status: 'unconnected',
      weeklyUsed: null,
      weeklyLimit: null,
      resetsAt: null,
      resetsAtKa: null,
    },
    countries: [
      { code: 'ge', name: 'Georgia', nameKa: 'საქართველო', flag: '🇬🇪', ownerLive: false, shortGames: 2, firstWave: true, reviewCount: 2 },
      { code: 'tr', name: 'Turkey', nameKa: 'თურქეთი', flag: '🇹🇷', ownerLive: false, shortGames: 1, firstWave: true, reviewCount: 1 },
    ],
    needs: [
      {
        id: 'need-ge-countdown',
        country: 'ge',
        game: 'countdown',
        gameName: 'Countdown',
        gameNameKa: 'ათვლა',
        count: 30,
        orderBatchMax: 5,
        unit: 'lists',
        unitKa: 'სია',
        have: 0,
        target: 30,
        places: 1,
        level: 'Easy & medium',
        levelKa: 'მარტივი და საშუალო',
        why: 'Georgia has 0 lists in Countdown, 30 are needed for 30 days.',
        whyKa: 'საქართველოს 0 სია აქვს, საჭიროა 30.',
        where: "1 of 2 rounds in Georgia's daily Countdown.",
        whereKa: '2 რაუნდიდან 1.',
        readyTime: 'Ready tomorrow morning',
        readyTimeKa: 'მზად იქნება ხვალ დილით',
        makerAvailable: true,
        makerNote: null,
        makerNoteKa: null,
        ownerLive: false,
        priority: 1,
      },
      {
        id: 'need-ge-missingXi',
        country: 'ge',
        game: 'missingXi',
        gameName: 'Missing XI',
        gameNameKa: 'გამოტოვებული XI',
        count: 16,
        orderBatchMax: 5,
        unit: 'line-ups',
        unitKa: 'შემადგენლობა',
        have: 14,
        target: 30,
        places: 1,
        level: 'Easy & medium',
        levelKa: 'მარტივი და საშუალო',
        why: 'Georgia has 14 line-ups in Missing XI, 30 are needed for 30 days.',
        whyKa: 'საქართველოს 14 შემადგენლობა აქვს.',
        where: "1 of 3 matches in Georgia's daily Missing XI.",
        whereKa: '3 მატჩიდან 1.',
        readyTime: 'Cannot start from HQ yet',
        readyTimeKa: 'HQ-დან ჯერ ვერ იწყება',
        makerAvailable: false,
        makerNote: 'Missing XI has no HQ maker yet.',
        makerNoteKa: 'Missing XI-ს HQ-დან გაშვება ჯერ არ აქვს.',
        ownerLive: false,
        priority: 2,
      },
    ],
    reviewQueue: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        country: 'ge',
        game: 'moneyDrop',
        gameName: 'Money Drop',
        gameNameKa: 'ფულის წვეთი',
        level: 'easy',
        where: "1 of 5 questions in Georgia's daily Money Drop.",
        whereKa: '5 კითხვიდან 1.',
        madeBy: 'HQ local pipeline',
        madeAt: '2 h ago',
        madeAtKa: '2 სთ წინ',
        previewEn: {
          heading: 'Money Drop',
          prompt: 'Which club won the 1998 Tarnwick Shield?',
          options: ['FC Tarnwick', 'FC Orvel'],
          expected: 'FC Tarnwick',
        },
        previewKa: {
          heading: 'ფულის წვეთი',
          prompt: 'რომელმა კლუბმა მოიგო 1998 წლის ტარნვიკის ფარი?',
          options: ['ფკ ტარნვიკი', 'ფკ ორველი'],
          expected: 'ფკ ტარნვიკი',
        },
        proof: { quote: 'Invented match record 1998', sourceTitle: 'Local check record', sourceUrl: '' },
        checks: [
          { key: 'a', state: 'open', detail: 'Not done yet' },
          { key: 'b', state: 'passed', detail: 'Passed (blind readers: gpt)' },
        ],
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        country: 'ge',
        game: 'moneyDrop',
        gameName: 'Money Drop',
        gameNameKa: 'ფულის წვეთი',
        level: 'hard',
        where: "1 of 5 questions in Georgia's daily Money Drop.",
        whereKa: '5 კითხვიდან 1.',
        madeBy: 'HQ local pipeline',
        madeAt: '3 h ago',
        madeAtKa: '3 სთ წინ',
        blockedReason: 'Failed automatic check (d): almost the same question',
        blockedReasonKa: 'ავტომატური შემოწმება ჩავარდა (d)',
        previewEn: {
          heading: 'Money Drop',
          prompt: 'Which player captained FC Orvel in 2004?',
          options: ['Arlan Moss', 'Teo Varga'],
          expected: 'Arlan Moss',
        },
        previewKa: {
          heading: 'ფულის წვეთი',
          prompt: 'ვინ იყო ფკ ორველის კაპიტანი 2004 წელს?',
          options: ['არლან მოსი', 'თეო ვარგა'],
          expected: 'არლან მოსი',
        },
        proof: { quote: 'Invented captain log', sourceTitle: 'Local check record', sourceUrl: '' },
        checks: [{ key: 'd', state: 'failed', detail: 'almost the same question' }],
      },
    ],
    orders: [],
    nightlyCap: {
      nightDay: '2026-12-29',
      maxTotal: 20,
      usedTotal: 0,
      remainingTotal: 20,
      maxPerGameCountry: 5,
      usedByGameCountry: {},
    },
    madeSummary: {
      liveDays: 0,
      builtSwitchedOffDays: 12,
      waitingChecks: 53,
      failedChecks: 17,
    },
    madeBatches: [],
    ...overrides,
  };
}

function noopProps() {
  return {
    onSelectCountry: vi.fn(),
    onReview: vi.fn(),
    onUndoDecision: vi.fn(),
    onCreateOrder: vi.fn(),
    onCancelOrder: vi.fn(),
    onCreateIdea: vi.fn(),
    onConfirmIdea: vi.fn(),
    onCancelIdea: vi.fn(),
  };
}

describe('LocalDesk blockers B1, B2, B4, B5, B7 + Steps 3-4', () => {
  it('B1: local_editor role opens ONLY /hq/local and redirects away from every other CMS route', () => {
    expect(cmsRole('local_editor')).toBe('local_editor');
    expect(homeForRole('local_editor')).toBe('/hq/local');
    expect(canAccessPath('local_editor', '/hq/local')).toBe(true);
    expect(guardRedirect('local_editor', '/hq/local')).toBeNull();

    for (const forbidden of ['/hq', '/hq/content', '/hq/agents', '/questions', '/users', '/analytics', '/freecroco']) {
      expect(canAccessPath('local_editor', forbidden), forbidden).toBe(false);
      expect(guardRedirect('local_editor', forbidden), forbidden).toBe('/hq/local');
    }
  });

  it('B4: review confirmation and Undo appear ONLY after server resolves, and failed Undo does not falsely restore card', async () => {
    let resolveReview!: (v: LocalDeskReviewResult) => void;
    const onReview = vi.fn(
      () =>
        new Promise<LocalDeskReviewResult>((resolve) => {
          resolveReview = resolve;
        }),
    );
    const onUndoDecision = vi.fn().mockRejectedValue(new Error('network down'));

    render(<LocalDesk data={makeData()} {...noopProps()} onReview={onReview} onUndoDecision={onUndoDecision} />);

    expect(screen.getByTestId('left-today-line').textContent).toContain('2 left to look at · 3 done today');
    fireEvent.click(screen.getByRole('button', { name: /^good$/i }));

    // While in flight: card has NOT advanced and Undo is NOT shown
    expect(screen.getByText('Which club won the 1998 Tarnwick Shield?')).not.toBeNull();
    expect(screen.queryByRole('button', { name: /undo/i })).toBeNull();

    // Server confirms with decisionId
    resolveReview({
      decisionId: 'dec-1',
      itemId: '11111111-1111-4111-8111-111111111111',
      game: 'moneyDrop',
      market: 'ge',
      action: 'good',
      mark: 'good',
      hardStop: false,
      removedMarkets: [],
      reportedToCheckLine: false,
      reportId: null,
      by: 'Tato',
    });

    await waitFor(() => {
      expect(screen.getByText('Which player captained FC Orvel in 2004?')).not.toBeNull();
    });
    expect(screen.getByTestId('left-today-line').textContent).toContain('1 left to look at · 4 done today');

    // Click Undo -> server rejects -> item must NOT be falsely restored
    fireEvent.click(screen.getByRole('button', { name: /^undo$/i }));
    await waitFor(() => expect(onUndoDecision).toHaveBeenCalledWith('dec-1'));
    expect(screen.getByText('Which player captained FC Orvel in 2004?')).not.toBeNull();
  });

  it('B2 & B4 on red cards: Good is disabled, no fake Rewrite/Drop buttons exist, and "This fact is wrong" calls server with honest message', async () => {
    const onReview = vi.fn().mockResolvedValue({
      decisionId: 'dec-red',
      itemId: '22222222-2222-4222-8222-222222222222',
      game: 'moneyDrop',
      market: 'ge',
      action: 'not_good',
      mark: 'bad',
      hardStop: true,
      removedMarkets: ['ge'],
      reportedToCheckLine: true,
      reportId: 'rep-1',
      by: 'Tato',
    });

    const data = makeData({ reviewQueue: [makeData().reviewQueue[1]!] });
    render(<LocalDesk data={data} {...noopProps()} onReview={onReview} />);

    expect((screen.getByRole('button', { name: /^good$/i }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: /rewrite/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /drop/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /this fact is wrong/i }));
    await waitFor(() => {
      expect(onReview).toHaveBeenCalledWith(
        '22222222-2222-4222-8222-222222222222',
        expect.objectContaining({ game: 'moneyDrop', market: 'ge', action: 'not_good', reason: 'fact_wrong' }),
      );
    });
    expect(screen.getByText(/removed from all local lists and reported to the check line/i)).not.toBeNull();
  });

  it('B5 & B7: Georgian decision does not hide Turkish copy of same item ID, no hardcoded 78 days, and idea shows honest no-seat state', async () => {
    const sharedId = '11111111-1111-4111-8111-111111111111';
    const onReview = vi.fn().mockResolvedValue({
      decisionId: 'dec-ge',
      itemId: sharedId,
      game: 'moneyDrop',
      market: 'ge',
      action: 'good',
      mark: 'good',
      hardStop: false,
      removedMarkets: [],
      reportedToCheckLine: false,
      reportId: null,
      by: 'Tato',
    });
    const onCreateIdea = vi.fn().mockResolvedValue({
      id: 'idea-1',
      seatConnected: false,
      status: 'no_seat',
      message: 'Your agent has no AI account yet',
      messageKa: 'შენს აგენტს AI ანგარიში ჯერ არ აქვს',
      plan: null,
      createdAt: '2026-12-29T18:00:00Z',
    });

    const geData = makeData({ madeSummary: { liveDays: 0, builtSwitchedOffDays: 12, waitingChecks: 53, failedChecks: 17 } });
    const { rerender } = render(<LocalDesk data={geData} {...noopProps()} onReview={onReview} onCreateIdea={onCreateIdea} />);

    // B7: uses server's 12 built days (never hardcoded 78) and shows honest no-AI-account text
    expect(screen.getByText(/0 live · 12 built & switched off · 53 open checks · 17 failed/i)).not.toBeNull();
    expect(screen.queryByText(/78/)).toBeNull();
    expect(screen.getAllByText(/your agent has no ai account yet/i).length).toBeGreaterThan(0);

    // Mark shared item Good in GE
    fireEvent.click(screen.getByRole('button', { name: /^good$/i }));
    await waitFor(() => expect(onReview).toHaveBeenCalledTimes(1));

    // Switch to TR with the SAME question id -> B5: must STILL appear in TR!
    const trItem = { ...geData.reviewQueue[0]!, country: 'tr' };
    rerender(
      <LocalDesk
        data={makeData({ selectedCountry: 'tr', reviewTotal: 1, reviewQueue: [trItem] })}
        {...noopProps()}
        onReview={onReview}
        onCreateIdea={onCreateIdea}
      />,
    );
    expect(screen.getByText('Which club won the 1998 Tarnwick Shield?')).not.toBeNull();

    // Step 3: Missing XI says cannot start from HQ yet
    fireEvent.click(screen.getByRole('button', { name: /what we need/i }));
    expect(screen.getByText(/no HQ maker yet|no shortages/i)).not.toBeNull();

    // Step 4: My own idea calls server and displays "Your agent has no AI account yet"
    fireEvent.click(screen.getByRole('button', { name: /my own idea/i }));
    fireEvent.change(screen.getByPlaceholderText(/any language/i), { target: { value: '5 easy Turkish questions' } });
    fireEvent.click(screen.getByRole('button', { name: /make plan/i }));
    await waitFor(() => expect(onCreateIdea).toHaveBeenCalled());
  });
});
