import { describe, expect, it } from 'vitest';
import type { AuctionPackCard, AuctionPackDetail } from '@/types';
import { NO_FILTERS, activeCount, bandOf, breakdown, filterRows, fold, mergePacks, sortRows, toCsv, topRating, viewAsPack, type ExplorerRow } from './auction-pack-explore';

const BANDS = [{ band: 'superstar' as const, from: 93 }, { band: 'star' as const, from: 89 }, { band: 'good' as const, from: 84 }, { band: 'squad' as const, from: 0 }];

function card(name: string, over: Partial<AuctionPackCard> = {}): AuctionPackCard {
  const prime = over.prime_rating === undefined ? 85 : over.prime_rating;
  const today = over.today_rating === undefined ? null : over.today_rating;
  const cards: AuctionPackCard['cards'] = [];
  if (today !== null) cards.push({ version: 'today', rating: today, band: bandOf(today, BANDS) });
  if (prime !== null && prime !== today) cards.push({ version: 'prime', rating: prime, band: bandOf(prime, BANDS) });
  return {
    id: name, name, nationality: 'France', current_club: null, birth_year: 1980, position_group: 'MID', position: 'CM', alt_positions: [],
    prime_rating: prime, today_rating: today, photo: null, position_group_override: null, today_card: true, cards, problems: [], ...over,
  };
}
const names = (rows: ExplorerRow[]) => rows.map((row) => row.name);

describe('sorting a player list', () => {
  const rows = [
    card('Bravo', { prime_rating: 84 }),
    card('Unrated', { prime_rating: null }),
    card('Alpha', { prime_rating: 91, today_rating: 80 }),
    card('Charlie', { prime_rating: 91 }),
  ];

  it('leaves the pack order alone until a column is chosen', () => {
    expect(names(sortRows(rows, { key: 'default', dir: 'asc' }))).toEqual(['Bravo', 'Unrated', 'Alpha', 'Charlie']);
  });

  it('ranks by the highest card, highest first, ties by name', () => {
    expect(names(sortRows(rows, { key: 'rating', dir: 'desc' }))).toEqual(['Alpha', 'Charlie', 'Bravo', 'Unrated']);
  });

  it('keeps a footballer without a rating last when the order is turned round', () => {
    expect(names(sortRows(rows, { key: 'rating', dir: 'asc' }))).toEqual(['Bravo', 'Alpha', 'Charlie', 'Unrated']);
  });

  it('sorts by the rating of today with retired players last', () => {
    expect(names(sortRows(rows, { key: 'today', dir: 'desc' }))[0]).toBe('Alpha');
    expect(names(sortRows(rows, { key: 'today', dir: 'asc' }))[0]).toBe('Alpha');
  });

  it('sorts names without minding accents and positions in pitch order', () => {
    const mixed = [card('Özil', { position: 'CAM' }), card('Neuer', { position: 'GK' }), card('Alaba', { position: 'CB' })];
    expect(names(sortRows(mixed, { key: 'name', dir: 'asc' }))).toEqual(['Alaba', 'Neuer', 'Özil']);
    expect(names(sortRows(mixed, { key: 'position', dir: 'asc' }))).toEqual(['Neuer', 'Alaba', 'Özil']);
  });

  it('does not change the list it was given', () => {
    const before = names(rows);
    sortRows(rows, { key: 'name', dir: 'asc' });
    expect(names(rows)).toEqual(before);
  });
});

describe('filtering a player list', () => {
  const rows: ExplorerRow[] = [
    card('Thomas Müller', { nationality: 'Germany', current_club: 'Vancouver', birth_year: 1989, position: 'CAM', alt_positions: ['ST'], prime_rating: 90, today_rating: 80 }),
    card('Gerd Müller', { nationality: 'Germany', birth_year: 1945, position_group: 'FWD', position: 'ST', prime_rating: 94 }),
    card('Harry Kane', { nationality: 'England', current_club: 'Bayern Munich', birth_year: 1993, position_group: 'FWD', position: 'ST', prime_rating: 93, today_rating: 93 }),
    card('No Photo', { prime_rating: 78, problems: ['no_photo'] }),
  ];
  const only = (patch: Partial<typeof NO_FILTERS>) => names(filterRows(rows, { ...NO_FILTERS, ...patch }));

  it('searches name, club and nationality without accents', () => {
    expect(only({ search: 'muller' })).toEqual(['Thomas Müller', 'Gerd Müller']);
    expect(only({ search: 'bayern' })).toEqual(['Harry Kane']);
    expect(only({ search: 'germany gerd' })).toEqual(['Gerd Müller']);
  });

  it('filters by exact position, and by "also plays" only when asked', () => {
    expect(only({ position: 'ST' })).toEqual(['Gerd Müller', 'Harry Kane']);
    expect(only({ position: 'ST', withAlt: true })).toEqual(['Thomas Müller', 'Gerd Müller', 'Harry Kane']);
  });

  it('filters by a rating range on the highest card and leaves unrated players out', () => {
    expect(only({ ratingMin: 93 })).toEqual(['Gerd Müller', 'Harry Kane']);
    expect(only({ ratingMin: 80, ratingMax: 90 })).toEqual(['Thomas Müller']);
    expect(filterRows([card('Unrated', { prime_rating: null })], { ...NO_FILTERS, ratingMax: 99 })).toEqual([]);
  });

  it('filters by tier, career, cards, year of birth and readiness', () => {
    expect(only({ band: 'superstar' })).toEqual(['Gerd Müller', 'Harry Kane']);
    expect(only({ career: 'playing' })).toEqual(['Thomas Müller', 'Harry Kane']);
    expect(only({ career: 'retired' })).toEqual(['Gerd Müller', 'No Photo']);
    expect(only({ versions: 'two' })).toEqual(['Thomas Müller']);
    expect(only({ versions: 'today_only' })).toEqual(['Harry Kane']);
    expect(only({ bornFrom: 1940, bornTo: 1949 })).toEqual(['Gerd Müller']);
    expect(only({ ready: 'not_ready' })).toEqual(['No Photo']);
    expect(only({ ready: 'no_photo' })).toEqual(['No Photo']);
    expect(only({ nationality: 'England' })).toEqual(['Harry Kane']);
  });

  it('does not call a footballer with no rating at all retired', () => {
    const list = [card('Legend', { prime_rating: 90 }), card('New', { prime_rating: null, today_rating: null })];
    expect(names(filterRows(list, { ...NO_FILTERS, career: 'retired' }))).toEqual(['Legend']);
    expect(breakdown(list).retired).toBe(1);
    expect(breakdown(list).playing).toBe(0);
  });

  it('counts the filters that are set', () => {
    expect(activeCount(NO_FILTERS)).toBe(0);
    expect(activeCount({ ...NO_FILTERS, search: 'x', ratingMin: 90, position: 'ST', withAlt: true })).toBe(3);
  });

  it('breaks the list down by rating, position, nationality and decade', () => {
    const data = breakdown(rows);
    expect(data.total).toBe(4);
    expect(data.ready).toBe(3);
    expect(data.highest).toBe(94);
    expect(data.lowest).toBe(78);
    expect(data.average).toBe(88.8);
    expect(data.ratings.find((bucket) => bucket.label === '93+')?.count).toBe(2);
    expect(data.positions.find((entry) => entry.position === 'ST')?.count).toBe(2);
    expect(data.nationalities[0]).toEqual({ nationality: 'Germany', count: 2 });
    expect(data.decades.map((entry) => entry.decade)).toEqual([1940, 1980, 1990]);
    expect(data.playing).toBe(2);
    expect(data.twoCards).toBe(1);
  });
});

describe('the list across packs', () => {
  const pack = (id: string, cards: AuctionPackCard[]) => ({ id, slug: id, title: { en: id.toUpperCase() }, cards }) as unknown as AuctionPackDetail;
  const kane = card('Harry Kane', { prime_rating: 93, today_rating: 93 });
  const merged = mergePacks([
    pack('all', [kane, card('Zidane', { prime_rating: 96 })]),
    pack('bl', [{ ...kane, cards: [], problems: ['no_rating'] }]),
  ], BANDS);

  it('lists a footballer once with every pack he is in', () => {
    expect(merged).toHaveLength(2);
    const row = merged.find((entry) => entry.name === 'Harry Kane')!;
    expect(row.packs?.map((ref) => ref.title)).toEqual(['ALL', 'BL']);
    expect(row.problems).toEqual(['no_rating']);
    expect(topRating(row)).toBe(93);
  });

  it('filters by pack, by a pack he is missing from, and by how many packs', () => {
    expect(names(filterRows(merged, { ...NO_FILTERS, pack: 'bl' }))).toEqual(['Harry Kane']);
    expect(names(filterRows(merged, { ...NO_FILTERS, notInPack: 'bl' }))).toEqual(['Zidane']);
    expect(names(filterRows(merged, { ...NO_FILTERS, packCount: 'several' }))).toEqual(['Harry Kane']);
    expect(names(sortRows(merged, { key: 'packs', dir: 'desc' }))).toEqual(['Harry Kane', 'Zidane']);
  });
});

describe('a footballer filed in different lines by different packs', () => {
  const pack = (id: string, cards: AuctionPackCard[]) => ({ id, slug: id, title: { en: id }, cards }) as unknown as AuctionPackDetail;
  const winger = card('Winger', { position: 'LW', position_group: 'MID' });
  const asForward = { ...winger, position_group: 'FWD' as const, position_group_override: 'FWD' as const };

  it('takes the line most packs use, whatever order the packs come in', () => {
    const packs = [pack('a', [asForward]), pack('b', [winger]), pack('c', [winger])];
    expect(mergePacks(packs, BANDS)[0].position_group).toBe('MID');
    expect(mergePacks([...packs].reverse(), BANDS)[0].position_group).toBe('MID');
  });

  it('takes his own line when the packs are split', () => {
    expect(mergePacks([pack('a', [asForward]), pack('b', [winger])], BANDS)[0].position_group).toBe('MID');
    expect(mergePacks([pack('b', [winger]), pack('a', [asForward])], BANDS)[0].position_group).toBe('MID');
  });

  it('falls back to pitch order, not pack order, when every pack moved him and they are split', () => {
    const asDefender = { ...winger, position_group: 'DEF' as const, position_group_override: 'DEF' as const };
    expect(mergePacks([pack('a', [asForward]), pack('b', [asDefender])], BANDS)[0].position_group).toBe('DEF');
    expect(mergePacks([pack('b', [asDefender]), pack('a', [asForward])], BANDS)[0].position_group).toBe('DEF');
  });

  it('uses the chosen pack\'s line for the line filter, the breakdown and the download', () => {
    const merged = mergePacks([pack('b', [winger]), pack('c', [winger]), pack('a', [asForward])], BANDS);
    const inA = viewAsPack(merged, 'a');
    expect(names(filterRows(inA, { ...NO_FILTERS, pack: 'a', line: 'FWD' }))).toEqual(['Winger']);
    expect(filterRows(inA, { ...NO_FILTERS, pack: 'a', line: 'MID' })).toEqual([]);
    expect(breakdown(inA).lines.find((entry) => entry.line === 'FWD')?.count).toBe(1);
    expect(toCsv(inA).split('\r\n')[1].startsWith('Winger,FWD,LW')).toBe(true);
    expect(viewAsPack(merged, '')).toBe(merged);
    expect(merged[0].position_group).toBe('MID');
  });
});

describe('the download', () => {
  it('quotes commas and stops a name from running as a formula', () => {
    const csv = toCsv([card('=SUM(A1)', { current_club: 'Club, The' })]);
    const [head, line] = csv.split('\r\n');
    expect(head.startsWith('Name,Line,Position')).toBe(true);
    expect(line.startsWith("'=SUM(A1),MID,CM")).toBe(true);
    expect(line).toContain('"Club, The"');
  });

  it('folds the letters a search should not care about', () => {
    expect(fold('Łukasz Džeko Çalhanoğlu Großkreutz')).toBe('lukasz dzeko calhanoglu grosskreutz');
  });
});
