import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocalDesk } from '../local/local-desk';
import { parseIdeaPrompt } from '../local/local-desk.copy';
import type { LocalDeskData } from '../local/local-desk.types';

// Invented-universe fixture only: no real questions or answers in public repo tests.
const FIXTURE: LocalDeskData = {
  takenAt: '2026-12-29T18:30:00+04:00',
  targetDays: 30,
  alarmDays: 10,
  agent: {
    name: "Tato's Scout",
    provider: "Tato's Claude account",
    secondReader: 'GPT-5 (blind check)',
    isOn: true,
    status: 'idle',
    currentTask: null,
    weeklyUsed: 30,
    weeklyCapacity: 100,
    weeklyLimit: 60,
    resetsAt: 'Mon 04:00',
    scope: "Only Tato's lines and orders",
  },
  countries: [
    { code: 'ge', name: 'Georgia', nameKa: 'საქართველო', flag: '🇬🇪', ownerLive: false, shortGames: 2 },
    { code: 'tr', name: 'Turkey', nameKa: 'თურქეთი', flag: '🇹🇷', ownerLive: true, shortGames: 1 },
  ],
  needs: [
    {
      id: 'n-ge-xi',
      country: 'ge',
      game: 'missingXi',
      gameName: 'Missing XI',
      gameNameKa: 'გამოტოვებული XI',
      count: 16,
      unit: 'line-ups',
      unitKa: 'შემადგენლობა',
      have: 14,
      target: 30,
      level: 'Easy & medium',
      levelKa: 'მარტივი და საშუალო',
      why: 'Georgia has 14 line-ups, 30 are needed.',
      whyKa: 'საქართველოს 14 შემადგენლობა აქვს, საჭიროა 30.',
      where: '1 of 3 matches in daily Missing XI.',
      whereKa: '3 მატჩიდან 1 ყოველდღიურ Missing XI-ში.',
      ownerLive: false,
      priority: 1,
      estUnits: 4,
    },
  ],
  reviewQueue: [
    {
      id: 'rev-1',
      country: 'ge',
      game: 'moneyDrop',
      gameName: 'Money Drop',
      gameNameKa: 'ფულის წვეთი',
      level: 'easy',
      where: 'Daily Money Drop · 1 of 5 · Georgia',
      whereKa: 'ყოველდღიური Money Drop · 1/5 · საქართველო',
      madeBy: "Tato's Scout",
      madeAt: '5 min ago',
      madeAtKa: '5 წთ წინ',
      previewEn: {
        heading: 'Sample cup',
        prompt: 'Which fictional club won the 2020 Lune Cup?',
        options: ['FC Tarnwick', 'Ostra Vale', 'Quib United', 'Mossford Town'],
        expected: 'FC Tarnwick',
      },
      previewKa: {
        heading: 'სატესტო თასი',
        prompt: 'რომელმა კლუბმა მოიგო 2020 წლის Lune Cup?',
        options: ['FC Tarnwick', 'Ostra Vale', 'Quib United', 'Mossford Town'],
        expected: 'FC Tarnwick',
      },
      proof: {
        quote: 'FC Tarnwick lifted the 2020 Lune Cup in May.',
        sourceTitle: 'Sample Archive',
        sourceUrl: 'https://example.invalid/lune-cup',
      },
      checks: [
        { key: 'a', state: 'passed', detail: 'Matched on page' },
        { key: 'b', state: 'passed', detail: 'GPT-5 agreed' },
        { key: 'c', state: 'passed', detail: 'Local fact' },
        { key: 'd', state: 'passed', detail: 'No repeat' },
        { key: 'e', state: 'open', detail: 'Easy (guess)' },
        { key: 'f', state: 'passed', detail: '12 languages' },
        { key: 'g', state: 'passed', detail: '4-option tap' },
      ],
    },
  ],
  failedCheckItem: {
    id: 'rev-fail',
    country: 'ge',
    game: 'moneyDrop',
    gameName: 'Money Drop',
    gameNameKa: 'ფულის წვეთი',
    level: 'hard',
    where: 'Blocked · Georgia',
    whereKa: 'დაბლოკილია · საქართველო',
    madeBy: "Tato's Scout",
    madeAt: '10 min ago',
    madeAtKa: '10 წთ წინ',
    blockedReason: 'Blocked by second reader.',
    blockedReasonKa: 'დაბლოკილია მეორე წამკითხველის მიერ.',
    previewEn: {
      heading: 'Blocked draft',
      prompt: 'Which fictional side won the 1990 Pine Shield?',
      options: ['Vlemsia', 'Tarnwick', 'Ostra', 'Quib'],
      expected: 'Vlemsia',
    },
    previewKa: {
      heading: 'დაბლოკილი ვერსია',
      prompt: 'რომელმა გუნდმა მოიგო 1990 წლის Pine Shield?',
      options: ['Vlemsia', 'Tarnwick', 'Ostra', 'Quib'],
      expected: 'Vlemsia',
    },
    proof: {
      quote: 'Second reader disagreed.',
      sourceTitle: 'Sample Archive',
      sourceUrl: 'https://example.invalid/pine',
    },
    checks: [
      { key: 'a', state: 'failed', detail: 'Source mismatch' },
      { key: 'b', state: 'failed', detail: 'Disagreed' },
      { key: 'c', state: 'passed', detail: 'Local' },
      { key: 'd', state: 'passed', detail: 'No repeat' },
      { key: 'e', state: 'open', detail: 'Hard' },
      { key: 'f', state: 'passed', detail: '12 languages' },
      { key: 'g', state: 'passed', detail: '4-option' },
    ],
  },
  madeSummary: {
    waitingChecks: 50,
    readySwitchOff: 6,
    liveDaysTotal: 13,
    liveCountries: ['tr'],
    blockedChecks: 4,
  },
  madeBatches: [
    {
      id: 'b-tr-live',
      country: 'tr',
      game: 'ticTacToe',
      gameName: 'Tic Tac Toe',
      gameNameKa: 'ჯვარედინი',
      title: 'Turkey local boards',
      titleKa: 'თურქეთის დაფები',
      status: 'live',
      ownerLive: true,
      waitingChecks: 0,
      ready: 20,
      live: 13,
      daysLabel: '29 Dec – 10 Jan (13 days)',
      daysLabelKa: '29 დეკ – 10 იან (13 დღე)',
      plays: 120,
      solveRate: 62,
      refusedNote: '0 reports',
      refusedNoteKa: '0 საჩივარი',
    },
  ],
  stuckOrder: {
    id: 'b-stuck',
    country: 'tr',
    game: 'countdown',
    gameName: 'Countdown',
    gameNameKa: 'ათვლა',
    title: 'Turkey stuck batch',
    titleKa: 'გაჭედილი შეკვეთა',
    status: 'stuck',
    ownerLive: true,
    waitingChecks: 4,
    ready: 0,
    live: 0,
    daysLabel: 'No progress for 52 min',
    daysLabelKa: '52 წუთია გაჭედილია',
    plays: 0,
    solveRate: null,
    refusedNote: 'Waiting on second reader',
    refusedNoteKa: 'ელოდება მეორე წამკითხველს',
  },
  planExamples: {
    tr: {
      moneyDrop: [
        { en: 'Sample Turkish league question 1', ka: 'თურქეთის ლიგის ნიმუში 1' },
        { en: 'Sample Turkish league question 2', ka: 'თურქეთის ლიგის ნიმუში 2' },
      ],
    },
    default: {
      moneyDrop: [
        { en: 'Sample default question 1', ka: 'სატესტო კითხვა 1' },
        { en: 'Sample default question 2', ka: 'სატესტო კითხვა 2' },
      ],
    },
  },
};

afterEach(() => {
  cleanup();
});

describe('LocalDesk', () => {
  it('parses English and Georgian custom prompts into structured plans', () => {
    const en = parseIdeaPrompt('10 easy questions about the Turkish league', FIXTURE, 'all');
    expect(en.countryCode).toBe('tr');
    expect(en.game).toBe('moneyDrop');
    expect(en.count).toBe(10);
    expect(en.level).toBe('easy');
    expect(en.examples).toHaveLength(2);

    const ka = parseIdeaPrompt('12 მარტივი შემადგენლობა საქართველოს ლიგაზე', FIXTURE, 'all');
    expect(ka.countryCode).toBe('ge');
    expect(ka.game).toBe('missingXi');
    expect(ka.count).toBe(12);
    expect(ka.level).toBe('easy');
  });

  it('orders Georgia top need, plans a Turkish league order, refuses an item, and switches to Georgian', () => {
    render(<LocalDesk initial={FIXTURE} isPreview />);

    // Task 1 & 2: Georgia need visible immediately and ordered in 1 click
    expect(screen.getByText('Georgia has 14 line-ups, 30 are needed.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Make these: Georgia Missing XI/i }));
    expect(screen.getAllByText('Making now').length).toBeGreaterThan(0);

    // Task 3: Order 10 easy questions about the Turkish league
    const input = screen.getByLabelText('Your own idea');
    fireEvent.change(input, { target: { value: '10 easy questions about the Turkish league' } });
    fireEvent.click(screen.getByRole('button', { name: /Make plan/i }));
    expect(screen.getByText('Sample Turkish league question 1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Yes, make them/i }));
    expect(screen.getAllByText(/Turkey · 10 questions \(Easy\)/i).length).toBeGreaterThan(0);

    // Task 4: Refuse an item with a 1-tap reason
    fireEvent.click(screen.getByRole('button', { name: /Not good/i }));
    fireEvent.click(screen.getByRole('button', { name: /Fact is wrong/i }));
    expect(screen.getByText('You looked at everything waiting.')).toBeTruthy();

    // Georgian language switch
    fireEvent.click(screen.getByRole('button', { name: 'ქარ' }));
    expect(screen.getByText('ადგილობრივი კონტენტი')).toBeTruthy();
  });

  it('enforces hard guardrails in Check failed and Account empty states', () => {
    render(<LocalDesk initial={FIXTURE} isPreview />);

    // Check failed: cannot approve blocked item
    fireEvent.click(screen.getByRole('button', { name: 'Check failed' }));
    expect(screen.getByText('Blocked by automatic checks')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Good/i })).toBeNull();
    expect(screen.getByRole('button', { name: /Ask agent to rewrite/i })).toBeTruthy();

    // Account empty: Make these disabled
    fireEvent.click(screen.getByRole('button', { name: 'Account empty' }));
    expect(screen.getByText('Your weekly AI account limit is full.')).toBeTruthy();
    const makeBtn = screen.getByRole('button', { name: /Make these: Georgia Missing XI/i }) as HTMLButtonElement;
    expect(makeBtn.disabled).toBe(true);
  });
});
