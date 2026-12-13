export type AuctionPackLine = 'GK' | 'DEF' | 'MID' | 'FWD';
export const AUCTION_PACK_LINES: readonly AuctionPackLine[] = ['GK', 'DEF', 'MID', 'FWD'];

export type AuctionPackPosition =
  | 'GK' | 'CB' | 'LB' | 'RB' | 'CDM' | 'CM' | 'CAM' | 'LM' | 'RM' | 'LW' | 'RW' | 'ST';

/** The exact positions that belong to each line. A winger belongs to the midfield and to the attack. */
export const AUCTION_LINE_POSITIONS: Record<AuctionPackLine, readonly AuctionPackPosition[]> = {
  GK: ['GK'],
  DEF: ['CB', 'LB', 'RB'],
  MID: ['CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW'],
  FWD: ['ST', 'LW', 'RW', 'LM', 'RM'],
};
export const AUCTION_PACK_POSITIONS: readonly AuctionPackPosition[] = [
  'GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'ST',
];

export type AuctionPackBand = 'superstar' | 'star' | 'good' | 'squad';
export const AUCTION_PACK_BANDS: readonly AuctionPackBand[] = ['superstar', 'star', 'good', 'squad'];

export type AuctionPackRatingBasis = 'prime' | 'today' | 'mixed';
export type AuctionPackStatus = 'draft' | 'active' | 'archived';
export type AuctionPackCardProblem = 'no_rating' | 'no_line' | 'no_photo' | 'no_position' | 'position_off_line';

export interface AuctionPackStats {
  total: number;
  ready: number;
  problems: Partial<Record<AuctionPackCardProblem, number>>;
  counts: Record<AuctionPackLine, number>;
  minimum: Record<AuctionPackLine, number>;
  shortfall: Partial<Record<AuctionPackLine, number>>;
  playable: boolean;
  bands: Record<AuctionPackLine, Record<AuctionPackBand, number>>;
  deck: Record<AuctionPackLine, Record<AuctionPackBand, number>>;
}

export interface AuctionPackSummary {
  id: string;
  slug: string;
  title: Record<string, string>;
  rating_basis: AuctionPackRatingBasis;
  status: AuctionPackStatus;
  in_ranked_rotation: boolean;
  sort_order: number;
  /** Country codes (GE) and language codes (ka) the pack is kept for. Both empty or absent: the pack is for everyone. */
  audience_countries?: string[];
  audience_languages?: string[];
  stats: AuctionPackStats;
  /** The pack's own managers: a match puts them up only when the pack has one for every seat. Absent on a server that still has one list for all packs. */
  manager_stats?: AuctionPackManagerStats;
}

export interface AuctionPackManagerStats {
  total: number;
  /** Not rested, and with a style the rules know. */
  ready: number;
  needed: number;
  in_play: boolean;
}

export interface AuctionPackPhoto {
  image_url: string;
  source_url: string;
  author: string | null;
  licence: string;
  licence_url: string | null;
}

export interface AuctionPackPlayer {
  id: string;
  name: string;
  nationality: string | null;
  current_club: string | null;
  birth_year: number | null;
  position_group: AuctionPackLine | null;
  position: AuctionPackPosition | null;
  alt_positions: AuctionPackPosition[];
  prime_rating: number | null;
  today_rating: number | null;
  photo: AuctionPackPhoto | null;
}

export interface AuctionPackCandidate extends AuctionPackPlayer {
  packs: string[];
}

export interface AuctionPackCard extends AuctionPackPlayer {
  position_group_override: AuctionPackLine | null;
  today_card: boolean;
  cards: { version: 'prime' | 'today'; rating: number; band: AuctionPackBand }[];
  problems: AuctionPackCardProblem[];
}

export interface AuctionPackDetail extends AuctionPackSummary {
  cards: AuctionPackCard[];
  managers?: Omit<AuctionManager, 'pack_ids'>[];
}

export interface AuctionPacksResponse {
  data: AuctionPackSummary[];
  bands: { band: AuctionPackBand; from: number }[];
  positions: AuctionPackPosition[];
  rating: { min: number; max: number };
}

export interface CreateAuctionPackRequest {
  slug: string;
  title: Record<string, string>;
  rating_basis: AuctionPackRatingBasis;
}

export type UpdateAuctionPackRequest = Partial<{
  title: Record<string, string>;
  rating_basis: AuctionPackRatingBasis;
  status: AuctionPackStatus;
  in_ranked_rotation: boolean;
  sort_order: number;
  audience_countries: string[];
  audience_languages: string[];
}>;

export type UpdateAuctionPackCardRequest = Partial<{
  position_group: AuctionPackLine | null;
  today_card: boolean;
}>;

export type UpdateAuctionPackPlayerRequest = Partial<{
  position: AuctionPackPosition | null;
  alt_positions: AuctionPackPosition[];
  prime_rating: number | null;
  today_rating: number | null;
  photo: AuctionPackPhoto | null;
}>;

/** A footballer the database does not have yet. */
export interface CreateAuctionPackPlayerRequest {
  name: string;
  position_group: AuctionPackLine;
  nationality?: string | null;
  current_club?: string | null;
  /** YYYY-MM-DD */
  date_of_birth?: string | null;
  retired?: boolean;
  /** Sent after the editor has seen the footballers of the same name and still wants a new one. */
  allow_same_name?: boolean;
}

/** What the API lists when a footballer of that name already exists. */
export interface AuctionPackSameName {
  id: string;
  name: string;
  position_group: AuctionPackLine | null;
  current_club: string | null;
  birth_year: number | null;
}

export interface ListAuctionPackPlayersParams {
  page?: number;
  limit?: number;
  search?: string;
  position_group?: AuctionPackLine;
  not_in_pack?: string;
  ready?: 'true' | 'false';
  /** With a search: also footballers nobody has rated yet. */
  unrated?: 'true';
}

export interface AuctionPackPlayersResponse {
  data: AuctionPackCandidate[];
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

/** One card of a simulated deal: the footballer at the rating and in the version this match shows him. */
export interface AuctionPackDealCard {
  id: string;
  name: string;
  image_url: string | null;
  nationality: string | null;
  current_club: string | null;
  position: AuctionPackPosition | null;
  alt_positions: AuctionPackPosition[];
  rating: number | null;
  version: 'prime' | 'today' | null;
  band: AuctionPackBand;
}

export interface AuctionManager {
  id: string;
  name: string;
  /** Null when the rules no longer know his style: he is never put up. */
  style: string | null;
  image_url: string | null;
  active: boolean;
  /** The packs he is in. A match puts up the managers of its pack. */
  pack_ids?: string[];
}

/** A pack as the managers page needs it: its name and how many of its managers a match can put up. */
export interface AuctionManagerPack {
  id: string;
  slug: string;
  title: Record<string, string>;
  status: AuctionPackStatus;
  managers: number;
}

export interface AuctionManagerStyle {
  style: string;
  gk: number;
  def: number;
  mid: number;
  att: number;
}

export interface AuctionManagersResponse {
  data: AuctionManager[];
  styles: AuctionManagerStyle[];
  needed: number;
  /** Absent on a server that still keeps one list of managers for every pack. */
  packs?: AuctionManagerPack[];
  /** Only from such a server: how many managers its one list can put up. */
  in_play?: number;
}

export interface CreateAuctionManagerRequest {
  name: string;
  style: string;
  image_url: string | null;
  /** The whole list of packs he is in: a pack left out is one he is taken from. */
  pack_ids?: string[];
}

export type UpdateAuctionManagerRequest = Partial<CreateAuctionManagerRequest & { active: boolean }>;

/** A pack dealt as one match would be dealt it. The same seed gives the same deal again. */
export interface AuctionPackDeal {
  seed: string;
  playable: boolean;
  shortfall: Partial<Record<AuctionPackLine, number>>;
  lines: Record<AuctionPackLine, {
    ready: number;
    quota: Record<AuctionPackBand, number>;
    cards: AuctionPackDealCard[];
  }>;
  managers: {
    needed: number;
    in_play: boolean;
    cards: Pick<AuctionManager, 'id' | 'name' | 'style' | 'image_url'>[];
  };
}
