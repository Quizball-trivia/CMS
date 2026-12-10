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
  stats: AuctionPackStats;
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

export interface ListAuctionPackPlayersParams {
  page?: number;
  limit?: number;
  search?: string;
  position_group?: AuctionPackLine;
  not_in_pack?: string;
  ready?: 'true' | 'false';
}

export interface AuctionPackPlayersResponse {
  data: AuctionPackCandidate[];
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}
