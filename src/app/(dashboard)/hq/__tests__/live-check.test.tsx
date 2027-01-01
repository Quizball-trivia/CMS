import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HarnessOverview, LiveChecks } from '@/types';
import { LiveCheck, weekEndsAt } from '../content/live-check';

const NOW = Date.parse('2026-12-28T08:00:00Z');
const checks = (over: Partial<LiveChecks> = {}): LiveChecks => ({
  memory: 1200, searches: 40, open: true, why: null, until: null, running: 0,
  games: [{ game: 'Game A', memory: 1000, searches: 30 }, { game: 'Game B', memory: 200, searches: 10 }],
  days: [{ day: '2026-12-28', memory: 1200, searches: 40 }, { day: '2026-12-27', memory: 3000, searches: 100 }], ...over,
});
const seat = (liveChecks: LiveChecks | null, used = 0.3) => ({
  id: 'claude-1', provider: 'claude', label: 'Claude One', status: 'active', reservedForPeople: false, softPct: 90, state: 'ok', blockedUntil: null, lastError: null,
  windows: { seven_day: { status: 'allowed', utilization: used, resets_at: '2026-12-31T20:00:00Z', seen_at: '2026-12-28T07:59:00Z' } }, liveChecks,
}) as unknown as HarnessOverview['accounts'][number];
const show = (...accounts: HarnessOverview['accounts']) => render(<LiveCheck data={{ accounts }} />);

describe('the live answer check in HQ', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(NOW); });
  afterEach(() => { vi.useRealTimers(); });

  it('shows nothing where no subscription checks answers', () => {
    expect(show(seat(null)).container.textContent).toBe('');
  });
  it('shows the allowance, the speed, today per game and the days', () => {
    show(seat(checks()));
    expect(screen.getByText('Working')).toBeTruthy();
    expect(screen.getByText(/30% used/)).toBeTruthy();
    expect(screen.getByText(/the week ends at about 60%/)).toBeTruthy();
    expect(within(screen.getByRole('row', { name: /Game A/ })).getByText('1,000')).toBeTruthy();
    expect(within(screen.getByRole('list', { name: 'Checks per day' })).getByText('3,100')).toBeTruthy();
  });
  it('warns when the week will not last, and says why it stopped', () => {
    show(seat(checks({ open: false, why: 'limit', until: '2026-12-31T20:00:00Z' }), 0.6));
    expect(screen.getByText(/the week will not last/)).toBeTruthy();
    expect(screen.getByText(/Stopped at its limit until/)).toBeTruthy();
  });
  it('says nothing about the week in its first day', () => {
    expect(weekEndsAt({ used: 5, resets: '2027-01-04T02:00:00Z' }, NOW)).toBeNull();
    expect(weekEndsAt({ used: 30, resets: '2026-12-31T20:00:00Z' }, NOW)).toBe(60);
  });
  it('does not take a guessed time to look again for the start of a new week', () => {
    expect(weekEndsAt({ used: 30, resets: '2026-12-28T08:15:00Z', resetGuessed: true }, NOW)).toBeNull();
  });
});
