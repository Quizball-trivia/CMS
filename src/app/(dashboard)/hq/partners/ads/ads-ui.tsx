'use client';

import { type ReactNode, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAdsOverview, useAdsPendingTopups } from '@/hooks/use-ads';
import { safeHex, safeUrl, usd } from '@/lib/ads';
import { DEPARTMENT_LOOK } from '@/lib/hq-departments';
import { cn } from '@/lib/utils';
import type { AdsCreativeSpec } from '@/types/ads';
import { CountPill, Hero, HeroStat, HQ_LABEL, HQ_PAGE } from '../../hq-ui';

// What the seven QuizBall Ads screens share: the hero with the business's numbers, the links between the
// screens, the confirmation every action goes through, and the board panel a creative is shown on.

export const ADS_ROOT = '/hq/partners/ads';
const look = DEPARTMENT_LOOK.partners;

const SCREENS: ReadonlyArray<{ href: string; label: string; badge?: 'queue' | 'leads' | 'topups' }> = [
  { href: ADS_ROOT, label: 'Review queue', badge: 'queue' },
  { href: `${ADS_ROOT}/inventory`, label: 'Inventory' },
  { href: `${ADS_ROOT}/advertisers`, label: 'Advertisers' },
  { href: `${ADS_ROOT}/leads`, label: 'Leads and proposals', badge: 'leads' },
  { href: `${ADS_ROOT}/invites`, label: 'Invite links' },
  { href: `${ADS_ROOT}/top-ups`, label: 'Top-ups', badge: 'topups' },
  { href: `${ADS_ROOT}/rate-card`, label: 'Rate card' },
];

/** The frame of every Ads screen: hero, the numbers of the business when asked for, and the links between screens. */
export function AdsFrame({ title, description, stats = false, children }: { title: string; description: ReactNode; /** Show the overview numbers in the hero. */ stats?: boolean; children: ReactNode }) {
  const pathname = usePathname();
  const overview = useAdsOverview();
  const topups = useAdsPendingTopups();
  const o = overview.data;
  const badges = { queue: o?.queueCount, leads: o?.newLeads, topups: topups.data?.length };
  const Icon = look.icon;
  return (
    <div className={HQ_PAGE}>
      <Hero eyebrow="Partners · QuizBall Ads" icon={<Icon className="size-7 shrink-0 opacity-90" aria-hidden />} title={title} description={description} glow={look.hex}>
        {stats && (
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 xl:grid-cols-6">
            <HeroStat label="Booked budgets" value={o ? usd(o.bookedCents) : overview.error ? '—' : '…'} note="held by open orders" />
            <HeroStat label="Spent, 30 days" value={o ? usd(o.spentCents30) : overview.error ? '—' : '…'} note="for counted impressions" />
            <HeroStat label="Board fill" value={o ? `${Math.round(o.boardSellThrough * 100)}%` : overview.error ? '—' : '…'} note="planned, next 7 days" />
            <HeroStat label="Waiting for review" value={o ? o.queueCount.toLocaleString('en-US') : overview.error ? '—' : '…'} tone={o && o.queueCount > 0 ? 'attention' : undefined} note="answer within one working day" />
            <HeroStat label="New leads" value={o ? o.newLeads.toLocaleString('en-US') : overview.error ? '—' : '…'} tone={o && o.newLeads > 0 ? 'attention' : undefined} note="custom requests not answered" />
            <HeroStat label="Advertisers" value={o ? o.advertisers.toLocaleString('en-US') : overview.error ? '—' : '…'} note="companies with an account" />
          </div>
        )}
      </Hero>

      <nav aria-label="QuizBall Ads screens" className="-mt-4 flex gap-1.5 overflow-x-auto pb-1">
        {SCREENS.map((s) => {
          const active = pathname === s.href;
          const n = s.badge ? badges[s.badge] : undefined;
          return (
            <Link
              key={s.href}
              href={s.href}
              aria-current={active ? 'page' : undefined}
              className={cn('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition', active ? 'border-slate-950 bg-slate-950 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50')}
            >
              {s.label}
              {n !== undefined && n > 0 && <CountPill n={n} tone="attention" />}
            </Link>
          );
        })}
      </nav>

      {children}
    </div>
  );
}

export function Loading({ what }: { what: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-slate-600" role="status">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading {what}…
    </div>
  );
}

const PILL_TONES = {
  good: 'bg-emerald-50 text-emerald-800',
  attention: 'bg-amber-50 text-amber-800',
  bad: 'bg-red-50 text-red-700',
  info: 'bg-sky-50 text-sky-800',
  neutral: 'bg-slate-100 text-slate-600',
} as const;
export function Pill({ tone = 'neutral', children }: { tone?: keyof typeof PILL_TONES; children: ReactNode }) {
  return <span className={cn('inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-medium', PILL_TONES[tone])}>{children}</span>;
}

// Table pieces, the same as the other HQ tables.
export const TH = `${HQ_LABEL} px-3 py-3 text-left sm:px-4`;
export const TD = 'px-3 py-2.5 sm:px-4';
export const FIELD = 'h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50';
export const SMALL_BUTTON = 'inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 text-[13px] font-medium text-slate-900 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-40';

/**
 * Whether what a dialog shows is what the server holds now. Opening a dialog starts a new read of its list:
 * `reading` until that read ends, `ok` when it succeeded, `failed` when it did not. After a failed read the list
 * still holds the older copy, which must not be passed off as current.
 */
export type Freshness = 'reading' | 'ok' | 'failed';

interface Readable<T> {
  isFetching: boolean;
  isError: boolean;
  refetch: () => Promise<{ isError: boolean; data: T | undefined }>;
}

/**
 * The read a dialog starts when it opens. `start()` reads the list again and remembers whether THAT read succeeded;
 * `freshness` is `ok` only after it did, and goes back to `failed` if a later read of the list fails. Retry is
 * `start` again. The promise gives the fresh list, or undefined when the read failed.
 */
export function useOpeningRead<T>(query: Readable<T>): { start: () => Promise<T | undefined>; freshness: Freshness } {
  const [read, setRead] = useState<'ok' | 'failed' | null>(null);
  const start = async () => {
    setRead(null);
    const result = await query.refetch();
    setRead(result.isError ? 'failed' : 'ok');
    return result.isError ? undefined : result.data;
  };
  const freshness: Freshness = query.isFetching || read === null ? 'reading' : read === 'ok' && !query.isError ? 'ok' : 'failed';
  return { start, freshness };
}

/** Every action that moves money or tells a company something goes through this: what happens, to whom, then yes or no. */
export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  destructive = false,
  busy,
  disabled = false,
  onConfirm,
  onClose,
  freshness,
  needsFresh = false,
  onRetry,
  children,
}: {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  busy: boolean;
  /** The form inside is not filled in yet. */
  disabled?: boolean;
  onConfirm: () => void;
  onClose: () => void;
  /** Set by dialogs that show or act on figures read from a list. */
  freshness?: Freshness;
  /** The action depends on those figures: it stays switched off until a fresh read has succeeded. */
  needsFresh?: boolean;
  /** Read the list again, after a failed read. */
  onRetry?: () => void;
  children?: ReactNode;
}) {
  const stale = needsFresh && freshness !== undefined && freshness !== 'ok';
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription asChild>
            <div className="space-y-2 text-sm leading-relaxed text-slate-600">{description}</div>
          </DialogDescription>
        </DialogHeader>
        {freshness === 'failed' && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] leading-relaxed text-red-800">
            <span className="min-w-0 flex-1">
              The latest figures could not be read, so what this screen holds may be out of date.{needsFresh ? ' This action stays switched off until they can be read.' : ''}
            </span>
            {onRetry && (
              <button type="button" onClick={onRetry} className="rounded-md border border-red-200 bg-white px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-100">
                Retry
              </button>
            )}
          </div>
        )}
        {children}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="button" variant={destructive ? 'destructive' : 'default'} onClick={onConfirm} disabled={busy || disabled || stale}>
            {busy && <Loader2 className="animate-spin" aria-hidden />}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// One LED panel of the stadium boards is 5.8 times as wide as it is high.
const PANEL_W = 580;
const PANEL_H = 100;

function PanelText({ text, bg, fg, label }: { text: string; bg: string; fg: string; label: string }) {
  const shown = text.trim().toUpperCase();
  // Condensed bold capitals are about half as wide as they are tall; a long line is squeezed to stay on the panel.
  const size = 58;
  const natural = shown.length * size * 0.52;
  const max = PANEL_W - 48;
  return (
    <svg viewBox={`0 0 ${PANEL_W} ${PANEL_H}`} className="block w-full rounded-md" role="img" aria-label={`${label}: ${shown || 'empty'}`}>
      <rect width={PANEL_W} height={PANEL_H} fill={bg} />
      {shown ? (
        <text
          x={PANEL_W / 2}
          y={PANEL_H / 2}
          dominantBaseline="central"
          textAnchor="middle"
          fill={fg}
          fontSize={size}
          fontWeight={800}
          fontStretch="condensed"
          fontFamily="'Barlow Condensed', 'Roboto Condensed', 'Arial Narrow', 'Helvetica Neue', Arial, sans-serif"
          textLength={natural > max ? max : undefined}
          lengthAdjust="spacingAndGlyphs"
        >
          {shown}
        </text>
      ) : (
        <text x={PANEL_W / 2} y={PANEL_H / 2} dominantBaseline="central" textAnchor="middle" fill={fg} fillOpacity={0.45} fontSize={20} fontFamily="Arial, sans-serif">
          no second line
        </text>
      )}
      {/* The gloss of an LED board, so the panel does not read as a flat button. */}
      <rect width={PANEL_W} height={PANEL_H} fill="url(#ads-panel-gloss)" />
      <defs>
        <linearGradient id="ads-panel-gloss" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.22" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/**
 * A creative as it goes on the boards: the brand panel and the second-line panel side by side, in the advertiser's
 * colours. When a finished image was uploaded, that image is what the boards show, so it is what is shown here.
 */
export function BoardPanels({ spec, imageUrl, className }: { spec: Partial<AdsCreativeSpec> | null | undefined; imageUrl?: string | null; className?: string }) {
  const bg = safeHex(spec?.bg, '#0B1430');
  const fg = safeHex(spec?.fg, '#FFFFFF');
  const image = safeUrl(imageUrl);
  return (
    <div className={cn('rounded-xl bg-[#060a16] p-2', className)}>
      {image ? (
        <div className="overflow-hidden rounded-md" style={{ aspectRatio: `${PANEL_W} / ${PANEL_H}`, background: bg }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- an advertiser's upload on the game's own storage, any size */}
          <img src={image} alt={`Uploaded board for ${spec?.text || 'this creative'}`} className="h-full w-full object-contain" />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-1.5">
          <PanelText text={spec?.text ?? ''} bg={bg} fg={fg} label="Brand panel" />
          <PanelText text={spec?.line ?? ''} bg={bg} fg={fg} label="Second-line panel" />
        </div>
      )}
    </div>
  );
}
