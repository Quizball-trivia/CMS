import { DASHBOARDS as RAW_DASHBOARDS } from './dashboards.generated';
import type { DashboardDef, InsightTileDef, SeriesSetting, TileDef, TileDisplay } from './types';

/**
 * Curated, zero-redundancy HQ Analytics dashboard catalog (consolidated from 16
 * legacy PostHog-exported boards into 8 topic-focused dashboards).
 *
 * Every tile references a live backend tile ID (no broken 404 tiles), duplicate
 * tiles across boards are deduplicated, and mislabeled titles are fixed here
 * without hand-editing `dashboards.generated.ts`.
 */

const TILE_BY_ID = new Map<string, TileDef>();
const RAW_BY_SLUG = new Map<string, DashboardDef>();
for (const d of RAW_DASHBOARDS) {
  RAW_BY_SLUG.set(d.slug, d);
  for (const t of d.tiles) {
    if (t.kind === 'insight' && !TILE_BY_ID.has(t.id)) {
      TILE_BY_ID.set(t.id, t);
    }
  }
}

interface TileOverride {
  name?: string;
  description?: string;
  display?: TileDisplay;
  y?: SeriesSetting[];
  legend?: boolean;
}

const TILE_OVERRIDES: Record<string, TileOverride> = {
  '12142642': {
    name: 'Active players — DAU / WAU / MAU (all platforms)',
    description:
      'Distinct active players across Quizball (members & guests), Freecroco, and Table Derby. DAU = today, WAU = last 7 days, MAU = rolling 30 days (Georgia time).',
  },
  '11916540': {
    name: 'Total registered users — all platforms',
    description:
      'Quizball registered accounts + Freecroco production players + Table Derby players.',
  },
  '9305438': {
    name: 'Players today — including guests',
    description:
      'Distinct active players today (Georgia time) across Quizball (members & guests), Freecroco, and Table Derby.',
  },
  '9305439': {
    name: 'Players (last 7 days) — including guests',
    description:
      'Distinct active players in the last 7 Georgia days across Quizball (members & guests), Freecroco, and Table Derby.',
  },
  '12293251': {
    name: 'Total users — registered + guests (played) + partners',
    description:
      'Registered accounts + guests who played and never signed up + every Freecroco player (since launch, 1 Nov) + Table Derby players.',
  },
  '9305410': {
    name: 'Daily active players — Members + Guests + Partners = total',
    description:
      'Distinct active players per Georgia day. Stacked: Members (blue) + Guests (green) + Freecroco (red) + Table Derby (purple); the black line is the total.',
    display: 'stackedBar',
    legend: true,
    y: [
      { column: 'members_only', label: 'Members', color: '#1D4AFF' },
      { column: 'guests_only', label: 'Guests', color: '#2E9E5B' },
      { column: 'freecroco', label: 'Freecroco', color: '#E03E3E' },
      { column: 'table_derby', label: 'Table Derby', color: '#8B5CF6' },
      { column: 'including_guests', label: 'Total active players', color: '#1E1F23', type: 'line' },
    ],
  },
  '11542041': { name: 'Matches per day by mode' },
  '11542042': { name: 'Matches per month by mode' },
  '11542043': { name: 'Matches by mode — today' },
  '11542044': { name: 'Matches by mode — last 7 days' },
  '8967874': {
    name: 'Player stickiness (days active in last 30 days)',
    description: 'Distribution of players by how many distinct days they played in the last 30 Georgia days.',
  },
  '11456298': {
    name: 'AI crawler & assistant hits — production',
    description: 'Requests from AI search crawlers and assistants (e.g. ChatGPT-User, Perplexity-User).',
  },
};

function sanitizeDescription(desc: string): string {
  return desc
    .replace(/Distinct PostHog identities/g, 'Distinct player identities')
    .replace(/\bPostHog\b/g, 'first-party');
}

function pickTiles(ids: readonly string[]): TileDef[] {
  const out: TileDef[] = [];
  const seen = new Set<string>();
  let col = 0;
  let rowY = 0;
  let rowMaxH = 0;

  for (const id of ids) {
    if (seen.has(id)) continue;
    const raw = TILE_BY_ID.get(id);
    if (!raw || raw.kind !== 'insight') continue;
    seen.add(id);
    const patch = TILE_OVERRIDES[id];
    const w = raw.layout && raw.layout.w >= 9 ? 12 : 6;
    const h = Math.max(4, Math.min(raw.layout?.h ?? 5, 6));
    if (col + w > 12) {
      rowY += rowMaxH;
      col = 0;
      rowMaxH = 0;
    }
    const layout = { x: col, y: rowY, w, h };
    col += w;
    rowMaxH = Math.max(rowMaxH, h);
    if (col >= 12) {
      rowY += rowMaxH;
      col = 0;
      rowMaxH = 0;
    }
    const description = patch?.description ?? sanitizeDescription(raw.description);
    out.push({ ...raw, ...(patch ?? {}), description, layout });
  }
  return out;
}

function rawBoard(slug: string): DashboardDef {
  const found = RAW_BY_SLUG.get(slug);
  if (!found) throw new Error(`Missing raw dashboard: ${slug}`);
  return found;
}

/** Ours from the start (backend tiles/graphics.ts), so it has no PostHog board or insight behind it. */
const graphicsTile = (id: string, name: string, description: string, y: number, h: number, more: Partial<InsightTileDef> = {}): InsightTileDef => ({
  kind: 'insight', id, name, description, layout: { x: 0, y, w: 12, h }, display: 'table', needs: 'web', ...more,
});
const GRAPHICS_BOARD: DashboardDef = {
  slug: 'graphics-2d-3d',
  posthogId: 0,
  name: '2D or 3D',
  description: 'Who plays our games in 3D, who gets the 2D version instead, on which device and browser, and why. Website only.',
  tags: ['gameplay', 'reliability'],
  pinned: false,
  createdAt: '2027-01-02T00:00:00Z',
  tiles: [
    graphicsTile('graphics-days', 'Players not in 3D, % per day', 'Share of the day’s players who had at least one game without 3D, last 30 days.', 0, 5, {
      display: 'stackedBar', x: 'day', legend: true,
      y: [
        { column: 'flat', label: '2D from the start', color: '#1D4AFF' },
        { column: 'dropped', label: '3D, then 2D', color: '#E03E3E' },
        { column: 'none', label: '3D never came', color: '#9A9CA6' },
      ],
    }),
    graphicsTile('graphics-games', 'By game', 'How each game was shown, and the share that did not get 3D.', 5, 5),
    graphicsTile('graphics-reasons', 'Who gets 2D and why', 'Every combination of reason, device, browser and graphics card.', 10, 6),
    graphicsTile('graphics-devices', 'By device and browser', 'All players, so a small group with a big share stands out.', 16, 6),
    graphicsTile('graphics-troubles', 'What went wrong during a game', 'Switches to 2D, lowered quality, lost graphics card and 3D that came too late.', 22, 5),
  ],
};

export const DASHBOARDS: DashboardDef[] = [
  {
    ...rawBoard('active-users'),
    slug: 'active-users',
    name: 'Active Users & Growth',
    description:
      'Unified DAU / WAU / MAU, signups, platform splits (web, Android, iOS), guest share, time on site, and country activity across all platforms.',
    pinned: true,
    tags: ['core', 'growth'],
    tiles: pickTiles([
      '12142642',
      '11916540',
      '9305438',
      '9305431',
      '9305410',
      '9305439',
      '12142671',
      '14026119',
      '12056496',
      '12056495',
      '9305411',
      '10167161',
      '12056497',
      '12293251',
      '12287513',
      '12287525',
      '12287526',
      '12287527',
      '12287529',
    ]),
  },
  {
    ...rawBoard('guest-play-to-signup-to-member-journey'),
    slug: 'guest-play-to-signup-to-member-journey',
    name: 'Guest → Signup Journey',
    description:
      'Guest play to registration conversion funnel, first-game conversion rates, time-to-signup, and country growth trends.',
    pinned: true,
    tags: ['guest-conversion', 'growth'],
    tiles: pickTiles([
      '12068008',
      '12068021',
      '12068025',
      '12068027',
      '12068010',
      '12068011',
      '12068012',
      '12068024',
      '12068026',
      '12068009',
      '12068023',
      '12223036',
      '12223037',
      '12223068',
    ]),
  },
  {
    ...rawBoard('football-quiz-seo-campaign-production'),
    slug: 'football-quiz-seo-campaign-production',
    name: 'SEO & Acquisition',
    description:
      'Google organic traffic, free-quiz campaign funnels, OAuth & in-app browser signup conversion, and Core Web Vitals.',
    pinned: true,
    tags: ['seo', 'acquisition'],
    tiles: pickTiles([
      '11459126',
      '11459131',
      '11627699',
      '10963142',
      '10962832',
      '10512460',
      '10512461',
      '10512493',
      '10962828',
      '11459127',
      '11459130',
      '11459128',
      '11456300',
      '11456298',
      '8967851',
      '8967870',
      '9131495',
      '9131502',
      '8967871',
      '11459132',
      '11459134',
      '11459135',
    ]),
  },
  {
    ...rawBoard('matches-and-game-modes'),
    slug: 'matches-and-game-modes',
    name: 'Matches, Modes & Retention',
    description:
      'Match volume by game mode, daily challenges, friendly lobbies, matchmaking funnel, weekly retention cohorts, and 30-day stickiness.',
    pinned: false,
    tags: ['gameplay', 'retention'],
    tiles: pickTiles([
      '11542041',
      '11542042',
      '11542043',
      '11542044',
      '8967875',
      '8967873',
      '8967874',
      '11542045',
      '11542047',
      '11542048',
      '8967867',
      '8967839',
      '8967846',
      '8967847',
    ]),
  },
  {
    ...rawBoard('quizball-monetization'),
    slug: 'quizball-monetization',
    name: 'Monetization & Store',
    description: 'Store funnel, coin spend, purchases over time, top items, and cancellation rates.',
    pinned: false,
    tags: ['monetization'],
    tiles: pickTiles(['8967877', '8967884', '8967885', '8967886', '8967888']),
  },
  {
    ...rawBoard('quizball-reliability'),
    slug: 'quizball-reliability',
    name: 'Reliability & Alerts',
    description:
      'API errors, 5xx endpoints, match disconnects/forfeits, socket reconnects, mobile verification failures, and ranked queue blocks.',
    pinned: false,
    tags: ['reliability'],
    tiles: pickTiles(['8967889', '8967892', '11459136', '8967893', '8967895', '8967894', '11349681', '11414954']),
  },
  GRAPHICS_BOARD,
  {
    ...rawBoard('freecroco-players'),
    name: 'Freecroco',
    description: 'Freecroco partner players, launches, game breakdown, ranked queues, and score deliveries (Georgia time).',
    pinned: true,
    tags: ['partner', 'freecroco'],
  },
  {
    ...rawBoard('table-derby'),
    name: 'Table Derby',
    description: 'Table Derby (Betsson white-label) players, new signups, and matches synced every 30 minutes.',
    pinned: true,
    tags: ['partner', 'table-derby'],
  },
];

/** Old dashboard slugs redirect cleanly to their consolidated replacement so existing links never 404. */
export const LEGACY_DASHBOARD_REDIRECTS: Record<string, string> = {
  'players-and-guests-activity': 'active-users',
  'quizball-countries-and-guest-growth': 'guest-play-to-signup-to-member-journey',
  'seo-daily-command-center-production': 'football-quiz-seo-campaign-production',
  'quizball-funnels-and-acquisition': 'football-quiz-seo-campaign-production',
  'quizball-overview': 'matches-and-game-modes',
  'quizball-engagement-and-retention': 'matches-and-game-modes',
  'player-engagement-and-session-stats': 'matches-and-game-modes',
  'monitoring-and-alerts': 'quizball-reliability',
};
