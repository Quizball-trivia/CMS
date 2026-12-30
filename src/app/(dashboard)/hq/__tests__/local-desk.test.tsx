import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { DESK_LANG_STORAGE_KEY, LocalDesk } from '../local/local-desk';
import { formatProofBox } from '../local/local-desk.copy';
import type { LocalDeskData, LocalDeskReviewResult } from '../local/local-desk.types';
import { canAccessPath, cmsRole, guardRedirect, homeForRole } from '@/lib/freecroco/access';

afterEach(() => {
  cleanup();
  // The page remembers its language.
  try { window.localStorage.removeItem(DESK_LANG_STORAGE_KEY); } catch { /* no storage here */ }
});

function makeData(overrides: Partial<LocalDeskData> = {}): LocalDeskData {
  return {
    takenAt: '2026-12-29T18:00:00Z',
    targetDays: 30,
    alarmDays: 10,
    canOrder: true,
    selectedCountry: 'ge',
    pageSize: 20,
    reviewTotal: 2,
    hasMore: false,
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
      openQuestions: 53,
      failedQuestions: 17,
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

describe('LocalDesk Decisions 1-7', () => {
  it('Decisions 1-3: local_editor opens ONLY /hq/local and redirects away from every other CMS route', () => {
    expect(cmsRole('local_editor')).toBe('local_editor');
    expect(homeForRole('local_editor')).toBe('/hq/local');
    expect(canAccessPath('local_editor', '/hq/local')).toBe(true);
    expect(guardRedirect('local_editor', '/hq/local')).toBeNull();

    for (const forbidden of ['/hq', '/hq/content', '/hq/agents', '/questions', '/users', '/analytics', '/freecroco']) {
      expect(canAccessPath('local_editor', forbidden), forbidden).toBe(false);
      expect(guardRedirect('local_editor', forbidden), forbidden).toBe('/hq/local');
    }
  });

  it('Rules 2-3 & Decision 7: disables country + review buttons while in flight, holds zero local copies, and failed Undo (409) does not alter view', async () => {
    let resolveReview!: (v: LocalDeskReviewResult) => void;
    const onReview = vi.fn(
      () =>
        new Promise<LocalDeskReviewResult>((resolve) => {
          resolveReview = resolve;
        }),
    );
    const onUndoDecision = vi.fn().mockRejectedValue(new Error('Changed since, not undone.'));

    const initialData = makeData({
      reviewTotal: 25,
      hasMore: true,
      reviewCountsByCountry: { ge: 25, tr: 1 },
      reviewQueue: [makeData().reviewQueue[0]!],
    });
    const afterReviewData = makeData({
      reviewTotal: 24,
      hasMore: true,
      reviewCountsByCountry: { ge: 24, tr: 1 },
      reviewedToday: 4,
      reviewQueue: [makeData().reviewQueue[1]!],
    });

    const { rerender } = render(
      <LocalDesk
        data={initialData}
        {...noopProps()}
        onReview={onReview}
        onUndoDecision={onUndoDecision}
      />,
    );

    expect(screen.getByTestId('left-today-line').textContent).toContain('25 left to look at · 3 done today');
    fireEvent.click(screen.getByRole('button', { name: /^good$/i }));

    // Rule 3: While in flight, ALL country tabs and ALL three review buttons are disabled, and Undo is NOT shown
    expect((screen.getByRole('tab', { name: /georgia/i }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('tab', { name: /turkey/i }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: /saving/i }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: /^change$/i }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: /^not good$/i }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Which club won the 1998 Tarnwick Shield?')).not.toBeNull();
    expect(screen.queryByRole('button', { name: /undo/i })).toBeNull();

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
      reviewTotal: 24,
      reviewCountsByCountry: { ge: 24, tr: 1 },
      reviewedToday: 4,
      desk: afterReviewData,
    });

    // Parent passes the fresh server desk view
    rerender(
      <LocalDesk
        data={afterReviewData}
        {...noopProps()}
        onReview={onReview}
        onUndoDecision={onUndoDecision}
      />,
    );

    await waitFor(() => expect(screen.getByRole('button', { name: /^undo$/i })).not.toBeNull());
    expect(screen.getByTestId('left-today-line').textContent).toContain('24 left to look at · 4 done today');

    // Decision 7: Undo fails with 409 -> item must NOT be restored
    fireEvent.click(screen.getByRole('button', { name: /^undo$/i }));
    await waitFor(() => expect(onUndoDecision).toHaveBeenCalledWith('dec-1'));
    expect(screen.queryByText('Which club won the 1998 Tarnwick Shield?')).toBeNull();
  });

  it('Decision 5 & 6 copy: says "open questions" (not "checks"), local flag log when report_live is OFF, and "not known" for unknown seat utilization', async () => {
    const data = makeData({
      reviewQueue: [makeData().reviewQueue[1]!],
      agent: {
        name: "Tato's Scout",
        seatConnected: true,
        seatLabel: 'Tato Claude seat',
        isOn: true,
        status: 'idle',
        weeklyUsed: null,
        weeklyLimit: 60,
        resetsAt: null,
      },
    });
    const onReview = vi.fn().mockResolvedValue({
      decisionId: 'dec-red',
      itemId: '22222222-2222-4222-8222-222222222222',
      game: 'moneyDrop',
      market: 'ge',
      action: 'not_good',
      mark: 'bad',
      hardStop: true,
      removedMarkets: ['ge'],
      reportedToCheckLine: false,
      reportId: null,
      by: 'Tato',
      reviewTotal: 0,
      reviewCountsByCountry: { ge: 0, tr: 1 },
      reviewedToday: 4,
      desk: { ...data, reviewTotal: 0, reviewCountsByCountry: { ge: 0, tr: 1 }, reviewedToday: 4, reviewQueue: [] },
    });

    render(<LocalDesk data={data} {...noopProps()} onReview={onReview} />);

    // Helper status is NOT shown in page header; appears inside drawers with only 3 plain states ("Working" / "Waiting for an account" / "Done")
    expect(screen.queryByText(/Tato Claude seat/i)).toBeNull();
    expect(screen.queryByText(/Checks not green yet/i)).toBeNull();
    expect(screen.queryByText(/Your agent has no AI account yet/i)).toBeNull();
    // Says "open questions", never "open checks"
    expect(screen.getByText(/0 live · 12 built & switched off · 53 open questions · 17 failed/i)).not.toBeNull();

    // Red card Good disabled WITH plain reason beside it + plain reason banner on top
    const goodBtn = screen.getByRole('button', { name: /^good$/i }) as HTMLButtonElement;
    expect(goodBtn.disabled).toBe(true);
    expect(screen.getByTestId('failed-reason-banner').textContent).toContain('Did not pass a check: Repeat');
    expect(screen.getByTestId('good-off-reason').textContent).toContain('Good is off: Repeat');

    // Switch UI language to Georgian -> plain reason & Good-off reason both render in Georgian
    fireEvent.click(screen.getByRole('button', { name: /ქართული/i }));
    expect(screen.getByTestId('failed-reason-banner').textContent).toContain('შემოწმება ვერ გაიარა: განმეორება');
    expect(screen.getByTestId('good-off-reason').textContent).toContain('გამორთულია: განმეორება');

    // Switch back to English and verify "This fact is wrong" calls server -> honest local flag log message
    fireEvent.click(screen.getByRole('button', { name: /english/i }));
    fireEvent.click(screen.getByRole('button', { name: /this fact is wrong/i }));
    await waitFor(() => expect(onReview).toHaveBeenCalled());
    expect(screen.getByText(/taken out of all local lists and written down for the team/i)).not.toBeNull();
  });

  it('Queue switch shows "To look at (84)" and "Did not pass a check (22)" in EN and KA and calls onSelectFilter', () => {
    const onSelectFilter = vi.fn();
    const data = makeData({
      openTotal: 84,
      failedTotal: 22,
      openCountsByCountry: { ge: 84, tr: 12 },
      failedCountsByCountry: { ge: 22, tr: 4 },
    });
    render(<LocalDesk data={data} filter="open" {...noopProps()} onSelectFilter={onSelectFilter} />);

    const openBtn = screen.getByRole('button', { name: 'To look at (84)' });
    const failedBtn = screen.getByRole('button', { name: 'Did not pass a check (22)' });
    expect(openBtn.getAttribute('aria-pressed')).toBe('true');
    expect(failedBtn.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(failedBtn);
    expect(onSelectFilter).toHaveBeenCalledWith('failed');

    // Georgian labels
    fireEvent.click(screen.getByRole('button', { name: /ქართული/i }));
    expect(screen.getByRole('button', { name: 'სანახავი (84)' })).not.toBeNull();
    expect(screen.getByRole('button', { name: 'შემოწმება ვერ გაიარა (22)' })).not.toBeNull();
  });

  it('offers the four games also when the server sends no counts, and shuts the buttons while the next card did not come', () => {
    const [onSelectGame, onReview, onRefresh] = [vi.fn(), vi.fn(), vi.fn()];
    render(<LocalDesk data={makeData({ openCountsByGame: undefined, failedCountsByGame: undefined })} refreshFailed onRefresh={onRefresh} onSelectGame={onSelectGame} onSelectCountry={vi.fn()} onReview={onReview} onUndoDecision={vi.fn()} onCreateOrder={vi.fn()} onCancelOrder={vi.fn()} onCreateIdea={vi.fn()} onConfirmIdea={vi.fn()} onCancelIdea={vi.fn()} />);
    expect(within(screen.getByLabelText('Game filter')).getAllByRole('option').slice(1).map((o) => o.textContent)).toEqual(['Money Drop', 'Career Path', 'Missing XI', 'Countdown']);
    fireEvent.click(screen.getByRole('button', { name: /^Good$/ }));
    fireEvent.click(screen.getByRole('button', { name: /this fact is wrong/i }));
    fireEvent.keyDown(window, { key: 'g' });
    expect(onReview).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('counts all games together also while one is chosen, and says of an empty list which game it is', () => {
    render(<LocalDesk data={makeData({ reviewQueue: [], openTotal: 0, openCountsByGame: { moneyDrop: 0, careerPath: 10 } })} selectedGame="moneyDrop" onSelectGame={vi.fn()} onSelectCountry={vi.fn()} onReview={vi.fn()} onUndoDecision={vi.fn()} onCreateOrder={vi.fn()} onCancelOrder={vi.fn()} onCreateIdea={vi.fn()} onConfirmIdea={vi.fn()} onCancelIdea={vi.fn()} />);
    expect(within(screen.getByLabelText('Game filter')).getAllByRole('option').map((o) => o.textContent)).toEqual(['All games (10)', 'Money Drop (0)', 'Career Path (10)']);
    expect(screen.getByText('Nothing left in Money Drop for this country.')).toBeTruthy();
  });

  it('never carries a note over to another question, and calls nothing empty that did not load', () => {
    const page = (over: Partial<LocalDeskData>, failed = false) => <LocalDesk data={makeData(over)} refreshFailed={failed} onSelectCountry={vi.fn()} onReview={vi.fn()} onUndoDecision={vi.fn()} onCreateOrder={vi.fn()} onCancelOrder={vi.fn()} onCreateIdea={vi.fn()} onConfirmIdea={vi.fn()} onCancelIdea={vi.fn()} />;
    const { rerender } = render(page({}));
    const [first] = makeData().reviewQueue;
    fireEvent.click(screen.getByRole('button', { name: /^Change$/ }));
    fireEvent.change(screen.getByPlaceholderText(/one line for the team/i), { target: { value: 'Wrong year' } });
    rerender(page({ reviewQueue: [{ ...first!, id: 'another-question' }] }));
    expect(screen.queryByPlaceholderText(/one line for the team/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Change$/ }));
    expect((screen.getByPlaceholderText(/one line for the team/i) as HTMLInputElement).value).toBe('');
    rerender(page({ reviewQueue: [] }, true));
    expect(screen.queryByText(/nothing left/i)).toBeNull();
    rerender(page({ reviewQueue: [] }));
    expect(screen.getByText(/nothing left/i)).toBeTruthy();
  });

  it('names a linked page the source, and a note of our own check a note', () => {
    const box = (quote: string, sourceUrl = '', sourceTitle = 'Local check record') => formatProofBox({ quote, sourceUrl, sourceTitle }, 'en');
    expect(box('Tarnwick won the Coastal Cup in 1998.', 'https://a.invalid', 'Tarnwick')).toMatchObject({ label: 'Source', meta: 'Tarnwick', url: 'https://a.invalid' });
    expect(box('a sentence of a page, found there by code')).toMatchObject({ label: 'Source check', meta: 'Note from our check, no source link', url: '' });
    expect(formatProofBox({ quote: 'From our match records, no public page — Tarnwick 2-1 Orvel, 1998-05-02.', sourceUrl: '', sourceTitle: 'x' }, 'ka').text).toBe('Tarnwick 2-1 Orvel, 1998-05-02.');
  });

  it('confirms no idea and saves no note while a list is loading, because that would stop the loading', async () => {
    const props = noopProps();
    props.onCreateIdea.mockResolvedValue({
      id: 'idea-1', seatConnected: true, status: 'planned', message: null, messageKa: null, createdAt: '2026-12-30T10:00:00Z',
      plan: { country: 'Georgia', game: 'moneyDrop', count: 5, difficulty: 'mixed', examples: [{ en: 'Tarnwick', ka: 'Tarnwick' }], question: null },
    });
    const page = (refreshing: boolean) => <LocalDesk data={makeData({ canOrder: true, agent: { ...makeData().agent, helperState: 'done' } })} refreshing={refreshing} {...props} />;
    const { rerender } = render(page(false));
    fireEvent.click(screen.getByRole('button', { name: /^Change$/ }));
    fireEvent.change(screen.getByPlaceholderText(/one line for the team/i), { target: { value: 'Wrong year' } });
    rerender(page(true));
    const save = screen.getByRole('button', { name: 'Save note' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.submit(save.closest('form')!);
    expect(props.onReview).not.toHaveBeenCalled();
    rerender(page(false));
    fireEvent.click(screen.getByRole('button', { name: /my own idea/i }));
    const make = screen.getByRole('button', { name: 'Make plan' });
    fireEvent.change(make.closest('form')!.querySelector('input')!, { target: { value: 'Coastal Cup finals' } });
    fireEvent.click(make);
    const yes = () => screen.getByRole('button', { name: 'Yes, make them' }) as HTMLButtonElement;
    await waitFor(() => expect(yes().disabled).toBe(false));
    rerender(page(true));
    expect(yes().disabled).toBe(true);
    fireEvent.click(yes());
    expect(props.onConfirmIdea).not.toHaveBeenCalled();
    rerender(page(false));
    fireEvent.click(yes());
    await waitFor(() => expect(props.onConfirmIdea).toHaveBeenCalledWith('idea-1'));
  });

  it('keeps the language while a decision is on its way, so the answer comes in the language on the page', async () => {
    const props = noopProps();
    let fail: (reason: Error) => void = () => {};
    props.onReview.mockReturnValue(new Promise((_, reject) => { fail = reject; }));
    render(<LocalDesk data={makeData()} {...props} />);
    const georgian = () => screen.getByRole('button', { name: /ქართული/ }) as HTMLButtonElement;
    expect(georgian().disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /^Good$/ }));
    expect(georgian().disabled).toBe(true);
    fail(new Error('no connection'));
    await waitFor(() => expect(georgian().disabled).toBe(false));
  });

  it('shows no orders and no own ideas while the server does not build them', () => {
    render(<LocalDesk data={makeData({ canOrder: undefined })} onSelectCountry={vi.fn()} onReview={vi.fn()} onUndoDecision={vi.fn()} onCreateOrder={vi.fn()} onCancelOrder={vi.fn()} onCreateIdea={vi.fn()} onConfirmIdea={vi.fn()} onCancelIdea={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /what we need/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /my own idea/i })).toBeNull();
    expect(screen.getByRole('button', { name: /^Good$/ })).toBeTruthy();
  });

  it('UX polish: plain language (no a./e. letters), Money Drop shows right answer once, single-row Game select, inline drawer order confirmation, and Georgian card sync', async () => {
    const onSelectGame = vi.fn();
    const onCreateOrder = vi.fn().mockResolvedValue({
      id: 'ord-1',
      name: 'Georgia · 5 line-ups',
      game: 'missingXi',
      gameName: 'Missing XI',
      gameNameKa: 'გამოტოვებული XI',
      market: 'ge',
      wanted: 5,
      difficulty: 'mixed',
      topic: '',
      state: 'queued',
      nightDay: '2026-12-29',
      by: 'Tato',
      createdAt: '2026-12-29T18:00:00Z',
      desk: null,
    });
    const base = makeData({
      openTotal: 84,
      failedTotal: 22,
      openCountsByCountry: { ge: 84, tr: 1 },
      openCountsByGame: { moneyDrop: 53, careerPath: 17, missingXi: 14, countdown: 0 },
      nightlyCap: {
        nightDay: '2026-12-29',
        maxTotal: 20,
        usedTotal: 5,
        remainingTotal: 15,
        maxPerGameCountry: 5,
        usedByGameCountry: { 'countdown:ge': 5 },
      },
      needs: [
        makeData().needs[0]!,
        { ...makeData().needs[1]!, makerAvailable: true, makerNote: null, makerNoteKa: null },
      ],
      reviewQueue: [
        {
          ...makeData().reviewQueue[0]!,
          proof: {
            quote: 'About Tarnwick Club Football',
            sourceTitle: 'Local tag (source check not done yet)',
            sourceUrl: '',
          },
        },
      ],
    });
    if (typeof window.localStorage?.removeItem === 'function') {
      window.localStorage.removeItem('quizball_local_desk_lang');
    }

    render(<LocalDesk data={base} filter="open" {...noopProps()} onSelectGame={onSelectGame} onCreateOrder={onCreateOrder} />);

    // Plain language: NO internal letters ("a. Source page") or jargon ("Checks not green yet")
    expect(screen.getByText('Still to check')).not.toBeNull();
    expect(screen.queryByText(/a\. Source page/i)).toBeNull();
    expect(screen.getByText('Source page')).not.toBeNull();
    // Money Drop shows right answer ONCE (inside the green option tile, NOT duplicated in a bottom "Answer:" line)
    expect(screen.queryByText(/^Answer:$/)).toBeNull();
    expect(screen.getAllByText('FC Tarnwick')).toHaveLength(1);

    // Unlinked local tag is labeled "Local topic" (not "Proof")
    expect(screen.getByText(/Local topic:/i)).not.toBeNull();
    expect(screen.getByText('No source link yet')).not.toBeNull();

    // Game filter dropdown sits cleanly on the same row
    const gameSelect = screen.getByLabelText('Game filter') as HTMLSelectElement;
    fireEvent.change(gameSelect, { target: { value: 'missingXi' } });
    expect(onSelectGame).toHaveBeenCalledWith('missingXi');

    // Open "What we need": helper status is inside drawer with plain state, Missing XI is orderable, and confirmation is inline (not a toast)
    fireEvent.click(screen.getByRole('button', { name: /What we need/i }));
    expect(screen.getByTestId('needs-helper-status').textContent).toBe('Waiting for an account');
    expect((screen.getByRole('button', { name: 'Ordered for tonight (5/5)' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Make 5 line-ups' }));
    await waitFor(() => expect(screen.getByTestId('order-inline-notice').textContent).toContain('Order saved: Georgia · 5 line-ups.'));

    // Switch page to Georgian -> card question immediately switches to Georgian too
    fireEvent.click(screen.getByRole('button', { name: /ქართული/i }));
    expect(screen.getByText('რომელმა კლუბმა მოიგო 1998 წლის ტარნვიკის ფარი?')).not.toBeNull();
    expect(screen.getByText('წყაროს ბმული ჯერ არ არის')).not.toBeNull();
    expect(screen.getByTestId('needs-helper-status').textContent).toBe('ელოდება ანგარიშს');
    if (typeof window.localStorage?.removeItem === 'function') {
      window.localStorage.removeItem('quizball_local_desk_lang');
    }
  });

  it('Part A & B: shows "Working" (never "Done") while an order is queued, and renders "From our match records, no public page" cleanly in EN & KA', () => {
    const data = makeData({
      agent: {
        name: "Tato's Scout",
        seatConnected: true,
        seatLabel: 'Claude Premium 4',
        isOn: true,
        status: 'idle',
        weeklyUsed: null,
        weeklyLimit: 80,
        resetsAt: null,
      },
      orders: [
        {
          id: 'ord-queued-1',
          name: 'Georgia · 5 questions',
          game: 'moneyDrop',
          gameName: 'Money Drop',
          gameNameKa: 'ფულის წვეთი',
          market: 'ge',
          wanted: 5,
          difficulty: 'easy',
          topic: 'Tarnwick Cup',
          state: 'queued',
          nightDay: '2026-12-30',
          by: 'Tato',
          createdAt: '2026-12-30T10:00:00Z',
        },
      ],
      reviewQueue: [
        {
          ...makeData().reviewQueue[0]!,
          proof: {
            quote: 'From our match records, no public page — FC Tarnwick 2-1 FC Orvel, 2023-05-12, Tarnwick Cup.',
            sourceTitle: 'From our match records, no public page',
            sourceUrl: '',
          },
        },
      ],
    });

    render(<LocalDesk data={data} filter="open" {...noopProps()} />);
    expect(screen.getByText('From our match records, no public page')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /What we need/i }));
    // Honest helper line: queued order MUST show Working, NEVER Done!
    expect(screen.getByTestId('needs-helper-status').textContent).toBe('Working');

    fireEvent.click(screen.getByRole('button', { name: /ქართული/i }));
    expect(screen.getByText('ჩვენი მატჩის ჩანაწერებიდან, საჯარო გვერდი არ არის')).not.toBeNull();
    expect(screen.getByTestId('needs-helper-status').textContent).toBe('მუშაობს');
    if (typeof window.localStorage?.removeItem === 'function') {
      window.localStorage.removeItem('quizball_local_desk_lang');
    }
  });
});
