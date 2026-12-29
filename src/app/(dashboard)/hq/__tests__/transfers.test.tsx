import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HarnessScoutMove, HarnessTransfer, HarnessTransfers, HarnessTransferScout } from '@/types';

const h = vi.hoisted(() => ({ transfers: vi.fn(), transferScout: vi.fn(), setPolicy: vi.fn() }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: h }));
vi.mock('@/services', () => ({ apiClient: {}, ApiClientError: class extends Error {} }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { leagueName, seasonName, Transfers } = await import('../content/transfers');
const { howFar } = await import('../content/transfer-scout');

// Invented footballers and clubs only.
const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const move = (id: string, over: Partial<HarnessTransfer> = {}): HarnessTransfer => ({
  id, name: 'Ollo Brindle', from: 'Mossford', to: 'Quillby Town', league: 'moon-league', kind: 'move', day: '2030-07-02', games: 7, state: 'missing', lacks: ['Moon League'], firstSeen: ago(50), countedAt: null, ...over,
});
const report = (over: Partial<HarnessTransfers> = {}): HarnessTransfers => ({
  season: 2030, at: ago(4), total: { counted: 1200, missing: 34, waits: 5, unsure: 6, unknown: 70, moves: 1315, newMoves: 3, newlyCounted: 0 },
  leagues: [{ league: 'moon-league', counted: 20, missing: 2, waits: 0, unsure: 0, unknown: 3, moves: 25 }, { league: null, counted: 1180, missing: 32, waits: 5, unsure: 6, unknown: 67, moves: 1290 }],
  moves: [move('a'), move('b', { name: 'Tam Orrin', kind: 'loan', state: 'counted', games: 1, lacks: [], countedAt: ago(2), day: null })], ...over,
});
const news = (id: string, over: Partial<HarnessScoutMove> = {}): HarnessScoutMove => ({
  id, name: 'Pell Ashdown', from: 'Quillby Town', to: 'Crater City', kind: 'move', day: '2030-12-24', sources: [{ site: 'crater.test', url: 'https://crater.test/a', official: true }], state: 'confirmed', firstSeen: ago(3), games: null, unmatched: '', ...over,
});
const scout = (over: Partial<HarnessTransferScout> = {}): HarnessTransferScout => ({ on: true, perDay: 5, windowOpen: true, working: false, lastAt: ago(2), sites: ['crater.test', 'moon.test'], today: { found: 3, confirmed: 2 }, moves: [news('n1')], played: [], ...over });
const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 1 } } })}><Transfers /></QueryClientProvider>);

describe('Transfers', () => {
  beforeEach(() => { h.transfers.mockReset().mockResolvedValue(report()); h.transferScout.mockReset().mockResolvedValue(scout({ on: false, moves: [] })); h.setPolicy.mockReset().mockResolvedValue({}); });
  afterEach(cleanup);

  it('names seasons and leagues', () => {
    expect([seasonName(2026), seasonName(2099)]).toEqual(['2026/27', '2099/00']);
    expect([leagueName('la-liga'), leagueName('moon-league'), leagueName(null)]).toEqual(['La Liga', 'Moon league', 'Other leagues']);
  });

  it('says when a day is only the day of the news', async () => {
    h.transfers.mockResolvedValue(report({ moves: [move('a', { dayKind: 'moved' }), move('b', { name: 'Tam Orrin', dayKind: 'news' }), move('c', { name: 'Pell Ashdown', day: null, dayKind: null })] }));
    show();
    expect((await screen.findByText('Tam Orrin')).closest('li')!.textContent).toContain('2 Jul day of news');
    expect(screen.getAllByText('day of news')).toHaveLength(1);
  });

  it('says for each move whether the games count him, and for what they do not', async () => {
    show();
    const refused = (await screen.findByText('Ollo Brindle')).closest('li')!;
    expect(refused.textContent).toContain('Mossford to Quillby Town, Moon league');
    expect(refused.textContent).toContain('Still refused7 league games there. Not counted for: Moon League');
    const counted = screen.getByText('Tam Orrin').closest('li')!;
    expect(counted.textContent).toContain('No date');
    expect(counted.textContent).toContain('on loan');
    expect(counted.textContent).toContain('Counted, seen 2h ago1 league game there');
    expect(screen.getByRole('heading', { name: 'Transfers of 2030/31' })).toBeTruthy();
    expect(screen.getByText('The newest 2 of 1,315. Search for a name to find an older one.')).toBeTruthy();
  });

  it('asks for one league, one kind and a name, and shows the counts of that league', async () => {
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Moon league' }));
    await waitFor(() => expect(h.transfers).toHaveBeenLastCalledWith({ league: 'moon-league' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Which moves' })).getByRole('button', { name: 'Still refused 2' }));
    await waitFor(() => expect(h.transfers).toHaveBeenLastCalledWith({ league: 'moon-league', state: 'missing' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'orr' } });
    await waitFor(() => expect(h.transfers).toHaveBeenLastCalledWith({ league: 'moon-league', state: 'missing', q: 'orr' }));
    await waitFor(() => expect(screen.queryByText(/^The newest \d/)).toBeNull());
    // One letter is no search: the list from before comes back, without asking again.
    const asked = h.transfers.mock.calls.length;
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'o' } });
    await waitFor(() => expect(screen.getByLabelText('League')).toHaveProperty('value', 'moon-league'));
    expect(h.transfers).toHaveBeenCalledTimes(asked);
  });

  it('says so when nothing was sent yet', async () => {
    h.transfers.mockResolvedValue(report({ season: null, at: null }));
    show();
    expect(await screen.findByText('The Transfer Watcher has not sent anything yet.')).toBeTruthy();
  });

  it('shows what the Transfer Scout read, with its pages, and how far each move is', async () => {
    h.transferScout.mockResolvedValue(scout({
      moves: [news('n1'), news('n2', { name: 'Odo Wick', state: 'one_site', kind: 'back', sources: [{ site: 'moon.test', url: 'https://moon.test/b', official: false }] })],
      played: [{ name: 'Vexo Lunardi', to: 'Crater City', match: 'Came on against Quillby', url: 'https://moon.test/m', at: ago(9) }],
    }));
    show();
    const done = (await screen.findByText('Pell Ashdown')).closest('li')!;
    expect(done.textContent).toContain('24 DecPell AshdownQuillby Town to Crater City');
    expect(done.textContent).toContain('ConfirmedGoes into our football database at 08:00');
    expect(within(done).getByRole('link', { name: 'crater.test (official)' }).getAttribute('href')).toBe('https://crater.test/a');
    expect(screen.getByText('Odo Wick').closest('li')!.textContent).toContain('back from a loan');
    expect(screen.getByText(/Reads 5 times a day, the transfer window is open\./).textContent).toContain('Last read 2h ago.');
    expect(screen.getByRole('link', { name: 'Came on against Quillby' })).toBeTruthy();
  });

  it('says in the words of the games what became of a move', () => {
    expect(howFar({ state: 'one_site', games: null, unmatched: '' }).label).toBe('Not sure yet');
    expect(howFar({ state: 'confirmed', games: 'counted', unmatched: '' }).label).toBe('Counted');
    expect(howFar({ state: 'confirmed', games: null, unmatched: 'Two men have this name' })).toMatchObject({ label: 'Confirmed', why: 'Two men have this name' });
  });

  it('is switched on and off here', async () => {
    show();
    fireEvent.click(await screen.findByRole('switch', { name: 'Transfer Scout: off' }));
    await waitFor(() => expect(h.setPolicy).toHaveBeenCalledWith('transfers.on', true));
  });

  it('a server without the scout leaves the rest of the page alone', async () => {
    h.transferScout.mockRejectedValue(new Error('404'));
    show();
    expect(await screen.findByText(/Could not load the news from the web/)).toBeTruthy();
    expect(screen.getByText('Ollo Brindle')).toBeTruthy();
  });

  it('is there also when the season cannot be read', async () => {
    h.transfers.mockRejectedValue(new Error('down'));
    show();
    expect(await screen.findByRole('switch', { name: 'Transfer Scout: off' })).toBeTruthy();
    expect(await screen.findByText(/Could not load the transfers|down/)).toBeTruthy();
  });
});
