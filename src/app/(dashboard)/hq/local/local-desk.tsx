'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, Info, Loader2, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { readDeskLang, saveDeskLang } from '@/lib/local-desk-lang';
import { cn } from '@/lib/utils';
import { Panel } from '../hq-ui';
import { ToneMark, type Tone } from '../content/top';
import {
  COPY,
  GAME_LABELS,
  HELPER_STATE_LABELS,
  LEVEL_LABELS,
  REJECTION_REASONS,
  reasonsFor,
  countryFlag,
  countryName,
  nameInText,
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
  LocalHelperState,
  LocalNeed,
  MadeBatch,
  ReviewItem,
  ReviewableGameKey,
} from './local-desk.types';
import { LangSwitch } from './player-preview';
import { ReviewCard, isBlocked, type ReviewStep } from './review-card';

interface ConfirmedUndo {
  decisionId: string;
  market: string;
  label: Record<DeskLang, string>;
}

interface InlineNotice {
  tone: 'ok' | 'error';
  text: string;
}

function resolveHelperState(data: LocalDeskData): LocalHelperState {
  if (data.agent.helperState) return data.agent.helperState;
  if (data.orders.some((o) => o.state === 'running' || o.state === 'queued')) {
    return data.agent.seatConnected && data.agent.status !== 'empty' ? 'working' : 'waiting_for_account';
  }
  if (data.agent.seatConnected && data.agent.status === 'idle') return 'done';
  return 'waiting_for_account';
}

const statusOf = (error: unknown) => (error as { status?: number } | null)?.status;

function helperTone(state: LocalHelperState): Tone {
  if (state === 'done') return 'good';
  if (state === 'working') return 'soon';
  return 'off';
}

const itemKey = (item: Pick<ReviewItem, 'country' | 'game' | 'id'>) => `${item.country}:${item.game}:${item.id}`;

function batchTone(status: MadeBatch['status']): Tone {
  if (status === 'live') return 'good';
  if (status === 'ready_off') return 'soon';
  return 'off';
}

const REVIEWABLE_GAME_ORDER: readonly ReviewableGameKey[] = ['moneyDrop', 'careerPath', 'missingXi', 'countdown'];

/** Nobody has read a question in less. */
const NEW_CARD_MS = 400;

export function LocalDesk({
  data,
  filter = 'open',
  selectedGame,
  isFetchingCountry = false,
  refreshing = false,
  refreshFailed = false,
  onRefresh,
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
  manage,
}: {
  data: LocalDeskData;
  filter?: DeskQueueFilter;
  selectedGame?: ReviewableGameKey;
  isFetchingCountry?: boolean;
  /** A newer list is on its way. */
  refreshing?: boolean;
  /** The decision is saved, the list after it did not come: the card on screen is an old one. */
  refreshFailed?: boolean;
  onRefresh?: () => Promise<unknown> | void;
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
  /** For admins only: with it the page has a second tab, for everything that is not checking a question. */
  manage?: ReactNode;
}) {
  const [lang, setLang] = useState<DeskLang>('en');
  const cardTopRef = useRef<HTMLDivElement | null>(null);
  const t = COPY[lang];

  // Restore user's last chosen desk language (EN / KA) across reloads
  useEffect(() => {
    setLang(readDeskLang());
  }, []);

  const chooseLang = useCallback((next: DeskLang) => {
    setLang(next);
    // What was said in the other language goes, the Undo stays.
    setReviewError(null);
    setOrderNotice(null);
    setIdeaNotice(null);
    saveDeskLang(next);
  }, []);

  // Rule 2: ZERO copies of counts, queue, needs, orders, or caps in state.
  // Everything is rendered directly from `data` (the last server answer).
  // Only the last confirmed Undo banner metadata (ID + market + label) and UI controls live here.
  const [confirmed, setConfirmed] = useState<ConfirmedUndo | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [orderNotice, setOrderNotice] = useState<InlineNotice | null>(null);
  const [ideaNotice, setIdeaNotice] = useState<InlineNotice | null>(null);
  const [savingReview, setSavingReview] = useState<boolean>(false);
  const [undoing, setUndoing] = useState<boolean>(false);
  const [reviewAction, setReviewAction] = useState<ReviewStep>('none');

  // Closed drawers below the primary card (zero clutter on load)
  const [needsOpen, setNeedsOpen] = useState<boolean>(false);
  const [ideaOpen, setIdeaOpen] = useState<boolean>(false);
  const [tab, setTab] = useState<'check' | 'manage'>('check');
  const managing = Boolean(manage) && tab === 'manage';

  // Mutation locks + Step 4 draft input
  const [orderingId, setOrderingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [ideaText, setIdeaText] = useState<string>('');
  const [ideaSubmitting, setIdeaSubmitting] = useState<boolean>(false);
  const [ideaResult, setIdeaResult] = useState<LocalDeskIdeaResult | null>(null);

  // Rule 3 + local-desk-5 LATER: lock country/filter/review/purchasing actions during mutations or country/filter loads.
  const mutating = savingReview || undoing || orderingId !== null || cancellingId !== null || ideaSubmitting;
  const busy = mutating || isFetchingCountry || refreshing || refreshFailed;

  // Reset inline UI state when switching countries or filter (leaving a country hides Undo & clears drafts)
  useEffect(() => {
    setReviewAction('none');
    setConfirmed(null);
    setReviewError(null);
    setOrderNotice(null);
    setIdeaNotice(null);
    setIdeaResult(null);
  }, [data.selectedCountry]);

  useEffect(() => {
    setReviewAction('none');
    setReviewError(null);
  }, [filter, selectedGame]);

  // A note belongs to the question it was written for: with another question it is gone.
  const currentKey = data.reviewQueue[0] ? itemKey(data.reviewQueue[0]) : null;
  // When another question took the place of the one before: what a hand does right then was meant for that one.
  const cardShown = useRef<{ key: string | null; at: number } | null>(null);
  useEffect(() => {
    setReviewAction('none');
    cardShown.current = { key: currentKey, at: cardShown.current ? Date.now() : 0 };
  }, [currentKey]);
  const tooSoon = () => Date.now() - (cardShown.current?.at ?? 0) < NEW_CARD_MS;

  const countryByCode = useMemo(
    () => new Map(data.countries.map((c) => [c.code, c])),
    [data.countries],
  );
  const activeCountry = countryByCode.get(data.selectedCountry) ?? data.countries[0];
  const nameIn = useCallback(
    (code: DeskLang) => (activeCountry ? nameInText(countryName(activeCountry, code), code) : data.selectedCountry.toUpperCase()),
    [activeCountry, data.selectedCountry],
  );
  const activeCountryName = nameIn(lang);

  // Strictly from server `data` — zero local copies or local arithmetic
  const countryOpenTotal = data.openCountsByCountry?.[data.selectedCountry] ?? data.openTotal ?? (filter === 'open' ? data.reviewTotal : 0);
  const countryFailedTotal = data.failedCountsByCountry?.[data.selectedCountry] ?? data.failedTotal ?? (filter === 'failed' ? data.reviewTotal : 0);
  const openCount = data.openTotal ?? countryOpenTotal;
  const failedCount = data.failedTotal ?? countryFailedTotal;
  const doneTodayCount = data.reviewedToday;
  const currentItem = data.reviewQueue[0] ?? null;

  const gameCounts = filter === 'failed' ? data.failedCountsByGame : data.openCountsByGame;
  const gameFilterChoices = useMemo(() => {
    // Without counts from the server all games stand there, without a number.
    if (!gameCounts) return REVIEWABLE_GAME_ORDER.map((g) => ({ key: g, count: null }));
    return REVIEWABLE_GAME_ORDER.filter((g) => (gameCounts[g] ?? 0) > 0 || g === selectedGame).map((g) => ({
      key: g,
      count: gameCounts[g] ?? 0,
    }));
  }, [gameCounts, selectedGame]);
  const currentBlocked = Boolean(currentItem && isBlocked(currentItem));

  const countryNeeds = useMemo(
    () => data.needs.filter((n) => n.country === data.selectedCountry).slice(0, 5),
    [data.needs, data.selectedCountry],
  );
  const countryBatches = useMemo(
    () => data.madeBatches.filter((b) => b.country === data.selectedCountry),
    [data.madeBatches, data.selectedCountry],
  );

  const lastConfirmed = confirmed && confirmed.market === data.selectedCountry ? confirmed : null;
  const helperState = resolveHelperState(data);
  const helperLabel = HELPER_STATE_LABELS[helperState][lang];

  // Rule 2 & 3: wait for server YES (server returns fresh `desk` view; parent replaces `data`).
  const submitReview = useCallback(
    async (
      action: 'good' | 'change' | 'not_good',
      opts?: Pick<LocalDeskReviewPayload, 'reason' | 'note'>,
    ) => {
      if (!currentItem || busy || tooSoon()) return;
      const item = currentItem;
      setSavingReview(true);
      setReviewError(null);
      try {
        const res = await onReview(item.id, {
          game: item.game,
          market: item.country,
          action,
          ...(opts?.reason ? { reason: opts.reason } : {}),
          ...(opts?.note ? { note: opts.note } : {}),
        });
        const reason = REJECTION_REASONS.find((r) => r.id === opts?.reason);
        const labelIn = (code: DeskLang) => {
          const c = COPY[code];
          const game = GAME_LABELS[item.game][code];
          if (action === 'good') return c.savedGood(game, nameIn(code));
          if (action === 'change') return c.savedChange(game);
          if (res.hardStop) return res.reportedToCheckLine ? c.savedFactWrongLive(game) : c.savedFactWrongLocal(game);
          return c.savedNotGood(game, nameIn(code), (code === 'ka' ? reason?.labelKa : reason?.label) ?? '');
        };
        const label = { en: labelIn('en'), ka: labelIn('ka') };

        setConfirmed({
          decisionId: res.decisionId,
          market: res.market,
          label,
        });
        setReviewAction('none');
        cardTopRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
      } catch (err) {
        // It may be saved all the same. The way back would then lead to the decision before it: there is none any more.
        setConfirmed(null);
        setReviewError(statusOf(err) === 409 ? t.alreadyDone : t.saveFailed);
        // What is true now is in the list: it comes again before anything else can be pressed.
        await onRefresh?.();
      } finally {
        setSavingReview(false);
      }
    },
    [currentItem, busy, onReview, onRefresh, t, nameIn],
  );

  // Rule 2 & 3 & Decision 7: undo strictly by server-returned decisionId; server returns fresh `desk`.
  const handleUndo = useCallback(async () => {
    if (!lastConfirmed || mutating || isFetchingCountry || refreshing) return;
    setUndoing(true);
    setReviewError(null);
    try {
      await onUndoDecision(lastConfirmed.decisionId);
      setConfirmed(null);
      setReviewAction('none');
      cardTopRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    } catch (err) {
      setReviewError(t.undoFailed);
      // Refused is final. Busy, broken, signed out or no answer is not: the same decision can be asked for again.
      const status = statusOf(err) ?? 0;
      if (status >= 400 && status < 500 && ![401, 408, 425, 429].includes(status)) setConfirmed(null);
      await onRefresh?.();
    } finally {
      setUndoing(false);
    }
  }, [lastConfirmed, mutating, isFetchingCountry, refreshing, onUndoDecision, onRefresh, t]);

  // Keyboard shortcuts for review card (disabled while mutating or loading a country)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return;
      }
      // The window that asks about every country has keys of its own.
      if (managing || reviewAction === 'fact_wrong' || e.metaKey || e.ctrlKey || e.altKey || e.repeat || mutating || isFetchingCountry || refreshing || tooSoon()) return;
      const key = e.key.toLowerCase();
      if (key === 'escape') {
        setReviewAction('none');
        return;
      }
      if (key === 'z' && lastConfirmed) {
        e.preventDefault();
        void handleUndo();
        return;
      }
      if (!currentItem || refreshFailed) return;
      if (reviewAction === 'not_good' && /^[1-4]$/.test(key)) {
        const reason = reasonsFor(currentItem.game)[Number(key) - 1];
        if (reason) {
          e.preventDefault();
          void submitReview('not_good', {
            reason: reason.id,
            note: lang === 'ka' ? reason.labelKa : reason.label,
          });
        }
        return;
      }
      // G, C and N are the first names of these keys: hands that know them go on using them.
      if ((key === 'a' || key === 'g') && !currentBlocked) {
        e.preventDefault();
        void submitReview('good');
      } else if (key === 'e' || key === 'c') {
        e.preventDefault();
        setReviewAction((prev) => (prev === 'change' ? 'none' : 'change'));
      } else if (key === 'r' || key === 'n') {
        e.preventDefault();
        setReviewAction((prev) => (prev === 'not_good' ? 'none' : 'not_good'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [managing, currentItem, currentBlocked, reviewAction, lastConfirmed, mutating, isFetchingCountry, refreshing, refreshFailed, lang, submitReview, handleUndo]);

  // Step 3: real order creation & cancellation — inline confirmation inside drawer (NEVER a floating toast over buttons)
  const handleMakeNeed = async (need: LocalNeed) => {
    if (!need.makerAvailable || busy) return;
    const pairKey = `${need.game}:${need.country}`;
    const usedPair = data.nightlyCap.usedByGameCountry[pairKey] ?? 0;
    const availPair = Math.max(0, data.nightlyCap.maxPerGameCountry - usedPair);
    const batchCount = Math.min(need.orderBatchMax, availPair, data.nightlyCap.remainingTotal);
    if (batchCount <= 0) {
      setOrderNotice({
        tone: 'error',
        text: t.nightlyCapLine(data.nightlyCap.usedTotal, data.nightlyCap.maxTotal, data.nightlyCap.maxPerGameCountry),
      });
      return;
    }
    setOrderingId(need.id);
    setOrderNotice(null);
    try {
      const created = await onCreateOrder({
        game: need.game,
        market: need.country,
        count: batchCount,
        difficulty: 'mixed',
      });
      setOrderNotice({ tone: 'ok', text: t.orderCreated(created.name) });
    } catch (err) {
      const msg = (err as { message?: string } | null)?.message;
      setOrderNotice({ tone: 'error', text: msg || t.orderFailed });
    } finally {
      setOrderingId(null);
    }
  };

  const handleCancelOrder = async (order: LocalDeskOrder) => {
    if (busy || order.state === 'cancelled' || order.state === 'done') return;
    setCancellingId(order.id);
    setOrderNotice(null);
    try {
      await onCancelOrder(order.id);
      setOrderNotice({ tone: 'ok', text: t.orderCancelled });
    } catch (err) {
      const msg = (err as { message?: string } | null)?.message;
      setOrderNotice({ tone: 'error', text: msg || t.orderFailed });
    } finally {
      setCancellingId(null);
    }
  };

  // Step 4: real "My own idea" endpoint — inline notice inside drawer
  const handleSubmitIdea = async () => {
    const prompt = ideaText.trim();
    if (prompt.length < 3 || busy) return;
    setIdeaSubmitting(true);
    setIdeaNotice(null);
    try {
      const res = await onCreateIdea({ prompt, country: data.selectedCountry });
      setIdeaResult(res);
      if (!res.seatConnected) {
        setIdeaNotice({
          tone: 'error',
          text: lang === 'ka' ? res.messageKa || t.ideaNoSeat : res.message || t.ideaNoSeat,
        });
      }
    } catch (err) {
      const msg = (err as { message?: string } | null)?.message;
      setIdeaNotice({ tone: 'error', text: msg || t.orderFailed });
    } finally {
      setIdeaSubmitting(false);
    }
  };

  const handleConfirmIdea = async () => {
    if (!ideaResult || !ideaResult.plan || busy) return;
    setIdeaSubmitting(true);
    setIdeaNotice(null);
    try {
      const res = await onConfirmIdea(ideaResult.id);
      setIdeaResult(null);
      setIdeaText('');
      setIdeaNotice({ tone: 'ok', text: t.orderCreated(res.order.name) });
    } catch (err) {
      const msg = (err as { message?: string } | null)?.message;
      setIdeaNotice({ tone: 'error', text: msg || t.orderFailed });
    } finally {
      setIdeaSubmitting(false);
    }
  };

  const handleCancelIdea = async () => {
    if (!ideaResult || busy) return;
    setIdeaSubmitting(true);
    setIdeaNotice(null);
    try {
      await onCancelIdea(ideaResult.id);
      setIdeaResult(null);
    } catch (err) {
      const msg = (err as { message?: string } | null)?.message;
      setIdeaNotice({ tone: 'error', text: msg || t.orderFailed });
    } finally {
      setIdeaSubmitting(false);
    }
  };

  const badgeMap = data.openCountsByCountry ?? data.reviewCountsByCountry;

  return (
    <div className="mx-auto max-w-3xl space-y-2.5 pb-10 sm:space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className={cn('font-semibold leading-tight tracking-tight text-slate-950 sm:text-xl', lang === 'ka' ? 'text-[15px]' : 'text-lg')}>{t.pageTitle}</h1>
          {!managing && <p className="text-[13px] font-medium text-slate-700 sm:text-sm" data-testid="left-today-line">{t.leftToday(openCount, doneTodayCount)}</p>}
        </div>
        <LangSwitch label={t.pageLang} lang={lang} onLang={chooseLang} disabled={mutating} />
      </div>

      {manage && (
        <div role="tablist" aria-label={t.pageTitle} className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-sm font-medium">
          {([['check', t.tabCheck], ['manage', t.tabManage]] as const).map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} disabled={mutating} onClick={() => setTab(key)} className={cn('min-h-9 rounded-md px-3 transition-colors', tab === key ? 'bg-slate-950 text-white' : 'text-slate-600 hover:text-slate-950')}>
              {label}
            </button>
          ))}
        </div>
      )}

      {/* Country selector: compact dropdown on phone (keeps question + 3 buttons above the fold), full tabs on desktop */}
      <div className="flex items-center gap-2 sm:hidden">
        <select
          aria-label="Country"
          value={data.selectedCountry}
          disabled={mutating}
          onChange={(e) => {
            if (mutating) return;
            if (e.target.value !== data.selectedCountry) setConfirmed(null);
            onSelectCountry(e.target.value);
          }}
          className="h-9 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-slate-950 focus:outline-none disabled:opacity-50"
        >
          {data.countries.map((c) => (
            <option key={c.code} value={c.code}>
              {countryFlag(c)} {countryName(c, lang)}{managing ? '' : ` (${badgeMap[c.code] ?? 0})`}
            </option>
          ))}
        </select>

        {!managing && onSelectGame && (gameFilterChoices.length > 1 || selectedGame) && (
          <select
            aria-label={t.gameFilterLabel}
            value={selectedGame ?? ''}
            disabled={busy}
            onChange={(e) => onSelectGame((e.target.value || undefined) as ReviewableGameKey | undefined)}
            className="h-9 max-w-[46%] rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 focus:border-slate-950 focus:outline-none disabled:opacity-50"
          >
            <option value="">{t.allGames}</option>
            {gameFilterChoices.map((g) => (
              <option key={g.key} value={g.key}>
                {GAME_LABELS[g.key][lang]}{g.count === null ? '' : ` (${g.count})`}
              </option>
            ))}
          </select>
        )}
      </div>

      <div
        className="hidden flex-wrap items-center gap-1.5 sm:flex"
        role="tablist"
        aria-label="Country"
      >
        {data.countries.map((c) => {
          const selected = c.code === data.selectedCountry;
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
              <span aria-hidden>{countryFlag(c)}</span>
              <span>{countryName(c, lang)}</span>
              {!managing && (
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[11px] tabular-nums',
                    selected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600',
                  )}
                >
                  {pendingForC}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeCountry && !activeCountry.ownerLive && (
        <p data-testid="not-switched-on" className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[13px] leading-snug text-slate-800 sm:text-sm">
          <Info className="mt-0.5 hidden h-4 w-4 shrink-0 text-slate-500 sm:block" aria-hidden />
          {t.ownerOffOne(activeCountryName.replace(/^the /, 'The '))}
        </p>
      )}

      {!managing && (<>
      {/* Single clear filter bar: light segmented state tabs on the left, subtle Game dropdown on the right */}
      {(onSelectFilter || (onSelectGame && (gameFilterChoices.length > 1 || selectedGame))) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {onSelectFilter && (
            <div
              role="group"
              aria-label="Queue filter"
              className="inline-flex w-full rounded-lg bg-slate-100 p-0.5 text-xs font-medium sm:w-auto"
            >
              <button
                type="button"
                aria-pressed={filter === 'open'}
                disabled={busy}
                onClick={() => onSelectFilter('open')}
                className={cn(
                  'flex-1 rounded-md px-3 py-1.5 transition-colors disabled:opacity-50 sm:flex-initial',
                  filter === 'open'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950',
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
                  'flex-1 rounded-md px-3 py-1.5 transition-colors disabled:opacity-50 sm:flex-initial',
                  filter === 'failed'
                    ? 'bg-white text-red-700 shadow-xs'
                    : 'text-slate-600 hover:text-red-700',
                )}
              >
                {t.tabFailed(failedCount)}
              </button>
            </div>
          )}

          {onSelectGame && (gameFilterChoices.length > 1 || selectedGame) && (
            <label className="hidden items-center gap-1.5 text-xs text-slate-600 sm:inline-flex">
              <span className="font-medium text-slate-500">{t.gameFilterLabel}:</span>
              <select
                aria-label="Game filter"
                value={selectedGame ?? ''}
                disabled={busy}
                onChange={(e) => onSelectGame((e.target.value || undefined) as ReviewableGameKey | undefined)}
                className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-slate-950 focus:outline-none disabled:opacity-50"
              >
                <option value="">{t.allGames}</option>
                {gameFilterChoices.map((g) => (
                  <option key={g.key} value={g.key}>
                    {GAME_LABELS[g.key][lang]}{g.count === null ? '' : ` (${g.count})`}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}

      {/* Anchor for scrolling Undo bar + next card cleanly into view */}
      <div ref={cardTopRef} className="scroll-mt-16" />

      {/* Inline error banner (never a floating toast covering buttons) */}
      {reviewError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900"
        >
          <span className="min-w-0 flex-1">{reviewError}</span>
          <button
            type="button"
            onClick={() => setReviewError(null)}
            className="shrink-0 text-red-700 underline underline-offset-2 hover:text-red-950"
          >
            {t.dismissLabel}
          </button>
        </div>
      )}

      {refreshFailed && (
        <div role="alert" className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950">
          <span className="min-w-0 flex-1">{t.refreshFailed}</span>
          <button type="button" onClick={() => void onRefresh?.()} className="min-h-9 shrink-0 underline underline-offset-2">{t.tryAgain}</button>
        </div>
      )}

      {/* What was decided last, with its way back: until the next decision. */}
      {lastConfirmed && (
        <div role="status" className="flex items-center justify-between gap-3 rounded-lg border border-emerald-300 bg-emerald-50 py-1.5 pl-3 pr-1.5 text-sm text-emerald-950">
          <span className="min-w-0 flex-1 font-medium">{lastConfirmed.label[lang]}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={mutating || isFetchingCountry || refreshing}
            onClick={() => void handleUndo()}
            className="h-auto min-h-10 max-w-[45%] shrink-0 gap-1.5 whitespace-normal py-1 text-left leading-tight text-slate-950"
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
      ) : !currentItem && refreshFailed ? null : !currentItem ? (
        <Panel className="px-4 py-10 text-center">
          <p className="text-base font-semibold text-slate-950">
            {selectedGame ? t.gameEmptyTitle(GAME_LABELS[selectedGame][lang], activeCountryName) : filter === 'failed' ? t.failedEmptyTitle(activeCountryName) : t.reviewEmptyTitle(activeCountryName)}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            {selectedGame ? t.gameEmptyBody : filter === 'failed' ? t.failedEmptyBody : t.reviewEmptyBody}
          </p>
        </Panel>
      ) : (
        <ReviewCard
          key={itemKey(currentItem)}
          item={currentItem}
          lang={lang}
          countryName={activeCountryName}
          busy={busy}
          saving={savingReview}
          step={reviewAction}
          onStep={setReviewAction}
          onDecide={(action, opts) => void submitReview(action, opts)}
        />
      )}

      {/* DRAWER 1: Step 3 — What we need & real nightly orders (5/game+country, 20/night) */}
      {data.canOrder && (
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
            {/* Helper status shown ONLY where the helper is used — plain 3-state indicator */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <span className="font-medium text-slate-700">{t.helperStatusLabel}</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-900" data-testid="needs-helper-status">
                <ToneMark tone={helperTone(helperState)} />
                {helperLabel}
              </span>
            </div>

            {orderNotice && (
              <div
                role={orderNotice.tone === 'error' ? 'alert' : 'status'}
                data-testid="order-inline-notice"
                className={cn(
                  'flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-medium',
                  orderNotice.tone === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-red-200 bg-red-50 text-red-900',
                )}
              >
                <span className="min-w-0 flex-1">{orderNotice.text}</span>
                <button
                  type="button"
                  onClick={() => setOrderNotice(null)}
                  className="shrink-0 underline underline-offset-2 opacity-80 hover:opacity-100"
                >
                  {t.dismissLabel}
                </button>
              </div>
            )}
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
      )}

      {/* DRAWER 2: Step 4 — My own idea (helper status shown only inside helper drawer) */}
      {data.canOrder && (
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
              {helperState === 'waiting_for_account' ? helperLabel : t.ideaPlaceholder}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-slate-600">
            {ideaOpen ? t.hide : t.show}
            <ChevronDown className={cn('h-4 w-4 transition-transform', ideaOpen && 'rotate-180')} aria-hidden />
          </span>
        </button>

        {ideaOpen && (
          <div className="space-y-3 border-t border-slate-200 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <span className="font-medium text-slate-700">{t.helperStatusLabel}</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-900" data-testid="idea-helper-status">
                <ToneMark tone={helperTone(helperState)} />
                {helperLabel}
              </span>
            </div>

            {ideaNotice && (
              <div
                role={ideaNotice.tone === 'error' ? 'alert' : 'status'}
                data-testid="idea-inline-notice"
                className={cn(
                  'flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-medium',
                  ideaNotice.tone === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-red-200 bg-red-50 text-red-900',
                )}
              >
                <span className="min-w-0 flex-1">{ideaNotice.text}</span>
                <button
                  type="button"
                  onClick={() => setIdeaNotice(null)}
                  className="shrink-0 underline underline-offset-2 opacity-80 hover:opacity-100"
                >
                  {t.dismissLabel}
                </button>
              </div>
            )}

            {helperState === 'waiting_for_account' ? (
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
                  disabled={busy || ideaText.trim().length < 3}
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
                    disabled={busy}
                    onClick={() => void handleConfirmIdea()}
                    className="bg-slate-950 text-white hover:bg-slate-800"
                  >
                    {t.ideaConfirm}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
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
      )}

      </>)}

      {managing && (
        <>
          <Panel className="p-4">
            <h2 className="text-sm font-semibold text-slate-950">{t.madeTitle}</h2>
            <dl className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {([['live', data.madeSummary.liveDays], ['off', data.madeSummary.builtSwitchedOffDays], ['open', data.madeSummary.openQuestions], ['failed', data.madeSummary.failedQuestions]] as const).map(([key, n]) => (
                <div key={key} className="flex flex-col-reverse justify-end">
                  <dt className="text-xs text-slate-600">{t.madeWords[key]}</dt>
                  <dd className="text-xl font-semibold tabular-nums text-slate-950">{n}</dd>
                </div>
              ))}
            </dl>
            <h3 className="mt-4 border-t border-slate-200 pt-3 text-sm font-semibold text-slate-950">{t.madeHere(activeCountryName)}</h3>
            {countryBatches.length === 0 ? (
              <p className="mt-1 text-sm text-slate-600">{t.madeNone}</p>
            ) : (
              <ul className="mt-1 divide-y divide-slate-100">
                {countryBatches.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span className="inline-flex items-center gap-2 font-medium text-slate-900">
                      <ToneMark tone={batchTone(b.status)} />
                      {lang === 'ka' ? b.gameNameKa : b.gameName}
                    </span>
                    <span className="text-slate-600">{b.status === 'live' || b.game === 'ticTacToe' ? '' : `${t.madeQuestions}: `}{lang === 'ka' ? b.daysLabelKa : b.daysLabel}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          {manage}
        </>
      )}
    </div>
  );
}
