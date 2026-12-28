// The pages of HQ → Content: one row of seven, the rest under "More". The page is in the address, so a link opens it.

export const MAIN_PAGES = [
  { key: 'now', label: 'Today' },
  { key: 'games', label: 'Games' },
  { key: 'questions', label: 'Questions' },
  { key: 'countries', label: 'Countries' },
  { key: 'agents', label: 'Agents' },
  { key: 'football', label: 'Football data' },
  { key: 'days', label: 'Days ready' },
] as const;

export const MORE_PAGES = [
  {
    title: 'You say yes or no',
    pages: [
      { key: 'show', label: 'Monday show', note: 'The questions of the next show' },
      { key: 'goals', label: 'Goals for Guess the Goal', note: 'Drawn from clips, not in the game yet' },
      { key: 'ideas', label: 'Ideas', note: 'What the agents and the team suggest' },
    ],
  },
  {
    title: 'Checks on answers',
    pages: [
      { key: 'refused', label: 'Refused answers', note: 'What players typed and a game did not take' },
      { key: 'checker', label: 'Question Checker', note: 'Old questions, answered again every night' },
      { key: 'doubts', label: 'Doubt Checker', note: 'What looks untrue, looked up by two AIs' },
      { key: 'tester', label: 'Answer Tester', note: 'Looks for right answers our games refuse' },
      { key: 'judging', label: 'How games judge answers', note: 'The rule of every game, and try one' },
    ],
  },
  {
    title: 'Plan and order',
    pages: [
      { key: 'orders', label: 'All orders', note: 'What was asked for, and how far it is' },
      { key: 'library', label: 'Categories', note: 'How full each one is, and what goes first' },
    ],
  },
  { title: 'Behind it', pages: [{ key: 'engine', label: 'AI limits', note: 'How much of this week is used, and our accounts' }] },
] as const;

/** On a phone only these fit in the row, so that no name is cut; the others stand first under "More" there. */
export const ON_PHONE: ReadonlySet<string> = new Set(['now', 'games', 'agents', 'days']);

/** `makers` was a page of switches of its own; its address opens the list of agents, where every switch is. */
const AGENT_PAGES = [{ key: 'agents', label: 'Agents' }, { key: 'makers', label: 'Agents' }] as const;

export type PageKey = (typeof MAIN_PAGES)[number]['key'] | (typeof AGENT_PAGES)[number]['key'] | (typeof MORE_PAGES)[number]['pages'][number]['key'];
const ALL: ReadonlyArray<{ key: PageKey; label: string }> = [...MAIN_PAGES, ...AGENT_PAGES, ...MORE_PAGES.flatMap((g) => g.pages as ReadonlyArray<{ key: PageKey; label: string }>)];
export const pageLabel = (key: PageKey): string => ALL.find((p) => p.key === key)!.label;
/** Pages that can be narrowed to one market. */
export const HAS_MARKET: ReadonlySet<PageKey> = new Set(['orders', 'ideas', 'library']);

/** How the picture on Now is drawn, and what Football data shows. */
export const PICTURES = [{ key: 'steps', label: 'Six steps' }, { key: 'paths', label: 'Game by game' }, { key: 'loop', label: 'Fixing mistakes' }] as const;
export const FOOTBALL_VIEWS = [{ key: 'clubs', label: 'Football data' }, { key: 'transfers', label: 'Transfers' }, { key: 'programs', label: 'Sources and programs' }] as const;
export type Picture = (typeof PICTURES)[number]['key'];
export type FootballPart = (typeof FOOTBALL_VIEWS)[number]['key'];

/** Where the views of the old "Live map" tab live now. */
const OLD_VIEWS: Record<string, [PageKey, string?]> = {
  agents: ['agents'], flow: ['now', 'loop'], map: ['now', 'paths'], games: ['games'], makers: ['makers'], football: ['football'],
  questions: ['checker'], checks: ['judging'], tester: ['tester'], refused: ['refused'], transfers: ['football', 'transfers'],
};
const OLD_TABS: Record<string, PageKey> = { today: 'now', runway: 'days', plans: 'orders' };

/** Pure: the page an address asks for, also an address of the old tabs. */
export function pageOf(params: Pick<URLSearchParams, 'get'>): { page: PageKey; view: string | null } {
  const tab = params.get('tab') ?? 'now';
  const view = params.get('view');
  if (tab === 'map') {
    const name = view ?? 'flow';
    const [page, part] = Object.hasOwn(OLD_VIEWS, name) ? OLD_VIEWS[name]! : (['now'] as [PageKey]);
    return { page, view: part ?? null };
  }
  return { page: ALL.find((p) => p.key === (OLD_TABS[tab] ?? tab))?.key ?? 'now', view };
}

/** Pure: a day that exists, as it stands in an address. */
export function isDay(text: string | null): text is string {
  const at = text && /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T00:00:00Z`) : null;
  return at !== null && !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === text;
}

/** Pure: the address of a page. What only makes sense on another page is left behind. */
export function addressOf(pathname: string, page: PageKey, more: Record<string, string | null | undefined> = {}): string {
  const q = new URLSearchParams();
  if (page !== 'now') q.set('tab', page);
  for (const [k, v] of Object.entries(more)) if (v) q.set(k, v);
  const text = q.toString();
  return text ? `${pathname}?${text}` : pathname;
}
