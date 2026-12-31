'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatRelative } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { AskCategory, AskContentBody, AskedContent, ContentDesk, ContentOffer } from '@/types';
import { errorMessage, Panel } from '../hq-ui';
import { isShown, listed } from './play';
import { isRunning, useAskCategories, useAskForContent, useSentBefore } from './use-desk';

// One window to ask for content: which game, for whom, what and how much. And the list of what was asked for.

type Difficulty = NonNullable<AskContentBody['difficulty']>;
export interface AskStart { game?: string; market?: string; category?: { id: string; name: string }; about?: string; amount?: number; difficulty?: Difficulty }
const HARD: ReadonlyArray<readonly [Difficulty, string]> = [['mixed', 'Mixed'], ['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']];
const FIELD = 'h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-brand';

const KINDS = [
  { kind: 'questions', title: 'New questions' },
  { kind: 'days', title: 'Days about a country' },
  { kind: 'people', title: 'Footballers' },
  { kind: null, title: 'Nothing to ask for' },
] as const;

/** Pure: the games players can open, by what can be asked for in them, in the order of the page. `also`: the hidden game the window was opened for. */
export function askGroups(desk: Pick<ContentDesk, 'games'>, also?: string): Array<{ title: string; games: Array<{ key: string; name: string }> }> {
  const games = Object.entries(desk.games).filter(([key]) => isShown(key) || key === also);
  return KINDS.map(({ kind, title }) => ({ title, games: games.filter(([, g]) => g.offer.kind === kind).map(([key, g]) => ({ key, name: g.name })) })).filter((g) => g.games.length > 0);
}

/** Pure: the countries of an offer, those with the most left first. */
export function marketsOf(offer: ContentOffer, all: ContentDesk['markets']): Array<{ code: string; name: string; left: number | null }> {
  if (!offer.markets) return all.map((m) => ({ ...m, left: null }));
  return all.flatMap((m) => { const has = offer.markets!.find((x) => x.market === m.code); return has ? [{ ...m, left: has.left }] : []; });
}

/** Pure: the categories somebody can choose: the country's own first; one that only another country sees is left out. */
export function categoriesFor(all: readonly AskCategory[], market: string | null): { own: AskCategory[]; others: AskCategory[] } {
  const open = all.filter((c) => !c.only || c.home === market);
  return { own: open.filter((c) => market !== null && c.home === market), others: open.filter((c) => market === null || c.home !== market) };
}

function Choice<T extends string | number>({ label, options, value, onPick }: { label: string; options: ReadonlyArray<readonly [T, string]>; value: T; onPick: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="grid gap-1.5">
      <p className="text-sm font-medium">{label}</p>
      <div className="flex rounded-lg bg-slate-100 p-0.5">
        {options.map(([key, text]) => (
          <button key={key} type="button" aria-pressed={value === key} onClick={() => onPick(key)} className={cn('h-9 flex-1 rounded-md px-2 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-brand', value === key ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-950')}>{text}</button>
        ))}
      </div>
    </div>
  );
}

/** Closes the window when the order it waits for has arrived, also one that was sent before the window was opened again. One for each order: another one that went well before says nothing about this one. */
function CloseWhenSent({ status, onShow, onClose }: { status: string; onShow: () => void; onClose: () => void }) {
  const waited = useRef(false);
  useEffect(onShow, [onShow]);
  useEffect(() => {
    if (waited.current && status === 'success') onClose();
    waited.current = status === 'pending';
  }, [status, onClose]);
  return null;
}

/** `onReadAgain`: set when `desk` could not be read again, so nothing can be sent before it is. */
export function AskForContent({ desk, start, onClose, onReadAgain }: { desk: ContentDesk; start: AskStart; onClose: () => void; onReadAgain?: () => void }) {
  const groups = askGroups(desk, start.game);
  const [game, setGame] = useState([start.game, 'zone-match'].find((g) => g && desk.games[g]) ?? groups[0]?.games[0]?.key ?? '');
  const [market, setMarket] = useState(start.market ?? '');
  const [about, setAbout] = useState(start.about ?? '');
  const [typed, setTyped] = useState(false);
  const [category, setCategory] = useState(start.category?.id ?? '');
  const [amount, setAmount] = useState<number | null>(start.amount ?? null);
  const [difficulty, setDifficulty] = useState<Difficulty>(start.difficulty ?? 'mixed');
  const { ask } = useAskForContent();
  /** The order the window shows now: only that one closes it. */
  const onScreen = useRef('');
  const sentBefore = useSentBefore();
  const offer = desk.games[game]?.offer;
  const list = useAskCategories(offer?.order ?? null);
  if (!offer) return null;

  // The topic a button brought speaks of its country, and of the category if it brought one, so it goes with them. The person's own words stay.
  const dropTopic = () => { if (!typed) setAbout(''); };
  const markets = marketsOf(offer, desk.markets);
  // Days are about one country; everything else can also be for everybody.
  const needsMarket = offer.kind === 'days';
  const place = markets.find((m) => m.code === market) ?? null;
  const missing = market !== '' && !place;
  const amounts = offer.amounts.filter((a) => place?.left == null || a <= place.left);
  const many = amount !== null && amounts.includes(amount) ? amount : amounts[Math.min(1, amounts.length - 1)] ?? 0;
  const unit = offer.unit[many === 1 ? 0 : 1];
  // A country's questions for the solo games have a place of their own.
  const takesCategory = offer.kind === 'questions' && !(offer.alone && place);
  const cats = categoriesFor(list.data?.categories ?? [], place?.code ?? null);
  const known = [...cats.own, ...cats.others].some((c) => c.id === category);
  // The category a button brought stays chosen for its country while the list is not there. The list has the last word.
  const brought = start.category?.id === category && !known && !list.data && market === (start.market ?? '') ? start.category : null;
  const picked = takesCategory && (known || brought) ? category : '';
  // One that was chosen and cannot be for this country is not swapped for another without a word.
  const dropped = takesCategory && category !== '' && !picked && !list.isPending && !list.isError;
  const needsCategory = takesCategory && (cats.own.length === 0 || dropped);
  const needs = offer.kind === null ? null
    : missing || (needsMarket && !place) ? 'Choose a country first.'
      : dropped ? `The category you had is not for ${place?.name ?? 'everybody'}. Choose another one.`
        : listed([offer.words && about.trim().length < 3 && 'write what it should be about', needsCategory && !picked && !list.isError && 'choose a category'].filter((x) => x !== false)).replace(/^(.)(.*)$/, (_, a: string, b: string) => `${a.toUpperCase()}${b}.`) || null;
  const unread = onReadAgain ? { says: 'What can be asked for could not be read just now.', again: onReadAgain }
    : takesCategory && list.isError ? { says: 'The categories could not be read just now.', again: () => void list.refetch() } : null;
  // A category is sent only once the list says it still can be asked for.
  const checked = offer.kind !== 'questions' || !picked || Boolean(list.data);
  const body: AskContentBody = { game, market: place?.code ?? null, amount: many, ...(offer.words && { about: about.trim() }), ...(offer.kind === 'questions' && { difficulty, ...(picked && { categoryId: picked }) }) };
  const order = JSON.stringify(body);
  const status = sentBefore.statusOf(body);
  const going = ask.isPending || status === 'pending';
  const ready = offer.kind !== null && many > 0 && needs === null && !unread && checked && !going;
  const send = () => { if (!sentBefore.isGoing(body)) ask.mutate(body, { onSuccess: () => { if (onScreen.current === order) onClose(); } }); };
  const option = (m: { code: string; name: string; left: number | null }) => <option key={m.code} value={m.code}>{m.name}{m.left !== null && ` (${m.left} ${m.left === 1 ? 'day' : 'days'} possible)`}</option>;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto pb-0 sm:max-w-lg" onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}>
        <CloseWhenSent key={order} status={status} onShow={() => { onScreen.current = order; }} onClose={onClose} />
        <DialogHeader className="pr-6 text-left">
          <DialogTitle>Ask for content</DialogTitle>
          <DialogDescription>Say what you want. Our agents make it, check it and put it into the game.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className={cn('grid gap-4', offer.kind !== null && 'sm:grid-cols-2')}>
            <div className="grid content-start gap-1.5">
              <Label htmlFor="ask-game">Game</Label>
              <select id="ask-game" value={game} onChange={(e) => { setGame(e.target.value); if (start.category) dropTopic(); setCategory(''); setAmount(null); }} className={FIELD}>
                {groups.map((g) => <optgroup key={g.title} label={g.title}>{g.games.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</optgroup>)}
              </select>
            </div>
            {offer.kind !== null && (
              <div className="grid content-start gap-1.5">
                <Label htmlFor="ask-market">{needsMarket ? 'About which country' : 'Which players get it'}</Label>
                <select id="ask-market" value={missing ? '' : market} onChange={(e) => { setMarket(e.target.value); dropTopic(); setAmount(null); }} className={FIELD}>
                  <option value="" disabled={needsMarket}>{needsMarket ? 'Choose a country' : 'Players in all countries'}</option>
                  {markets.map(option)}
                </select>
              </div>
            )}
          </div>
          {offer.words && (
            <div className="grid gap-1.5">
              <Label htmlFor="ask-about">What it is about</Label>
              <Textarea id="ask-about" rows={3} maxLength={300} value={about} onChange={(e) => { setAbout(e.target.value); setTyped(true); }} placeholder={offer.kind === 'people' ? 'Goalkeepers of the nineties. In your own words.' : 'A country, a club, a player, a year. In your own words.'} />
            </div>
          )}
          {takesCategory && (
            <div className="grid gap-1.5">
              <Label htmlFor="ask-category">Category{!needsCategory && ' (optional)'}</Label>
              <select id="ask-category" value={picked} onChange={(e) => { setCategory(e.target.value); if (start.category) dropTopic(); }} className={FIELD}>
                <option value="" disabled={needsCategory}>{list.isPending ? 'Loading…' : needsCategory ? 'Choose a category' : 'Let the agents choose'}</option>
                {brought && <option value={brought.id}>{brought.name}</option>}
                {cats.own.length > 0 && <optgroup label={`About ${place!.name}`}>{cats.own.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>}
                {cats.others.length > 0 && <optgroup label={cats.own.length ? 'All others' : 'Categories'}>{cats.others.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>}
              </select>
            </div>
          )}
          {amounts.length > 0 && (!needsMarket || place) && (
            <div className={cn('grid gap-4', offer.kind === 'questions' && 'sm:grid-cols-2')}>
              <Choice label={`How many ${offer.unit[1]}`} options={amounts.map((a) => [a, String(a)] as const)} value={many} onPick={setAmount} />
              {offer.kind === 'questions' && <Choice label="How hard" options={HARD} value={difficulty} onPick={setDifficulty} />}
            </div>
          )}
          <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-[13px] leading-relaxed text-slate-700">
            {offer.says}{missing && offer.kind !== null && ` Nothing about ${desk.markets.find((m) => m.code === market)?.name ?? 'this country'} is left for this game.`}
          </p>
        </div>
        {ask.error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">{errorMessage(ask.error, 'It was not sent. Ask again.')}</p>}
        <DialogFooter className="sticky bottom-0 -mx-6 items-center border-t border-slate-200 bg-background px-6 py-4 max-sm:flex-row max-sm:flex-wrap max-sm:py-3 max-sm:[&>button]:flex-1 max-sm:[&>p]:w-full">
          {offer.kind !== null && unread
            ? <p id="ask-unread" role="alert" className="text-[13px] text-red-700 sm:mr-auto">{unread.says} <button type="button" onClick={unread.again} className="rounded font-medium underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-brand">Retry</button></p>
            : (needs || going) && <p id="ask-needs" className="text-[13px] text-slate-600 sm:mr-auto">{going ? 'This is being sent now.' : needs}</p>}
          <Button variant="outline" onClick={onClose}>{offer.kind === null ? 'Close' : 'Cancel'}</Button>
          {offer.kind !== null && <Button disabled={!ready} aria-describedby={unread ? 'ask-unread' : needs || going ? 'ask-needs' : undefined} onClick={send}>{going && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />}Make {many || ''} {unit}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const STATUS: Record<AskedContent['status'], [string, string]> = { planned: ['Starts soon', 'text-slate-700'], writing: ['Being made', 'text-emerald-700'], done: ['Finished', 'text-slate-600'], cancelled: ['Cancelled', 'text-slate-500'] };
const SHOWN = 4;
const shortDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Pure: made, not in the game yet. */
const onWay = (a: Pick<AskedContent, 'made' | 'ready' | 'out'>): number => Math.max(0, a.made - a.ready - a.out);
/** Pure: asked for and never written, once nobody works on it any more. */
export const notWritten = (a: Pick<AskedContent, 'made' | 'wanted' | 'status'>): number => (a.status === 'done' ? Math.max(0, a.wanted - a.made) : 0);
/** Pure: how far it is, in two or three words. */
export const statusOf = (a: Pick<AskedContent, 'kind' | 'status' | 'ready' | 'wanted'>): string => (a.status !== 'done' || a.ready >= a.wanted ? STATUS[a.status][0] : a.kind === 'questions' ? `Finished: ${a.ready} of ${a.wanted}` : `No more found: ${a.ready} of ${a.wanted}`);
/** Pure: what was asked for, in one line a person reads. */
export const askedTitle = (a: AskedContent, country: string | null): string => (a.kind === 'days' ? `${a.wanted} ${a.unit[a.wanted === 1 ? 0 : 1]} about ${country ?? 'a country'}` : a.about);

/** Pure: without the orders that only tried the machine. */
export const realOrders = (asked: readonly AskedContent[]): AskedContent[] => asked.filter((a) => !/\btest order\b/i.test(a.by ?? ''));
export function AskedList({ asked, desk, now, hideCountry = false }: { asked: readonly AskedContent[]; desk: Pick<ContentDesk, 'markets' | 'games'>; now: number; hideCountry?: boolean }) {
  const [all, setAll] = useState(false);
  const { cancel } = useAskForContent();
  const list = [...asked].sort((a, b) => Number(isRunning(b)) - Number(isRunning(a)) || b.at.localeCompare(a.at));
  return (
    <Panel className="overflow-hidden">
      <ul className="divide-y divide-slate-100">
        {(all ? list : list.slice(0, SHOWN)).map((a) => {
          const country = a.market && (desk.markets.find((m) => m.code === a.market)?.name ?? a.market);
          return (
            <li key={a.id} className="grid items-center gap-x-5 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_13rem_9rem]">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-950 [overflow-wrap:anywhere]">{askedTitle(a, country)}</p>
                <p className="text-[13px] text-slate-600">{[a.game === 'quiz' ? 'The quiz games' : desk.games[a.game]?.name ?? a.game, !hideCountry && a.kind !== 'days' && (country ? `for ${country}` : 'for all countries'), a.category !== country && a.category, a.by && `asked by ${a.by}`, formatRelative(a.at, now)].filter(Boolean).join(' · ')}</p>
              </div>
              <div>
                <div className="flex h-2 gap-[2px] overflow-hidden rounded-full bg-slate-100" aria-hidden>
                  <span className="bg-emerald-600" style={{ width: `${(100 * a.ready) / Math.max(1, a.wanted)}%` }} />
                  <span className="bg-emerald-300" style={{ width: `${(100 * onWay(a)) / Math.max(1, a.wanted)}%` }} />
                </div>
                <p className="mt-1 text-[13px] tabular-nums text-slate-700">{a.ready} of {a.wanted} {a.kind === 'questions' ? 'in the game' : 'ready'}{onWay(a) > 0 && <span className="text-slate-600">, {onWay(a)} {a.kind === 'days' ? 'on the way' : 'being checked'}</span>}{a.out > 0 && <span className="text-slate-600">, {a.out} removed</span>}{notWritten(a) > 0 && <span className="text-slate-600">, {notWritten(a)} {a.kind === 'questions' ? 'not written' : 'not found'}</span>}{a.days.length > 0 && <span className="text-slate-600">, for {a.days.slice(0, 5).map(shortDay).join(', ')}</span>}{a.plain > 0 && <span className="text-slate-700">. {a.plain === a.wanted ? 'Ordinary' : `${a.plain} of them ordinary`}: nothing about {country ?? 'the country'} was left</span>}</p>
              </div>
              <div className="flex items-center justify-between gap-2 text-[13px]">
                <span className={cn('font-medium', STATUS[a.status][1])}>{statusOf(a)}</span>
                {isRunning(a) && <button type="button" aria-label={`Cancel: ${askedTitle(a, country)}`} disabled={cancel.isPending} onClick={() => cancel.mutate(a.id, { onSuccess: () => toast.success('Cancelled. What is made already stays.'), onError: (e) => toast.error(errorMessage(e, 'Could not cancel it')) })} className="rounded px-1 py-1 text-slate-600 underline underline-offset-2 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-brand">Cancel</button>}
              </div>
            </li>
          );
        })}
      </ul>
      {asked.length > SHOWN && <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="w-full border-t border-slate-100 px-4 py-2.5 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">{all ? 'Show fewer' : `Show all ${asked.length}`}</button>}
    </Panel>
  );
}
