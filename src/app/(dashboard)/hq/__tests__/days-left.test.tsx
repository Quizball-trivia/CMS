import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DaysLeft } from '../local/days-left';
import type { DaysLeftLine, LocalDeskData } from '../local/local-desk.types';

afterEach(cleanup);
const line = (over: Partial<DaysLeftLine> = {}): DaysLeftLine => ({ country: 'ge', game: 'careerPath', gameName: 'Career Path', gameNameKa: 'კარიერის გზა', days: 16, players: 4, low: false, ...over });
const data = (over: Partial<LocalDeskData>) => ({
  targetDays: 30, selectedCountry: 'ge',
  countries: [{ code: 'ge', name: 'Georgia', nameKa: 'საქართველო', flag: '', ownerLive: true }, { code: 'tr', name: 'Turkey', nameKa: 'თურქეთი', flag: '', ownerLive: true }],
  ...over,
}) as unknown as LocalDeskData;

describe('days left', () => {
  it('says what the number means, the days of this country, and every place that is under the goal, the emptiest first', () => {
    render(<DaysLeft lang="en" data={data({ daysLeft: [line(), line({ game: 'missingXi', days: 30 }), line({ country: 'tr', days: 8, low: true }), line({ country: 'tr', game: 'moneyDrop', days: 1 })] })} />);
    expect(screen.getByText('For how many more days somebody who plays every day gets a new question about this country. We count up to 30.')).toBeTruthy();
    expect(screen.getAllByRole('listitem').map((x) => x.textContent)).toEqual(['Career Path16 days', 'Missing XI30 days']);
    expect(screen.getByText('Under the goal: Turkey, Money Drop (1); Turkey, Career Path (8); Georgia, Career Path (16)')).toBeTruthy();
  });

  it('says what HQ ordered by itself so that the numbers add up, and why the last order brought nothing', () => {
    const row = { market: 'ge', waiting: 0, short: 0, checking: 0, live: 0, refused: 0, ended: null, open: null, orderedAt: '2027-01-03T02:00:00Z' };
    const shown = (on: boolean, working: boolean) => render(<DaysLeft lang="en" data={data({ daysLeft: [line(), line({ game: 'missingXi', days: 13 })], refill: { on, working, lines: [
      { ...row, game: 'careerPath', ordered: 15, live: 6, checking: 2, refused: 2, short: 5 },
      { ...row, game: 'missingXi', ordered: 5, short: 5, ended: { state: 'nothing', reason: 'no match is left that two sources tell alike', until: '2027-02-02T18:00:00Z' } }] } })} />);
    shown(true, true);
    expect(screen.getByText('HQ ordered 15 in 30 days: 6 came in, 2 being checked, 2 refused or taken out, 5 could not be made')).toBeTruthy();
    expect(screen.getByText(/^Nothing new could be made: no match is left that two sources tell alike\. HQ orders none before .*2027.*\.$/)).toBeTruthy();
    cleanup();
    shown(false, false);
    expect(screen.getByText('HQ ordered 15 in 30 days: 6 came in, 2 wait, the checks stand still, 2 refused or taken out, 5 could not be made')).toBeTruthy();
    expect(screen.getByText('HQ does not order new ones by itself: that is switched off.')).toBeTruthy();
  });

  it('an order nobody brought anything for can be taken back, by who may order; when that fails it says so and looks again', async () => {
    const open = { game: 'careerPath' as const, market: 'ge', ordered: 5, waiting: 5, short: 0, checking: 0, live: 0, refused: 0, ended: null, open: 'order-1', orderedAt: '2027-01-03T02:00:00Z' };
    const view = data({ daysLeft: [line()], refill: { on: true, working: true, lines: [open] } });
    render(<DaysLeft lang="en" data={view} />);
    expect(screen.queryByRole('button')).toBeNull();
    cleanup();
    const cancel = vi.fn().mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('409')); const refresh = vi.fn();
    render(<DaysLeft lang="en" data={view} onCancel={cancel} onRefresh={refresh} />);
    fireEvent.click(screen.getByRole('button', { name: 'Take back' }));
    await waitFor(() => expect(cancel).toHaveBeenCalledWith('order-1'));
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Take back' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('before anything is counted it never says that all is full', () => {
    render(<DaysLeft lang="en" data={data({ daysLeft: [] })} />);
    expect(screen.getByText('No country has been counted yet. HQ counts once an hour.')).toBeTruthy();
    expect(screen.queryByText(/Every game counted here/)).toBeNull();
  });

  describe('the boards of Tic Tac Toe', () => {
    const board = { market: 'ge', days: 24, own: 17, low: false, countedAt: '2027-01-05T08:00:00Z', state: null, boards: null, reason: '', orderedAt: null, until: null };
    const show = (over: object, on = true) => render(<DaysLeft lang="en" data={data({ daysLeft: [line({ days: 30 })], boardStock: { on, lines: [{ ...board, ...over }, { ...board, market: 'tr', days: 60, own: 30 }] } })} />);

    it('stand beside the other games, up to the goal, and say on how many days the world’s board comes', () => {
      show({});
      expect(screen.getAllByRole('listitem').map((x) => x.textContent)).toEqual(['Career Path30 days', 'Tic Tac Toe24 days17 of the next 30 days have a board of this country. On the others its players get the world’s.']);
      expect(screen.getByText('Under the goal: Georgia, Tic Tac Toe (24)')).toBeTruthy();
    });

    it('say what became of the last order, and until when none follows', () => {
      show({ state: 'made', boards: 29, orderedAt: '2027-01-05T08:00:00Z' });
      expect(screen.getByText(/^HQ ordered new boards on .*: 29 were made\.$/)).toBeTruthy();
      cleanup();
      show({ state: 'nothing', reason: 'Only 3 new boards fit the rules.', orderedAt: '2027-01-05T08:00:00Z', until: '2999-02-04T08:00:00Z' });
      expect(screen.getByText(/^No new boards could be made\. Only 3 new boards fit the rules\. HQ orders none before .*2999.*\.$/)).toBeTruthy();
      cleanup();
      show({ state: 'open', orderedAt: '2027-01-05T08:00:00Z' }, false);
      expect(screen.getByText(/They are not made yet\.$/)).toBeTruthy();
      expect(screen.getByText('HQ does not order Tic Tac Toe boards by itself: that is switched off.')).toBeTruthy();
    });

    it('says once what is switched off: everything, or one of the two', () => {
      const both = (refill: boolean, boards: boolean) => { cleanup(); render(<DaysLeft lang="en" data={data({ daysLeft: [line()], refill: { on: refill, working: true, lines: [] }, boardStock: { on: boards, lines: [] } })} />); return screen.queryAllByText(/switched off/).map((x) => x.textContent); };
      expect(both(false, false)).toEqual(['HQ does not order new ones by itself: that is switched off.']);
      expect(both(true, false)).toEqual(['HQ does not order Tic Tac Toe boards by itself: that is switched off.']);
      expect(both(false, true)).toEqual(['HQ orders new Tic Tac Toe boards by itself, but nothing for the other games: that is switched off.']);
      expect(both(true, true)).toEqual([]);
    });

    it('a country without a number has no line, and nothing is said of boards when the server does not know them', () => {
      show({ days: null, own: null });
      expect(screen.getAllByRole('listitem')).toHaveLength(1);
      cleanup();
      render(<DaysLeft lang="en" data={data({ daysLeft: [line()] })} />);
      expect(screen.queryByText(/Tic Tac Toe/)).toBeNull();
    });
  });

  it('with an older server there is nothing, and a country without a number says so', () => {
    const { container } = render(<DaysLeft lang="ka" data={data({})} />);
    expect(container.textContent).toBe('');
    render(<DaysLeft lang="ka" data={data({ daysLeft: [line({ country: 'tr', days: 30 })] })} />);
    expect(screen.getByText('ეს ქვეყანა გამორთულია, ან ჯერ არ დათვლილა.')).toBeTruthy();
    expect(screen.getByText('აქ დათვლილი ყველა თამაში ყველა ჩართულ ქვეყანაში 30 დღეს ეყოფა.')).toBeTruthy();
  });
});
