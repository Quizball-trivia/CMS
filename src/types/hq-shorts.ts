// HQ → Marketing → Shorts: GET /admin/harness/shorts. The Shorts Maker takes videos of people playing QuizBall from the
// YouTube watch (or a link from a person), cuts vertical Shorts out of them and changes them when somebody comments. What a person approved and put in the line, it posts.

export type ShortState = 'check' | 'approved' | 'unused';
/** waiting: asked, not answered by a new version yet. cannot: the maker said why not. dropped: taken back. */
export type ShortCommentState = 'waiting' | 'done' | 'cannot' | 'failed' | 'dropped';

export interface ShortComment {
  id: string;
  /** The version that was on the screen. */
  version: number;
  by: string;
  at: string;
  text: string;
  reply: string | null;
  state: ShortCommentState;
}

export type ShortNetwork = 'youtube' | 'instagram' | 'facebook' | 'tiktok';
/** What a network says about a post. A number it does not give is not there. */
export type ShortStats = Partial<Record<'views' | 'reach' | 'likes' | 'comments' | 'shares' | 'saved' | 'followers' | 'watched', number>>;

/** queued: in the line. unsure: the network gave no clear answer, so a person has to look. */
export interface ShortPost {
  state: 'queued' | 'posting' | 'posted' | 'failed' | 'unsure';
  at: string;
  by: string | null;
  url: string | null;
  problem: string | null;
  stats: ShortStats | null;
  statsAt: string | null;
  byHand: boolean;
  /** Does not wait for a posting time. */
  now: boolean;
  /** The network has it and has not said yet whether it is out: the maker asks again by itself. */
  settling: boolean;
}

/** Where a person has seen that a Short is not out, after an unclear try, and when that try was: it never counts for a later one. */
export type ShortsLooked = Partial<Record<ShortNetwork, string>>;

export interface ShortAccount {
  network: ShortNetwork;
  /** The maker can post there. On TikTok only a person can. */
  byItself: boolean;
  connected: boolean;
  name: string | null;
  problem: string | null;
  /** Our address for this account's profile: visits through it are counted. */
  link: string;
}

export interface ShortsSocial {
  on: boolean;
  /** "19:00", Georgian time. One Short goes out at each. */
  times: string[];
  accounts: ShortAccount[];
  /** Of all posts. A figure no network has given yet is not there. */
  totals: Record<ShortNetwork, { posts: number } & Partial<Record<'views' | 'reach' | 'likes' | 'comments' | 'shares', number>>>;
  /** Views won on each day, by network. */
  days: Array<{ day: string } & Partial<Record<ShortNetwork, number>>>;
}

/** Who came through one of our links in the last 30 days. link: "profile", or the id of the Short it was under. */
export interface ShortVisits {
  network: ShortNetwork;
  link: string;
  visitors: number;
  players: number;
  accounts: number;
}

export interface HqShort {
  id: string;
  videoId: string;
  videoTitle: string | null;
  channel: string | null;
  state: ShortState;
  at: string;
  version: number;
  seconds: number;
  title: string;
  /** Ready to paste: text, our address, credit to the creator, tags. */
  description: string;
  why: string | null;
  /** What the maker's own check still sees. */
  faults: string[];
  /** What is being made for it now: waiting for its turn, a change somebody asked for, or new name tags. */
  step: 'waiting' | 'change' | 'names' | null;
  downloads: number;
  postedUrl: string | null;
  /** Not there until the maker knows how to post. */
  posts?: Partial<Record<ShortNetwork, ShortPost>>;
  goesOut?: string | null;
  versions: Array<{ n: number; at: string; seconds: number }>;
  comments: ShortComment[];
}

/** found: seen by the maker, no Shorts made yet. refused: cannot be used, `problem` says why. */
export type ShortVideoState = 'found' | 'waiting' | 'working' | 'done' | 'refused' | 'failed';

export interface HqShortVideo {
  id: string;
  title: string | null;
  channel: string | null;
  duration: number | null;
  views: number | null;
  by: 'agent' | 'person';
  addedAt: string;
  state: ShortVideoState;
  doing: string | null;
  problem: string | null;
  note: string | null;
  /** The maker thought it was not our game; a person may say it is. */
  canTry: boolean | null;
  people: Array<{ id: string; looks: string; name: string | null }> | null;
  /** Who is who, confirmed by a person. */
  names: Record<string, string> | null;
  shorts: number;
  blocked: boolean;
}

/** A click the maker has not taken yet, or refused after the person was gone. */
export interface ShortAsk {
  id: number;
  what: string;
  /** The title of the Short or the video it is about. */
  about: string | null;
  text: string | null;
  by: string;
  at: string;
  refused: string | null;
}
/** waiting: saved, the maker does it later. */
export interface ShortAnswer {
  waiting: boolean;
}

export interface HqShorts {
  maker: { on: boolean; auto: boolean; perDay: number; searchedAt: string | null; searchProblem: string | null; youtubeClosedUntil: string | null; waiting: number };
  videos: HqShortVideo[];
  shorts: HqShort[];
  asks: ShortAsk[];
  social?: ShortsSocial;
}
