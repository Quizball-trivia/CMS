// HQ → Marketing → Shorts: GET /admin/harness/shorts. The Shorts Maker takes videos of people playing QuizBall from the
// YouTube watch (or a link from a person), cuts vertical Shorts out of them and changes them when somebody comments. It never posts.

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
}
