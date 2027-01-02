import type { HarnessOutputBoard } from '@/types';
import type { Need } from './needs';
import type { StandRow } from './stand';
import type { PageKey } from './pages';

// What the server says stands still (the same that Telegram gets), put where a person can do something about it: red
// under "What you have to do", the rest as a warning. Pure.

export type Alarm = HarnessOutputBoard['alarms'][number];
/** The server's keys of games that have another key on these pages. */
const GAME: Readonly<Record<string, string>> = { 'kick-off': 'zone-match', 'sky-shot-questions': 'sky-shot' };

/** Pure: where to go for it, and what the button says. `games`: the keys that have a page. */
export function alarmPlace(key: string, games: ReadonlySet<string>): { to: PageKey; more?: Record<string, string>; act: string } {
  const [kind = '', of = ''] = key.split(':');
  if (kind === 'seat' || kind === 'gpt-gone') return { to: 'engine', act: 'Open the accounts' };
  if (kind === 'maker' || kind === 'queue') return { to: 'agents', more: { agent: of }, act: 'See why' };
  if (kind === 'paused') return { to: 'agents', act: 'See the agents' };
  if (kind === 'list') return { to: 'days', act: 'See the days' };
  if (of === 'refused-answers') return { to: 'refused', act: 'See the answers' };
  const game = GAME[of] ?? of;
  return games.has(game) ? { to: 'games', more: { game }, act: 'Open the game' } : { to: 'games', act: 'See the games' };
}
/** Pure: its first sentence, and the rest. */
export function alarmSays({ text }: Pick<Alarm, 'text'>): { head: string; rest: string } {
  const [head = '', ...rest] = text.trim().split(/\.\s+(?=[A-Z0-9])/);
  return { head: head.replace(/\.$/, ''), rest: rest.join('. ').replace(/\.$/, '') };
}

/** Pure: is it told already by a line HQ worked out itself? */
const told = (a: Alarm, needs: readonly Need[], games: ReadonlySet<string>): boolean => {
  const { more } = alarmPlace(a.key, games);
  if (/^(today|hole|output):/.test(a.key)) return needs.some((x) => x.key === `low-${more?.game}`);
  if (a.key.startsWith('maker:')) return Boolean(more?.agent) && needs.some((x) => x.key === `broken-${more!.agent}` || ((x.key === 'broken' || x.key === 'again') && Boolean(x.ids?.includes(more!.agent))));
  return /log in again/.test(a.text) && needs.some((x) => x.key === 'login');
};
/** Pure: the red ones a person has to look at. */
export const alarmNeeds = (alarms: readonly Alarm[], needs: readonly Need[], games: ReadonlySet<string>): Need[] =>
  alarms.filter((a) => a.level === 'red' && !told(a, needs, games)).map((a) => {
    const { head, rest } = alarmSays(a);
    return { key: `alarm-${a.key}`, kind: 'broken', n: 1, text: head, detail: rest || 'The games go on with what is in them', ...alarmPlace(a.key, games) };
  });

const FEW = 2;
/** Pure: the others, as warnings. More than two stand behind one line, each with its own row when it is opened. */
export function alarmRows(alarms: readonly Alarm[], games: ReadonlySet<string>): StandRow[] {
  // The title says already that all agents are paused, and goals that wait for a yes have a line of their own.
  const slow = alarms.filter((a) => a.level === 'orange' && a.key !== 'paused' && a.key !== 'person:guess-the-goal');
  return slow.map((a, i): StandRow => {
    const { head, rest } = alarmSays(a);
    return {
      key: `alarm-${a.key}`, tone: 'soon', name: a.name, text: a.text.startsWith(`${a.name}: `) ? a.text.slice(a.name.length + 2) : a.text, ...alarmPlace(a.key, games),
      ...(slow.length <= FEW ? { head: `${head}.`, line: rest ? `${rest}.` : undefined } : i === 0 ? { head: `${slow.length} things wait longer than usual.`, line: 'Open this to see them.' } : {}),
    };
  });
}
