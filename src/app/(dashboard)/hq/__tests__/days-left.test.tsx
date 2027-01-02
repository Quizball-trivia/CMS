import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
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

  it('says what HQ did by itself, and why when nothing could be made', () => {
    const row = { market: 'ge', waiting: 0, orderedAt: '2027-01-03T02:00:00Z' };
    render(<DaysLeft lang="en" data={data({ daysLeft: [line(), line({ game: 'missingXi', days: 13 })], refill: { on: false, lines: [
      { ...row, game: 'careerPath', ordered: 10, live: 6, checking: 2, refused: 2, nothing: null }, { ...row, game: 'missingXi', ordered: 5, live: 0, checking: 0, refused: 0, nothing: 'no match is left that two sources tell alike' }] } })} />);
    expect(screen.getByText('HQ ordered 10 in 30 days, 6 came in, 2 being checked, 2 refused')).toBeTruthy();
    expect(screen.getByText('Nothing new could be made: no match is left that two sources tell alike')).toBeTruthy();
    expect(screen.getByText('HQ does not order new ones by itself: that is switched off.')).toBeTruthy();
    cleanup();
    // Some came before there was nothing left to make: both are said.
    render(<DaysLeft lang="en" data={data({ daysLeft: [line()], refill: { on: true, lines: [{ ...row, game: 'careerPath', ordered: 8, live: 3, checking: 0, refused: 0, nothing: 'no footballer is left' }] } })} />);
    expect(screen.getByText('HQ ordered 8 in 30 days, 3 came in')).toBeTruthy();
    expect(screen.getByText('Nothing new could be made: no footballer is left')).toBeTruthy();
  });

  it('with an older server there is nothing, and a country without a number says so', () => {
    const { container } = render(<DaysLeft lang="ka" data={data({})} />);
    expect(container.textContent).toBe('');
    render(<DaysLeft lang="ka" data={data({ daysLeft: [line({ country: 'tr', days: 30 })] })} />);
    expect(screen.getByText('ეს ქვეყანა გამორთულია, ან ჯერ არ დათვლილა.')).toBeTruthy();
    expect(screen.getByText('ყველა ჩართულ ქვეყანას ყველა თამაშში 30 დღე აქვს.')).toBeTruthy();
  });
});
