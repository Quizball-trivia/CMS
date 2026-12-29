import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterAll, afterEach, expect, it, vi } from 'vitest';
import type { HarnessGame, HarnessGameChange, HarnessGames } from '@/types';

const h = vi.hoisted(() => ({ data: undefined as unknown, changes: [] as unknown, reports: { items: [], agents: [], profile: '' } as unknown, mergeMutate: vi.fn(), connected: undefined as boolean | undefined }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/hooks', () => ({
  useHarnessGames: () => ({ data: h.data, error: null, isLoading: false, refetch: vi.fn() }),
  useHarnessGameChanges: () => ({ data: h.changes, error: null }),
  useCreateGameChange: () => ({ mutate: vi.fn(), isPending: false }),
  useReplanGameChange: () => ({ mutate: vi.fn(), isPending: false }),
  useCancelGameChange: () => ({ mutate: vi.fn(), isPending: false }),
  useHarnessReports: () => ({ data: h.reports, error: null, isLoading: false, refetch: vi.fn() }),
  useCreateReport: () => ({ mutate: vi.fn(), isPending: false }),
  useArchiveReport: () => ({ mutate: vi.fn(), isPending: false }),
  useSetHarnessPolicy: () => ({ mutate: vi.fn(), isPending: false }),
  useHqClock: () => new Date('2026-11-27T10:00:00Z'),
  useSetSeatEmail: () => ({ mutate: vi.fn(), isPending: false }),
  useRefreshAccounts: () => ({ mutate: vi.fn(), isPending: false }),
  useBuildGameChange: () => ({ mutate: vi.fn(), isPending: false }),
  useMergeGameChange: () => ({ mutate: h.mergeMutate, isPending: false }),
  useDiscardGameChange: () => ({ mutate: vi.fn(), isPending: false }),
  useGameBuildingConnected: () => h.connected,
}));

// The preview site is read when games.ts loads: pin it, whatever the shell that runs the tests has set.
vi.stubEnv('NEXT_PUBLIC_GAME_PREVIEW_URL', '');
const { default: HqGamesPage } = await import('../games/page');

const game = (key: string, over: Partial<HarnessGame> = {}): HarnessGame => ({
  key, name: key, group: 'daily', what: `What ${key} is.`, state: 'on', route: `/${key}`, preview: { kind: 'playground', game: key },
  stats: { started: { now: 1000, before: 1000 }, finished: { now: 700, before: 700 }, played: null }, ...over,
});
const hub = (games: HarnessGame[]): HarnessGames => ({ generatedAt: '2026-11-27T10:00:00Z', weeks: { before: ['2026-11-13', '2026-11-19'], now: ['2026-11-20', '2026-11-26'] }, games });

afterEach(() => {
  cleanup();
  h.changes = [];
  h.connected = undefined;
  vi.clearAllMocks();
});
afterAll(() => vi.unstubAllEnvs());

const aChange = (number: number, over: Partial<HarnessGameChange> = {}): HarnessGameChange => ({
  id: `c${number}`, number, gameKey: 'tenable', gameName: 'Football Tenable', title: 'Four lives', request: 'Give four lives instead of three in the daily game.', source: 'person', requestedBy: 'Nika',
  status: 'planning', plan: null, error: null, decidedBy: null, createdAt: '2026-11-27T08:00:00Z', updatedAt: '2026-11-27T08:00:00Z', ...over,
});

const plan = { summary: 'Daily players get four wrong guesses.', size: 'small' as const, changes: [{ area: 'both' as const, what: 'Lives go from 3 to 4.' }], risks: [], test: [], questions: [] };
const SHA_W = 'a'.repeat(40);
const SHA_S = 'b'.repeat(40);

it('offers the preview and the code of a built change, and merges exactly what was shown after a second yes', () => {
  h.data = hub([game('tenable')]);
  h.connected = true;
  h.changes = [
    aChange(1, {
      status: 'ready', plan,
      builds: [
        { repo: 'web', part: 'website', state: 'ready', runUrl: 'https://github.com/r/1', headSha: SHA_W, prNumber: 900, prUrl: 'https://github.com/o/web/pull/900', previewUrl: 'https://web-git-hq-change-1.vercel.app', error: null, merged: false },
        { repo: 'backend', part: 'server', state: 'ready', runUrl: 'https://github.com/r/2', headSha: SHA_S, prNumber: 41, prUrl: 'https://github.com/o/api/pull/41', previewUrl: 'javascript:alert(1)', error: null, merged: false },
      ],
    }),
  ];
  render(<HqGamesPage />);
  const card = screen.getByRole('article', { name: 'Change 1' });
  expect(within(card).getByText('Ready to play')).toBeTruthy();
  // One preview: the website's. A link that is not https is never drawn.
  const previews = within(card).getAllByRole('link', { name: /Play the preview/ }) as HTMLAnchorElement[];
  expect(previews.map((a) => a.href)).toEqual(['https://web-git-hq-change-1.vercel.app/']);
  expect(within(card).getByRole('link', { name: /The code \(#900\)/ })).toBeTruthy();
  expect(within(card).getByText(/can be played on staging once it is merged/)).toBeTruthy();
  fireEvent.click(within(card).getByRole('button', { name: 'Approve and merge' }));
  expect(h.mergeMutate).not.toHaveBeenCalled();
  fireEvent.click(within(card).getByRole('button', { name: /Yes, merge it/ }));
  expect(h.mergeMutate).toHaveBeenCalledWith({ id: 'c1', seen: { web: SHA_W, backend: SHA_S } }, expect.anything());
});

it('closes an open approval when the change is rebuilt under it, and offers only approval once a part is merged', () => {
  h.data = hub([game('tenable')]);
  h.connected = true;
  const built = (web: string, merged = false): HarnessGameChange =>
    aChange(1, {
      status: 'ready', plan,
      builds: [
        { repo: 'web', part: 'website', state: 'ready', runUrl: null, headSha: web, prNumber: 900, prUrl: 'https://github.com/o/web/pull/900', previewUrl: null, error: null, merged: false },
        { repo: 'backend', part: 'server', state: 'ready', runUrl: null, headSha: SHA_S, prNumber: 41, prUrl: 'https://github.com/o/api/pull/41', previewUrl: null, error: null, merged },
      ],
    });
  h.changes = [built(SHA_W)];
  const view = render(<HqGamesPage />);
  fireEvent.click(screen.getByRole('button', { name: 'Approve and merge' }));
  expect(screen.getByRole('button', { name: /Yes, merge it/ })).toBeTruthy();
  // Someone rebuilds it: the website now has another commit.
  h.changes = [built('c'.repeat(40))];
  view.rerender(<HqGamesPage />);
  expect(screen.queryByRole('button', { name: /Yes, merge it/ })).toBeNull();
  expect(h.mergeMutate).not.toHaveBeenCalled();
  // The server part merged, the website did not: finish by approving, no rebuild, no drop.
  h.changes = [built(SHA_W, true)];
  view.rerender(<HqGamesPage />);
  expect(screen.getByRole('button', { name: 'Approve and merge' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Build change 1 again' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Drop change 1' })).toBeNull();
});
