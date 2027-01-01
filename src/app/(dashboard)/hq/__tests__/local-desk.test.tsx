import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { LocalDesk } from '../local/local-desk';
import { COPY, REJECTION_REASONS, formatProofBox, minutesIn, countryName, formatCheckDetail, plainDates, reasonsFor } from '../local/local-desk.copy';
import { lineUpRows, teamOf } from '../local/player-preview';
import { markedText, shownIn } from '../local/proof-names';
import { DESK_LANG_STORAGE_KEY } from '@/lib/local-desk-lang';
import type { LocalDeskData, LocalDeskReviewResult, ReviewItem } from '../local/local-desk.types';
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
        textHash: '0123456789abcdef0123456789abcdef',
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

const pageIn = (name: 'English' | 'ქართული') => within(screen.getByRole('group', { name: /^(page language|გვერდის ენა)$/i })).getByRole('button', { name });

function noopProps() {
  return {
    onSelectCountry: vi.fn(),
    onReview: vi.fn(),
    onUndoDecision: vi.fn(),
    onBringBack: vi.fn(),
    onCreateOrder: vi.fn(),
    onCancelOrder: vi.fn(),
    onAskPress: vi.fn(),
    onGiveUpPress: vi.fn(),
    onConfirmIdea: vi.fn(),
    onDeclineIdea: vi.fn(),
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

    expect(screen.getByTestId('left-today-line').textContent).toContain('25 to check · 3 done today');
    fireEvent.click(screen.getByRole('button', { name: /^approve for georgia$/i }));

    // Rule 3: While in flight, ALL country tabs and ALL three review buttons are disabled, and Undo is NOT shown
    expect((screen.getByRole('tab', { name: /georgia/i }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('tab', { name: /turkey/i }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: /saving/i }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: /^ask for an edit$/i }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: /^reject for georgia$/i }) as HTMLButtonElement).disabled).toBe(true);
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

    await waitFor(() => expect(screen.getByRole('button', { name: /^undo last decision$/i })).not.toBeNull());
    expect(screen.getByTestId('left-today-line').textContent).toContain('24 to check · 4 done today');

    // Decision 7: Undo fails with 409 -> item must NOT be restored
    fireEvent.click(screen.getByRole('button', { name: /^undo last decision$/i }));
    await waitFor(() => expect(onUndoDecision).toHaveBeenCalledWith('dec-1'));
    expect(screen.queryByText('Which club won the 1998 Tarnwick Shield?')).toBeNull();
  });

  it('Decision 5 & 6 copy: local flag log when report_live is OFF, and "not known" for unknown seat utilization', async () => {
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

    // No talk of accounts anywhere on the page.
    expect(screen.queryByText(/Tato Claude seat/i)).toBeNull();
    expect(screen.queryByText(/Checks not green yet/i)).toBeNull();
    expect(screen.queryByText(/Your agent has no AI account yet/i)).toBeNull();
    // A failed question says why on top and offers no Approve, neither as a button nor by its key.
    expect(screen.queryByRole('button', { name: /approve/i })).toBeNull();
    expect(screen.queryByText(/A approve/)).toBeNull();
    fireEvent.keyDown(window, { key: 'a' });
    fireEvent.keyDown(window, { key: 'g' });
    expect(onReview).not.toHaveBeenCalled();
    expect(screen.getByTestId('failed-reason-banner').textContent).toContain('Failed our checks: Repeat');
    expect(screen.getByTestId('failed-reason-banner').textContent).toContain('It is blocked from this country’s local questions.');

    fireEvent.click(pageIn('ქართული'));
    expect(screen.getByTestId('failed-reason-banner').textContent).toContain('შემოწმება ვერ გაიარა: განმეორება');

    // Back to English: "Wrong fact" asks first, then calls the server -> honest local flag log message
    fireEvent.click(pageIn('English'));
    fireEvent.click(screen.getByRole('button', { name: /^wrong fact/i }));
    expect(onReview).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /^yes, remove/i }));
    await waitFor(() => expect(onReview).toHaveBeenCalledWith('22222222-2222-4222-8222-222222222222', { game: 'moneyDrop', market: 'ge', action: 'not_good', reason: 'fact_wrong', note: 'This fact is wrong', seen: '0123456789abcdef0123456789abcdef' }));
    expect(await screen.findByText('The Money Drop question is removed in every country. The team was told.')).not.toBeNull();
  });

  it('Queue switch shows "To check (84)" and "Failed our checks (22)" in EN and KA and calls onSelectFilter', () => {
    const onSelectFilter = vi.fn();
    const data = makeData({
      openTotal: 84,
      failedTotal: 22,
      openCountsByCountry: { ge: 84, tr: 12 },
      failedCountsByCountry: { ge: 22, tr: 4 },
    });
    render(<LocalDesk data={data} filter="open" {...noopProps()} onSelectFilter={onSelectFilter} />);

    const openBtn = screen.getByRole('button', { name: 'To check (84)' });
    const failedBtn = screen.getByRole('button', { name: 'Failed our checks (22)' });
    expect(openBtn.getAttribute('aria-pressed')).toBe('true');
    expect(failedBtn.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(failedBtn);
    expect(onSelectFilter).toHaveBeenCalledWith('failed');

    // Georgian labels
    fireEvent.click(pageIn('ქართული'));
    expect(screen.getByRole('button', { name: 'შესამოწმებელი (84)' })).not.toBeNull();
    expect(screen.getByRole('button', { name: 'შემოწმება ვერ გაიარა (22)' })).not.toBeNull();
  });

  it('offers the four games also when the server sends no counts, and shuts the buttons while the next card did not come', () => {
    const [onSelectGame, onReview, onRefresh] = [vi.fn(), vi.fn(), vi.fn()];
    render(<LocalDesk data={makeData({ openCountsByGame: undefined, failedCountsByGame: undefined })} refreshFailed onRefresh={onRefresh} onSelectGame={onSelectGame} onSelectCountry={vi.fn()} onReview={onReview} onUndoDecision={vi.fn()} onCreateOrder={vi.fn()} onCancelOrder={vi.fn()} onAskPress={vi.fn()} onGiveUpPress={vi.fn()} onConfirmIdea={vi.fn()} onDeclineIdea={vi.fn()} />);
    expect(within(screen.getByLabelText('Game filter')).getAllByRole('option').slice(1).map((o) => o.textContent)).toEqual(['Money Drop', 'Career Path', 'Missing XI', 'Countdown']);
    fireEvent.click(screen.getByRole('button', { name: /^Approve/ }));
    fireEvent.click(screen.getByRole('button', { name: /^wrong fact/i }));
    fireEvent.keyDown(window, { key: 'g' });
    expect(onReview).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('keeps all games in the list while one is chosen, and says of an empty list which game it is', () => {
    render(<LocalDesk data={makeData({ reviewQueue: [], openTotal: 0, openCountsByGame: { moneyDrop: 0, careerPath: 10 } })} selectedGame="moneyDrop" onSelectGame={vi.fn()} onSelectCountry={vi.fn()} onReview={vi.fn()} onUndoDecision={vi.fn()} onCreateOrder={vi.fn()} onCancelOrder={vi.fn()} onConfirmIdea={vi.fn()} onAskPress={vi.fn()} onGiveUpPress={vi.fn()} onDeclineIdea={vi.fn()} />);
    expect(within(screen.getByLabelText('Game filter')).getAllByRole('option').map((o) => o.textContent)).toEqual(['All games', 'Money Drop (0)', 'Career Path (10)']);
    expect(screen.getByText('Nothing left in Money Drop for Georgia.')).toBeTruthy();
  });

  it('never carries a note over to another question, and calls nothing empty that did not load', () => {
    const page = (over: Partial<LocalDeskData>, failed = false) => <LocalDesk data={makeData(over)} refreshFailed={failed} onSelectCountry={vi.fn()} onReview={vi.fn()} onUndoDecision={vi.fn()} onCreateOrder={vi.fn()} onCancelOrder={vi.fn()} onAskPress={vi.fn()} onGiveUpPress={vi.fn()} onConfirmIdea={vi.fn()} onDeclineIdea={vi.fn()} />;
    const { rerender } = render(page({}));
    const [first] = makeData().reviewQueue;
    fireEvent.click(screen.getByRole('button', { name: /^Ask for an edit$/ }));
    fireEvent.change(screen.getByLabelText(/what should the team change/i), { target: { value: 'Wrong year' } });
    rerender(page({ reviewQueue: [{ ...first!, id: 'another-question' }] }));
    expect(screen.queryByLabelText(/what should the team change/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Ask for an edit$/ }));
    expect((screen.getByLabelText(/what should the team change/i) as HTMLInputElement).value).toBe('');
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

  it('saves no note while a list is loading, because that would stop the loading', () => {
    const props = noopProps();
    const page = (refreshing: boolean) => <LocalDesk data={makeData()} refreshing={refreshing} {...props} />;
    const { rerender } = render(page(false));
    fireEvent.click(screen.getByRole('button', { name: /^Ask for an edit$/ }));
    fireEvent.change(screen.getByLabelText(/what should the team change/i), { target: { value: 'Wrong year' } });
    rerender(page(true));
    const save = screen.getByRole('button', { name: 'Send to the team' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.submit(save.closest('form')!);
    expect(props.onReview).not.toHaveBeenCalled();
  });

  it('keeps the language while a decision is on its way, so the answer comes in the language on the page', async () => {
    const props = noopProps();
    let fail: (reason: Error) => void = () => {};
    props.onReview.mockReturnValue(new Promise((_, reject) => { fail = reject; }));
    render(<LocalDesk data={makeData()} {...props} />);
    const georgian = () => pageIn('ქართული') as HTMLButtonElement;
    expect(georgian().disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /^Approve/ }));
    expect(georgian().disabled).toBe(true);
    fail(new Error('no connection'));
    await waitFor(() => expect(georgian().disabled).toBe(false));
  });

  it('UX polish: plain language (no a./e. letters), Money Drop shows right answer once, single-row Game select, and Georgian card sync', async () => {
    const onSelectGame = vi.fn();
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

    render(<LocalDesk data={base} filter="open" {...noopProps()} onSelectGame={onSelectGame} />);

    // Plain language: NO internal letters ("a. Source page") or jargon ("Checks not green yet")
    expect(screen.queryByText(/a\. Source/i)).toBeNull();
    expect(screen.getByTestId('not-proven').textContent).toContain('Our source check is not finished.');
    // The player's view does not give the answer away; it stands under it, once.
    expect(within(screen.getByTestId('player-view')).getByText('FC Tarnwick').className).toBe(within(screen.getByTestId('player-view')).getByText('FC Orvel').className);
    expect(screen.getByTestId('expected-answer').textContent).toContain('Expected answerFC Tarnwick');

    // Unlinked local tag is labeled "Local topic" (not "Proof")
    expect(screen.getByText(/Local topic:/i)).not.toBeNull();
    expect(screen.getByText('No source link yet')).not.toBeNull();

    // Game filter dropdown sits cleanly on the same row
    const gameSelect = screen.getByLabelText('Game filter') as HTMLSelectElement;
    fireEvent.change(gameSelect, { target: { value: 'missingXi' } });
    expect(onSelectGame).toHaveBeenCalledWith('missingXi');

    // Switch page to Georgian -> card question immediately switches to Georgian too
    fireEvent.click(pageIn('ქართული'));
    expect(screen.getByText('რომელმა კლუბმა მოიგო 1998 წლის ტარნვიკის ფარი?')).not.toBeNull();
    expect(screen.getByText('წყაროს ბმული ჯერ არ არის')).not.toBeNull();
    if (typeof window.localStorage?.removeItem === 'function') {
      window.localStorage.removeItem('quizball_local_desk_lang');
    }
  });

  it('renders "From our match records, no public page" cleanly in EN & KA', () => {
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

    fireEvent.click(pageIn('ქართული'));
    expect(screen.getByText('ჩვენი მატჩის ჩანაწერებიდან, საჯარო გვერდი არ არის')).not.toBeNull();
    if (typeof window.localStorage?.removeItem === 'function') {
      window.localStorage.removeItem('quizball_local_desk_lang');
    }
  });
});

describe('one question, read from top to bottom', () => {
  const [first] = makeData().reviewQueue;
  const show = (item: Partial<ReviewItem> = {}, over: Partial<LocalDeskData> = {}, props: Partial<ReturnType<typeof noopProps>> = {}) => {
    const all = { ...noopProps(), ...props };
    render(<LocalDesk data={makeData({ canOrder: false, reviewQueue: [{ ...first!, ...item }], ...over })} {...all} />);
    return all;
  };
  const eleven = ['G. Orn', 'A. Bask', 'B. Cole', 'C. Dorn', 'D. Eik', 'E. Fahl', 'F. Gant', 'G. Holt', 'H. Ives', 'I. Jarn'];
  const lineUp = (slots: string[], subheading: string, prompt = 'Who started at right wing for FC Orvel?') => {
    const text = { heading: 'FC Orvel v FC Tarnwick', subheading, prompt, slots, expected: 'Luka Marsh' };
    return { game: 'missingXi' as const, gameName: 'Missing XI', previewEn: text, previewKa: text };
  };

  it('the country, the player\'s view, the answer, the proof, what is not checked, and only then the decision', () => {
    show({ checks: [...first!.checks, { key: 'c', state: 'open', detail: 'Not done yet' }] });
    const order = [screen.getByTestId('not-switched-on'), screen.getByTestId('player-view'), screen.getByTestId('expected-answer'), screen.getByTestId('proof'), screen.getByTestId('not-checked'), screen.getByRole('button', { name: 'Approve for Georgia' }), screen.getByRole('button', { name: 'Wrong fact: remove in every country' })];
    for (let i = 1; i < order.length; i += 1) expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING, String(i)).toBeTruthy();
    expect(order[0]!.textContent).toBe('Georgia is not switched on yet. Approved questions wait until it is.');
  });

  it('says nothing about switching on once the country is on', () => {
    show({}, { countries: makeData().countries.map((c) => ({ ...c, ownerLive: true })) });
    expect(screen.queryByTestId('not-switched-on')).toBeNull();
  });

  it('a line-up keeps its rows and names the missing place, in both languages', () => {
    show(lineUp([...eleven, '??? (Missing)'], 'Cup final · 4-3-3'));
    const rows = () => screen.getAllByTestId('line-up-row').map((r) => [...r.children].map((c) => c.textContent));
    expect(rows()).toEqual([['H. Ives', 'I. Jarn', 'Right wing'], ['E. Fahl', 'F. Gant', 'G. Holt'], ['A. Bask', 'B. Cole', 'C. Dorn', 'D. Eik'], ['G. Orn']]);
    expect(screen.getAllByTestId('line-up-row')[2]!.style.gridTemplateColumns).toBe('repeat(4, minmax(0, 1fr))');
    fireEvent.click(pageIn('ქართული'));
    expect(rows()[0]![2]).toBe('მარჯვენა ფლანგი');
  });

  it('draws no formation that the card does not name', () => {
    expect(lineUpRows([...eleven, 'x'], 'Cup final')).toBeNull();
    expect(lineUpRows([...eleven, 'x'], '5-5-5')).toBeNull();
    expect(lineUpRows([...eleven, 'x'], '4-2-3-1')!.map((r) => r.length)).toEqual([1, 3, 2, 4, 1]);
    // Nor a place that the question does not name.
    show(lineUp([...eleven, '??? (Missing)'], 'Cup final · 4-3-3', 'Name the missing starter'));
    expect(screen.getByTestId('player-view').textContent).toContain('Who is missing?');
  });

  it('a line-up with every name in it: the player sees empty shirts, and the names are the answer', () => {
    show({ ...lineUp([...eleven, 'J. Kvist'], 'Cup final', 'Name the missing starter'), proof: { quote: 'From our match records, no public page — FC Orvel 2-1 FC Tarnwick, 1998-05-02.', sourceTitle: 'From our match records, no public page', sourceUrl: '' } });
    expect(screen.getByTestId('player-view').textContent).toBe('FC Orvel v FC TarnwickCup finalName the eleven who started for FC Orvel');
    expect(within(screen.getByTestId('expected-answer')).getAllByRole('listitem').map((li) => li.textContent)).toEqual([...eleven, 'J. Kvist']);
    // The proof has no names, so it is not said that all is well.
    expect(screen.getByTestId('not-proven').textContent).toContain('Our proof does not show: G. Orn, A. Bask, B. Cole, C. Dorn, D. Eik and 6 more. Look it up before you approve.');
    expect(within(screen.getByTestId('not-proven')).getByRole('link').getAttribute('href')).toContain(encodeURIComponent('FC Orvel v FC Tarnwick Cup final starting line-up'));
    expect(screen.getByTestId('proof').textContent).toContain('2 May 1998');
    expect(screen.queryByText(/automatic checks passed/)).toBeNull();
  });

  it('marks the answer in the proof, and tells what a minute is', () => {
    show({ ...lineUp([...eleven, '??? (Missing)'], 'Cup final · 4-3-3'), proof: { quote: "Ives, Jarn, Luka Marsh (78').", sourceTitle: 'Orvel archive', sourceUrl: 'https://orvel.example/final' }, checks: [{ key: 'a', state: 'passed', detail: '' }, { key: 'e', state: 'open', detail: 'Medium is a guess (under 20 plays)' }], level: 'medium' });
    expect(screen.getByTestId('proof').querySelector('mark')!.textContent).toBe('Luka Marsh');
    expect(screen.queryByTestId('not-proven')).toBeNull();
    expect(screen.getByText("78' means minute 78 of the match.")).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open the source: Orvel archive' }).getAttribute('href')).toBe('https://orvel.example/final');
    // A guessed level is called one, and does not stand against "checked".
    expect(screen.getByText(/^Medium \(our guess\)/)).toBeTruthy();
    expect(screen.getByTestId('not-checked').textContent).toBe('Our automatic checks passed. The difficulty is only our guess.');
  });

  it('reads minutes, dates and answers in a source, and nothing that only looks like them', () => {
    expect(minutesIn("Marsh (78'), Ives 90+2’")).toEqual([{ said: "78'", minute: '78' }, { said: '90+2’', minute: '90+2' }]);
    expect(minutesIn("the class of 1998's best, O'Hara, 250'")).toEqual([]);
    expect(plainDates('1998-05-02', 'ka')).toBe('2 მაისი 1998');
    expect([plainDates('on 1998-05-02', 'en'), plainDates('seasons 1998-99-00, 1998-13-40', 'en')]).toEqual(['on 2 May 1998', 'seasons 1998-99-00, 1998-13-40']);
  });

  it('a wrong fact is asked about first, with the question and its answer, and no key goes past the question', () => {
    const { onReview } = show();
    fireEvent.click(screen.getByRole('button', { name: 'Wrong fact: remove in every country' }));
    const asked = screen.getByRole('dialog').textContent!;
    for (const said of ['Which club won the 1998 Tarnwick Shield?', 'FC Tarnwick', 'not only Georgia']) expect(asked).toContain(said);
    for (const key of ['a', 'g', 'e', 'r', '1', 'z']) fireEvent.keyDown(window, { key });
    expect(onReview).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onReview).not.toHaveBeenCalled();
    // What is wrong goes to the team, if it is said.
    fireEvent.click(screen.getByRole('button', { name: 'Wrong fact: remove in every country' }));
    fireEvent.change(screen.getByLabelText(/^What is wrong/), { target: { value: ' FC Orvel won it ' } });
    fireEvent.click(screen.getByRole('button', { name: /^Yes, remove/ }));
    expect(onReview).toHaveBeenCalledWith(first!.id, { game: 'moneyDrop', market: 'ge', action: 'not_good', reason: 'fact_wrong', note: 'This fact is wrong: FC Orvel won it' });
  });

  it('a rejection is for one country and has a reason of its own; a wrong fact is none of them, nor is bad wording', async () => {
    const { onReview } = show({}, {}, { onReview: vi.fn().mockResolvedValue({ decisionId: 'd', market: 'ge', hardStop: false }) });
    expect(REJECTION_REASONS.map((r) => r.id)).toEqual(['too_hard', 'too_obvious', 'weak_options', 'not_local']);
    expect(reasonsFor('careerPath').map((r) => r.id)).toEqual(['too_hard', 'too_obvious', 'not_local']);
    fireEvent.keyDown(window, { key: 'r' });
    expect(screen.getByText('Why reject it for Georgia?')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByText('Why reject it for Georgia?')).toBeNull();
    // The first name of the key still works.
    fireEvent.keyDown(window, { key: 'n' });
    fireEvent.keyDown(window, { key: '1' });
    await waitFor(() => expect(onReview).toHaveBeenCalledWith(first!.id, { game: 'moneyDrop', market: 'ge', action: 'not_good', reason: 'too_hard', note: 'Too hard' }));
    expect(await screen.findByText('The Money Drop question is rejected for Georgia: too hard.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Undo last decision' })).toBeTruthy();
  });

  it('names the country as people say it, in every language', () => {
    const uk = { code: 'uk', name: 'UK', nameKa: 'დიდი ბრიტანეთი', flag: '', ownerLive: false, shortGames: 0, firstWave: false, reviewCount: 1 };
    show({ country: 'uk' }, { selectedCountry: 'uk', countries: [uk] });
    expect(screen.getByRole('button', { name: 'Approve for the UK' })).toBeTruthy();
    expect(screen.getByTestId('not-switched-on').textContent).toMatch(/^The UK is not/);
    expect(['საქართველო', 'თურქეთი', 'იტალია', 'დიდი ბრიტანეთი'].map(COPY.ka.forCountry)).toEqual(['საქართველოსთვის', 'თურქეთისთვის', 'იტალიისთვის', 'დიდი ბრიტანეთისთვის']);
  });

  it('two switches, each with its name: the question\'s own language leaves the page as it is', () => {
    show();
    fireEvent.click(within(screen.getByRole('group', { name: 'Question language' })).getByRole('button', { name: 'ქართული' }));
    expect(screen.getByText('რომელმა კლუბმა მოიგო 1998 წლის ტარნვიკის ფარი?')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Approve for Georgia' })).toBeTruthy();
    fireEvent.click(pageIn('ქართული'));
    expect(screen.getByRole('button', { name: 'დამტკიცება საქართველოსთვის' })).toBeTruthy();
    expect(Object.keys(COPY.ka).sort()).toEqual(Object.keys(COPY.en).sort());
  });

  describe('green is for a proof that is whole', () => {
    const of = (answer: string, quote: string, page = 'Encyclopedia: The final') => shownIn(quote, [{ shown: answer, en: answer }], page).missing;
    it('the whole name, word for word, whatever its accents; one common word of it is none', () => {
      expect(of('Kağan Türün', 'Kagan Turun scored twice')).toEqual([]);
      expect(of('Harbour Stadium', 'Orvel | Mill Stadium | 9,000')).toEqual(['Harbour Stadium (Stadium ✓)']);
      expect(of('Dave Marsh', "Marsh 83'")).toEqual(['Dave Marsh (Marsh ✓)']);
      expect(of('Ann', 'Annual report')).toEqual(['Ann']);
      expect(of('ლუკა მარშვილი', 'გოლი ლუკა მარშვილმა გაიტანა')).toEqual([]);
      expect(of('The King (El Rey)', 'They called him the king')).toEqual([]);
    });
    it('of two answers in one both have to be there, and the one that is not is named', () => {
      expect(of('Orvel, then Tarnwick', 'Tarnwick won 3-2 on penalties')).toEqual(['Orvel']);
      expect(of('Orvel and Tarnwick', 'Orvel lost to Tarnwick')).toEqual([]);
      expect(of('Orvel and Tarnwick', 'Mirek won')).toEqual(['Orvel and Tarnwick']);
    });
    it('on somebody\'s own page the surname is theirs; on another page, or without it, it is not', () => {
      expect(of('Luka Marsh', 'Marsh began at Orvel', 'Encyclopedia: Luka Marsh')).toEqual([]);
      expect(of('Luka Marsh', 'He began at Orvel', 'Encyclopedia: Luka Marsh (footballer)')).toEqual(['Luka Marsh']);
      expect(shownIn('Orvel (1998-2001), Tarnwick', [{ shown: 'Luka Marsh', en: 'Luka Marsh' }], 'Encyclopedia: Luka Marsh', true).missing).toEqual([]);
    });
    it('every name of a list, also in the other language and behind its position, and each is marked once', () => {
      const text = 'Orn; Bask, Cole. Orn again';
      const { missing, marks } = shownIn(text, [{ shown: 'GK · ორნი', en: 'GK · Orn' }, { shown: 'ბასკი', en: 'Bask' }, { shown: 'ეიკი', en: 'Eik' }], '');
      expect(missing).toEqual(['ეიკი']);
      expect(markedText(text, marks)).toEqual([{ text: 'Orn', hit: true }, { text: '; ', hit: false }, { text: 'Bask', hit: true }, { text: ', Cole. ', hit: false }, { text: 'Orn', hit: true }, { text: ' again', hit: false }]);
    });
    it('a source check that is not finished keeps the card amber, says why, and nobody says all is well', () => {
      show({ proof: { quote: 'FC Tarnwick won the Shield in 1998.', sourceTitle: 'Orvel archive', sourceUrl: 'https://orvel.example' }, checks: [{ key: 'a', state: 'open', detail: 'The page supports it, but one thing is not in the quote: that it was 1998' }] });
      expect(screen.getByTestId('expected-answer').className).toContain('amber');
      expect(screen.getByTestId('not-proven').textContent).toContain('Our source check is not finished. The page does not show this: that it was 1998 Look it up');
      expect(screen.queryByText(/automatic checks passed/)).toBeNull();
      cleanup();
      show({ proof: { quote: 'FC Tarnwick won the Shield in 1998.', sourceTitle: 'Orvel archive', sourceUrl: 'https://orvel.example' }, checks: [{ key: 'a', state: 'passed', detail: '' }] });
      expect(screen.getByTestId('expected-answer').className).toContain('emerald');
      expect(screen.queryByTestId('not-proven')).toBeNull();
      cleanup();
      // A card that says nothing of its source at all is not proven either.
      show({ proof: { quote: 'FC Tarnwick won the Shield in 1998.', sourceTitle: 'Orvel archive', sourceUrl: 'https://orvel.example' }, checks: [] });
      expect(screen.getByTestId('expected-answer').className).toContain('amber');
    });
  });

  it('says of a failed question what failed, in both languages', () => {
    const grows = [{ key: 'c' as const, state: 'failed' as const, detail: 'the list can still grow; needs "as of" a date' }];
    show({ checks: grows });
    expect(screen.getByTestId('failed-reason-banner').textContent).toContain('Failed our checks: The answer can still change');
    expect(screen.getByTestId('failed-reason-banner').textContent).not.toMatch(/country:|Wrong country/);
    fireEvent.click(pageIn('ქართული'));
    expect(screen.getByTestId('failed-reason-banner').textContent).toContain('პასუხი შეიძლება შეიცვალოს');
    expect(screen.getByTestId('failed-reason-banner').textContent).toContain('საჭიროა თარიღი');
    const ka = (detail: string) => formatCheckDetail(detail, 'failed', 'ka');
    expect([ka('3 other questions are about this footballer'), ka('91% of 40 players right, but called medium'), ka('second reader: unsure'), ka('ka: Luka Marsh')].join(' ')).not.toMatch(/other|players|reader|called/);
    expect(ka('Something only a check would say')).toBe('შენიშვნა ინგლისურად: Something only a check would say');
  });

  it('asks for the team, not for the match, and draws a formation of five lines', () => {
    expect(['FC Orvel 1-1 SC Tarnwick', 'FC Orvel v SC Tarnwick', 'Orvel 04 2-1 Mirek', 'ორველი 2-1 ტარნვიკი'].map(teamOf)).toEqual(['FC Orvel', 'FC Orvel', 'Orvel 04', 'ორველი']);
    expect(lineUpRows([...eleven, 'x'], 'Cup 1998/99 Final · 4-1-2-1-2')!.map((r) => r.length)).toEqual([2, 1, 2, 1, 4, 1]);
    const slots = ['GK', 'LB', 'CB', 'CB', 'RB', 'LM', 'CM', 'RM', 'LW', 'CF', 'RW'].map((at, i) => `${at} · ${[...eleven, 'J. Kvist'][i]}`);
    const text = { heading: 'FC Orvel 1-1 SC Tarnwick', subheading: 'Cup 1998/99 Final · 4-3-3', prompt: 'Name all 11 starting players', slots, expected: '11 starters' };
    show({ game: 'missingXi', gameName: 'Missing XI', previewEn: text, previewKa: text });
    expect(screen.getByText('Name the eleven who started for FC Orvel')).toBeTruthy();
    expect([...screen.getAllByTestId('line-up-row')[0]!.children].map((c) => c.textContent)).toEqual(['LW', 'CF', 'RW']);
    expect(screen.getByTestId('player-view').textContent).not.toContain('Kvist');
  });

  it('knows the countries that the server names by their code, in every case', () => {
    const by = (code: string) => ({ code, name: code.toUpperCase(), nameKa: code.toUpperCase(), flag: '🏳️', ownerLive: false, shortGames: 0, firstWave: false, reviewCount: 1 });
    expect(['ar', 'pt', 'nl'].map((c) => COPY.ka.forCountry(countryName(by(c), 'ka')))).toEqual(['არგენტინისთვის', 'პორტუგალიისთვის', 'ნიდერლანდებისთვის']);
    show({ country: 'nl' }, { selectedCountry: 'nl', countries: [by('nl')] });
    expect(screen.getByRole('button', { name: 'Approve for the Netherlands' })).toBeTruthy();
    expect(countryName({ ...by('zz') }, 'en')).toBe('ZZ');
  });
});

describe('no decision that nobody meant', () => {
  const [a, b] = [makeData().reviewQueue[0]!, { ...makeData().reviewQueue[0]!, id: 'b'.repeat(8) }];
  const at = (queue: ReviewItem[]) => makeData({ canOrder: false, reviewQueue: queue });
  const saved = (decisionId: string) => ({ decisionId, market: 'ge', hardStop: false });
  afterEach(() => vi.useRealTimers());

  it('a key held down decides once, and no key or button acts on a card in its first moment', () => {
    vi.useFakeTimers();
    const props = { ...noopProps(), onReview: vi.fn().mockResolvedValue(saved('d1')) };
    const { rerender } = render(<LocalDesk data={at([a, b])} {...props} />);
    fireEvent.keyDown(window, { key: 'a', repeat: true });
    expect(props.onReview).not.toHaveBeenCalled();
    rerender(<LocalDesk data={at([b])} {...props} />);
    vi.advanceTimersByTime(300);
    for (const key of ['a', 'e', 'r', 'z']) fireEvent.keyDown(window, { key });
    fireEvent.click(screen.getByRole('button', { name: /^Approve/ }));
    expect(props.onReview).not.toHaveBeenCalled();
    expect(screen.queryByText('Why reject it for Georgia?')).toBeNull();
    vi.advanceTimersByTime(150);
    fireEvent.keyDown(window, { key: 'a' });
    expect(props.onReview).toHaveBeenCalledTimes(1);
    expect(props.onReview.mock.calls[0]![0]).toBe(b.id);
  });

  it('after a save whose answer was lost there is no way back to the decision before it', async () => {
    const props = { ...noopProps(), onRefresh: vi.fn(), onReview: vi.fn().mockResolvedValueOnce(saved('d1')).mockRejectedValueOnce(new Error('no connection')) };
    render(<LocalDesk data={at([a, b])} {...props} />);
    fireEvent.keyDown(window, { key: 'a' });
    expect(await screen.findByRole('button', { name: 'Undo last decision' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'a' });
    expect((await screen.findByRole('alert')).textContent).toContain('We do not know whether this was saved');
    expect(screen.queryByRole('button', { name: 'Undo last decision' })).toBeNull();
    fireEvent.keyDown(window, { key: 'z' });
    expect(props.onUndoDecision).not.toHaveBeenCalled();
    expect(props.onRefresh).toHaveBeenCalled();
  });

  it('an undo without an answer, or from a server that is busy, can be asked for again; a refused one is over', async () => {
    const props = { ...noopProps(), onRefresh: vi.fn(), onReview: vi.fn().mockResolvedValue(saved('d1')), onUndoDecision: vi.fn().mockRejectedValueOnce(new Error('no connection')).mockRejectedValueOnce(Object.assign(new Error('busy'), { status: 503 })).mockRejectedValueOnce(Object.assign(new Error('undone already'), { status: 400 })) };
    render(<LocalDesk data={at([a])} {...props} />);
    fireEvent.keyDown(window, { key: 'a' });
    fireEvent.click(await screen.findByRole('button', { name: 'Undo last decision' }));
    await waitFor(() => expect(props.onRefresh).toHaveBeenCalledTimes(1));
    fireEvent.click(await screen.findByRole('button', { name: 'Undo last decision' }));
    await waitFor(() => expect(props.onRefresh).toHaveBeenCalledTimes(2));
    fireEvent.click(await screen.findByRole('button', { name: 'Undo last decision' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo last decision' })).toBeNull());
    expect(props.onUndoDecision.mock.calls).toEqual([['d1'], ['d1'], ['d1']]);
  });
});

describe('a country whose questions go live after our checks', () => {
  const live = (over: Partial<LocalDeskData> = {}) => {
    const base = makeData();
    return makeData({ gate: 'spot_check', openTotal: 2, live: { total: 5, seen: 3, out: 0, held: 1 }, openCountsByCountry: { ge: 0, tr: 1 }, countries: base.countries.map((c) => (c.code === 'ge' ? { ...c, gate: 'spot_check' as const, reviewCount: 0 } : { ...c, gate: 'wait_for_good' as const })), ...over });
  };
  const on = (data: LocalDeskData) => ({ ...data, countries: data.countries.map((c) => ({ ...c, ownerLive: true })) });

  it('says they are live and what an editor does there, and speaks of no approval in either language', () => {
    render(<LocalDesk data={on(live())} {...noopProps()} onSelectFilter={vi.fn()} />);
    expect(screen.getByTestId('left-today-line').textContent).toBe('5 live after our checks · you looked at 3');
    expect(screen.getByText(/take out what is wrong/i)).not.toBeNull();
    expect(screen.getByTestId('held-back').textContent).toContain('1 more is not live');
    expect(screen.getByRole('button', { name: 'Fine, next' })).not.toBeNull();
    expect(screen.getByRole('button', { name: /^take out for georgia$/i })).not.toBeNull();
    expect(document.body.textContent).not.toMatch(/approv|to check|reject/i);
    // No number on a country where nothing waits.
    expect(screen.getByRole('tab', { name: /georgia/i }).textContent).not.toMatch(/\d/);
    expect(screen.getByRole('tab', { name: /turkey/i }).textContent).toMatch(/1$/);
    fireEvent.click(pageIn('ქართული'));
    expect(screen.getByTestId('left-today-line').textContent).toBe('შემოწმებულია და ჩართულია: 5 · შენ ნახე: 3');
    expect(document.body.textContent).not.toMatch(/დამტკიც|შესამოწმებელ|დაწუნ/);
  });

  it('while the country is off it does not call them live', () => {
    render(<LocalDesk data={live()} {...noopProps()} />);
    expect(screen.getByTestId('left-today-line').textContent).toBe('5 passed our checks · you looked at 3');
    expect(screen.getByTestId('not-switched-on').textContent).toContain('Players get these questions once it is.');
  });

  it('a decision is said for what it did', async () => {
    const onReview = vi.fn().mockResolvedValue({ decisionId: 'd', market: 'ge', hardStop: false, reportedToCheckLine: false });
    render(<LocalDesk data={live()} {...noopProps()} onReview={onReview} />);
    fireEvent.click(screen.getByRole('button', { name: 'Fine, next' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/question stays in for Georgia\./));
    fireEvent.click(screen.getByRole('button', { name: /^take out for georgia$/i }));
    expect(screen.getByText('Why take it out for Georgia?')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: new RegExp(REJECTION_REASONS.find((r) => r.id === 'too_hard')!.label, 'i') }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/taken out for Georgia/));
    expect(onReview.mock.calls.map(([, b]) => b.action)).toEqual(['good', 'not_good']);
  });

  it('what was taken out says who did it and why, and the only thing to press is to bring it back', async () => {
    const onBringBack = vi.fn().mockResolvedValueOnce({ left: 1 }).mockResolvedValue({ left: 0 });
    const item = { ...makeData().reviewQueue[0]!, against: [{ id: 'm2', by: 'Tarn Editor', at: '2026-12-31 10:00:00.123456+00', note: 'change: shorter, please', change: true, since: true }, { id: 'm1', by: 'Orvel Editor', at: '2026-12-31 09:00:00+00', note: 'Too hard', change: false, since: true }] };
    const data = live({ live: { total: 5, seen: 3, out: 2, held: 0 }, reviewQueue: [item], reviewTotal: 1 });
    render(<LocalDesk data={data} filter="out" {...noopProps()} onBringBack={onBringBack} onSelectFilter={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Taken out (2)' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('taken-out').textContent).toMatch(/Tarn Editor asked for a change.*shorter, please.*changed after that.*Taken out by Orvel Editor\..*Too hard/);
    for (const name of [/fine, next/i, /^take out for/i, /ask for an edit/i, /wrong fact/i]) expect(screen.queryByRole('button', { name })).toBeNull();
    fireEvent.keyDown(window, { key: 'a' });
    fireEvent.click(screen.getByRole('button', { name: 'Bring it back' }));
    // Somebody else said no since: it is out still, and the page says so.
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/said no to the Money Drop question while you were looking/));
    fireEvent.click(screen.getByRole('button', { name: 'Bring it back' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/is back\. Players may get it once it has passed our checks/));
    expect(onBringBack.mock.calls[0]).toEqual([item.id, { game: 'moneyDrop', market: 'ge', seen: [{ id: 'm2', at: '2026-12-31 10:00:00.123456+00' }, { id: 'm1', at: '2026-12-31 09:00:00+00' }] }]);
    // There is no decision to undo.
    expect(screen.queryByRole('button', { name: /undo/i })).toBeNull();
  });

  it('what is held back says why, with what a check found, and can be taken out but not called fine', () => {
    const onSelectFilter = vi.fn();
    const { rerender } = render(<LocalDesk data={live()} {...noopProps()} onSelectFilter={onSelectFilter} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show why' }));
    expect(onSelectFilter).toHaveBeenCalledWith('held');
    const item = { ...makeData().reviewQueue[0]!, held: { why: 'said' as const, said: ['It says 3-1, our football database has 2-1.'] } };
    rerender(<LocalDesk data={live({ reviewQueue: [item] })} filter="held" {...noopProps()} onSelectFilter={onSelectFilter} />);
    expect(screen.getByTestId('held-why').textContent).toMatch(/a check did not confirm it.*our football database has 2-1/);
    expect(screen.queryByRole('button', { name: 'Fine, next' })).toBeNull();
    expect(screen.getByRole('button', { name: /^take out for georgia$/i })).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back to the live ones' }));
    expect(onSelectFilter).toHaveBeenLastCalledWith('open');
    fireEvent.click(pageIn('ქართული'));
    expect(screen.getByTestId('held-why').textContent).toMatch(/შემოწმებამ ვერ დაადასტურა/);
  });

  it('a changed question shows all that nobody has checked, and opens by "I read it, it is right" for just that, with an undo', async () => {
    const read = { whole: 'b'.repeat(32), parts: [{ part: 'clue' as const, lines: [{ label: 'en', text: 'He was born in Orvel.' }, { label: 'tr', text: 'Orvel doğumlu.' }] }, { part: 'facts' as const, lines: [{ label: 'score', text: '3-1' }] }] };
    const item = { ...makeData().reviewQueue[0]!, textHash: 'a'.repeat(32), held: { why: 'changed' as const, said: [], read } };
    const onReadIt = vi.fn().mockRejectedValueOnce(Object.assign(new Error('Conflict'), { status: 409 })).mockResolvedValue({ itemId: item.id, market: 'ge', decisionId: 'd9', live: true, desk: null, refreshFailed: false });
    const onUndoDecision = vi.fn().mockResolvedValue({});
    const props = { ...noopProps(), onSelectFilter: vi.fn(), onUndoDecision };
    const { rerender } = render(<LocalDesk data={live({ reviewQueue: [item] })} filter="held" {...props} onReadIt={onReadIt} />);
    expect(screen.getByTestId('to-read').textContent).toMatch(/The clue.*English.*He was born in Orvel\..*Turkish.*Orvel doğumlu\..*The facts.*score.*3-1/);
    fireEvent.click(screen.getByRole('button', { name: 'I read it, it is right' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/changed meanwhile/));
    expect(screen.queryByRole('button', { name: /undo/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'I read it, it is right' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/is live again\. You read it/));
    expect(onReadIt).toHaveBeenLastCalledWith(item.id, { game: item.game, market: 'ge', text: 'a'.repeat(32), whole: 'b'.repeat(32), parts: ['clue', 'facts'] });
    fireEvent.click(screen.getByRole('button', { name: /undo/i }));
    await waitFor(() => expect(onUndoDecision).toHaveBeenCalledWith('d9'));
    // Where one person's word is not enough there is nothing to press.
    rerender(<LocalDesk data={live({ reviewQueue: [{ ...item, held: { why: 'changed', said: [] } }] })} filter="held" {...props} onReadIt={onReadIt} />);
    expect(screen.queryByRole('button', { name: 'I read it, it is right' })).toBeNull();
    expect(screen.getByTestId('held-why').textContent).toMatch(/it was changed/);
    rerender(<LocalDesk data={live({ reviewQueue: [{ ...item, held: { why: 'checkers', said: [] } }] })} filter="held" {...props} onReadIt={onReadIt} />);
    expect(screen.queryByRole('button', { name: 'I read it, it is right' })).toBeNull();
    expect(screen.getByTestId('held-why').textContent).toMatch(/waits for our two checkers/);
  });

  it('where a person says yes first, what is live has a list too, and can be taken out there', async () => {
    const onReview = vi.fn().mockResolvedValue({ decisionId: 'd', market: 'ge', hardStop: false, reportedToCheckLine: false });
    render(<LocalDesk data={makeData({ gate: 'wait_for_good', live: { total: 7, seen: 7, out: 0, held: 0 } })} filter="seen" {...noopProps()} onReview={onReview} onSelectFilter={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Live (7)' })).not.toBeNull();
    expect(screen.queryByRole('button', { name: /^approve/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^reject for georgia$/i }));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(REJECTION_REASONS.find((r) => r.id === 'too_hard')!.label, 'i') }));
    await waitFor(() => expect(onReview).toHaveBeenCalledTimes(1));
  });

  it('those looked at are a list of their own, and an empty one says why', () => {
    const onSelectFilter = vi.fn();
    const { rerender } = render(<LocalDesk data={live()} {...noopProps()} onSelectFilter={onSelectFilter} />);
    fireEvent.click(screen.getByRole('button', { name: 'Looked at (3)' }));
    expect(onSelectFilter).toHaveBeenCalledWith('seen');
    const empty = (over: Partial<LocalDeskData>, filter: 'open' | 'seen' = 'open') => rerender(<LocalDesk data={live({ reviewQueue: [], reviewTotal: 0, openTotal: 0, ...over })} filter={filter} {...noopProps()} onSelectFilter={onSelectFilter} />);
    empty({ live: { total: 3, seen: 3, out: 0, held: 0 } });
    expect(screen.getByText('You have looked at every question for Georgia.')).not.toBeNull();
    expect(screen.queryByTestId('held-back')).toBeNull();
    empty({ live: { total: 0, seen: 0, out: 0, held: 0 } });
    expect(screen.getByText('No question for Georgia has passed our checks yet.')).not.toBeNull();
    empty({ live: { total: 0, seen: 0, out: 0, held: 0 } }, 'seen');
    expect(screen.getByText('You have not looked at a question here yet.')).not.toBeNull();
    // Where a person says yes first there is no such list.
    rerender(<LocalDesk data={makeData()} {...noopProps()} onSelectFilter={onSelectFilter} />);
    expect(screen.queryByRole('button', { name: /looked at/i })).toBeNull();
    expect(screen.getByRole('button', { name: /^approve for georgia$/i })).not.toBeNull();
  });
});

describe('looking through a list without deciding anything', () => {
  const cards = (n: number, over: Partial<ReviewItem> = {}) => Array.from({ length: n }, (_, i) => ({ ...makeData().reviewQueue[0]!, id: `card-${i + 1}`, previewEn: { ...makeData().reviewQueue[0]!.previewEn, prompt: `Question ${i + 1}?` }, ...over }));
  const list = (queue: ReviewItem[], over: Partial<LocalDeskData> = {}) => makeData({ gate: 'spot_check', live: { total: 3, seen: 3, out: 3, held: 0 }, reviewQueue: queue, reviewTotal: queue.length, from: 0, ...over });
  const isOff = (name: string) => (screen.getByRole('button', { name }) as HTMLButtonElement).disabled;

  it('what is live has a next and a previous, says where it stands, and asks for no word on it', () => {
    const props = { ...noopProps(), onLook: vi.fn() };
    const { rerender } = render(<LocalDesk data={list(cards(3))} filter="seen" index={0} {...props} />);
    expect([screen.getByTestId('place').textContent, isOff('Previous'), isOff('Next')]).toEqual(['1 of 3', true, false]);
    expect(screen.queryByRole('button', { name: /fine, next|^approve/i })).toBeNull();
    fireEvent.keyDown(window, { key: 'a' }); fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(props.onLook).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    // No waiting between two of them: nothing is decided here.
    rerender(<LocalDesk data={list(cards(3))} filter="seen" index={1} {...props} />);
    expect(screen.getByText('Question 2?')).not.toBeNull();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(props.onLook.mock.calls).toEqual([['next'], ['next']]);
    rerender(<LocalDesk data={list(cards(3))} filter="seen" index={2} {...props} />);
    expect([screen.getByTestId('place').textContent, isOff('Next')]).toEqual(['3 of 3', true]);
    // In the middle of a reason or a note nothing moves away.
    fireEvent.click(screen.getByRole('button', { name: /ask for an edit/i }));
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(props.onLook).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('navigation', { name: 'Look through this list' })).toBeNull();
    expect(props.onReview).not.toHaveBeenCalled();
  });

  it('so has what was taken out; one alone in its list has none', () => {
    const props = { ...noopProps(), onLook: vi.fn(), onBringBack: vi.fn() };
    const out = cards(2, { against: [{ id: 'm', at: 'then', by: 'Tarn Editor', note: '', change: false, since: false }] });
    const { rerender } = render(<LocalDesk data={list(out)} filter="out" {...props} />);
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(props.onLook).toHaveBeenCalledWith('next');
    fireEvent.click(pageIn('ქართული'));
    expect([screen.getByTestId('place').textContent, isOff('წინა'), isOff('შემდეგი')]).toEqual(['1 / 2', true, false]);
    rerender(<LocalDesk data={list(out.slice(0, 1))} filter="out" {...props} />);
    expect(screen.queryByTestId('place')).toBeNull();
  });

  it('nothing moves while something is being saved or loaded', () => {
    const props = { ...noopProps(), onLook: vi.fn() };
    const { rerender } = render(<LocalDesk data={list(cards(3))} filter="seen" refreshing {...props} />);
    fireEvent.keyDown(window, { key: 'ArrowRight' }); fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    rerender(<LocalDesk data={list(cards(3))} filter="seen" refreshFailed {...props} />);
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(props.onLook).not.toHaveBeenCalled();
  });

  it('an older server sends one page and no place: no more than that page is counted', () => {
    render(<LocalDesk data={{ ...list(cards(20)), from: undefined, reviewTotal: 41 }} filter="out" index={0} {...noopProps()} onLook={vi.fn()} />);
    expect(screen.getByTestId('place').textContent).toBe('1 of 20');
  });

  it('an empty list of objections is none: it is decided on like any other', () => {
    const props = { ...noopProps(), onLook: vi.fn(), onBringBack: vi.fn() };
    render(<LocalDesk data={list(cards(1, { against: [] }))} {...props} />);
    expect(screen.queryByRole('button', { name: 'Bring it back' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Fine, next' })).not.toBeNull();
    fireEvent.keyDown(window, { key: 'a' });
    expect(props.onReview).toHaveBeenCalledTimes(1);
  });

  it('opens on the ideas when no question waits for a yes, though the country on screen says how many are live', () => {
    const both = (en: string) => ({ en, ka: en });
    const idea = { id: 'i1', day: '2026-12-31', country: 'ge', game: 'moneyDrop' as const, count: 3, difficulty: 'easy' as const, topic: 'Tarn Cup', title: both('Tarn Cup'), why: both('It starts on Friday.'), examples: [] };
    const data = list(cards(2), { canOrder: true, openCountsByCountry: { ge: 2, tr: 0 }, ideas: [idea], countries: makeData().countries.map((c) => ({ ...c, gate: c.code === 'ge' ? 'spot_check' as const : 'wait_for_good' as const })) });
    const { unmount } = render(<LocalDesk data={data} {...noopProps()} />);
    expect(screen.getByRole('tab', { name: 'Questions' }).getAttribute('aria-selected')).toBe('false');
    unmount();
    // One of Turkey waits for a yes.
    render(<LocalDesk data={{ ...data, openCountsByCountry: { ge: 2, tr: 1 } }} {...noopProps()} />);
    expect(screen.getByRole('tab', { name: 'Questions' }).getAttribute('aria-selected')).toBe('true');
  });

  it('another text of the same question: the note goes, a hand is held back for a moment, and the page says so', async () => {
    vi.useFakeTimers();
    try {
      const props = { ...noopProps(), onLook: vi.fn() };
      const at = (textHash: string, prompt: string) => list(cards(1).map((c) => ({ ...c, textHash, previewEn: { ...c.previewEn, prompt } })));
      const { rerender } = render(<LocalDesk data={at('a'.repeat(32), 'The old text?')} {...props} />);
      expect(screen.queryByTestId('text-is-new')).toBeNull();
      fireEvent.keyDown(window, { key: 'e' });
      fireEvent.change(screen.getByLabelText('What should the team change?'), { target: { value: 'shorter, please' } });
      rerender(<LocalDesk data={at('b'.repeat(32), 'The new text?')} {...props} />);
      expect(screen.getByTestId('text-is-new').textContent).toMatch(/changed just now.*read it again/);
      expect(screen.queryByDisplayValue('shorter, please')).toBeNull();
      expect(screen.queryByLabelText('What should the team change?')).toBeNull();
      vi.advanceTimersByTime(300);
      fireEvent.keyDown(window, { key: 'a' }); fireEvent.click(screen.getByRole('button', { name: 'Fine, next' }));
      expect(props.onReview).not.toHaveBeenCalled();
      vi.advanceTimersByTime(150);
      fireEvent.keyDown(window, { key: 'a' });
      expect(props.onReview.mock.calls[0]![1]).toMatchObject({ action: 'good', seen: 'b'.repeat(32) });
      // Another question is another card, not a new text.
      rerender(<LocalDesk data={list(cards(2).slice(1))} {...props} />);
      expect(screen.queryByTestId('text-is-new')).toBeNull();
    } finally { vi.useRealTimers(); }
  });

  it('every decision and every bringing back says which text it is for', async () => {
    const [seen, saved] = ['c'.repeat(32), { decisionId: 'd', market: 'ge', hardStop: false, reportedToCheckLine: false }];
    const props = { ...noopProps(), onLook: vi.fn(), onReview: vi.fn().mockResolvedValue(saved), onBringBack: vi.fn().mockRejectedValue(Object.assign(new Error('changed'), { status: 409 })), onRefresh: vi.fn() };
    const { unmount } = render(<LocalDesk data={list(cards(1, { textHash: seen }))} {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /^take out for/i }));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(REJECTION_REASONS.find((r) => r.id === 'too_hard')!.label, 'i') }));
    await screen.findByRole('status');
    expect(props.onReview.mock.calls[0]![1]).toMatchObject({ action: 'not_good', seen });
    unmount();
    render(<LocalDesk data={list(cards(1, { textHash: seen, against: [{ id: 'm', at: 'then', by: 'Tarn Editor', note: '', change: false, since: false }] }))} filter="out" {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Bring it back' }));
    // Refused, because it is another text by now: that is said, and the list comes again with it.
    expect((await screen.findByRole('alert')).textContent).toMatch(/changed meanwhile/);
    expect(props.onBringBack.mock.calls[0]![1]).toEqual({ game: 'moneyDrop', market: 'ge', text: seen, seen: [{ id: 'm', at: 'then' }] });
    expect(props.onRefresh).toHaveBeenCalledTimes(1);
  });

  it('an undone question that is not in the list on screen is said to be elsewhere', async () => {
    const props = { ...noopProps(), onLook: vi.fn(), onReview: vi.fn().mockResolvedValue({ decisionId: 'd', market: 'ge', hardStop: false }), onUndoDecision: vi.fn().mockResolvedValue({ missing: true }) };
    render(<LocalDesk data={list(cards(1))} {...props} />);
    fireEvent.keyDown(window, { key: 'a' });
    fireEvent.click(await screen.findByRole('button', { name: 'Undo last decision' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Undone. The question is not in this list now.'));
    expect(screen.queryByRole('button', { name: 'Undo last decision' })).toBeNull();
  });
});
