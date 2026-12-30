'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  PLAIN_FAIL_REASONS,
  REJECTION_REASONS,
  countryName,
  formatCheckDetail,
  formatProofBox,
} from './local-desk.copy';
import type {
  DeskLang,
  DeskQueueFilter,
  LocalDeskCancelOrderResult,
  LocalDeskConfirmIdeaResult,
  LocalDeskCreateOrderPayload,
  LocalDeskCreateOrderResult,
  LocalDeskData,
  LocalDeskIdeaResult,
  LocalDeskOrder,
  LocalDeskReviewPayload,
  LocalDeskReviewResult,
  LocalDeskUndoResult,
  LocalNeed,
  MadeBatch,
  ReviewItem,
  ReviewableGameKey,
} from './local-desk.types';
import { PlayerPreviewCard } from './player-preview';

interface ConfirmedUndo {
  decisionId: string;
  market: string;
  label: string;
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

const DESK_LANG_STORAGE_KEY = 'quizball_local_desk_lang';
const REVIEWABLE_GAME_ORDER: readonly ReviewableGameKey[] = ['moneyDrop', 'careerPath', 'missingXi', 'countdown'];

export function LocalDesk({
  data,
  filter = 'open',
  selectedGame,
  isFetchingCountry = false,
  onSelectCountry,
  onSelectFilter,
  onSelectGame,
  onReview,
  onUndoDecision,
  onCreateOrder,
  onCancelOrder,
  onCreateIdea,
  onConfirmIdea,
  onCancelIdea,
}: {
  data: LocalDeskData;
  filter?: DeskQueueFilter;
  selectedGame?: ReviewableGameKey;
  isFetchingCountry?: boolean;
  onSelectCountry: (country: string) => void;
  onSelectFilter?: (filter: DeskQueueFilter) => void;
  onSelectGame?: (game: ReviewableGameKey | undefined) => void;
  onReview: (itemId: string, body: LocalDeskReviewPayload) => Promise<LocalDeskReviewResult>;
  onUndoDecision: (decisionId: string) => Promise<LocalDeskUndoResult>;
  onCreateOrder: (body: LocalDeskCreateOrderPayload) => Promise<LocalDeskCreateOrderResult>;
  onCancelOrder: (orderId: string) => Promise<LocalDeskCancelOrderResult>;
  onCreateIdea: (body: { prompt: string; country?: string }) => Promise<LocalDeskIdeaResult>;
  onConfirmIdea: (ideaId: string) => Promise<LocalDeskConfirmIdeaResult>;
  onCancelIdea: (ideaId: string) => Promise<{ ideaId: string; status: 'cancelled' }>;
}) {
  const [lang, setLang] = useState<DeskLang>('en');
  const cardTopRef = useRef<HTMLDivElement | null>(null);
  const t = COPY[lang];

  // Restore user's last chosen desk language (EN / KA) across reloads
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DESK_LANG_STORAGE_KEY);
      if (saved === 'en' || saved === 'ka') setLang(saved);
    } catch {
      // ignore private browsing storage restriction
    }
  }, []);

  const chooseLang = useCallback((next: DeskLang) => {
    setLang(next);
    try {
      window.localStorage.setItem(DESK_LANG_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  // Rule 2: ZERO copies of counts, queue, needs, orders, or caps in state.
  // Everything is rendered directly from `data` (the last server answer).
  // Only the last confirmed Undo banner metadata (ID + market + label) and UI controls live here.
  const [confirmed, setConfirmed] = useState<ConfirmedUndo | null>(null);
  const [savingReview, setSavingReview] = useState<boolean>(false);
  const [undoing, setUndoing] = useState<boolean>(false);
  const [reviewAction, setReviewAction] = useState<'none' | 'change' | 'not_good'>('none');
  const [changeNote, setChangeNote] = useState<string>('');

  // Closed drawers below the primary card (zero clutter on load)
  const [needsOpen, setNeedsOpen] = useState<boolean>(false);
  const [ideaOpen, setIdeaOpen] = useState<boolean>(false);
  const [madeOpen, setMadeOpen] = useState<boolean>(false);

  // Mutation locks + Step 4 draft input
  const [orderingId, setOrderingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [ideaText, setIdeaText] = useState<string>('');
  const [ideaSubmitting, setIdeaSubmitting] = useState<boolean>(false);
  const [ideaResult, setIdeaResult] = useState<LocalDeskIdeaResult | null>(null);

  // Rule 3 + local-desk-5 LATER: lock country/filter/review/purchasing actions during mutations or country/filter loads.
  const mutating = savingReview || undoing || orderingId !== null || cancellingId !== null || ideaSubmitting;
  const busy = mutating || isFetchingCountry;

  // Reset inline UI state when switching countries or filter (leaving a country hides Undo & clears drafts)
  useEffect(() => {
    setReviewAction('none');
    setChangeNote('');
    setConfirmed(null);
    setIdeaResult(null);
  }, [data.selectedCountry]);

  useEffect(() => {
    setReviewAction('none');
    setChangeNote('');
  }, [filter]);

  const countryByCode = useMemo(
    () => new Map(data.countries.map((c) => [c.code, c])),
    [data.countries],
  );
  const activeCountry = countryByCode.get(data.selectedCountry) ?? data.countries[0];
  const activeCountryName = activeCountry ? countryName(activeCountry, lang) : data.selectedCountry.toUpperCase();

  // Strictly from server `data` — zero local copies or local arithmetic
  const countryOpenTotal = data.openCountsByCountry?.[data.selectedCountry] ?? data.openTotal ?? (filter === 'open' ? data.reviewTotal : 0);
  const countryFailedTotal = data.failedCountsByCountry?.[data.selectedCountry] ?? data.failedTotal ?? (filter === 'failed' ? data.reviewTotal : 0);
  const openCount = data.openTotal ?? countryOpenTotal;
  const failedCount = data.failedTotal ?? countryFailedTotal;
  const leftCount = openCount;
  const doneTodayCount = data.reviewedToday;
  const currentItem = data.reviewQueue[0] ?? null;

  const gameCounts = filter === 'failed' ? data.failedCountsByGame : data.openCountsByGame;
  const gameFilterChoices = useMemo(() => {
    if (!gameCounts) return [];
    return REVIEWABLE_GAME_ORDER.filter((g) => (gameCounts[g] ?? 0) > 0 || g === selectedGame).map((g) => ({
      key: g,
      count: gameCounts[g] ?? 0,
    }));
  }, [gameCounts, selectedGame]);
  const allGamesCountForFilter = filter === 'failed' ? countryFailedTotal : countryOpenTotal;
  const failedChecks = useMemo(
    () => (currentItem ? currentItem.checks.filter((ck) => ck.state === 'failed') : []),
    [currentItem],
  );
  const currentBlocked = Boolean(currentItem?.blockedReason || failedChecks.length > 0);
  const plainFailSummary = useMemo(() => {
    if (!currentBlocked) return '';
    const labels = [...new Set(failedChecks.map((ck) => PLAIN_FAIL_REASONS[ck.key][lang]))];
    if (labels.length > 0) return labels.join(' · ');
    return lang === 'ka'
      ? currentItem?.blockedReasonKa || t.blockedBannerFallback
      : currentItem?.blockedReason || t.blockedBannerFallback;
  }, [currentBlocked, failedChecks, currentItem, lang, t]);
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

  const lastConfirmed = confirmed && confirmed.market === data.selectedCountry ? confirmed : null;

  // Rule 2 & 3: wait for server YES (server returns fresh `desk` view; parent replaces `data`).
  const submitReview = useCallback(
    async (
      action: 'good' | 'change' | 'not_good',
      opts?: { reason?: LocalDeskReviewPayload['reason']; note?: string; reasonLabel?: string },
    ) => {
      if (!currentItem || mutating) return;
      const item = currentItem;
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

        setConfirmed({
          decisionId: res.decisionId,
          market: res.market,
          label,
        });
        setReviewAction('none');
        setChangeNote('');
        // Bring the inline Undo confirmation bar and next card cleanly into view (no overlapping toast pile-up)
        cardTopRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
      } catch (err) {
        const msg = (err as { message?: string } | null)?.message;
        toast.error(msg || t.saveFailed);
      } finally {
        setSavingReview(false);
      }
    },
    [currentItem, mutating, onReview, t],
  );

  // Rule 2 & 3 & Decision 7: undo strictly by server-returned decisionId; server returns fresh `desk`.
  const handleUndo = useCallback(async () => {
    if (!lastConfirmed || mutating) return;
    setUndoing(true);
    try {
      await onUndoDecision(lastConfirmed.decisionId);
      setConfirmed(null);
      setReviewAction('none');
      setChangeNote('');
      cardTopRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    } catch (err) {
      const msg = (err as { message?: string } | null)?.message;
      toast.error(msg || t.undoFailed);
    } finally {
      setUndoing(false);
    }
  }, [lastConfirmed, mutating, onUndoDecision, t]);

  // Keyboard shortcuts for review card (disabled while mutating or loading a country)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || mutating || isFetchingCountry) return;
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
  }, [currentItem, currentBlocked, reviewAction, lastConfirmed, mutating, isFetchingCountry, lang, submitReview, handleUndo]);

  // Step 3: real order creation & cancellation (server returns fresh `desk` view; locked during country switch)
  const handleMakeNeed = async (need: LocalNeed) => {
    if (!need.makerAvailable || busy) return;
    const pairKey = `${need.game}:${need.country}`;
    const usedPair = data.nightlyCap.usedByGameCountry[pairKey] ?? 0;
    const availPair = Math.max(0, data.nightlyCap.maxPerGameCountry - usedPair);
    const batchCount = Math.min(need.orderBatchMax, availPair, data.nightlyCap.remainingTotal);
    if (batchCount <= 0) {
      toast.error(t.nightlyCapLine(data.nightlyCap.usedTotal, data.nightlyCap.maxTotal, data.nightlyCap.maxPerGameCountry));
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
      toast.success(t.orderCreated(created.name));
    } catch (err) {
      const msg = (err as { message?: string } | null)?.message;
      toast.error(msg || t.orderFailed);
    } finally {
      setOrderingId(null);
    }
  };

  const handleCancelOrder = async (order: LocalDeskOrder) => {
    if (busy || order.state === 'cancelled' || order.state === 'done') return;
    setCancellingId(order.id);
    try {
      await onCancelOrder(order.id);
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
    if (prompt.length < 3 || mutating) return;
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
    if (!ideaResult || !ideaResult.plan || mutating) return;
    setIdeaSubmitting(true);
    try {
      const res = await onConfirmIdea(ideaResult.id);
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
    if (!ideaResult || mutating) return;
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
                onClick={() => chooseLang(code)}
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

      {/* Rules 1-3: One country at a time; single-row scroll strip on phone so the first card fits above the fold */}
      <div
        className="-mx-1 flex flex-nowrap items-center gap-1.5 overflow-x-auto px-1 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
        role="tablist"
        aria-label="Country"
      >
        {data.countries.map((c) => {
          const selected = c.code === data.selectedCountry;
          const badgeMap = data.openCountsByCountry ?? data.reviewCountsByCountry;
          const pendingForC = badgeMap[c.code] ?? 0;
          return (
            <button
              key={c.code}
              type="button"
              role="tab"
              aria-selected={selected}
              disabled={mutating}
              onClick={() => {
                if (mutating) return;
                if (c.code !== data.selectedCountry) setConfirmed(null);
                onSelectCountry(c.code);
              }}
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50',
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

      {/* Queue switch + optional game filter chips (jump straight to Career Path, Missing XI, Countdown) */}
      {(onSelectFilter || (onSelectGame && gameFilterChoices.length > 1)) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {onSelectFilter && (
            <div
              role="group"
              aria-label="Queue filter"
              className="inline-flex flex-wrap items-center gap-1.5"
            >
              <button
                type="button"
                aria-pressed={filter === 'open'}
                disabled={busy}
                onClick={() => onSelectFilter('open')}
                className={cn(
                  'rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50',
                  filter === 'open'
                    ? 'border-slate-950 bg-slate-950 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:text-slate-950',
                )}
              >
                {t.tabOpen(openCount)}
              </button>
              <button
                type="button"
                aria-pressed={filter === 'failed'}
                disabled={busy}
                onClick={() => onSelectFilter('failed')}
                className={cn(
                  'rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50',
                  filter === 'failed'
                    ? 'border-red-700 bg-red-700 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-red-300 hover:text-red-800',
                )}
              >
                {t.tabFailed(failedCount)}
              </button>
            </div>
          )}

          {onSelectGame && gameFilterChoices.length > 1 && (
            <div
              role="group"
              aria-label="Game filter"
              className="-mx-1 flex flex-nowrap items-center gap-1.5 overflow-x-auto px-1 pb-0.5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
            >
              <button
                type="button"
                aria-pressed={!selectedGame}
                disabled={busy}
                onClick={() => onSelectGame(undefined)}
                className={cn(
                  'shrink-0 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50',
                  !selectedGame
                    ? 'border-slate-800 bg-slate-800 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300',
                )}
              >
                {t.allGames(allGamesCountForFilter)}
              </button>
              {gameFilterChoices.map((g) => {
                const active = selectedGame === g.key;
                return (
                  <button
                    key={g.key}
                    type="button"
                    aria-pressed={active}
                    disabled={busy}
                    onClick={() => onSelectGame(g.key)}
                    className={cn(
                      'shrink-0 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50',
                      active
                        ? 'border-slate-800 bg-slate-800 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300',
                    )}
                  >
                    {GAME_LABELS[g.key][lang]} ({g.count})
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Owner live switch notice — strictly from server ownerLive */}
      {activeCountry && !activeCountry.ownerLive && (
        <p className="flex items-center gap-1.5 text-xs text-slate-600">
          <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden />
          {t.ownerOffOne(activeCountryName)}
        </p>
      )}

      {/* Anchor for scrolling Undo bar + next card cleanly into view */}
      <div ref={cardTopRef} className="scroll-mt-16" />

      {/* B3 & B4: Undo bar appears ONLY after server confirms a decision on the active country */}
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
            disabled={mutating}
            onClick={() => void handleUndo()}
            className="gap-1.5"
          >
            {undoing ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <RotateCcw className="h-3.5 w-3.5" aria-hidden />}
            {undoing ? t.undoing : t.undo}
          </Button>
        </div>
      )}

      {/* PRIMARY FOCUS: One card, three buttons */}
      {isFetchingCountry ? (
        <Panel className="px-4 py-12 text-center">
          <p className="inline-flex items-center gap-2 text-sm text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            {t.loadingCountry}
          </p>
        </Panel>
      ) : !currentItem ? (
        <Panel className="px-4 py-10 text-center">
          <p className="text-base font-semibold text-slate-950">
            {filter === 'failed' ? t.failedEmptyTitle : t.reviewEmptyTitle}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            {filter === 'failed' ? t.failedEmptyBody : t.reviewEmptyBody}
          </p>
        </Panel>
      ) : (
        <Panel className="space-y-4 p-4">
          {currentBlocked && (
            <div
              data-testid="failed-reason-banner"
              className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-950"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{t.blockedBannerTitle(plainFailSummary)}</p>
                {failedChecks.length > 0 ? (
                  <ul className="mt-1 space-y-0.5 text-xs text-red-900">
                    {failedChecks.map((ck) => {
                      const cleanDetail = formatCheckDetail(ck.detail, ck.state, lang);
                      return (
                        <li key={ck.key}>
                          <span className="font-medium">{PLAIN_FAIL_REASONS[ck.key][lang]}</span>
                          {cleanDetail ? `: ${cleanDetail}` : ''}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="mt-0.5 text-xs text-red-900">
                    {lang === 'ka' ? currentItem.blockedReasonKa : currentItem.blockedReason}
                  </p>
                )}
                <p className="mt-1 text-xs text-red-800">{t.blockedBannerHint}</p>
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

          {/* Proof / Local topic strip: honest label, localized status, never calls an unlinked topic tag a proof */}
          {(() => {
            const box = formatProofBox(currentItem.proof, lang);
            return (
              <div className="flex flex-col gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
                <p className="min-w-0 flex-1 leading-relaxed">
                  <span className="font-semibold text-slate-900">{box.label}: </span>
                  {box.text}
                </p>
                {box.url ? (
                  <a
                    href={box.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 self-start font-medium text-slate-900 underline underline-offset-2 hover:text-slate-700 sm:self-auto"
                  >
                    {box.meta}
                    <ExternalLink className="h-3 w-3" aria-hidden />
                  </a>
                ) : (
                  <span className="shrink-0 text-slate-500">{box.meta}</span>
                )}
              </div>
            );
          })()}

          {/* Non-green automatic checks only (no duplicate "Not done yet: Not done yet") */}
          {nonGreenChecks.length > 0 ? (
            <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs">
              <p className="font-semibold text-slate-800">{t.checksAttention}</p>
              <ul className="space-y-1">
                {nonGreenChecks.map((ck) => {
                  const cleanDetail = formatCheckDetail(ck.detail, ck.state, lang);
                  return (
                    <li key={ck.key} className="flex items-start gap-2 text-slate-700">
                      <ToneMark tone={checkTone(ck.state)} />
                      <span>
                        <span className="font-medium text-slate-900">
                          {ck.key}. {CHECK_LABELS[ck.key][lang]}
                        </span>{' '}
                        — {CHECK_STATE_LABELS[ck.state][lang]}
                        {cleanDetail ? `: ${cleanDetail}` : ''}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <p className="flex items-center gap-1.5 text-xs text-emerald-700">
              <Check className="h-3.5 w-3.5" aria-hidden />
              {t.allChecksPassed}
            </p>
          )}

          {/* THE THREE BUTTONS — disabled while any mutation runs; Good is off with plain reason beside it on failed cards */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="flex flex-col gap-1">
              <Button
                type="button"
                disabled={busy || currentBlocked}
                onClick={() => void submitReview('good')}
                className="h-11 w-full gap-1.5 bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {savingReview ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />}
                <span>{savingReview ? t.saving : t.btnGood}</span>
                {currentBlocked && (
                  <span className="truncate text-xs font-normal opacity-90">({plainFailSummary})</span>
                )}
              </Button>
              {currentBlocked && (
                <p className="text-center text-[11px] font-medium text-red-800 sm:text-left" data-testid="good-off-reason">
                  {t.goodOffReason(plainFailSummary)}
                </p>
              )}
            </div>

            <Button
              type="button"
              variant="outline"
              disabled={busy}
              aria-expanded={reviewAction === 'change'}
              onClick={() => setReviewAction((prev) => (prev === 'change' ? 'none' : 'change'))}
              className="h-11 gap-1.5 border-slate-300 text-slate-900"
            >
              {t.btnChange}
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={busy}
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
              disabled={mutating}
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
                disabled={mutating}
                className="h-10 flex-1 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                autoFocus
              />
              <Button
                type="submit"
                disabled={mutating || changeNote.trim().length < 2}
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
                    disabled={mutating}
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
              {t.nightlyCapLine(data.nightlyCap.usedTotal, data.nightlyCap.maxTotal, data.nightlyCap.maxPerGameCountry)}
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
                  const usedPair = data.nightlyCap.usedByGameCountry[pairKey] ?? 0;
                  const availBatch = Math.min(
                    need.orderBatchMax,
                    Math.max(0, data.nightlyCap.maxPerGameCountry - usedPair),
                    data.nightlyCap.remainingTotal,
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
                          disabled={busy || availBatch <= 0}
                          onClick={() => void handleMakeNeed(need)}
                          className="shrink-0 bg-slate-950 text-white hover:bg-slate-800 disabled:opacity-60"
                        >
                          {isOrdering ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
                          {availBatch <= 0
                            ? usedPair >= data.nightlyCap.maxPerGameCountry
                              ? t.orderedPairLimit(usedPair, data.nightlyCap.maxPerGameCountry)
                              : t.orderedNightLimit
                            : t.makeBatch(availBatch, lang === 'ka' ? need.unitKa : need.unit)}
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

            {data.orders.length > 0 && (
              <div className="border-t border-slate-200 pt-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">{t.ordersTitle}</p>
                <ul className="space-y-1.5">
                  {data.orders.slice(0, 10).map((o) => {
                    const stateText =
                      o.state === 'queued'
                        ? t.orderStateQueued
                        : o.state === 'running'
                          ? t.orderStateRunning
                          : o.state === 'done'
                            ? t.orderStateDone
                            : t.orderStateCancelled;
                    const orderCountry = countryByCode.get(o.market);
                    const orderTitle =
                      lang === 'ka'
                        ? `${orderCountry ? countryName(orderCountry, 'ka') : o.market.toUpperCase()} · ${o.wanted} ${GAME_LABELS[o.game].unitKa}`
                        : o.name;
                    return (
                      <li
                        key={o.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="font-medium text-slate-900">{orderTitle}</span>{' '}
                          <span className="text-slate-600">
                            · {lang === 'ka' ? o.gameNameKa : o.gameName} ({o.wanted}) · {stateText}
                          </span>
                        </div>
                        {(o.state === 'queued' || o.state === 'running') && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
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
            {!data.agent.seatConnected ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                <p className="font-semibold text-slate-900">{t.ideaNoSeat}</p>
                <p className="mt-0.5 text-slate-600">{t.ideaNoSeatHint}</p>
              </div>
            ) : (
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
                  disabled={mutating}
                  className="h-10 flex-1 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                />
                <Button
                  type="submit"
                  disabled={mutating || ideaText.trim().length < 3}
                  className="h-10 bg-slate-950 text-white hover:bg-slate-800"
                >
                  {ideaSubmitting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
                  {t.ideaSubmit}
                </Button>
              </form>
            )}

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
                    disabled={mutating}
                    onClick={() => void handleConfirmIdea()}
                    className="bg-slate-950 text-white hover:bg-slate-800"
                  >
                    {t.ideaConfirm}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={mutating}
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
