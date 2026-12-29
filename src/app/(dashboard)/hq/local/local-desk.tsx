'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ExternalLink,
  Globe,
  Loader2,
  Lock,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Panel } from '../hq-ui';
import { ToneMark, type Tone } from '../content/top';
import {
  CHECK_LABELS,
  CHECK_STATE_LABELS,
  COPY,
  GAME_LABELS,
  LEVEL_LABELS,
  REJECTION_REASONS,
  countryName,
} from './local-desk.copy';
import type {
  DeskLang,
  LocalDeskCreateOrderPayload,
  LocalDeskData,
  LocalDeskIdeaResult,
  LocalDeskOrder,
  LocalDeskReviewPayload,
  LocalDeskReviewResult,
  LocalDeskUndoResult,
  LocalNeed,
  MadeBatch,
  ReviewItem,
} from './local-desk.types';
import { PlayerPreviewCard } from './player-preview';

interface ConfirmedDecision {
  decisionId: string;
  item: ReviewItem;
  key: string;
  action: 'good' | 'change' | 'not_good';
  label: string;
  hardStop: boolean;
  reportedToCheckLine: boolean;
}

const itemKey = (item: Pick<ReviewItem, 'country' | 'game' | 'id'>) => `${item.country}:${item.game}:${item.id}`;

function checkTone(state: 'passed' | 'open' | 'failed'): Tone {
  if (state === 'passed') return 'good';
  if (state === 'failed') return 'bad';
  return 'soon';
}

function batchTone(status: MadeBatch['status']): Tone {
  if (status === 'live') return 'good';
  if (status === 'ready_off') return 'soon';
  return 'off';
}

export function LocalDesk({
  data,
  isFetchingCountry = false,
  onSelectCountry,
  onFetchNextPage,
  onReview,
  onUndoDecision,
  onCreateOrder,
  onCancelOrder,
  onCreateIdea,
  onConfirmIdea,
  onCancelIdea,
}: {
  data: LocalDeskData;
  isFetchingCountry?: boolean;
  onSelectCountry: (country: string) => void;
  onFetchNextPage?: () => Promise<unknown> | void;
  onReview: (itemId: string, body: LocalDeskReviewPayload) => Promise<LocalDeskReviewResult>;
  onUndoDecision: (decisionId: string) => Promise<LocalDeskUndoResult>;
  onCreateOrder: (body: LocalDeskCreateOrderPayload) => Promise<LocalDeskOrder>;
  onCancelOrder: (orderId: string) => Promise<{ id: string; state: 'cancelled' }>;
  onCreateIdea: (body: { prompt: string; country?: string }) => Promise<LocalDeskIdeaResult>;
  onConfirmIdea: (ideaId: string) => Promise<{ ideaId: string; status: 'ordered'; order: LocalDeskOrder }>;
  onCancelIdea: (ideaId: string) => Promise<{ ideaId: string; status: 'cancelled' }>;
}) {
  const [lang, setLang] = useState<DeskLang>('en');
  const t = COPY[lang];

  // Decision 6: counts come ONLY from the server (browser never adds or subtracts).
  const [serverCounts, setServerCounts] = useState({
    reviewTotal: data.reviewTotal,
    reviewCountsByCountry: data.reviewCountsByCountry,
    reviewedToday: data.reviewedToday,
  });
  // Current 20-card page from server; empties trigger onFetchNextPage while serverCounts.reviewTotal > 0.
  const [pageQueue, setPageQueue] = useState<ReviewItem[]>(data.reviewQueue);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);

  // B3 & B4: last server-confirmed decision stack (for Undo by immutable decisionId)
  const [confirmed, setConfirmed] = useState<ConfirmedDecision[]>([]);
  const [savingReview, setSavingReview] = useState<boolean>(false);
  const [undoing, setUndoing] = useState<boolean>(false);
  const [reviewAction, setReviewAction] = useState<'none' | 'change' | 'not_good'>('none');
  const [changeNote, setChangeNote] = useState<string>('');

  // Closed drawers below the primary card (zero clutter on load)
  const [needsOpen, setNeedsOpen] = useState<boolean>(false);
  const [ideaOpen, setIdeaOpen] = useState<boolean>(false);
  const [madeOpen, setMadeOpen] = useState<boolean>(false);

  // Step 3 orders
  const [orders, setOrders] = useState<LocalDeskOrder[]>(data.orders);
  const [nightlyCap, setNightlyCap] = useState(data.nightlyCap);
  const [orderingId, setOrderingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  // Step 4 idea
  const [ideaText, setIdeaText] = useState<string>('');
  const [ideaSubmitting, setIdeaSubmitting] = useState<boolean>(false);
  const [ideaResult, setIdeaResult] = useState<LocalDeskIdeaResult | null>(null);

  useEffect(() => {
    setOrders(data.orders);
    setNightlyCap(data.nightlyCap);
    setServerCounts({
      reviewTotal: data.reviewTotal,
      reviewCountsByCountry: data.reviewCountsByCountry,
      reviewedToday: data.reviewedToday,
    });
    setPageQueue(data.reviewQueue);
  }, [data]);

  // Decision 6C: leaving a country hides the undo bar and resets inline forms
  useEffect(() => {
    setReviewAction('none');
    setChangeNote('');
    setConfirmed([]);
  }, [data.selectedCountry]);

  const countryByCode = useMemo(
    () => new Map(data.countries.map((c) => [c.code, c])),
    [data.countries],
  );
  const activeCountry = countryByCode.get(data.selectedCountry) ?? data.countries[0];
  const activeCountryName = activeCountry ? countryName(activeCountry, lang) : data.selectedCountry.toUpperCase();

  const leftCount = serverCounts.reviewTotal;
  const doneTodayCount = serverCounts.reviewedToday;

  const currentItem = pageQueue[0] ?? null;
  const currentBlocked = Boolean(currentItem?.blockedReason);
  const nonGreenChecks = useMemo(
    () => (currentItem ? currentItem.checks.filter((ck) => ck.state !== 'passed') : []),
    [currentItem],
  );

  const countryNeeds = useMemo(
    () => data.needs.filter((n) => n.country === data.selectedCountry).slice(0, 5),
    [data.needs, data.selectedCountry],
  );
  const countryBatches = useMemo(
    () => data.madeBatches.filter((b) => b.country === data.selectedCountry),
    [data.madeBatches, data.selectedCountry],
  );

  const lastConfirmed = confirmed.find((d) => d.item.country === data.selectedCountry) ?? null;

  // B4 & Decision 6: wait for server YES, apply exact server counts, fetch next 20 cards if page runs out while more remain
  const submitReview = useCallback(
    async (
      action: 'good' | 'change' | 'not_good',
      opts?: { reason?: LocalDeskReviewPayload['reason']; note?: string; reasonLabel?: string },
    ) => {
      if (!currentItem || savingReview || undoing) return;
      const item = currentItem;
      const k = itemKey(item);
      setSavingReview(true);
      try {
        const res = await onReview(item.id, {
          game: item.game,
          market: item.country,
          action,
          ...(opts?.reason ? { reason: opts.reason } : {}),
          ...(opts?.note ? { note: opts.note } : {}),
        });
        const label =
          action === 'good'
            ? t.savedGood
            : action === 'change'
              ? t.savedChange
              : res.hardStop
                ? res.reportedToCheckLine
                  ? t.savedFactWrongLive
                  : t.savedFactWrongLocal
                : t.savedNotGood(opts?.reasonLabel ?? opts?.reason ?? '');

        const nextCounts = {
          ...res.reviewCountsByCountry,
          [res.market]: res.reviewTotal,
        };
        setServerCounts({
          reviewTotal: nextCounts[data.selectedCountry] ?? 0,
          reviewCountsByCountry: nextCounts,
          reviewedToday: res.reviewedToday,
        });
        let remainingInPage = 0;
        setPageQueue((prev) => {
          const next = prev.filter((c) => itemKey(c) !== k);
          remainingInPage = next.length;
          return next;
        });
        setConfirmed((prev) => [
          {
            decisionId: res.decisionId,
            item,
            key: k,
            action,
            label,
            hardStop: res.hardStop,
            reportedToCheckLine: res.reportedToCheckLine,
          },
          ...prev,
        ]);
        setReviewAction('none');
        setChangeNote('');
        if (res.hardStop) toast.error(label);
        else if (action === 'good') toast.success(label);
        else toast(label);

        // Decision 6: automatically load next page of 20 until really none are left!
        if (remainingInPage === 0 && (nextCounts[data.selectedCountry] ?? 0) > 0 && onFetchNextPage) {
          setLoadingMore(true);
          try {
            await onFetchNextPage();
          } finally {
            setLoadingMore(false);
          }
        }
      } catch (err) {
        const msg = (err as { message?: string } | null)?.message;
        toast.error(msg || t.saveFailed);
      } finally {
        setSavingReview(false);
      }
    },
    [currentItem, savingReview, undoing, onReview, onFetchNextPage, data.selectedCountry, t],
  );

  // B3, B4, Decision 6C & Decision 7: undo strictly by server-returned decisionId;
  // put the returned number at the decision's own country (`res.market`), never blindly onto another country.
  const handleUndo = useCallback(async () => {
    if (!lastConfirmed || undoing || savingReview) return;
    setUndoing(true);
    try {
      const res = await onUndoDecision(lastConfirmed.decisionId);
      const nextCounts = {
        ...res.reviewCountsByCountry,
        [res.market]: res.reviewTotal,
      };
      setServerCounts({
        reviewTotal: nextCounts[data.selectedCountry] ?? 0,
        reviewCountsByCountry: nextCounts,
        reviewedToday: res.reviewedToday,
      });
      setConfirmed((prev) => prev.filter((d) => d.decisionId !== lastConfirmed.decisionId));
      if (res.market === data.selectedCountry && lastConfirmed.item.country === data.selectedCountry) {
        setPageQueue((prev) => [
          lastConfirmed.item,
          ...prev.filter((c) => itemKey(c) !== lastConfirmed.key),
        ]);
      }
      setReviewAction('none');
      setChangeNote('');
      toast.success(t.undoDone);
    } catch (err) {
      const msg = (err as { message?: string } | null)?.message;
      toast.error(msg || t.undoFailed);
    } finally {
      setUndoing(false);
    }
  }, [lastConfirmed, undoing, savingReview, onUndoDecision, data.selectedCountry, t]);

  // Keyboard shortcuts for review card
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || savingReview || undoing) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && lastConfirmed) {
        e.preventDefault();
        void handleUndo();
        return;
      }
      if (!currentItem) return;
      if (reviewAction === 'not_good' && /^[1-6]$/.test(key)) {
        const reason = REJECTION_REASONS[Number(key) - 1];
        if (reason) {
          e.preventDefault();
          void submitReview('not_good', {
            reason: reason.id,
            reasonLabel: lang === 'ka' ? reason.labelKa : reason.label,
          });
        }
        return;
      }
      if (key === 'g' && !currentBlocked) {
        e.preventDefault();
        void submitReview('good');
      } else if (key === 'c') {
        e.preventDefault();
        setReviewAction((prev) => (prev === 'change' ? 'none' : 'change'));
      } else if (key === 'n') {
        e.preventDefault();
        setReviewAction((prev) => (prev === 'not_good' ? 'none' : 'not_good'));
      } else if (key === 'escape') {
        setReviewAction('none');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentItem, currentBlocked, reviewAction, lastConfirmed, savingReview, undoing, lang, submitReview, handleUndo]);

  // Step 3: real order creation & cancellation (confirmation ONLY after server yes)
  const handleMakeNeed = async (need: LocalNeed) => {
    if (!need.makerAvailable || orderingId) return;
    const pairKey = `${need.game}:${need.country}`;
    const usedPair = nightlyCap.usedByGameCountry[pairKey] ?? 0;
    const availPair = Math.max(0, nightlyCap.maxPerGameCountry - usedPair);
    const batchCount = Math.min(need.orderBatchMax, availPair, nightlyCap.remainingTotal);
    if (batchCount <= 0) {
      toast.error(t.nightlyCapLine(nightlyCap.usedTotal, nightlyCap.maxTotal, nightlyCap.maxPerGameCountry));
      return;
    }
    setOrderingId(need.id);
    try {
      const created = await onCreateOrder({
        game: need.game,
        market: need.country,
        count: batchCount,
        difficulty: 'mixed',
      });
      setOrders((prev) => [created, ...prev]);
      setNightlyCap((prev) => ({
        ...prev,
        usedTotal: prev.usedTotal + created.wanted,
        remainingTotal: Math.max(0, prev.remainingTotal - created.wanted),
        usedByGameCountry: {
          ...prev.usedByGameCountry,
          [pairKey]: (prev.usedByGameCountry[pairKey] ?? 0) + created.wanted,
        },
      }));
      toast.success(t.orderCreated(created.name));
    } catch (err) {
      const msg = (err as { message?: string } | null)?.message;
      toast.error(msg || t.orderFailed);
    } finally {
      setOrderingId(null);
    }
  };

  const handleCancelOrder = async (order: LocalDeskOrder) => {
    if (cancellingId || order.state === 'cancelled' || order.state === 'done') return;
    setCancellingId(order.id);
    try {
      await onCancelOrder(order.id);
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, state: 'cancelled' } : o)));
      if (order.nightDay === nightlyCap.nightDay) {
        const pairKey = `${order.game}:${order.market}`;
        setNightlyCap((prev) => ({
          ...prev,
          usedTotal: Math.max(0, prev.usedTotal - order.wanted),
          remainingTotal: Math.min(prev.maxTotal, prev.remainingTotal + order.wanted),
          usedByGameCountry: {
            ...prev.usedByGameCountry,
            [pairKey]: Math.max(0, (prev.usedByGameCountry[pairKey] ?? 0) - order.wanted),
          },
        }));
      }
      toast.success(t.orderCancelled);
    } catch (err) {
      const msg = (err as { message?: string } | null)?.message;
      toast.error(msg || t.orderFailed);
    } finally {
      setCancellingId(null);
    }
  };

  // Step 4: real "My own idea" endpoint
  const handleSubmitIdea = async () => {
    const prompt = ideaText.trim();
    if (prompt.length < 3 || ideaSubmitting) return;
    setIdeaSubmitting(true);
    try {
      const res = await onCreateIdea({ prompt, country: data.selectedCountry });
      setIdeaResult(res);
      if (!res.seatConnected) {
        toast(lang === 'ka' ? res.messageKa || t.ideaNoSeat : res.message || t.ideaNoSeat);
      }
    } catch (err) {
      const msg = (err as { message?: string } | null)?.message;
      toast.error(msg || t.orderFailed);
    } finally {
      setIdeaSubmitting(false);
    }
  };

  const handleConfirmIdea = async () => {
    if (!ideaResult || !ideaResult.plan || ideaSubmitting) return;
    setIdeaSubmitting(true);
    try {
      const res = await onConfirmIdea(ideaResult.id);
      setOrders((prev) => [res.order, ...prev]);
      const pairKey = `${res.order.game}:${res.order.market}`;
      setNightlyCap((prev) => ({
        ...prev,
        usedTotal: prev.usedTotal + res.order.wanted,
        remainingTotal: Math.max(0, prev.remainingTotal - res.order.wanted),
        usedByGameCountry: {
          ...prev.usedByGameCountry,
          [pairKey]: (prev.usedByGameCountry[pairKey] ?? 0) + res.order.wanted,
        },
      }));
      setIdeaResult(null);
      setIdeaText('');
      toast.success(t.orderCreated(res.order.name));
    } catch (err) {
      const msg = (err as { message?: string } | null)?.message;
      toast.error(msg || t.orderFailed);
    } finally {
      setIdeaSubmitting(false);
    }
  };

  const handleCancelIdea = async () => {
    if (!ideaResult || ideaSubmitting) return;
    setIdeaSubmitting(true);
    try {
      await onCancelIdea(ideaResult.id);
      setIdeaResult(null);
    } catch (err) {
      const msg = (err as { message?: string } | null)?.message;
      toast.error(msg || t.orderFailed);
    } finally {
      setIdeaSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-10">
      {/* Top strip: title, honest agent status (no fake toggles), EN / KA switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-slate-950">{t.pageTitle}</h1>
          <p className="mt-0.5 text-sm font-medium text-slate-700" data-testid="left-today-line">
            {t.leftToday(leftCount, doneTodayCount)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700">
            <ToneMark tone={data.agent.seatConnected ? 'good' : 'off'} />
            <span>
              {data.agent.seatConnected
                ? `${data.agent.seatLabel} · ${data.agent.weeklyUsed !== null ? `${data.agent.weeklyUsed}%` : t.usageNotKnown}`
                : lang === 'ka'
                  ? data.agent.seatLabelKa || t.agentNoAccount
                  : data.agent.seatLabel || t.agentNoAccount}
            </span>
          </span>

          <div role="group" aria-label="Page language" className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium">
            {(['en', 'ka'] as const).map((code) => (
              <button
                key={code}
                type="button"
                aria-pressed={lang === code}
                onClick={() => setLang(code)}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 transition-colors',
                  lang === code ? 'bg-slate-950 text-white' : 'text-slate-600 hover:text-slate-950',
                )}
              >
                {code === 'en' ? <Globe className="h-3.5 w-3.5" aria-hidden /> : null}
                {code === 'en' ? 'English' : 'ქართული'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* B5 & 6B: One country at a time; badge comes strictly from serverCounts (never stale fallback) */}
      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Country">
        {data.countries.map((c) => {
          const selected = c.code === data.selectedCountry;
          const pendingForC = serverCounts.reviewCountsByCountry[c.code] ?? 0;
          return (
            <button
              key={c.code}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                if (c.code !== data.selectedCountry) setConfirmed([]);
                onSelectCountry(c.code);
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                selected
                  ? 'border-slate-950 bg-slate-950 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:text-slate-950',
              )}
            >
              <span aria-hidden>{c.flag}</span>
              <span>{countryName(c, lang)}</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[11px] tabular-nums',
                  selected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600',
                )}
              >
                {pendingForC}
              </span>
            </button>
          );
        })}
      </div>

      {/* Owner live switch notice — strictly from server ownerLive */}
      {activeCountry && !activeCountry.ownerLive && (
        <p className="flex items-center gap-1.5 text-xs text-slate-600">
          <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden />
          {t.ownerOffOne(activeCountryName)}
        </p>
      )}

      {/* B3 & B4: Undo bar appears ONLY after server confirms a decision */}
      {lastConfirmed && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-800 shadow-xs"
        >
          <span className="min-w-0 flex-1">{lastConfirmed.label}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={undoing || savingReview}
            onClick={() => void handleUndo()}
            className="gap-1.5"
          >
            {undoing ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <RotateCcw className="h-3.5 w-3.5" aria-hidden />}
            {undoing ? t.undoing : t.undo}
          </Button>
        </div>
      )}

      {/* PRIMARY FOCUS: One card, three buttons */}
      {isFetchingCountry || loadingMore ? (
        <Panel className="py-12 text-center">
          <p className="inline-flex items-center gap-2 text-sm text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            {loadingMore ? t.loadingNextPage : t.loadingCountry}
          </p>
        </Panel>
      ) : !currentItem ? (
        <Panel className="py-10 text-center">
          <p className="text-base font-semibold text-slate-950">{t.reviewEmptyTitle}</p>
          <p className="mt-1 text-sm text-slate-600">{t.reviewEmptyBody}</p>
        </Panel>
      ) : (
        <Panel className="space-y-4">
          {currentBlocked && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-950">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden />
              <div>
                <p className="font-semibold">{t.blockedBannerTitle}</p>
                <p className="mt-0.5 text-xs text-red-900">
                  {lang === 'ka' ? currentItem.blockedReasonKa : currentItem.blockedReason}
                </p>
                <p className="mt-0.5 text-xs text-red-800">{t.blockedBannerHint}</p>
              </div>
            </div>
          )}

          {/* Player preview card (keyed by country:game:id per B5) */}
          <PlayerPreviewCard
            key={itemKey(currentItem)}
            item={currentItem}
            uiLang={lang}
            countryLabel={activeCountryName}
          />

          {/* Proof: full-width text on phone with source link cleanly underneath so text is never squeezed */}
          <div className="flex flex-col gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
            <p className="min-w-0 flex-1 leading-relaxed">
              <span className="font-semibold text-slate-900">{t.proofLabel}: </span>
              {currentItem.proof.quote}
            </p>
            {currentItem.proof.sourceUrl ? (
              <a
                href={currentItem.proof.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1 self-start font-medium text-slate-900 underline underline-offset-2 hover:text-slate-700 sm:self-auto"
              >
                {currentItem.proof.sourceTitle}
                <ExternalLink className="h-3 w-3" aria-hidden />
              </a>
            ) : (
              <span className="shrink-0 text-slate-500">{currentItem.proof.sourceTitle}</span>
            )}
          </div>

          {/* Non-green automatic checks only */}
          {nonGreenChecks.length > 0 ? (
            <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs">
              <p className="font-semibold text-slate-800">{t.checksAttention}</p>
              <ul className="space-y-1">
                {nonGreenChecks.map((ck) => (
                  <li key={ck.key} className="flex items-start gap-2 text-slate-700">
                    <ToneMark tone={checkTone(ck.state)} />
                    <span>
                      <span className="font-medium text-slate-900">
                        {ck.key}. {CHECK_LABELS[ck.key][lang]}
                      </span>{' '}
                      ({CHECK_STATE_LABELS[ck.state][lang]}): {ck.detail}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="flex items-center gap-1.5 text-xs text-emerald-700">
              <Check className="h-3.5 w-3.5" aria-hidden />
              {t.allChecksPassed}
            </p>
          )}

          {/* THE THREE BUTTONS — every single one calls the server; confirmation only after server yes */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Button
              type="button"
              disabled={savingReview || undoing || currentBlocked}
              onClick={() => void submitReview('good')}
              className="h-11 gap-1.5 bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {savingReview ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />}
              {savingReview ? t.saving : t.btnGood}
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={savingReview || undoing}
              aria-expanded={reviewAction === 'change'}
              onClick={() => setReviewAction((prev) => (prev === 'change' ? 'none' : 'change'))}
              className="h-11 gap-1.5 border-slate-300 text-slate-900"
            >
              {t.btnChange}
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={savingReview || undoing}
              aria-expanded={reviewAction === 'not_good'}
              onClick={() => setReviewAction((prev) => (prev === 'not_good' ? 'none' : 'not_good'))}
              className="h-11 gap-1.5 border-red-300 text-red-700 hover:bg-red-50 hover:text-red-800"
            >
              <X className="h-4 w-4" aria-hidden />
              {t.btnNotGood}
            </Button>
          </div>

          {/* Direct 1-tap "This fact is wrong" button on EVERY card (including red cards, per B2) */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
            <button
              type="button"
              disabled={savingReview || undoing}
              onClick={() =>
                void submitReview('not_good', {
                  reason: 'fact_wrong',
                  note: t.btnFactWrong,
                  reasonLabel: t.btnFactWrong,
                })
              }
              className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 underline underline-offset-2 hover:text-red-900 disabled:opacity-50"
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
              {t.btnFactWrong}
            </button>
            <span className="hidden text-[11px] text-slate-500 sm:inline">{t.reviewKeys}</span>
          </div>

          {/* Change: one-line note for the team */}
          {reviewAction === 'change' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (changeNote.trim().length >= 2) {
                  void submitReview('change', { note: changeNote.trim() });
                }
              }}
              className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:flex-row"
            >
              <input
                type="text"
                value={changeNote}
                onChange={(e) => setChangeNote(e.target.value)}
                placeholder={t.changePlaceholder}
                disabled={savingReview}
                className="h-10 flex-1 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                autoFocus
              />
              <Button
                type="submit"
                disabled={savingReview || changeNote.trim().length < 2}
                className="h-10 gap-1.5 bg-slate-950 text-white hover:bg-slate-800"
              >
                <Send className="h-3.5 w-3.5" aria-hidden />
                {t.changeSend}
              </Button>
            </form>
          )}

          {/* Not good: one-tap reason picker */}
          {reviewAction === 'not_good' && (
            <div className="space-y-2 rounded-lg border border-red-200 bg-red-50/60 p-3">
              <p className="text-xs font-semibold text-red-950">{t.notGoodPick}</p>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {REJECTION_REASONS.map((r, idx) => (
                  <button
                    key={r.id}
                    type="button"
                    disabled={savingReview}
                    onClick={() =>
                      void submitReview('not_good', {
                        reason: r.id,
                        note: lang === 'ka' ? r.labelKa : r.label,
                        reasonLabel: lang === 'ka' ? r.labelKa : r.label,
                      })
                    }
                    className={cn(
                      'flex items-center justify-between rounded-md border px-3 py-2 text-left text-xs font-medium transition-colors disabled:opacity-50',
                      r.hardStop
                        ? 'border-red-300 bg-white text-red-800 hover:bg-red-100'
                        : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-100',
                    )}
                  >
                    <span>{lang === 'ka' ? r.labelKa : r.label}</span>
                    <span className="ml-2 text-[11px] text-slate-400">{idx + 1}</span>
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-red-900/80">{t.factWrongNote}</p>
            </div>
          )}
        </Panel>
      )}

      {/* DRAWER 1: Step 3 — What we need & real nightly orders (5/game+country, 20/night) */}
      <Panel className="p-0">
        <button
          type="button"
          aria-expanded={needsOpen}
          onClick={() => setNeedsOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
        >
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-950">
              {t.needsTitle} · {activeCountryName} ({countryNeeds.length})
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              {t.nightlyCapLine(nightlyCap.usedTotal, nightlyCap.maxTotal, nightlyCap.maxPerGameCountry)}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-slate-600">
            {needsOpen ? t.hide : t.show}
            <ChevronDown className={cn('h-4 w-4 transition-transform', needsOpen && 'rotate-180')} aria-hidden />
          </span>
        </button>

        {needsOpen && (
          <div className="space-y-3 border-t border-slate-200 px-4 py-3">
            {countryNeeds.length === 0 ? (
              <p className="text-sm text-slate-600">{t.needsEmpty}</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {countryNeeds.map((need) => {
                  const pairKey = `${need.game}:${need.country}`;
                  const usedPair = nightlyCap.usedByGameCountry[pairKey] ?? 0;
                  const availBatch = Math.min(
                    need.orderBatchMax,
                    Math.max(0, nightlyCap.maxPerGameCountry - usedPair),
                    nightlyCap.remainingTotal,
                  );
                  const isOrdering = orderingId === need.id;
                  return (
                    <li key={need.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-950">
                          {lang === 'ka' ? need.gameNameKa : need.gameName} ·{' '}
                          <span className="text-slate-600">
                            {need.count} {lang === 'ka' ? need.unitKa : need.unit}
                          </span>
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600">{lang === 'ka' ? need.whyKa : need.why}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {lang === 'ka' ? need.whereKa : need.where} · {lang === 'ka' ? need.readyTimeKa : need.readyTime}
                        </p>
                      </div>
                      {need.makerAvailable ? (
                        <Button
                          type="button"
                          size="sm"
                          disabled={isOrdering || availBatch <= 0}
                          onClick={() => void handleMakeNeed(need)}
                          className="shrink-0 bg-slate-950 text-white hover:bg-slate-800 disabled:opacity-50"
                        >
                          {isOrdering ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
                          {t.makeBatch(Math.max(1, availBatch || need.orderBatchMax), lang === 'ka' ? need.unitKa : need.unit)}
                        </Button>
                      ) : (
                        <span className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-500">
                          {lang === 'ka' ? need.makerNoteKa || t.cannotStartFromHq : need.makerNote || t.cannotStartFromHq}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {orders.length > 0 && (
              <div className="border-t border-slate-200 pt-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">{t.ordersTitle}</p>
                <ul className="space-y-1.5">
                  {orders.slice(0, 10).map((o) => {
                    const stateText =
                      o.state === 'queued'
                        ? t.orderStateQueued
                        : o.state === 'running'
                          ? t.orderStateRunning
                          : o.state === 'done'
                            ? t.orderStateDone
                            : t.orderStateCancelled;
                    return (
                      <li
                        key={o.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="font-medium text-slate-900">{o.name}</span>{' '}
                          <span className="text-slate-600">
                            · {lang === 'ka' ? o.gameNameKa : o.gameName} ({o.wanted}) · {stateText}
                          </span>
                        </div>
                        {(o.state === 'queued' || o.state === 'running') && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={cancellingId === o.id}
                            onClick={() => void handleCancelOrder(o)}
                            className="h-7 px-2.5 text-xs"
                          >
                            {t.cancelOrder}
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
      </Panel>

      {/* DRAWER 2: Step 4 — My own idea (honest "Your agent has no AI account yet" when unconnected) */}
      <Panel className="p-0">
        <button
          type="button"
          aria-expanded={ideaOpen}
          onClick={() => setIdeaOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
        >
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-950">{t.ideaTitle}</p>
            <p className="mt-0.5 text-xs text-slate-600">
              {data.agent.seatConnected ? t.ideaPlaceholder : t.ideaNoSeat}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-slate-600">
            {ideaOpen ? t.hide : t.show}
            <ChevronDown className={cn('h-4 w-4 transition-transform', ideaOpen && 'rotate-180')} aria-hidden />
          </span>
        </button>

        {ideaOpen && (
          <div className="space-y-3 border-t border-slate-200 px-4 py-3">
            {!data.agent.seatConnected && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                <p className="font-semibold text-slate-900">{t.ideaNoSeat}</p>
                <p className="mt-0.5 text-slate-600">{t.ideaNoSeatHint}</p>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmitIdea();
              }}
              className="flex flex-col gap-2 sm:flex-row"
            >
              <input
                type="text"
                value={ideaText}
                onChange={(e) => setIdeaText(e.target.value)}
                placeholder={t.ideaPlaceholder}
                disabled={ideaSubmitting}
                className="h-10 flex-1 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
              />
              <Button
                type="submit"
                disabled={ideaSubmitting || ideaText.trim().length < 3}
                className="h-10 bg-slate-950 text-white hover:bg-slate-800"
              >
                {ideaSubmitting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
                {t.ideaSubmit}
              </Button>
            </form>

            {ideaResult && !ideaResult.seatConnected && (
              <p className="text-xs font-medium text-slate-700" role="status">
                {lang === 'ka' ? ideaResult.messageKa || t.ideaNoSeat : ideaResult.message || t.ideaNoSeat}
              </p>
            )}

            {ideaResult && ideaResult.seatConnected && ideaResult.plan && (
              <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                <p className="font-semibold text-slate-900">
                  {GAME_LABELS[ideaResult.plan.game][lang]} · {ideaResult.plan.count} ·{' '}
                  {LEVEL_LABELS[ideaResult.plan.difficulty][lang]}
                </p>
                <div>
                  <p className="font-medium text-slate-700">{t.ideaExamples}:</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-800">
                    {ideaResult.plan.examples.map((ex, idx) => (
                      <li key={idx}>{lang === 'ka' ? ex.ka : ex.en}</li>
                    ))}
                  </ul>
                </div>
                {ideaResult.plan.question && (
                  <p className="font-medium text-slate-900">{ideaResult.plan.question}</p>
                )}
                <div className="flex items-center gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    disabled={ideaSubmitting}
                    onClick={() => void handleConfirmIdea()}
                    className="bg-slate-950 text-white hover:bg-slate-800"
                  >
                    {t.ideaConfirm}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={ideaSubmitting}
                    onClick={() => void handleCancelIdea()}
                  >
                    {t.ideaCancel}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Panel>

      {/* DRAWER 3: B7 — What is made (strictly server numbers, zero invented numbers) */}
      <Panel className="p-0">
        <button
          type="button"
          aria-expanded={madeOpen}
          onClick={() => setMadeOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
        >
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-950">{t.madeTitle}</p>
            <p className="mt-0.5 text-xs text-slate-600">
              {t.madeSummary(
                data.madeSummary.liveDays,
                data.madeSummary.builtSwitchedOffDays,
                data.madeSummary.openQuestions,
                data.madeSummary.failedQuestions,
              )}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-slate-600">
            {madeOpen ? t.hide : t.show}
            <ChevronDown className={cn('h-4 w-4 transition-transform', madeOpen && 'rotate-180')} aria-hidden />
          </span>
        </button>

        {madeOpen && (
          <div className="border-t border-slate-200 px-4 py-3">
            {countryBatches.length === 0 ? (
              <p className="text-xs text-slate-600">0</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {countryBatches.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs first:pt-0 last:pb-0">
                    <span className="inline-flex items-center gap-2 font-medium text-slate-900">
                      <ToneMark tone={batchTone(b.status)} />
                      {lang === 'ka' ? b.titleKa : b.title}
                    </span>
                    <span className="text-slate-600">{lang === 'ka' ? b.daysLabelKa : b.daysLabel}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Panel>
    </div>
  );
}
