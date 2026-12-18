import { cleanup, render, screen, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import type { HqTableDerby, TableDerbyDailies, TableDerbyPeriod } from '@/types';

const h = vi.hoisted(() => ({ data: undefined as unknown, error: null as unknown, today: '2026-12-17' as string | null }));
vi.mock('@/hooks/use-georgia-today', () => ({ useGeorgiaToday: () => h.today }));
vi.mock('@/hooks', () => ({
  useHqTableDerby: () => ({ data: h.data, error: h.error, refetch: vi.fn() }),
}));
// Recharts needs a measured box; the charts are not what this test is about.
vi.mock('recharts', async (original) => ({
  ...(await original<typeof import('recharts')>()),
  ResponsiveContainer: () => <div data-testid="chart" />,
}));

let TableDerbyPage: typeof import('../partners/table-derby/page').default;
beforeAll(async () => {
  vi.stubEnv('NEXT_PUBLIC_CMS_ENV', 'PROD');
  ({ default: TableDerbyPage } = await import('../partners/table-derby/page'));
});
afterEach(() => {
  cleanup();
  h.data = undefined;
  h.error = null;
  h.today = '2026-12-17';
});
afterAll(() => vi.unstubAllEnvs());

const dailies = (n: number, footballLogic = 0): TableDerbyDailies => ({
  attempts: 3 * n + footballLogic,
  completed: 2 * n,
  games: {
    statSniper: { attempts: n, completed: n },
    putInOrder: { attempts: n, completed: n },
    careerPath: { attempts: n, completed: 0 },
    footballLogic: { attempts: footballLogic, completed: 0 },
  },
});
const period = (fromDay: string, players: number, over: Partial<TableDerbyPeriod> = {}): TableDerbyPeriod => ({
  fromDay, toDay: '2026-12-17', players, newPlayers: 12, matchesSettled: 300, matchesCreated: 320, matchesVoided: 4,
  dailies: dailies(100), practiceRuns: 55, ...over,
});
const board = (over: Partial<HqTableDerby> = {}): HqTableDerby => ({
  timezone: 'Asia/Tbilisi',
  day: '2026-12-17',
  countsUpdatedAt: '2026-12-17T06:30:00Z',
  detailUpdatedAt: '2026-12-17T06:30:01Z',
  totalUsers: 4321,
  today: period('2026-12-17', 761),
  last7Days: period('2026-12-11', 2125, { practiceRuns: null }),
  last30Days: period('2026-11-18', 2190),
  days: [
    { day: '2026-12-16', activePlayers: 700, newPlayers: 10, matchesSettled: 280, matchesCreated: 290, matchesVoided: 2, dailies: dailies(90), practiceRuns: 40 },
    { day: '2026-12-17', activePlayers: 761, newPlayers: 12, matchesSettled: 300, matchesCreated: 320, matchesVoided: 4, dailies: null, practiceRuns: null },
  ],
  ...over,
});

it('shows unique players for today, 7 and 30 days, and every figure of the Table Derby dashboard', () => {
  h.data = board();
  render(<TableDerbyPage />);
  const hero = screen.getByRole('banner');
  expect(within(hero).getByText('4,321')).toBeTruthy();
  expect(within(hero).getByText('2,125')).toBeTruthy();
  expect(within(hero).getByRole('link', { name: /Table Derby CMS/ }).getAttribute('href')).toBe('https://cms.table-derby.quizball.io/td');

  const figures = screen.getAllByRole('table')[0]!;
  const row = (name: string) => within(figures).getByRole('row', { name: new RegExp(`^${name}`) });
  expect(within(row('Players')).getAllByRole('cell').map((c) => c.textContent)).toEqual(['761', '2,125', '2,190']);
  expect(within(row('Matches voided')).getAllByRole('cell').map((c) => c.textContent)).toEqual(['4', '4', '4']);
  // A figure not known for every day of its period is a dash, never a smaller number.
  expect(within(row('Practice runs')).getAllByRole('cell').map((c) => c.textContent)).toEqual(['55', '—', '55']);
});

it('lists the daily games with how many were finished, and Football Logic only while it still has attempts', () => {
  h.data = board();
  render(<TableDerbyPage />);
  const games = screen.getAllByRole('table')[1]!;
  expect(within(games).getByRole('row', { name: /Career Path/ }).textContent).toContain('0% finished');
  expect(within(games).queryByText('Football Logic')).toBeNull();
  cleanup();
  h.data = board({ last30Days: period('2026-11-18', 2190, { dailies: dailies(100, 7) }) });
  render(<TableDerbyPage />);
  expect(within(screen.getAllByRole('table')[1]!).getByText('Football Logic')).toBeTruthy();
  cleanup();
  // 30 days not known for every day: the row stays (unknown is not zero).
  h.data = board({ last30Days: period('2026-11-18', 2190, { dailies: null }) });
  render(<TableDerbyPage />);
  expect(within(screen.getAllByRole('table')[1]!).getByText('Football Logic')).toBeTruthy();
});

it('lists the days newest first, with a dash where the detail was not synced yet', () => {
  h.data = board();
  render(<TableDerbyPage />);
  const days = within(screen.getAllByRole('table')[2]!).getAllByRole('row').slice(1);
  expect(days.map((r) => within(r).getByRole('rowheader').textContent)).toEqual(['Thu 17 Dec', 'Wed 16 Dec']);
  expect(within(days[0]!).getAllByRole('cell').map((c) => c.textContent)).toEqual(['761', '12', '300', '4', '—', '—']);
});

it('says so before the first sync, and shows the error when the figures cannot be read', () => {
  h.data = board({ day: null, today: null, last7Days: null, last30Days: null, totalUsers: null, days: [] });
  render(<TableDerbyPage />);
  expect(screen.getByText(/has not been synced/)).toBeTruthy();
  cleanup();
  h.data = undefined;
  h.error = new Error('boom');
  render(<TableDerbyPage />);
  expect(screen.getByText(/boom|Could not load Table Derby/)).toBeTruthy();
});

it('names the day the figures end on when today has not been synced yet', () => {
  h.today = '2026-12-18'; // 00:05 in Tbilisi, before the first sync of the day
  h.data = board();
  render(<TableDerbyPage />);
  expect(screen.getByText(/latest figures are for Thu 17 Dec/)).toBeTruthy();
  const heads = within(screen.getAllByRole('table')[0]!).getAllByRole('columnheader').map((c) => c.textContent);
  expect(heads).toEqual(['Figure', '17 Dec', '7 days to 17 Dec', '30 days to 17 Dec']);
  expect(within(screen.getByRole('banner')).queryByText('Today')).toBeNull();
});

it('links the Table Derby CMS of the environment the CMS says it is in, the setting before the host', async () => {
  const { tableDerbyCmsUrl } = await import('../partners/table-derby/links');
  vi.stubEnv('NEXT_PUBLIC_CMS_ENV', 'STAGING');
  expect(tableDerbyCmsUrl()).toBe('https://staging-cms.table-derby.quizball.io/td');
  vi.stubEnv('NEXT_PUBLIC_CMS_ENV', '');
  expect(tableDerbyCmsUrl()).toBeNull(); // jsdom's localhost: no link
  vi.stubEnv('NEXT_PUBLIC_CMS_ENV', 'PROD');
});
