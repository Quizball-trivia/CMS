'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatRelative } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { CountryGame, CountryOrder, CountryOrderBody } from '@/types';
import { errorMessage, Panel } from '../hq-ui';
import { useCountryGame, useCountryOrder } from './use-countries';

// Countries: questions asked for one country, and how far they are.

export interface OrderStart { game: CountryOrderBody['game']; category?: { id: string; name: string } }
const GAMES: ReadonlyArray<{ key: CountryOrderBody['game']; label: string; note: string; from: string }> = [
  { key: 'kick-off', label: 'Kick Off', note: 'The match with categories', from: 'zone-match' },
  { key: 'quiz', label: 'The other quiz games', note: 'Friendly Kickoff, Party Quiz, Free Kicks, Daily Challenges', from: 'ranked' },
];
const HARD = [['mixed', 'Mixed'], ['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']] as const;
const COUNTS = [10, 20, 40] as const;
const FIELD = 'h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-brand';

function Choice<T extends string | number>({ label, options, value, onPick }: { label: string; options: ReadonlyArray<readonly [T, string]>; value: T; onPick: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-lg bg-slate-100 p-0.5">
      {options.map(([key, text]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onPick(key)} className={cn('h-9 flex-1 rounded-md px-2 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-brand', value === key ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-950')}>{text}</button>
      ))}
    </div>
  );
}

export function OrderForCountry({ market, name, place, days, start, onClose }: { market: string; name: string; /** "Argentina" in a sentence. */ place: string; days: number; start: OrderStart; onClose: () => void }) {
  const [game, setGame] = useState(start.game);
  const [about, setAbout] = useState('');
  const [category, setCategory] = useState(start.category?.id ?? '');
  const [difficulty, setDifficulty] = useState<NonNullable<CountryOrderBody['difficulty']>>('mixed');
  const [count, setCount] = useState<number>(20);
  const { order } = useCountryOrder(market);
  const from = GAMES.find((g) => g.key === game)!.from;
  const rows: CountryGame['rows'] = useCountryGame(market, from, days).data?.rows ?? [];
  const byName = [...rows].sort((a, b) => a.name.localeCompare(b.name));
  const groups = [[`About ${place}`, byName.filter((r) => r.home === market)], ['All others', byName.filter((r) => r.home !== market)]] as const;
  // The category a row's button brought is there before its list is.
  const missing = start.category && category === start.category.id && !rows.some((r) => r.key === category) ? start.category : null;
  const ready = about.trim().length >= 3 && !order.isPending;
  const send = () =>
    order.mutate({ about: about.trim(), game, difficulty, count, ...(category && { categoryId: category }) }, {
      onSuccess: () => { toast.success(`Ordered for ${name}. The agents start within a few minutes.`); onClose(); },
      onError: (e) => toast.error(errorMessage(e, 'The order was not sent. Try again.')),
    });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Make questions for {place}</DialogTitle>
          <DialogDescription>The agents write them, check every fact, translate them into 12 languages and put them into the game.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="country-about">What should they be about?</Label>
            <Textarea id="country-about" autoFocus rows={3} maxLength={300} value={about} onChange={(e) => setAbout(e.target.value)} placeholder="A club, a derby, a player, a year. In your own words." />
          </div>
          <div role="radiogroup" aria-label="For which games" className="grid gap-2 sm:grid-cols-2">
            {GAMES.map((g) => (
              <button key={g.key} type="button" role="radio" aria-checked={game === g.key} onClick={() => { if (g.key !== game) { setGame(g.key); setCategory(''); } }} className={cn('rounded-lg border px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-brand', game === g.key ? 'border-slate-950 ring-1 ring-slate-950' : 'border-slate-300 hover:border-slate-500')}>
                <span className="block text-sm font-semibold text-slate-950">{g.label}</span>
                <span className="block text-[13px] leading-snug text-slate-600">{g.note}</span>
              </button>
            ))}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="country-category">Category</Label>
            <select id="country-category" value={category} onChange={(e) => setCategory(e.target.value)} className={FIELD}>
              <option value="">Let HQ choose</option>
              {missing && <option value={missing.id}>{missing.name}</option>}
              {groups.map(([title, list]) => list.length > 0 && <optgroup key={title} label={title}>{list.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</optgroup>)}
            </select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5"><p className="text-sm font-medium">How many</p><Choice label="How many" options={COUNTS.map((c) => [c, String(c)] as const)} value={count} onPick={setCount} /></div>
            <div className="grid gap-1.5"><p className="text-sm font-medium">How hard</p><Choice label="How hard" options={HARD} value={difficulty} onPick={setDifficulty} /></div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!ready} onClick={send}>{order.isPending && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />}Make {count} questions</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const STATUS: Record<CountryOrder['status'], [string, string]> = { planned: ['Starts soon', 'text-slate-700'], writing: ['Being made', 'text-emerald-700'], done: ['Finished', 'text-slate-600'], cancelled: ['Cancelled', 'text-slate-500'] };
const SHOWN = 4;
export function CountryOrders({ market, orders, now }: { market: string; orders: readonly CountryOrder[]; now: number }) {
  const [all, setAll] = useState(false);
  const { cancel } = useCountryOrder(market);
  const running = (o: CountryOrder) => o.status === 'planned' || o.status === 'writing';
  const list = [...orders].sort((a, b) => Number(running(b)) - Number(running(a)) || b.at.localeCompare(a.at));
  return (
    <Panel className="overflow-hidden">
      <ul className="divide-y divide-slate-100">
        {(all ? list : list.slice(0, SHOWN)).map((o) => (
          <li key={o.id} className="grid items-center gap-x-5 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_13rem_9rem]">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-950 [overflow-wrap:anywhere]">{o.about}</p>
              <p className="text-[13px] text-slate-600">{[GAMES.find((g) => g.key === o.game)?.label ?? o.game, o.category, o.by && `asked by ${o.by}`, formatRelative(o.at, now)].filter(Boolean).join(' · ')}</p>
            </div>
            <div>
              <div className="flex h-2 gap-[2px] overflow-hidden rounded-full bg-slate-100" aria-hidden>
                <span className="bg-emerald-600" style={{ width: `${(100 * o.live) / Math.max(1, o.wanted)}%` }} />
                <span className="bg-sky-300" style={{ width: `${(100 * Math.max(0, o.made - o.live - o.out)) / Math.max(1, o.wanted)}%` }} />
              </div>
              <p className="mt-1 text-[13px] tabular-nums text-slate-700">{o.live} of {o.wanted} in the game{o.out > 0 && <span className="text-slate-600">, {o.out} out</span>}</p>
            </div>
            <div className="flex items-center justify-between gap-2 text-[13px]">
              <span className={cn('font-medium', STATUS[o.status][1])}>{STATUS[o.status][0]}</span>
              {running(o) && <button type="button" disabled={cancel.isPending} onClick={() => cancel.mutate(o.id, { onSuccess: () => toast.success('Order cancelled'), onError: (e) => toast.error(errorMessage(e, 'Could not cancel it')) })} className="rounded px-1 py-1 text-slate-600 underline underline-offset-2 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-brand">Cancel</button>}
            </div>
          </li>
        ))}
      </ul>
      {orders.length > SHOWN && <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="w-full border-t border-slate-100 px-4 py-2.5 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">{all ? 'Show fewer' : `Show all ${orders.length}`}</button>}
    </Panel>
  );
}
