'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Dices, ImageOff, Loader2, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSimulateAuctionPack } from '@/hooks';
import { getErrorFeedback } from '@/lib/error-feedback';
import { cn } from '@/lib/utils';
import { AUCTION_PACK_BANDS, AUCTION_PACK_LINES, type AuctionPackBand, type AuctionPackDeal, type AuctionPackDealCard, type AuctionPackLine } from '@/types';
import { managerStyleName } from './auction-manager-styles';

const LINE_LABEL: Record<AuctionPackLine, string> = { GK: 'Goalkeepers', DEF: 'Defenders', MID: 'Midfielders', FWD: 'Forwards' };
const BAND_LABEL: Record<AuctionPackBand, string> = { superstar: 'Superstar', star: 'Star', good: 'Good', squad: 'Squad' };
const BAND_STYLE: Record<AuctionPackBand, string> = {
  superstar: 'border-amber-300 bg-amber-50 text-amber-800',
  star: 'border-violet-200 bg-violet-50 text-violet-700',
  good: 'border-blue-200 bg-blue-50 text-blue-700',
  squad: 'border-slate-200 bg-slate-50 text-slate-600',
};

function Face({ url, name }: { url: string | null; name: string }) {
  if (!url) {
    return <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-dashed border-slate-300 bg-slate-50 text-slate-400"><ImageOff className="h-4 w-4" /></span>;
  }
  return (
    // A picture may sit on any host an editor chose, so this is a plain image, not an optimised one.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={name} width={40} height={40} loading="lazy" className="h-10 w-10 shrink-0 rounded-md border border-slate-200 bg-slate-100 object-cover" />
  );
}

function DealCard({ card, order }: { card: AuctionPackDealCard; order: number }) {
  return (
    <div className={cn('flex items-center gap-2 rounded-lg border px-2 py-1.5', BAND_STYLE[card.band])} title={BAND_LABEL[card.band]}>
      <span className="w-5 shrink-0 text-right text-[11px] font-semibold tabular-nums opacity-60">{order}</span>
      <Face url={card.image_url} name={card.name} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-slate-900">{card.name}</span>
        <span className="block truncate text-[11px] text-slate-600">
          {[card.position, ...card.alt_positions.map((alt) => `(${alt})`)].filter(Boolean).join(' ')}
          {card.version ? ` · ${card.version === 'prime' ? 'Prime form' : 'Current form'}` : ''}
        </span>
      </span>
      <span className="shrink-0 text-lg font-black tabular-nums text-slate-900">{card.rating ?? '–'}</span>
    </div>
  );
}

function DealView({ deal }: { deal: AuctionPackDeal }) {
  const all = AUCTION_PACK_LINES.flatMap((line) => deal.lines[line].cards);
  const average = all.length > 0 ? all.reduce((sum, card) => sum + (card.rating ?? 0), 0) / all.length : 0;
  const perBand = (cards: readonly AuctionPackDealCard[], band: AuctionPackBand) => cards.filter((card) => card.band === band).length;
  return (
    <div className="space-y-4">
      {!deal.playable ? (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            This pack is too thin for a real match ({Object.entries(deal.shortfall).map(([line, count]) => `${line}: ${count} more`).join(', ')}).
            The deal below is what it could put up today.
          </span>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-700">
        <span><strong className="text-slate-900">{all.length}</strong> cards dealt</span>
        <span>average rating <strong className="text-slate-900">{average.toFixed(1)}</strong></span>
        {AUCTION_PACK_BANDS.map((band) => <span key={band}>{BAND_LABEL[band]} <strong className="text-slate-900">{perBand(all, band)}</strong></span>)}
      </div>
      {AUCTION_PACK_LINES.map((line) => {
        const dealt = deal.lines[line];
        return (
          <section key={line}>
            <div className="mb-1.5 flex flex-wrap items-baseline gap-x-3">
              <h4 className="text-sm font-bold text-slate-900">{LINE_LABEL[line]}</h4>
              <span className="text-xs text-slate-500">
                {dealt.cards.length} dealt of {dealt.ready} ready
                {' · '}
                {AUCTION_PACK_BANDS.map((band) => `${perBand(dealt.cards, band)}/${dealt.quota[band]} ${BAND_LABEL[band].toLowerCase()}`).join(', ')}
              </span>
            </div>
            {dealt.cards.length === 0 ? <p className="text-sm text-red-600">No card of this line can be dealt.</p> : (
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {dealt.cards.map((card, index) => <DealCard key={card.id} card={card} order={index + 1} />)}
              </div>
            )}
          </section>
        );
      })}
      <section>
        <div className="mb-1.5 flex flex-wrap items-baseline gap-x-3">
          <h4 className="text-sm font-bold text-slate-900">Managers</h4>
          <span className="text-xs text-slate-500">
            {deal.managers.in_play
              ? `Put up last, until each of the ${deal.managers.needed} seats has one`
              : `Not put up: a match needs ${deal.managers.needed} managers in this pack and it has ${deal.managers.cards.length}`}
            {' · '}
            <Link href="/auction/managers" className="font-medium text-slate-700 underline">Edit managers</Link>
          </span>
        </div>
        <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {deal.managers.cards.map((manager, index) => (
            <div key={manager.id} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5">
              <span className="w-5 shrink-0 text-right text-[11px] font-semibold tabular-nums text-slate-400">{index + 1}</span>
              <Face url={manager.image_url} name={manager.name} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-slate-900">{manager.name}</span>
                <span className="block truncate text-[11px] text-slate-600">{managerStyleName(manager.style)}</span>
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/**
 * Deals the pack the way a match is dealt it, as often as the editor likes.
 * Nothing is saved: this is for seeing what players a table would be offered.
 */
export function PackDealPanel({ packId }: { packId: string }) {
  const simulate = useSimulateAuctionPack(packId);
  const [seed, setSeed] = useState('');
  const deal = simulate.data;

  const run = (withSeed?: string) => simulate.mutate(withSeed, {
    onSuccess: (result) => setSeed(result.seed),
    onError: (error) => {
      const feedback = getErrorFeedback(error, 'Could not deal the pack');
      toast.error(feedback.title, { description: feedback.description });
    },
  });

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h3 className="text-base font-bold text-slate-900">Deal a match</h3>
          <p className="text-sm text-slate-500">
            Deals this pack exactly as a match would be dealt it: the same deck rules, and for a player with two cards the one that match drew.
            Each line is listed in an order its cards could come up. In a real match the table decides how many are sold, so the last few of a line may never be put up. Nothing is saved.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="h-9 w-56 font-mono text-xs"
            value={seed}
            onChange={(event) => setSeed(event.target.value)}
            placeholder="Deal code (optional)"
            title="Every deal has a code. Paste one to see that same deal again."
            maxLength={80}
          />
          <Button variant="outline" disabled={simulate.isPending || seed.trim() === ''} onClick={() => run(seed.trim())} title="Show the deal this code belongs to">
            <RotateCcw className="h-4 w-4" /> Replay
          </Button>
          <Button disabled={simulate.isPending} onClick={() => run()}>
            {simulate.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Dices className="h-4 w-4" />}
            {deal ? 'Deal again' : 'Deal a match'}
          </Button>
        </div>
      </div>
      {deal ? <DealView deal={deal} /> : null}
    </div>
  );
}
