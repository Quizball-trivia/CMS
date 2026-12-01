import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { PersonDetailView } from '@/components/analytics/person/person-detail';
import { analyticsBoardService } from '@/services/analytics-board.service';
import { adminPersonsService } from '@/services/admin-persons.service';
import { ApiClientError } from '@/services/api-client';
import type { PersonDetail, PersonEvent } from '@/lib/analytics/types';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace, push: vi.fn() }) }));
afterEach(cleanup);

const ID = '00000000-0000-4000-8000-000000000001';
const GUEST_JOURNEY = '00000000-0000-4000-8000-0000000000a1';
const person: PersonDetail = {
  kind: 'registered', id: ID, name: 'Zorblax Moon', email: null, country: 'ge', avatarUrl: null, createdAt: '2026-11-01T10:00:00Z',
  distinctIds: ['anon-xyz', ID], linkedGuests: [GUEST_JOURNEY], identityTruncated: false, mergedInto: null, tracked: true,
  stats: {
    firstSeen: '2026-11-01', firstPlayed: '2026-11-02', lastSeen: '2026-11-30', activeDays: 12, activeDays30: 9, gamesPlayed: 40, matches: 10, wins: 4,
    coins: 1500, xp: 320, rankedTier: 'Gold', rankedRp: 1240, purchases: 2, money: [{ currency: 'usd', cents: 998 }], coinsSpent: 400, pageviews: 75, sessions: 6,
    lastTracked: '2026-11-30T12:00:00Z',
  },
  games: [{ mode: 'tenable', plays: 30, days: 8, lastDay: '2026-11-30' }, { mode: 'moonball_unknown', plays: 10, days: 2, lastDay: '2026-11-20' }],
  matchModes: [{ mode: 'ranked', matches: 10, wins: 4 }],
  properties: { nickname: 'Zorblax Moon', $browser: 'Firefox', $initial_referring_domain: null },
};
const events: PersonEvent[] = [
  { id: 'e2', at: '2026-11-30T12:00:00Z', event: '$pageview', source: 'web', path: '/play', host: 'example.test', country: 'GE',
    browser: 'Firefox', os: 'Linux', deviceType: 'Desktop', props: { $current_url: 'https://example.test/play' } },
  { id: 'e1', at: '2026-11-30T11:00:00Z', event: 'game_started', source: 'server', path: null, host: null, country: null,
    browser: null, os: null, deviceType: null, props: { game: 'tenable' } },
];

function renderView(kind: 'registered' | 'guest' = 'registered') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><PersonDetailView kind={kind} id={ID} /></QueryClientProvider>);
}

it('shows the header, stats and the merged feed, and switches tabs', async () => {
  vi.spyOn(analyticsBoardService, 'person').mockResolvedValue(person);
  vi.spyOn(analyticsBoardService, 'personEvents').mockResolvedValue({ events, nextBefore: '2026-11-30T11:00:00Z', tracked: true });
  vi.spyOn(adminPersonsService, 'activity').mockImplementation(async (kind) => ({
    activity: kind === 'registered'
      ? [{ at: '2026-11-30T09:00:00Z', type: 'match', meta: { mode: 'ranked', points: 3 } }]
      : [{ at: '2026-11-29T09:00:00Z', type: 'match', meta: { mode: 'friendly', points: 1 } }],
  }));
  renderView();

  expect(await screen.findByRole('heading', { name: 'Zorblax Moon' })).toBeTruthy();
  expect(screen.getByText('Member')).toBeTruthy();
  expect(screen.getByText('Gold')).toBeTruthy();
  expect(screen.getByText('$9.98 paid · 400 coins spent')).toBeTruthy();
  expect(await screen.findByText('Mon, 30 Nov 2026')).toBeTruthy();
  expect(screen.getByText('Page view')).toBeTruthy();
  expect(screen.getByText('ranked · 3 pts')).toBeTruthy();
  // Play from the guest journey that became this member is in the feed too.
  expect(await screen.findByText('as guest · friendly · 1 pts')).toBeTruthy();

  fireEvent.click(screen.getByRole('switch'));
  await waitFor(() => expect(screen.queryByText('Page view')).toBeNull());

  fireEvent.click(screen.getByRole('tab', { name: 'Events' }));
  expect(screen.getByText('Load more')).toBeTruthy();
  fireEvent.click(screen.getByText('example.test/play'));
  expect(screen.getByText('$current_url')).toBeTruthy();

  fireEvent.click(screen.getByRole('tab', { name: 'Properties' }));
  expect(screen.getByText('anon-xyz')).toBeTruthy();
  fireEvent.change(screen.getByPlaceholderText('Search properties'), { target: { value: 'fire' } });
  expect(screen.queryByText('nickname')).toBeNull();

  fireEvent.click(screen.getByRole('tab', { name: 'Games' }));
  expect(screen.getByText('Football Tenable')).toBeTruthy();
  expect(screen.getByText('40%')).toBeTruthy();
});

it('says when a person does not exist', async () => {
  vi.spyOn(analyticsBoardService, 'person').mockRejectedValue(new ApiClientError({ code: 'NOT_FOUND', message: 'x', details: null, request_id: null }, 404));
  vi.spyOn(analyticsBoardService, 'personEvents').mockResolvedValue({ events: [], nextBefore: null, tracked: true });
  vi.spyOn(adminPersonsService, 'activity').mockResolvedValue({ activity: [] });
  renderView('guest');
  expect(await screen.findByText('Person not found')).toBeTruthy();
});

it('hides member-only cards for guests and explains the empty event log', async () => {
  vi.spyOn(analyticsBoardService, 'person').mockResolvedValue({ ...person, kind: 'guest', name: null, stats: { ...person.stats, purchases: 0 } });
  vi.spyOn(analyticsBoardService, 'personEvents').mockResolvedValue({ events: [], nextBefore: null, tracked: true });
  vi.spyOn(adminPersonsService, 'activity').mockResolvedValue({ activity: [] });
  renderView('guest');
  expect(await screen.findByRole('heading', { name: 'Guest 00000000' })).toBeTruthy();
  expect(screen.queryByText('Ranked')).toBeNull();
  expect(screen.queryByText('Store purchases')).toBeNull();
  fireEvent.click(screen.getByRole('tab', { name: 'Events' }));
  expect(await screen.findByText(/No tracked events yet/)).toBeTruthy();
});

it('loads avatars only from known hosts, and lists a web and a server event that share an id', async () => {
  vi.spyOn(analyticsBoardService, 'person').mockResolvedValue({ ...person, avatarUrl: 'https://tracker.example/pixel.png' });
  vi.spyOn(analyticsBoardService, 'personEvents').mockResolvedValue({
    events: [events[0]!, { ...events[1]!, id: events[0]!.id, at: events[0]!.at }], nextBefore: null, tracked: true,
  });
  vi.spyOn(adminPersonsService, 'activity').mockResolvedValue({ activity: [] });
  renderView();
  await screen.findByRole('heading', { name: 'Zorblax Moon' });
  expect(document.querySelector('img')).toBeNull();
  fireEvent.click(screen.getByRole('tab', { name: 'Events' }));
  expect(document.querySelectorAll('tbody tr')).toHaveLength(2);
});

it('says when the feed is empty only because page views are hidden', async () => {
  vi.spyOn(analyticsBoardService, 'person').mockResolvedValue(person);
  vi.spyOn(analyticsBoardService, 'personEvents').mockResolvedValue({ events: [events[0]!], nextBefore: null, tracked: true });
  vi.spyOn(adminPersonsService, 'activity').mockResolvedValue({ activity: [] });
  renderView();
  expect(await screen.findByText('Page view')).toBeTruthy();
  fireEvent.click(screen.getByRole('switch'));
  expect(await screen.findByText(/Only page views here/)).toBeTruthy();
});

it('works from the keyboard: arrow keys move between tabs, event rows open with a button', async () => {
  vi.spyOn(analyticsBoardService, 'person').mockResolvedValue({ ...person, avatarUrl: 'https://api.dicebear.com/9.x/x.svg' });
  vi.spyOn(analyticsBoardService, 'personEvents').mockResolvedValue({ events, nextBefore: null, tracked: true });
  vi.spyOn(adminPersonsService, 'activity').mockResolvedValue({ activity: [] });
  renderView();
  await screen.findByRole('heading', { name: 'Zorblax Moon' });
  // A known-host avatar that fails to load falls back to initials.
  fireEvent.error(document.querySelector('img')!);
  expect(document.querySelector('img')).toBeNull();

  const feed = screen.getByRole('tab', { name: 'Feed' });
  expect(feed.getAttribute('aria-selected')).toBe('true');
  fireEvent.keyDown(feed, { key: 'ArrowRight' });
  const eventsTab = screen.getByRole('tab', { name: 'Events' });
  expect(eventsTab.getAttribute('aria-selected')).toBe('true');
  expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(eventsTab.id);

  const open = screen.getAllByRole('button', { name: /^Show properties of Page view/ })[0]!;
  fireEvent.click(open);
  expect(open.getAttribute('aria-expanded')).toBe('true');
  expect(screen.getByText('$current_url')).toBeTruthy();
});

it('opens the member when the guest became one', async () => {
  vi.spyOn(analyticsBoardService, 'person').mockResolvedValue({ ...person, kind: 'guest', mergedInto: '00000000-0000-4000-8000-0000000000b2' });
  vi.spyOn(analyticsBoardService, 'personEvents').mockResolvedValue({ events: [], nextBefore: null, tracked: true });
  vi.spyOn(adminPersonsService, 'activity').mockResolvedValue({ activity: [] });
  renderView('guest');
  expect(await screen.findByText(/became a member/)).toBeTruthy();
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/analytics/persons/registered/00000000-0000-4000-8000-0000000000b2'));
});

it('does not call the history empty when event tracking is unavailable', async () => {
  vi.spyOn(analyticsBoardService, 'person').mockResolvedValue(person);
  vi.spyOn(analyticsBoardService, 'personEvents').mockResolvedValue({ events: [], nextBefore: null, tracked: false });
  vi.spyOn(adminPersonsService, 'activity').mockResolvedValue({ activity: [] });
  renderView();
  expect(await screen.findByText(/Event tracking isn.t available/)).toBeTruthy();
  expect(screen.getByText('Nothing in the part of the history that loaded.')).toBeTruthy();
  expect(screen.queryByText('No activity recorded for this person.')).toBeNull();
});
