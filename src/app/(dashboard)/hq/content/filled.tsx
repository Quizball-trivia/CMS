'use client';

import { ArrowRight, Loader2 } from 'lucide-react';
import { useHarnessGameLine, useHarnessGameLines } from '@/hooks';
import { formatRelative } from '@/lib/hq-time';
import type { HarnessGameLine, HarnessGameLineDetail, HarnessMade } from '@/types';
import { LoadErrorState } from '../hq-ui';
import { ItemCard } from './each-game';
import { MarkItem } from './marks';

// HQ → Content → Now and Questions: the games no agent wrote for on a day. Most of them are filled by a program from the
// football database; their questions are read here too, so every game can be chosen in the list.

const n = (v: number) => v.toLocaleString('en-US');
const some = (v: number, [one, more]: [string, string]) => `${n(v)} ${v === 1 ? one : more}`;

export interface FilledGame { key: string; name: string; n: number; unit: [string, string] }
/** Kick Off's old version asks the same bank: its questions stand under Kick Off. */
const HIDDEN: ReadonlySet<string> = new Set(['ranked']);
/** Pure: every other game, what a program put in that day first. */
export function otherGames(wrote: HarnessMade['games'], games: readonly HarnessGameLine[], day: string): { filled: FilledGame[]; quiet: FilledGame[] } {
  const has = new Set(wrote.filter((g) => g.n > 0).map((g) => g.key));
  const rest = games.filter((g) => !g.sameAs && !HIDDEN.has(g.key) && !has.has(g.key)).map((g): FilledGame => ({ key: g.key, name: g.name, n: g.made.find((d) => d.day === day)?.n ?? 0, unit: g.unit }));
  return { filled: rest.filter((g) => g.n > 0).sort((a, b) => a.name.localeCompare(b.name)), quiet: rest.filter((g) => g.n === 0).sort((a, b) => a.name.localeCompare(b.name)) };
}
export const useOtherGames = (made: Pick<HarnessMade, 'games' | 'day'> | undefined) => {
  const lines = useHarnessGameLines().data;
  return made && lines ? otherGames(made.games, lines.games, made.day) : { filled: [], quiet: [] };
};

/** The games programs filled that day, one click away. */
export function FilledStrip({ games, onPick }: { games: readonly FilledGame[]; onPick: (game: string) => void }) {
  if (!games.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5 text-[13px]">
      <span className="mr-1 text-slate-600">Also filled that day by programs:</span>
      {games.map((g) => (
        <button key={g.key} type="button" onClick={() => onPick(g.key)} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-900 hover:border-slate-400 focus-visible:outline-2 focus-visible:outline-brand">
          {g.name} <span className="font-normal tabular-nums text-slate-600">{some(g.n, g.unit)}</span>
        </button>
      ))}
    </div>
  );
}

/** Pure: who puts its content in, and when it last ran: a program that finds no new question may still have added answers. */
export function filledBy(g: Pick<HarnessGameLine, 'makers' | 'lastMadeAt' | 'daysLeft'>, now: number): string {
  const makers = g.makers.filter((m) => m.run !== 'person' && !m.onlyAnswers).map((m) => (m.lastAt ? `${m.name} (last ran ${formatRelative(m.lastAt, now)})` : m.name));
  const answers = g.makers.filter((m) => m.onlyAnswers && m.state !== 'off').map((m) => m.name);
  return [
    makers.length ? `Made by: ${makers.join(', ')}.` : answers.length ? 'Its questions stay the same.' : 'A person loads it.',
    answers.length ? `New right answers are added by: ${answers.join(', ')}.` : '',
    g.lastMadeAt ? `Last new one ${formatRelative(g.lastMadeAt, now)}.` : '',
    g.daysLeft !== null ? `${some(g.daysLeft, ['day', 'days'])} ready.` : '',
  ].filter(Boolean).join(' ');
}

/** One game no agent wrote for that day: who fills it, and what it asks. */
export function FilledGameList({ game, added, when, now, most, onGame }: { game: string; /** As the list counts it, so both say the same. */ added: number; /** "today", "on Mon 4 Jan". */ when: string; now: number; most?: number; onGame: (game: string) => void }) {
  const { data, error, refetch, isPlaceholderData } = useHarnessGameLine(game);
  if (!data) return error ? <LoadErrorState error={error} fallback="This game could not be loaded" onRetry={() => void refetch()} /> : <Loading />;
  return <FilledGameView game={data} added={added} when={when} now={now} most={most} waiting={isPlaceholderData} onGame={onGame} />;
}
const Loading = () => <p className="flex items-center gap-2 px-4 py-6 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" /> Loading…</p>;

export function FilledGameView({ game, added, when, now, most, waiting, onGame }: { game: HarnessGameLineDetail; added: number; when: string; now: number; most?: number; waiting: boolean; onGame: (game: string) => void }) {
  const shelf = game.shelves.find((s) => s.key === game.first?.shelf);
  const group = shelf?.groups.find((g) => g.key === game.first?.group);
  const items = (game.first?.page.items ?? []).slice(0, most);
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 border-b border-slate-200 px-4 py-3">
        <div className="min-w-0 text-sm">
          <p className="font-semibold text-slate-950">{added ? `${game.name}: ${some(added, game.unit)} added ${when}` : `${game.name}: nothing new ${when}`}</p>
          <p className="mt-0.5 text-slate-600">{filledBy(game, now)}</p>
        </div>
        <button type="button" onClick={() => onGame(game.key)} className="inline-flex items-center gap-1.5 rounded text-[13px] font-medium text-sky-700 hover:underline focus-visible:outline-2 focus-visible:outline-brand">Everything in {game.name}<ArrowRight className="h-3.5 w-3.5" aria-hidden /></button>
      </div>
      {items.length > 0 && shelf ? (
        <>
          <p className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-[12px] font-medium text-slate-600">{shelf.title}{group && `, ${group.name}`}</p>
          <ul>{items.map((i) => <ItemCard key={`${i.shelf ?? ''}:${i.id}`} item={i}><MarkItem game={game.key} shelf={i.shelf ?? shelf.key} item={i} maker={game.makers.map((m) => m.name).join(', ')} /></ItemCard>)}</ul>
        </>
      ) : waiting ? <Loading /> : <p className="px-4 py-5 text-sm text-slate-600">Its questions cannot be read here yet.</p>}
    </div>
  );
}
