import {
  AUCTION_PACK_BANDS,
  AUCTION_PACK_LINES,
  AUCTION_PACK_POSITIONS,
  type AuctionPackBand,
  type AuctionPackCard,
  type AuctionPackCardProblem,
  type AuctionPackDetail,
  type AuctionPackLine,
  type AuctionPackPosition,
} from '@/types';

/** A pack a footballer is in, as the "all packs" list names it. */
export interface PackRef { id: string; slug: string; title: string }

/** One row of a player list: a pack's card, and on the list across packs also the packs he is in. */
export type ExplorerRow = AuctionPackCard & {
  packs?: PackRef[];
  /** Across packs: the line each of his packs files him in, by pack id (a pack may move him to another line). */
  packLines?: Record<string, AuctionPackLine | null>;
};

export type SortKey = 'default' | 'rating' | 'prime' | 'today' | 'name' | 'age' | 'position' | 'line' | 'nationality' | 'club' | 'packs';
export type SortDir = 'asc' | 'desc';
export interface Sort { key: SortKey; dir: SortDir }

export const SORT_LABEL: Record<SortKey, string> = {
  default: 'Pack order',
  rating: 'Rating',
  prime: 'Prime rating',
  today: 'Today rating',
  name: 'Name',
  age: 'Year of birth',
  position: 'Position',
  line: 'Line',
  nationality: 'Nationality',
  club: 'Club',
  packs: 'Number of packs',
};
/** The direction a column starts in when it is first chosen: ratings and pack counts from the top, the rest A to Z. */
export const firstDir = (key: SortKey): SortDir => (key === 'rating' || key === 'prime' || key === 'today' || key === 'packs' ? 'desc' : 'asc');

export type Career = '' | 'playing' | 'retired';
export type Versions = '' | 'two' | 'prime_only' | 'today_only';
export type Ready = 'all' | 'ready' | 'not_ready' | AuctionPackCardProblem;
export type PackCount = '' | 'one' | 'several';

export interface Filters {
  search: string;
  line: AuctionPackLine | '';
  position: AuctionPackPosition | '';
  /** With a position: also the footballers who list it under "also plays". */
  withAlt: boolean;
  band: AuctionPackBand | '';
  nationality: string;
  career: Career;
  versions: Versions;
  ready: Ready;
  ratingMin: number | null;
  ratingMax: number | null;
  bornFrom: number | null;
  bornTo: number | null;
  /** Across packs: only footballers in this pack. */
  pack: string;
  /** Across packs: only footballers not in this pack. */
  notInPack: string;
  packCount: PackCount;
}

export const NO_FILTERS: Filters = {
  search: '', line: '', position: '', withAlt: false, band: '', nationality: '', career: '', versions: '', ready: 'all',
  ratingMin: null, ratingMax: null, bornFrom: null, bornTo: null, pack: '', notInPack: '', packCount: '',
};

/** Letters only, without accents, so "Muller" finds "Müller" and "Dzeko" finds "Džeko". */
export function fold(text: string | null | undefined): string {
  return (text ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i').replace(/İ/g, 'I').replace(/[łŁ]/g, 'l').replace(/[đĐ]/g, 'd').replace(/[øØ]/g, 'o').replace(/ß/g, 'ss').replace(/[œŒ]/g, 'oe').replace(/[æÆ]/g, 'ae')
    .toLowerCase().trim();
}

/** The rating this list ranks a footballer by: the highest card the pack gives him, else the highest rating on file. */
export function topRating(row: ExplorerRow): number | null {
  let best: number | null = null;
  for (const card of row.cards) if (best === null || card.rating > best) best = card.rating;
  if (best !== null) return best;
  const ratings = [row.prime_rating, row.today_rating].filter((value): value is number => value !== null);
  return ratings.length > 0 ? Math.max(...ratings) : null;
}

const POSITION_ORDER = new Map(AUCTION_PACK_POSITIONS.map((position, index) => [position, index]));
const LINE_ORDER = new Map(AUCTION_PACK_LINES.map((line, index) => [line, index]));

function sortValue(row: ExplorerRow, key: SortKey): number | string | null {
  switch (key) {
    case 'rating': return topRating(row);
    case 'prime': return row.prime_rating;
    case 'today': return row.today_rating;
    case 'name': return fold(row.name);
    case 'age': return row.birth_year;
    case 'position': return row.position ? POSITION_ORDER.get(row.position) ?? null : null;
    case 'line': return row.position_group ? LINE_ORDER.get(row.position_group) ?? null : null;
    case 'nationality': return fold(row.nationality) || null;
    case 'club': return fold(row.current_club) || null;
    case 'packs': return row.packs ? row.packs.length : null;
    default: return null;
  }
}

/**
 * A new array in the chosen order. A footballer without the value (no rating, no year of birth) is always last,
 * whichever way the column runs; equal values fall back to the higher rating, then the name, so the order is stable.
 */
export function sortRows<T extends ExplorerRow>(rows: readonly T[], sort: Sort): T[] {
  if (sort.key === 'default') return [...rows];
  const flip = sort.dir === 'desc' ? -1 : 1;
  const keyed = rows.map((row) => ({ row, value: sortValue(row, sort.key), rating: topRating(row), name: fold(row.name) }));
  keyed.sort((a, b) => {
    if (a.value === null || b.value === null) {
      if (a.value !== b.value) return a.value === null ? 1 : -1;
    } else if (a.value !== b.value) {
      return (a.value < b.value ? -1 : 1) * flip;
    }
    if (a.rating !== b.rating) return (b.rating ?? -1) - (a.rating ?? -1);
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  });
  return keyed.map((entry) => entry.row);
}

/** A retired footballer keeps his prime rating and has none for today. One with no rating at all is unrated, not retired. */
export const isRetired = (row: ExplorerRow): boolean => row.today_rating === null && row.prime_rating !== null;

function matchesReady(row: ExplorerRow, ready: Ready): boolean {
  if (ready === 'all') return true;
  if (ready === 'ready') return row.problems.length === 0;
  if (ready === 'not_ready') return row.problems.length > 0;
  return row.problems.includes(ready);
}

export function matches(row: ExplorerRow, filters: Filters): boolean {
  if (filters.search.trim() !== '') {
    const words = fold(filters.search).split(/\s+/);
    const text = `${fold(row.name)} ${fold(row.current_club)} ${fold(row.nationality)}`;
    if (!words.every((word) => text.includes(word))) return false;
  }
  if (filters.line !== '' && row.position_group !== filters.line) return false;
  if (filters.position !== '' && row.position !== filters.position && !(filters.withAlt && row.alt_positions.includes(filters.position))) return false;
  if (filters.band !== '' && !row.cards.some((card) => card.band === filters.band)) return false;
  if (filters.nationality !== '' && (row.nationality ?? '') !== filters.nationality) return false;
  if (filters.career === 'playing' && row.today_rating === null) return false;
  if (filters.career === 'retired' && !isRetired(row)) return false;
  if (filters.versions !== '') {
    const prime = row.cards.some((card) => card.version === 'prime');
    const today = row.cards.some((card) => card.version === 'today');
    if (filters.versions === 'two' && !(prime && today)) return false;
    if (filters.versions === 'prime_only' && !(prime && !today)) return false;
    if (filters.versions === 'today_only' && !(today && !prime)) return false;
  }
  if (!matchesReady(row, filters.ready)) return false;
  if (filters.ratingMin !== null || filters.ratingMax !== null) {
    const rating = topRating(row);
    if (rating === null) return false;
    if (filters.ratingMin !== null && rating < filters.ratingMin) return false;
    if (filters.ratingMax !== null && rating > filters.ratingMax) return false;
  }
  if (filters.bornFrom !== null || filters.bornTo !== null) {
    if (row.birth_year === null) return false;
    if (filters.bornFrom !== null && row.birth_year < filters.bornFrom) return false;
    if (filters.bornTo !== null && row.birth_year > filters.bornTo) return false;
  }
  if (filters.pack !== '' && !row.packs?.some((pack) => pack.id === filters.pack)) return false;
  if (filters.notInPack !== '' && row.packs?.some((pack) => pack.id === filters.notInPack)) return false;
  if (filters.packCount === 'one' && row.packs?.length !== 1) return false;
  if (filters.packCount === 'several' && (row.packs?.length ?? 0) < 2) return false;
  return true;
}

export const filterRows = <T extends ExplorerRow>(rows: readonly T[], filters: Filters): T[] => rows.filter((row) => matches(row, filters));

/** How many filters are set, for the "Clear" button. */
export function activeCount(filters: Filters): number {
  return (Object.keys(NO_FILTERS) as (keyof Filters)[]).filter((key) => key !== 'withAlt' && filters[key] !== NO_FILTERS[key]).length;
}

/** Rating ranges the breakdown counts, top first. The first four are the tiers a match deals by. */
export const RATING_BUCKETS: readonly { label: string; min: number | null; max: number | null }[] = [
  { label: '93+', min: 93, max: null },
  { label: '89–92', min: 89, max: 92 },
  { label: '84–88', min: 84, max: 88 },
  { label: '80–83', min: 80, max: 83 },
  { label: '75–79', min: 75, max: 79 },
  { label: 'Under 75', min: null, max: 74 },
];

export interface Breakdown {
  total: number;
  ready: number;
  rated: number;
  average: number | null;
  median: number | null;
  highest: number | null;
  lowest: number | null;
  ratings: { label: string; min: number | null; max: number | null; count: number }[];
  lines: { line: AuctionPackLine; count: number }[];
  positions: { position: AuctionPackPosition; count: number }[];
  bands: { band: AuctionPackBand; count: number }[];
  nationalities: { nationality: string; count: number }[];
  decades: { decade: number; count: number }[];
  playing: number;
  retired: number;
  twoCards: number;
}

/** What the listed footballers are made of: the numbers shown above the table, for whatever the filters leave. */
export function breakdown(rows: readonly ExplorerRow[]): Breakdown {
  const ratings = rows.map(topRating).filter((value): value is number => value !== null).sort((a, b) => a - b);
  const count = <K>(keys: (K | null | undefined)[]) => {
    const map = new Map<K, number>();
    for (const key of keys) if (key !== null && key !== undefined && key !== '') map.set(key, (map.get(key) ?? 0) + 1);
    return map;
  };
  const lines = count(rows.map((row) => row.position_group));
  const positions = count(rows.map((row) => row.position));
  const nationalities = count(rows.map((row) => row.nationality));
  const decades = count(rows.map((row) => (row.birth_year === null ? null : Math.floor(row.birth_year / 10) * 10)));
  const middle = ratings.length >> 1;
  return {
    total: rows.length,
    ready: rows.filter((row) => row.problems.length === 0).length,
    rated: ratings.length,
    average: ratings.length > 0 ? Math.round((ratings.reduce((sum, value) => sum + value, 0) / ratings.length) * 10) / 10 : null,
    median: ratings.length === 0 ? null : ratings.length % 2 === 1 ? ratings[middle] : (ratings[middle - 1] + ratings[middle]) / 2,
    highest: ratings.length > 0 ? ratings[ratings.length - 1] : null,
    lowest: ratings.length > 0 ? ratings[0] : null,
    ratings: RATING_BUCKETS.map((bucket) => ({
      ...bucket,
      count: ratings.filter((value) => (bucket.min === null || value >= bucket.min) && (bucket.max === null || value <= bucket.max)).length,
    })),
    lines: AUCTION_PACK_LINES.map((line) => ({ line, count: lines.get(line) ?? 0 })),
    positions: AUCTION_PACK_POSITIONS.map((position) => ({ position, count: positions.get(position) ?? 0 })),
    bands: AUCTION_PACK_BANDS.map((band) => ({ band, count: rows.filter((row) => row.cards.some((card) => card.band === band)).length })),
    nationalities: [...nationalities].map(([nationality, total]) => ({ nationality, count: total })).sort((a, b) => b.count - a.count || a.nationality.localeCompare(b.nationality)),
    decades: [...decades].map(([decade, total]) => ({ decade, count: total })).sort((a, b) => a.decade - b.decade),
    playing: rows.filter((row) => row.today_rating !== null).length,
    retired: rows.filter(isRetired).length,
    twoCards: rows.filter((row) => row.cards.length > 1).length,
  };
}

/** Every nationality in the list with how many footballers have it, most first, for the nationality filter. */
export function nationalityOptions(rows: readonly ExplorerRow[]): { nationality: string; count: number }[] {
  return breakdown(rows).nationalities;
}

const csvCell = (value: string | number | null | undefined): string => {
  const text = value === null || value === undefined ? '' : String(value);
  // A cell a spreadsheet would run as a formula is written as text.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** The listed footballers as a spreadsheet file, in the order shown. */
export function toCsv(rows: readonly ExplorerRow[]): string {
  const withPacks = rows.some((row) => row.packs);
  const head = ['Name', 'Line', 'Position', 'Also plays', 'Rating', 'Tier', 'Prime rating', 'Today rating', 'Cards', 'Nationality', 'Club', 'Born', 'Ready', 'Missing', ...(withPacks ? ['Packs'] : [])];
  const body = rows.map((row) => [
    row.name,
    row.position_group,
    row.position,
    row.alt_positions.join(' '),
    topRating(row),
    AUCTION_PACK_BANDS.find((band) => row.cards.some((card) => card.band === band)) ?? '',
    row.prime_rating,
    row.today_rating,
    row.cards.map((card) => `${card.rating} ${card.version}`).join(' / '),
    row.nationality,
    row.current_club,
    row.birth_year,
    row.problems.length === 0 ? 'yes' : 'no',
    row.problems.join(' '),
    ...(withPacks ? [(row.packs ?? []).map((pack) => pack.title).join(' / ')] : []),
  ]);
  return [head, ...body].map((line) => line.map(csvCell).join(',')).join('\r\n');
}

/**
 * The list as one pack files it: every footballer of that pack in the line that pack gives him, so the line filter, sort,
 * breakdown and download agree with the pack chosen. Footballers outside the pack are left as they are.
 */
export function viewAsPack<T extends ExplorerRow>(rows: readonly T[], packId: string): readonly T[] {
  if (packId === '') return rows;
  return rows.map((row) => {
    const line = row.packLines?.[packId];
    return line === undefined || line === row.position_group ? row : { ...row, position_group: line };
  });
}

/** The tier a rating falls in, from the thresholds the API lists (highest first or not). */
export function bandOf(rating: number, bands: readonly { band: AuctionPackBand; from: number }[]): AuctionPackBand {
  const sorted = [...bands].sort((a, b) => b.from - a.from);
  return sorted.find((entry) => rating >= entry.from)?.band ?? 'squad';
}

/**
 * Every footballer of the given packs once, with the packs he is in. His cards are his own ratings (prime, and today when
 * he still plays), not one pack's choice between them; what he still lacks is what any of his packs reports. His line is the
 * one most of his packs file him in (`viewAsPack` gives one pack's own).
 */
export function mergePacks(packs: readonly AuctionPackDetail[], bands: readonly { band: AuctionPackBand; from: number }[]): ExplorerRow[] {
  const byId = new Map<string, ExplorerRow>();
  const ownLine = new Map<string, AuctionPackLine | null>();
  for (const pack of packs) {
    const ref: PackRef = { id: pack.id, slug: pack.slug, title: pack.title.en ?? pack.slug };
    for (const card of pack.cards) {
      const seen = byId.get(card.id);
      if (seen) {
        seen.packs!.push(ref);
        seen.packLines![pack.id] = card.position_group;
        if (card.position_group_override === null) ownLine.set(card.id, card.position_group);
        for (const problem of card.problems) if (!seen.problems.includes(problem)) seen.problems.push(problem);
        continue;
      }
      const cards: ExplorerRow['cards'] = [];
      if (card.today_rating !== null) cards.push({ version: 'today', rating: card.today_rating, band: bandOf(card.today_rating, bands) });
      if (card.prime_rating !== null && card.prime_rating !== card.today_rating) cards.push({ version: 'prime', rating: card.prime_rating, band: bandOf(card.prime_rating, bands) });
      byId.set(card.id, { ...card, cards, problems: [...card.problems], packs: [ref], packLines: { [pack.id]: card.position_group } });
      if (card.position_group_override === null) ownLine.set(card.id, card.position_group);
    }
  }
  // Seen across packs he is filed in the line most of his packs use; when they are split, in his own line.
  for (const row of byId.values()) {
    const counts = new Map<AuctionPackLine | null, number>();
    for (const line of Object.values(row.packLines!)) counts.set(line, (counts.get(line) ?? 0) + 1);
    const most = Math.max(...counts.values());
    const leaders = [...counts].filter(([, total]) => total === most).map(([line]) => line);
    const own = ownLine.get(row.id);
    // (No own line among the leaders, as when every pack moved him: the first in pitch order, so the pack order never decides.)
    row.position_group = leaders.length === 1 ? leaders[0] : own !== undefined && leaders.includes(own) ? own : AUCTION_PACK_LINES.find((line) => leaders.includes(line)) ?? null;
  }
  return [...byId.values()];
}
