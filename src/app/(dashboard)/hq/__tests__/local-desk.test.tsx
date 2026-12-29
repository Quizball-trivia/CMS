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
    seatLabel: "Tato's Claude seat",
    seatLabelKa: 'ტატოს Claude ანგარიში',
    secondReader: 'GPT (blind check)',
    isOn: true,
    status: 'idle',
    currentTask: null,
    weeklyUsed: 34,
    weeklyLimit: 60,
    resetsAt: 'Mon 04:00 (Georgia time)',
    resetsAtKa: 'ორშ 04:00 (თბილისის დროით)',
    scope: "Only Tato's lines and orders",
  },
  countries: [
    { code: 'ge', name: 'Georgia', nameKa: 'საქართველო', flag: '🇬🇪', ownerLive: false, shortGames: 4, firstWave: true, gate: 'wait_for_good' },
    { code: 'tr', name: 'Turkey', nameKa: 'თურქეთი', flag: '🇹🇷', ownerLive: false, shortGames: 2, firstWave: true, gate: 'wait_for_good' },
  ],
  needs: [
    {
      id: 'n-ge-cd',
      country: 'ge',
      game: 'countdown',
      gameName: 'Countdown',
      gameNameKa: 'ათვლა',
      count: 30,
      unit: 'lists',
      unitKa: 'სია',
      have: 0,
      target: 30,
      level: 'Easy & medium',
      levelKa: 'მარტივი და საშუალო',
      why: 'Georgia has 0 Countdown lists, 30 are needed.',
      whyKa: 'საქართველოს 0 ათვლის სია აქვს, საჭიროა 30.',
      where: "1 of 2 rounds in Georgia's daily Countdown.",
      whereKa: '2 რაუნდიდან 1 საქართველოს ყოველდღიურ ათვლაში.',
      readyTime: 'Ready tomorrow morning',
      readyTimeKa: 'მზად იქნება ხვალ დილით',
      afterNext: 'Ordered · written tonight, checks a–g run, then ready tomorrow morning.',
      afterNextKa: 'შეკვეთილია · ხვალ დილით გამოჩნდება.',
      ownerLive: false,
      priority: 1,
      estPct: 12,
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
        { key: 'b', state: 'passed', detail: 'GPT agreed' },
        { key: 'c', state: 'passed', detail: 'Local fact' },
        { key: 'd', state: 'passed', detail: 'No repeat' },
        { key: 'e', state: 'passed', detail: 'Easy confirmed' },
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
    liveDays: 0,
    builtSwitchedOffDays: 78,
    waitingChecks: 1173,
    failedChecks: 455,
  },
  madeBatches: [
    {
      id: 'b-tr-ttt',
      country: 'tr',
      game: 'ticTacToe',
      gameName: 'Tic Tac Toe',
      gameNameKa: 'ჯვარედინი',
      title: 'Turkey · Tic Tac Toe',
      titleKa: 'თურქეთი · ჯვარედინი',
      status: 'ready_off',
      ownerLive: false,
      waitingChecks: 0,
      builtOff: 13,
      live: 0,
      daysLabel: '13 days built in local copy · switched off (0 live)',
      daysLabelKa: '13 დღე აწყობილია · გამორთულია (0 ლაივში)',
      plays: 0,
      solveRate: null,
    },
  ],
  stuckOrder: {
    id: 'b-stuck',
    country: 'tr',
    game: 'countdown',
    gameName: 'Countdown',
    gameNameKa: 'ათვლა',
    title: 'Turkey · 10 Countdown lists',
    titleKa: 'თურქეთი · 10 ათვლის სია',
    status: 'stuck',
    ownerLive: false,
    waitingChecks: 4,
    builtOff: 0,
    live: 0,
    daysLabel: 'No progress for 52 min',
    daysLabelKa: '52 წუთია გაჭედილია',
    plays: 0,
    solveRate: null,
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

  it('completes all seven Tato tasks cleanly and shows truthful 0 live status', () => {
    render(<LocalDesk initial={FIXTURE} isPreview />);

    // Task 1: Find what Georgia needs most (0 clicks, headline)
    expect(screen.getByRole('heading', { name: /Georgia needs you most: 30 Countdown lists\./i })).toBeTruthy();
    expect(screen.getByText(/Ready tomorrow morning/i)).toBeTruthy();

    // Task 6: Is anything of mine live? (0 clicks on closed line)
    expect(screen.getByText(/0 live \(waits for the owner\)/i)).toBeTruthy();

    // Task 2: Get it made (1 click)
    fireEvent.click(screen.getByRole('button', { name: /Make these: Georgia Countdown/i }));
    expect(screen.getByText(/Ordered · written tonight/i)).toBeTruthy();

    // Task 3: Order 10 easy questions about the Turkish league
    const input = screen.getByRole('textbox', { name: 'Your own idea' });
    fireEvent.change(input, { target: { value: '10 easy questions about the Turkish league' } });
    fireEvent.click(screen.getByRole('button', { name: /Make plan/i }));
    expect(screen.getByText('Sample Turkish league question 1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Yes, make them/i }));

    // Task 7: Stop the agent (1 click in top strip)
    fireEvent.click(screen.getByRole('switch', { name: /Stop Tato's Scout/i }));
    expect(screen.getByText(/Stopped by Tato/i)).toBeTruthy();

    // Task 4: Open full Look at these view, verify green checks stay hidden, refuse with reason
    fireEvent.click(screen.getByRole('button', { name: /1 to look at/i }));
    expect(screen.getByText('All checks a–g passed.')).toBeTruthy();
    expect(screen.queryByText('Checks not green yet')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Not good/i }));
    fireEvent.click(screen.getByRole('button', { name: /Fact is wrong/i }));
    expect(screen.getByText('You looked at everything waiting.')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: /Back/i })[0]!);

    // Georgian switch
    fireEvent.click(screen.getByRole('button', { name: 'ქარ' }));
    expect(screen.getByText('ადგილობრივი კონტენტი')).toBeTruthy();
  });

  it('shows non-green checks and blocks approval when a check failed', () => {
    render(<LocalDesk initial={FIXTURE} isPreview />);

    fireEvent.click(screen.getByRole('button', { name: 'Check failed' }));
    fireEvent.click(screen.getAllByRole('button', { name: /Look at these/i })[0]!);
    expect(screen.getByText('Blocked by automatic checks')).toBeTruthy();
    expect(screen.getByText(/Checks not green yet/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Good/i })).toBeNull();
    expect(screen.getByRole('button', { name: /Ask agent to rewrite/i })).toBeTruthy();
  });
});
