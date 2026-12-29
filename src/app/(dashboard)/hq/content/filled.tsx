'use client';

import { ArrowRight, Loader2 } from 'lucide-react';
import { useHarnessGameLine, useHarnessGameLines } from '@/hooks';
import { formatRelative } from '@/lib/hq-time';
import type { HarnessGameLine, HarnessGameLineDetail, HarnessMade } from '@/types';
import { LoadErrorState } from '../hq-ui';
import { ItemCard } from './each-game';
import { MarkItem } from './marks';
import { playName } from './play';

// HQ → Content → Now and Questions: the games no agent began a question for on a day. Programs draw most of them from the
// football database, some are loaded by a person; they are read here too, so every game can be chosen in the list.

const n = (v: number) => v.toLocaleString('en-US');
const some = (v: number, [one, more]: [string, string]) => `${n(v)} ${v === 1 ? one : more}`;

/** `n`: how much went into the game that day; null when that is not known (only two weeks are). */
export interface FilledGame { key: string; name: string; n: number | null; unit: [string, string] }
/** `same`: the games that ask another game's questions, with that game. */
export interface OtherGames { filled: FilledGame[]; quiet: FilledGame[]; same: Array<{ key: string; name: string; as: string; asName: string }> }
/** Kick Off's old version asks the same bank: its questions stand under Kick Off. */
const HIDDEN: ReadonlySet<string> = new Set(['ranked']);
/** Pure: every other game, those that got something that day apart. */
export function otherGames(wrote: HarnessMade['games'], games: readonly HarnessGameLine[], day: string): OtherGames {
  const has = new Set(wrote.filter((g) => g.n > 0).map((g) => g.key));
  const rest = games.filter((g) => !g.sameAs && !HIDDEN.has(g.key) && !has.has(g.key)).map((g): FilledGame => ({ key: g.key, name: playName(g), n: g.made.find((d) => d.day === day)?.n ?? null, unit: g.unit }));
  rest.sort((a, b) => a.name.localeCompare(b.name));
  const same = games.flatMap((g) => (g.sameAs && !HIDDEN.has(g.key) ? [{ key: g.key, name: playName(g), as: g.sameAs, asName: playName({ key: g.sameAs, name: games.find((x) => x.key === g.sameAs)?.name ?? g.sameAs }) }] : []));
  return { filled: rest.filter((g) => g.n), quiet: rest.filter((g) => !g.n), same };
}
/** `known`: false while the other games are not read; `error` when they could not be. */
export const useOtherGames = (made: Pick<HarnessMade, 'games' | 'day'> | undefined): OtherGames & { known: boolean; error: unknown; retry: () => void } => {
  const { data, error, refetch } = useHarnessGameLines();
  return { ...(made && data ? otherGames(made.games, data.games, made.day) : { filled: [], quiet: [], same: [] }), known: Boolean(data), error: data ? null : error, retry: () => void refetch() };
};

/** The other games that got something that day, one click away. */
export function FilledStrip({ games, onPick }: { games: readonly FilledGame[]; onPick: (game: string) => void }) {
  if (!games.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5 text-[13px]">
      <span className="mr-1 text-slate-600">Also added to games that day:</span>
      {games.map((g) => (
        <button key={g.key} type="button" onClick={() => onPick(g.key)} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-900 hover:border-slate-400 focus-visible:outline-2 focus-visible:outline-brand">
          {g.name} <span className="font-normal tabular-nums text-slate-600">{some(g.n ?? 0, g.unit)}</span>
        </button>
      ))}
    </div>
  );
}

/** Pure: who puts its content in, and when it last ran: a program that finds no new question may still have added answers. */
export function filledBy(g: Pick<HarnessGameLine, 'makers' | 'lastMadeAt' | 'daysLeft'>, now: number): string {
  const own = g.makers.filter((m) => m.run !== 'person' && !m.onlyAnswers);
  const makers = own.filter((m) => m.state !== 'off').map((m) => (m.lastAt ? `${m.name} (last ran ${formatRelative(m.lastAt, now)})` : m.name));
  const answers = g.makers.filter((m) => m.onlyAnswers && m.state !== 'off').map((m) => m.name);
  return [
    makers.length ? `Made by: ${makers.join(', ')}.` : answers.length && !own.length ? '' : own.length ? 'Its maker is switched off.' : 'A person loads it.',
    answers.length ? `New right answers are added by: ${answers.join(', ')}.` : '',
    g.lastMadeAt ? `Last new one ${formatRelative(g.lastMadeAt, now)}.` : '',
    g.daysLeft !== null ? `${some(g.daysLeft, ['day', 'days'])} ready.` : '',
  ].filter(Boolean).join(' ');
}

/** One game no agent wrote for that day: who fills it, and what it asks. */
export function FilledGameList({ game, added, when, now, most, onGame }: { game: string; /** As the list counts it, so both say the same. */ added: number | null; /** "today", "on Mon 4 Jan". */ when: string; now: number; most?: number; onGame: (game: string) => void }) {
  const { data, error, refetch, isPlaceholderData } = useHarnessGameLine(game);
  if (!data) return error ? <LoadErrorState error={error} fallback="This game could not be loaded" onRetry={() => void refetch()} /> : <Loading />;
  return <FilledGameView game={data} added={added} when={when} now={now} most={most} waiting={isPlaceholderData} onGame={onGame} />;
}
export const Loading = () => <p className="flex items-center gap-2 px-4 py-6 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" /> Loading…</p>;

export function FilledGameView({ game, added, when, now, most, waiting, onGame }: { game: HarnessGameLineDetail; added: number | null; when: string; now: number; most?: number; waiting: boolean; onGame: (game: string) => void }) {
  const shelf = game.shelves.find((s) => s.key === game.first?.shelf);
  const group = shelf?.groups.find((g) => g.key === game.first?.group);
  const items = (game.first?.page.items ?? []).slice(0, most);
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 border-b border-slate-200 px-4 py-3">
        <div className="min-w-0 text-sm">
          <p className="font-semibold text-slate-950">{game.name}{added === null ? '' : added ? `: ${some(added, game.unit)} added ${when}` : `: nothing new ${when}`}</p>
          <p className="mt-0.5 text-slate-600">{filledBy(game, now)}</p>
        </div>
        <button type="button" onClick={() => onGame(game.key)} className="inline-flex items-center gap-1.5 rounded text-[13px] font-medium text-sky-700 hover:underline focus-visible:outline-2 focus-visible:outline-brand">Everything in {game.name}<ArrowRight className="h-3.5 w-3.5" aria-hidden /></button>
      </div>
      {items.length > 0 && shelf ? (
        <>
          <p className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-[12px] font-medium text-slate-600">What it asks now: {shelf.title}{group && `, ${group.name}`}</p>
          <ul>{items.map((i) => <ItemCard key={`${i.shelf ?? ''}:${i.id}`} item={i}><MarkItem game={game.key} shelf={i.shelf ?? shelf.key} item={i} maker={game.makers.map((m) => m.name).join(', ')} /></ItemCard>)}</ul>
        </>
      ) : waiting ? <Loading /> : <p className="px-4 py-5 text-sm text-slate-600">Its questions cannot be read here yet.</p>}
    </div>
  );
}
