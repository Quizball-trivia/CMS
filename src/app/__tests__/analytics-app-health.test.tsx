import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AppHealthView } from '@/components/analytics/app-health/app-health-view';
import { ProblemView } from '@/components/analytics/app-health/problem-view';
import { SessionView } from '@/components/analytics/app-health/session-view';
import { appHealthService } from '@/services/app-health.service';
import { ApiClientError } from '@/services/api-client';
import type { AppHealthOverview, AppSession, AppStep, ProblemGroup, ProblemGroupDetail } from '@/lib/app-health/types';

const nav = vi.hoisted(() => ({ search: '', replace: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: nav.replace }), usePathname: () => '/analytics/app-health', useSearchParams: () => new URLSearchParams(nav.search) }));
vi.mock('@/components/analytics/board/tile-chart', () => ({ TileChart: () => <div data-testid="chart" /> }));

const USER = '00000000-0000-4000-8000-000000000001';
const SESSION = '00000000-0000-4000-8000-0000000005e5';
const overview: AppHealthOverview = {
  from: '2026-12-15T20:00:00Z', computedAt: '2026-12-22T03:00:00Z', sessions: 200, players: 80, sessionsWithCrash: 10, playersWithCrash: 1, crashFreeSessions: 95,
  crashFreePlayers: 98.7, averageSessionSeconds: 134, days: [{ day: '2026-12-21', sessions: 200, sessionsWithCrash: 10, problems: { js_error: 10 } }],
  worstScreens: [{ screen: '/match/:id', opens: 50, problems: 10, deadTaps: 4, angryTaps: 2, badRequests: 1 }], topScreens: [{ screen: '/play', opens: 190 }],
  topButtons: [{ screen: '/play', button: 'Launch zorb', taps: 77 }], versions: [{ version: '1.1.0', sessions: 200, sessionsWithCrash: 10 }],
};
const group: ProblemGroup = {
  fingerprint: '0123456789abcdef0123', state: 'open', stateAt: null, kind: 'js_error', fatal: true, name: 'TypeError', message: 'zorb is not a function', count: 5, players: 3,
  firstSeen: '2026-12-20T10:00:00Z', lastSeen: '2026-12-21T10:00:00Z', platforms: [{ name: 'android', count: 5 }], versions: [{ name: '1.1.0', count: 5 }], phones: [{ name: 'Moonphone 3', count: 5 }], screens: [{ name: '/match/:id', count: 5 }],
};
const detail: ProblemGroupDetail = {
  ...group, days: [{ day: '2026-12-21', count: 5 }],
  occurrences: [{
    id: 'p1', at: '2026-12-21T10:00:05Z', fatal: true, name: 'TypeError', message: 'zorb is not a function', stack: 'at spinZorb (zorb.ts:1:2)', screen: '/match/:id',
    trail: [[1000, 's', '/play'], [3000, 't', 'Launch zorb']], info: { round: 3 }, sessionId: SESSION, sessionStartedAt: '2026-12-21T10:00:00Z', install: 'a1b2c3d4-0000',
    userId: USER, nickname: 'Zorblax Moon', platform: 'android', os: '14', model: 'Moonphone 3', memoryMb: 3800, graphics: '2d', appVersion: '1.1.0', build: '42', update: null, test: false,
  }],
};
const session: AppSession = {
  id: SESSION, install: 'a1b2c3d4-0000', userId: USER, nickname: 'Zorblax Moon', platform: 'android', os: '14', model: 'Moonphone 3', memoryMb: 3800, appVersion: '1.1.0', build: '42',
  update: null, locale: 'ka', graphics: '2d', test: false, country: 'GE', startedAt: '2026-12-21T10:00:00Z', lastAt: '2026-12-21T10:02:00Z', screens: 1, taps: 1, deadTaps: 0,
  angryTaps: 0, events: 0, problems: 1, crashed: true,
};
const missing = () => new ApiClientError({ code: 'NOT_FOUND', message: 'gone', details: null, request_id: null } as never, 404);

function show(ui: React.ReactElement) {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  nav.search = '';
  nav.replace.mockReset();
  vi.spyOn(appHealthService, 'versions').mockResolvedValue({ versions: ['1.1.0', '1.0.9'] });
});
afterEach(cleanup);

it('shows the overview and keeps filters in the address', async () => {
  const load = vi.spyOn(appHealthService, 'overview').mockResolvedValue(overview);
  show(<AppHealthView />);
  expect(await screen.findByText('Launch zorb')).toBeTruthy();
  expect(screen.getAllByText('95.0%')[0]!.className).toContain('text-red-600');
  expect(screen.getByText('98.7%').className).not.toContain('text-red-600');
  expect(load.mock.calls[0]![0]).toMatchObject({ range: '7d', includeTest: false });
  fireEvent.click(screen.getByRole('button', { name: '30 days' }));
  expect(nav.replace).toHaveBeenLastCalledWith('/analytics/app-health?range=30d', { scroll: false });
  fireEvent.change(screen.getByLabelText('Phones'), { target: { value: 'ios' } });
  expect(nav.replace).toHaveBeenLastCalledWith('/analytics/app-health?platform=ios', { scroll: false });
});

it('fills the version filter without another overview', async () => {
  nav.search = 'version=1.0.9';
  const load = vi.spyOn(appHealthService, 'overview').mockResolvedValue(overview);
  load.mockClear();
  show(<AppHealthView />);
  expect(await screen.findByRole('option', { name: '1.1.0' })).toBeTruthy();
  expect(await screen.findByText('Launch zorb')).toBeTruthy();
  expect(load.mock.calls.map(([f]) => f.version)).toEqual(['1.0.9']);
});

it('says so when there is nothing, and offers another try when loading failed', async () => {
  const load = vi.spyOn(appHealthService, 'overview').mockResolvedValue({ ...overview, sessions: 0, days: [] });
  show(<AppHealthView />);
  expect(await screen.findByText('No one used the app in this period.')).toBeTruthy();
  cleanup();
  load.mockRejectedValue(new Error('down'));
  show(<AppHealthView />);
  const again = await screen.findByRole('button', { name: 'Try again' });
  load.mockResolvedValue(overview);
  fireEvent.click(again);
  expect(await screen.findByText('Launch zorb')).toBeTruthy();
});

it('lists problems and asks for the chosen state', async () => {
  nav.search = 'tab=problems&range=24h&test=1';
  vi.spyOn(appHealthService, 'overview').mockResolvedValue(overview);
  const load = vi.spyOn(appHealthService, 'problems').mockResolvedValue({ total: 60, groups: [group] });
  show(<AppHealthView />);
  const row = await screen.findByRole('link', { name: /zorb is not a function/ });
  expect(row.getAttribute('href')).toBe(`/analytics/app-health/problems/${group.fingerprint}?test=1`);
  expect(within(row).getByText('3 players')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  await waitFor(() => expect(load.mock.calls.at(-1)![0]).toMatchObject({ state: 'active', offset: 50, range: '24h', includeTest: true }));
  fireEvent.click(await screen.findByRole('button', { name: 'Fixed' }));
  await waitFor(() => expect(load.mock.calls.at(-1)![0]).toMatchObject({ state: 'fixed', offset: 0 }));
});

it('explains a problem and marks it fixed', async () => {
  const load = vi.spyOn(appHealthService, 'problem').mockResolvedValue(detail);
  const save = vi.spyOn(appHealthService, 'setProblemState').mockResolvedValue(undefined);
  show(<ProblemView fingerprint={group.fingerprint} />);
  expect(await screen.findByText('Something in the app broke and the app closed. It happened to 3 players, 5 times in total.')).toBeTruthy();
  expect(screen.getByText('Tapped “Launch zorb”')).toBeTruthy();
  expect(screen.getByText('2 s before')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Zorblax Moon' }).getAttribute('href')).toBe(`/analytics/persons/registered/${USER}`);
  expect(screen.getByRole('link', { name: 'See the whole session' }).getAttribute('href')).toBe(`/analytics/app-health/sessions/${SESSION}`);
  expect(screen.queryByRole('button', { name: 'Reopen' })).toBeNull();
  load.mockResolvedValue({ ...detail, state: 'fixed', stateAt: '2026-12-22T03:00:00Z' });
  fireEvent.click(screen.getByRole('button', { name: 'Fixed' }));
  expect(await screen.findByRole('button', { name: 'Reopen' })).toBeTruthy();
  expect(save).toHaveBeenCalledWith(group.fingerprint, 'fixed');
});

it('tells a missing problem from a failed load', async () => {
  const load = vi.spyOn(appHealthService, 'problem').mockRejectedValue(missing());
  show(<ProblemView fingerprint={group.fingerprint} />);
  expect(await screen.findByText(/This problem is not here/)).toBeTruthy();
  expect(load).toHaveBeenCalledTimes(1);
});

it('replays a session with its crash and can hide the ordinary steps', async () => {
  vi.spyOn(appHealthService, 'session').mockResolvedValue({
    session, steps: [[1000, 's', '/play'], [3000, 't', 'Launch zorb']], stepsExpired: false, stepsCut: false, problemsCut: false,
    problems: [{ id: 'p1', fingerprint: group.fingerprint, kind: 'native_crash', fatal: true, name: 'SIGZORB', message: '', screen: '/match', test: false, at: '2026-12-21T10:00:05Z' }],
  });
  show(<SessionView id={SESSION} />);
  const crash = await screen.findByRole('link', { name: 'Crash: SIGZORB' });
  expect(crash.getAttribute('href')).toBe(`/analytics/app-health/problems/${group.fingerprint}`);
  expect(screen.getByRole('link', { name: 'Player’s page' }).getAttribute('href')).toBe(`/analytics/persons/registered/${USER}`);
  fireEvent.click(screen.getByRole('button', { name: 'Only trouble' }));
  expect(screen.queryByText('Tapped “Launch zorb”')).toBeNull();
  expect(screen.getByRole('link', { name: 'Crash: SIGZORB' })).toBeTruthy();
});

it('opens a problem only test phones had with test phones included', async () => {
  vi.spyOn(appHealthService, 'session').mockResolvedValue({
    session: { ...session, test: true }, steps: [[1000, 'p', 'p1']], stepsExpired: false, stepsCut: false, problemsCut: false,
    problems: [{ id: 'p1', fingerprint: group.fingerprint, kind: 'native_crash', fatal: true, name: 'SIGZORB', message: '', screen: '/match', test: true, at: '2026-12-21T10:00:05Z' }],
  });
  show(<SessionView id={SESSION} />);
  expect((await screen.findByRole('link', { name: 'Crash: SIGZORB' })).getAttribute('href')).toBe(`/analytics/app-health/problems/${group.fingerprint}?test=1`);
});

it('draws a long session in parts and says what is missing', async () => {
  const steps: AppStep[] = Array.from({ length: 450 }, (_, i) => [i * 1000, 't', `Spin ${i}`]);
  const long = { session, steps, stepsExpired: false, stepsCut: true, problemsCut: true, problems: [] };
  vi.spyOn(appHealthService, 'session').mockResolvedValue(long);
  show(<SessionView id={SESSION} />);
  expect(await screen.findByText('200 of 450 steps shown')).toBeTruthy();
  expect(screen.queryByText('Tapped “Spin 200”')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Show 200 more' }));
  expect(screen.getByText('Tapped “Spin 399”')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Show 50 more' }));
  expect(screen.getByText('Tapped “Spin 449”')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Show/ })).toBeNull();
  expect(screen.getByText(/Only its first part is loaded/)).toBeTruthy();
  expect(screen.getByText(/more problems than fit here/)).toBeTruthy();
});

it('finds sessions of one phone', async () => {
  nav.search = 'tab=sessions&install=a1b2c3d4-0000&problems=1';
  vi.spyOn(appHealthService, 'overview').mockResolvedValue(overview);
  const load = vi.spyOn(appHealthService, 'sessions').mockResolvedValue({ sessions: [session], next: null });
  show(<AppHealthView />);
  expect(await screen.findByText('Zorblax Moon')).toBeTruthy();
  expect(screen.getByText('Crashed')).toBeTruthy();
  expect(load.mock.calls[0]![0]).toMatchObject({ install: 'a1b2c3d4-0000', problems: true });
});
