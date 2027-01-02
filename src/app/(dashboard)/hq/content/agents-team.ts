import { departmentOfAgent } from '@/lib/hq-agents';
import type { HarnessAgent, HarnessAgentsWork, HarnessAgentWork, HarnessFlow, HarnessFlowMaker, HarnessMaker, HarnessOverview } from '@/types';
import { AGENT_GROUPS, AGENT_PLAN, isTestCopy, NOT_CONTENT, PROGRAM_GROUPS, PROGRAM_PLAN, type AgentGroup, type ProgramPlan, type Serves } from './agents-plan';
import { agentName, aiWord } from './each-game';
import { plainWords } from './faults';
import { healsNow } from './heal';
import { isWaiting, stateOf } from './makers';
import { listed, ownGames } from './play';

// HQ → Content → Agents, the counting part: agents and programs as one kind of worker, who works for which game, and the
// numbers at the top. Pure; agents-view.tsx draws it, agents-plan.ts has the words.

export type WorkerState = 'working' | 'waiting' | 'off' | 'failed' | 'look' | 'unknown' | 'hand';
export const STATE_WORD: Record<WorkerState, string> = { working: 'Working now', waiting: 'Waiting', off: 'Off', failed: 'Failed', look: 'Brought nothing', unknown: 'No news yet', hand: 'By hand' };

export interface Worker {
  id: string;
  group: string;
  name: string;
  does: string;
  steps: readonly string[];
  reads: string;
  checkedBy: string;
  /** Its AI in words, "No AI, a program" for a program without one. */
  ai: string;
  brand: 'claude' | 'gpt' | 'ai' | 'none';
  /** The AI it is set to, when its latest run was on another one. */
  instead: string | null;
  state: WorkerState;
  /** More than the state's word: why it is off, how many wait. */
  detail: string;
  now: Array<{ id: string; doing: string; game: string | null; since: string }>;
  made: HarnessAgentWork['made'];
  failed: number;
  failing: string | null;
  /** When it is started again by itself after a failure: then nobody has to do anything yet. */
  heals?: string | null;
  /** False when HQ could not say what was made in a day: an empty `made` then means nothing. */
  told: boolean;
  lastAt: string | null;
  games: ReadonlySet<string>;
  agent?: HarnessAgent;
  /** One outside HQ, with its switch and its last runs. */
  program?: HarnessMaker;
}
export interface Group extends AgentGroup {
  workers: Worker[];
}
export interface Team {
  agents: Group[];
  programs: Group[];
  /** Copies that do the same for the test games, left out here. */
  copies: number;
}

export const aiName = aiWord;
export { agentName };
const brandOf = (model: string): Worker['brand'] => (model.startsWith('claude') ? 'claude' : model.startsWith('gpt') ? 'gpt' : 'ai');

/** Pure: the games something works for, by their keys. */
export function gamesOf(serves: Serves, games: HarnessFlow['games']): Set<string> {
  const fits = (g: HarnessFlow['games'][number]): boolean => {
    if (serves === 'all') return true;
    if (serves === 'daily') return g.daysLeft !== null;
    if (serves === 'facts') return g.routes.some((r) => r.reads.includes('facts') || r.reads.includes('answers'));
    return Array.isArray(serves) ? serves.includes(g.key) : g.routes.some((r) => serves.lines.includes(r.maker));
  };
  return new Set(games.filter(fits).map((g) => g.key));
}
/** Pure: who somebody works for, short: two names at most. `games`: those players can open. */
export function worksFor(w: Pick<Worker, 'games'>, games: ReadonlyArray<{ key: string; name: string }>): string {
  const names = ownGames(games.filter((g) => w.games.has(g.key))).map((x) => x.game.name);
  if (names.length === 0) return w.games.size === 0 ? 'HQ as a whole' : 'only games that players cannot open';
  if (names.length === ownGames(games).length && names.length > 1) return `all ${names.length} games`;
  return names.length <= 3 ? listed(names) : `${names[0]}, ${names[1]} and ${names.length - 2} more games`;
}
const linesOf = (serves: Serves): string[] => (typeof serves === 'object' && !Array.isArray(serves) ? serves.lines : []);

export interface TeamInput {
  overview: Pick<HarnessOverview, 'agents' | 'settings' | 'runway'>;
  flow: Pick<HarnessFlow, 'games' | 'makers'> | undefined;
  makers: readonly HarnessMaker[] | undefined;
  work: HarnessAgentsWork | undefined;
  /** The server said it just now. An old word still counts for what was made, never for what runs. */
  fresh: boolean;
  now: number;
}

/** Said only in the panel: on a card the state's word is enough. */
export const IDLE = 'Nothing to do this minute';

function agentWorker(a: HarnessAgent, { overview, flow, work, fresh }: TeamInput): Worker {
  const plan = AGENT_PLAN[a.slug];
  const mine = work?.agents.find((w) => w.agent === a.slug);
  const model = mine?.model || a.model;
  const lines = (flow?.makers ?? []).filter((m) => plan && linesOf(plan.serves).includes(m.key));
  const lineOff = lines.length > 0 && lines.every((m) => m.state === 'off') ? lines[0]! : null;
  const jobs = (fresh && mine?.now) || [];
  const waits = mine?.queued ?? 0;
  const [state, detail]: [WorkerState, string] =
    jobs.length ? ['working', a.status === 'active' ? '' : 'Switched off. It finishes this first.']
    : a.status !== 'active' ? ['off', 'Switched off']
    : overview.settings.paused ? ['off', 'All agents are paused']
    : lineOff ? ['off', `${lineOff.name} is switched off`]
    : !fresh ? ['unknown', 'HQ could not say what it does now']
    : mine?.failing ? ['failed', mine.failing]
    : ['waiting', waits ? `${waits.toLocaleString()} ${waits === 1 ? 'job waits' : 'jobs wait'} for it` : IDLE];
  return {
    id: a.slug, group: plan?.group ?? 'others', name: agentName(a.name), does: plan?.does ?? a.description, steps: plan?.steps ?? [], reads: plan?.reads ?? '', checkedBy: plan?.checkedBy ?? '',
    ai: aiName(model), brand: brandOf(model), instead: mine?.standIn ? aiName(a.model) : null,
    state, detail, now: jobs, made: mine?.made ?? [], failed: mine?.failed ?? 0, failing: mine?.failing ?? null, told: Boolean(work), lastAt: mine?.lastAt ?? a.lastRunAt,
    games: gamesOf(plan?.serves ?? [], flow?.games ?? []), agent: a,
  };
}

const PROGRAM_STATE: Record<HarnessMaker['state'], WorkerState> = { running: 'working', asked: 'working', ok: 'waiting', nothing: 'look', failed: 'failed', late: 'failed', off: 'off', silent: 'unknown', hand: 'hand' };
/** Where a program belongs that agents-plan.ts does not know yet. */
const guess = (m: HarnessMaker): ProgramPlan =>
  m.host === 'hand' ? { group: 'hand', serves: [] } : m.on === 'facts' ? { group: 'facts', serves: 'facts' } : { group: m.on === 'answerer' ? 'answers' : m.on === 'longshot' ? 'sky' : 'other', serves: { lines: [m.on] } };

function programWorker(m: HarnessMaker, { overview, flow, now }: TeamInput): Worker {
  const plan = PROGRAM_PLAN[m.id] ?? guess(m);
  const used = m.id === 'sky-shot-builder' ? Object.keys(overview.runway.find((r) => r.library?.builder?.usage)?.library?.builder?.usage ?? {}) : [];
  // Never started, or kept off by a setting: off, and the detail says which.
  const state = m.state === 'silent' && (isWaiting(m) || (m.host === 'game' && !m.connected)) ? 'off' : PROGRAM_STATE[m.state] ?? 'unknown';
  return {
    id: m.id, group: plan.group, name: m.name.replace(/, live$/, ''), does: plan.does ?? plainWords(m.what),
    steps: plan.steps ?? [`When: ${m.when.replace(/\.?$/, '.')}`, plan.does ?? plainWords(m.what), `What it changes: ${plan.changes ?? m.writes}`], reads: '', checkedBy: '',
    ai: used.length ? [...new Set(used.map(aiName))].join(' + ') : m.ai ? 'Uses AI' : 'No AI, a program', brand: used[0] ? brandOf(used[0]) : m.ai ? 'ai' : 'none', instead: null,
    state, detail: state === 'waiting' ? `${IDLE}. ${stateOf(m, now).text}` : stateOf(m, now).text,
    now: state === 'working' ? [{ id: m.id, doing: m.says || 'Running', game: null, since: m.startedAt ?? m.seenAt ?? '' }] : [],
    made: [], failed: 0, failing: state === 'failed' ? m.says || stateOf(m, now).text : null, heals: state === 'failed' ? healsNow(m, now) : null, told: true, lastAt: m.finishedAt ?? m.seenAt, games: gamesOf(plan.serves, flow?.games ?? []), program: m,
  };
}

/** HQ's own code that makes days: it has no switch and no list of runs. */
function codeWorker(m: HarnessFlowMaker, { flow }: TeamInput): Worker {
  const plan = PROGRAM_PLAN[m.key];
  return {
    id: m.key, group: plan?.group ?? 'days', name: m.name, does: plan?.does ?? plainWords(m.what), steps: plan?.steps ?? [], reads: '', checkedBy: '', ai: 'No AI, a program', brand: 'none', instead: null,
    state: m.state === 'working' ? 'working' : m.state === 'off' ? 'off' : 'waiting', detail: m.state === 'working' ? 'Making new days' : m.state === 'off' ? 'Switched off' : IDLE, now: [], made: [], failed: 0, failing: null, told: true, lastAt: m.lastAt,
    games: gamesOf(plan?.serves ?? { lines: [m.key] }, flow?.games ?? []),
  };
}

const RANK: Record<WorkerState, number> = { working: 0, failed: 1, look: 2, waiting: 3, off: 4, unknown: 5, hand: 6 };
const inGroups = (groups: readonly AgentGroup[], workers: Worker[]): Group[] => groups.map((g) => ({ ...g, workers: workers.filter((w) => w.group === g.key) })).filter((g) => g.workers.length > 0);

/** Pure: everybody who makes or checks what players are asked, in the order the work goes. */
export function teamOf(input: TeamInput): Team {
  const order = Object.keys(AGENT_PLAN);
  const place = (slug: string) => (order.includes(slug) ? order.indexOf(slug) : order.length);
  const agents = input.overview.agents
    .filter((a) => departmentOfAgent(a.slug) === 'content' && !NOT_CONTENT.test(a.slug) && (a.status === 'active' || a.status === 'paused'))
    .sort((a, b) => place(a.slug) - place(b.slug))
    .map((a) => agentWorker(a, input));
  const makers = input.makers ?? [];
  const programs = [
    ...(input.flow?.makers ?? []).filter((m) => m.run === 'code').map((m) => codeWorker(m, input)),
    ...makers.filter((m) => !isTestCopy(m.id)).map((m) => programWorker(m, input)),
  ].sort((a, b) => RANK[a.state] - RANK[b.state] || (b.lastAt ?? '').localeCompare(a.lastAt ?? ''));
  return { agents: inGroups(AGENT_GROUPS, agents), programs: inGroups(PROGRAM_GROUPS, programs), copies: makers.filter((m) => isTestCopy(m.id)).length };
}

export const everybody = (groups: readonly Group[]): Worker[] => groups.flatMap((g) => g.workers);
/** Pure: only who works for one game; groups with nobody left go. */
export const forGame = (groups: readonly Group[], game: string): Group[] => groups.map((g) => ({ ...g, workers: g.workers.filter((w) => w.games.has(game)) })).filter((g) => g.workers.length > 0);

/** Pure: a game as this page names it. The questions of the bank come under its old game's key and are written for Kick Off. */
export const gameName = (key: string | null, games: HarnessFlow['games']): string | null => (key === null ? null : games.find((g) => g.key === (key === 'ranked' ? 'zone-match' : key))?.name ?? null);
