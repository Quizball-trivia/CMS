// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { AuctionPackCard } from '@/types';
import { ExplorerBreakdown, ExplorerMore, ExplorerToolbar, SortHeader, usePackExplorer } from './auction-pack-explorer';

afterEach(cleanup);

function card(name: string, rating: number, over: Partial<AuctionPackCard> = {}): AuctionPackCard {
  return {
    id: name, name, nationality: 'Germany', current_club: null, birth_year: 1985, position_group: 'MID', position: 'CM', alt_positions: [],
    prime_rating: rating, today_rating: null, photo: null, position_group_override: null, today_card: true,
    cards: [{ version: 'prime', rating, band: rating >= 93 ? 'superstar' : rating >= 89 ? 'star' : rating >= 84 ? 'good' : 'squad' }], problems: [], ...over,
  };
}

const CARDS = [
  card('Bravo', 84),
  card('Alpha', 95, { position_group: 'FWD', position: 'ST', nationality: 'France' }),
  card('Charlie', 90, { birth_year: 1972 }),
];

function List({ cards }: { cards: AuctionPackCard[] }) {
  const explorer = usePackExplorer(cards);
  return (
    <div>
      <ExplorerToolbar explorer={explorer} fileName="x.csv" />
      <ExplorerBreakdown explorer={explorer} />
      <table>
        <thead><tr><SortHeader explorer={explorer} sortKey="name">Player</SortHeader><SortHeader explorer={explorer} sortKey="rating">Cards</SortHeader></tr></thead>
        <tbody>{explorer.rows.slice(0, explorer.shown).map((row) => <tr key={row.id} data-testid="row"><td>{row.name}</td></tr>)}</tbody>
      </table>
      <ExplorerMore explorer={explorer} />
    </div>
  );
}
const listed = () => screen.queryAllByTestId('row').map((row) => row.textContent);

describe('the player list tools', () => {
  it('sorts from the highest rating when the Cards heading is clicked, and turns round on the next click', () => {
    render(<List cards={CARDS} />);
    expect(listed()).toEqual(['Bravo', 'Alpha', 'Charlie']);
    fireEvent.click(screen.getByTitle('Sort by rating'));
    expect(listed()).toEqual(['Alpha', 'Charlie', 'Bravo']);
    fireEvent.click(screen.getByTitle('Sort by rating'));
    expect(listed()).toEqual(['Bravo', 'Charlie', 'Alpha']);
  });

  it('sorts from the sort menu and the direction button', () => {
    render(<List cards={CARDS} />);
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'rating' } });
    expect(listed()).toEqual(['Alpha', 'Charlie', 'Bravo']);
    fireEvent.click(screen.getByRole('button', { name: /High to low/ }));
    expect(listed()).toEqual(['Bravo', 'Charlie', 'Alpha']);
  });

  it('filters by position and rating, says how many are left, and clears', () => {
    render(<List cards={CARDS} />);
    fireEvent.change(screen.getByLabelText('Position'), { target: { value: 'ST' } });
    expect(listed()).toEqual(['Alpha']);
    expect(screen.getByText('1 of 3 players')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Clear 1 filter/ }));
    fireEvent.change(screen.getByLabelText('Lowest rating'), { target: { value: '89' } });
    expect(listed()).toEqual(['Alpha', 'Charlie']);
    fireEvent.click(screen.getByRole('button', { name: /Clear 1 filter/ }));
    expect(listed()).toHaveLength(3);
    expect(screen.getByRole('button', { name: /All 3 players/ })).toBeTruthy();
  });

  it('filters when a bar of the breakdown is clicked and drops the filter on the second click', () => {
    render(<List cards={CARDS} />);
    const france = screen.getByRole('button', { name: /France\s*1/ });
    fireEvent.click(france);
    expect(listed()).toEqual(['Alpha']);
    fireEvent.click(screen.getByRole('button', { name: /France\s*1/ }));
    expect(listed()).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: /1970s\s*1/ }));
    expect(listed()).toEqual(['Charlie']);
  });

  it('lists exactly the players a position bar counts, also after "or also plays it" was on', () => {
    render(<List cards={[...CARDS, card('Delta', 80, { position: 'CAM', alt_positions: ['ST'] })]} />);
    fireEvent.change(screen.getByLabelText('Position'), { target: { value: 'ST' } });
    fireEvent.click(screen.getByLabelText(/or also plays it/));
    expect(listed()).toEqual(['Alpha', 'Delta']);
    fireEvent.change(screen.getByLabelText('Position'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /^ST\s*1$/ }));
    expect(listed()).toEqual(['Alpha']);
  });

  it('counts on every bar what clicking it would list, whatever is already filtered', () => {
    const cards = [
      card('Alpha', 95, { position: 'ST' }),
      card('Delta', 82, { position: 'CAM', alt_positions: ['ST'], birth_year: 1976 }),
      card('Echo', 80, { position: 'CAM', birth_year: 1971 }),
    ];
    render(<List cards={cards} />);
    fireEvent.change(screen.getByLabelText('Position'), { target: { value: 'ST' } });
    fireEvent.click(screen.getByLabelText(/or also plays it/));
    expect(listed()).toEqual(['Alpha', 'Delta']);
    fireEvent.click(screen.getByRole('button', { name: /^CAM\s*2$/ }));
    expect(listed()).toEqual(['Delta', 'Echo']);
    fireEvent.click(screen.getByRole('button', { name: /Clear 1 filter/ }));

    fireEvent.change(screen.getByLabelText('Lowest rating'), { target: { value: '82' } });
    expect(listed()).toEqual(['Alpha', 'Delta']);
    fireEvent.click(screen.getByRole('button', { name: /^80–83\s*2$/ }));
    expect(listed()).toEqual(['Delta', 'Echo']);
    fireEvent.click(screen.getByRole('button', { name: /Clear 2 filters/ }));

    fireEvent.change(screen.getByLabelText('Born in or after'), { target: { value: '1975' } });
    fireEvent.click(screen.getByRole('button', { name: /^1970s\s*2$/ }));
    expect(listed()).toEqual(['Delta', 'Echo']);
  });

  it('holds back the pack filters, the sort by packs and the download until every pack has loaded', () => {
    function Across({ complete }: { complete: boolean }) {
      const explorer = usePackExplorer(CARDS);
      return <ExplorerToolbar explorer={explorer} fileName="x.csv" packs={[{ id: 'a', slug: 'a', title: 'A' }]} packsComplete={complete} />;
    }
    const { rerender } = render(<Across complete={false} />);
    expect((screen.getByLabelText('In pack') as HTMLSelectElement).disabled).toBe(true);
    expect((screen.getByLabelText('Missing from pack') as HTMLSelectElement).disabled).toBe(true);
    expect((screen.getByLabelText('Number of packs') as HTMLSelectElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: /Download/ }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('option', { name: 'Sort: Number of packs' }) as HTMLOptionElement).disabled).toBe(true);
    rerender(<Across complete />);
    expect((screen.getByLabelText('In pack') as HTMLSelectElement).disabled).toBe(false);
    expect((screen.getByRole('button', { name: /Download/ }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('leaves a pack filter and a sort by packs out while the packs are not all loaded, and applies them again after', () => {
    const rows = [
      { ...card('Solo', 90), packs: [{ id: 'a', slug: 'a', title: 'A' }] },
      { ...card('Both', 80), packs: [{ id: 'a', slug: 'a', title: 'A' }, { id: 'b', slug: 'b', title: 'B' }] },
    ];
    function Across({ complete }: { complete: boolean }) {
      const explorer = usePackExplorer(rows, { key: 'packs', dir: 'desc' }, complete);
      return (
        <div>
          <ExplorerToolbar explorer={explorer} fileName="x.csv" packs={[{ id: 'a', slug: 'a', title: 'A' }, { id: 'b', slug: 'b', title: 'B' }]} packsComplete={complete} />
          <table>
            <thead><tr><SortHeader explorer={explorer} sortKey="rating">Ratings</SortHeader></tr></thead>
            <tbody>{explorer.rows.map((row) => <tr key={row.id} data-testid="row"><td>{row.name}</td></tr>)}</tbody>
          </table>
        </div>
      );
    }
    const { rerender } = render(<Across complete />);
    fireEvent.change(screen.getByLabelText('Number of packs'), { target: { value: 'several' } });
    expect(listed()).toEqual(['Both']);
    rerender(<Across complete={false} />);
    expect(listed()).toEqual(['Solo', 'Both']);
    rerender(<Across complete />);
    expect(listed()).toEqual(['Both']);
    // Held back, the list runs by rating from the top: one click on that heading turns it round.
    fireEvent.change(screen.getByLabelText('Number of packs'), { target: { value: '' } });
    rerender(<Across complete={false} />);
    fireEvent.click(screen.getByTitle('Sort by rating'));
    expect(listed()).toEqual(['Both', 'Solo']);
  });

  it('lists the nationalities of the pack with their counts', () => {
    render(<List cards={CARDS} />);
    const options = within(screen.getByLabelText('Nationality')).getAllByRole('option').map((option) => option.textContent);
    expect(options).toEqual(['All nationalities', 'Germany (2)', 'France (1)']);
  });

  it('shows fifty at a time and goes back to the first fifty when a filter changes', () => {
    const many = Array.from({ length: 120 }, (_, index) => card(`Player ${String(index).padStart(3, '0')}`, 70 + (index % 20)));
    render(<List cards={many} />);
    expect(listed()).toHaveLength(50);
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(listed()).toHaveLength(100);
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'name' } });
    expect(listed()).toHaveLength(50);
  });
});
