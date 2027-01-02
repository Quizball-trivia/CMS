'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Info, Loader2, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { readDeskLang, saveDeskLang } from '@/lib/local-desk-lang';
import { cn } from '@/lib/utils';
import { Panel } from '../hq-ui';
import { ToneMark, type Tone } from '../content/top';
import {
  GAME_LABELS,
  REJECTION_REASONS,
  reasonsFor,
  LIST_WORDS,
  LIVE_WORDS,
  wordsFor,
  countryFlag,
  countryName,
  nameInText,
} from './local-desk.copy';
import type {
  DeskLang,
  DeskOrderHandlers,
  DeskQueueFilter,
  LocalDeskBringBackPayload,
  LocalDeskReadItPayload,
  LocalDeskReadItResult,
  LocalDeskBringBackResult,
  LocalDeskData,
  LocalDeskReviewPayload,
  LocalDeskReviewResult,
  LocalDeskUndoResult,
  MadeBatch,
  ReviewItem,
  ReviewableGameKey,
} from './local-desk.types';
import { DaysLeft } from './days-left';
import { DeskOrders } from './local-desk-orders';
import { knownIdeas, ORDERS_COPY } from './local-desk-orders.copy';
import { LangSwitch } from './player-preview';
import { ReviewCard, isBlocked, type ReviewStep } from './review-card';

interface ConfirmedUndo {
  /** None: it is said, and there is nothing to undo. */
  decisionId?: string;
  market: string;
  label: Record<DeskLang, string>;
}

const statusOf = (error: unknown) => (error as { status?: number } | null)?.status;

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
  index = data.index ?? 0,
  onLook,
  onReview,
  onUndoDecision,
  onBringBack,
  onReadIt,
  onCreateOrder,
  onAskPress,
  onGiveUpPress,
  onCancelOrder,
  onCancelRefill,
  onStopCampaign,
  onStopTopic,
  onConfirmIdea,
  onDeclineIdea,
  manage,
}: DeskOrderHandlers & {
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
  /** Which of the questions here is looked at, and how to look at its neighbour, also over the edge of what is here. */
  index?: number;
  onLook?: (step: 'next' | 'previous') => void;
  onReview: (itemId: string, body: LocalDeskReviewPayload) => Promise<LocalDeskReviewResult>;
  /** `missing`: the question is not in the list on screen. */
  onUndoDecision: (decisionId: string) => Promise<LocalDeskUndoResult & { missing?: boolean }>;
  onBringBack?: (itemId: string, body: LocalDeskBringBackPayload) => Promise<LocalDeskBringBackResult>;
  onReadIt?: (itemId: string, body: LocalDeskReadItPayload) => Promise<LocalDeskReadItResult>;
  /** For admins only: with it the page has a second tab, for everything that is not checking a question. */
  manage?: ReactNode;
}) {
  const [lang, setLang] = useState<DeskLang>('en');
  const cardTopRef = useRef<HTMLDivElement | null>(null);
  // Where our checks open a question nothing waits for a yes, and the page says so.
  const goesLive = data.gate === 'spot_check';
  const t = wordsFor(lang, data.gate);
  const live = goesLive ? LIVE_WORDS[lang] : null;
  const lists = LIST_WORDS[lang];

  // Restore user's last chosen desk language (EN / KA) across reloads
  useEffect(() => {
    setLang(readDeskLang());
  }, []);

  const chooseLang = useCallback((next: DeskLang) => {
    setLang(next);
    // What was said in the other language goes, the Undo stays.
    setReviewError(null);
    saveDeskLang(next);
  }, []);

  // Rule 2: ZERO copies of counts, queue, needs, orders, or caps in state.
  // Everything is rendered directly from `data` (the last server answer).
  // Only the last confirmed Undo banner metadata (ID + market + label) and UI controls live here.
  const [confirmed, setConfirmed] = useState<ConfirmedUndo | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [savingReview, setSavingReview] = useState<boolean>(false);
  const [undoing, setUndoing] = useState<boolean>(false);
  const [reviewAction, setReviewAction] = useState<ReviewStep>('none');

  const ideas = knownIdeas(data.ideas).length;
  // Orders are shown as soon as they are open, and as long as there are any.
  const hasOrders = Boolean(data.canOrder) || data.orders.length > 0 || (data.topics ?? []).length > 0 || (data.campaigns ?? []).length > 0;
  const [chosenTab, setTab] = useState<'check' | 'orders' | 'manage'>(() => (goesLive && !data.countries.some((c) => c.gate !== 'spot_check' && (data.openCountsByCountry?.[c.code] ?? 0) > 0) && ideas ? 'orders' : 'check'));
  const tab = (chosenTab === 'orders' && !hasOrders) || (chosenTab === 'manage' && !manage) ? 'check' : chosenTab;
  const managing = tab === 'manage';
  const checking = tab === 'check';
  const [ordering, setOrdering] = useState<boolean>(false);

  // Rule 3 + local-desk-5 LATER: lock country/filter/review/purchasing actions during mutations or country/filter loads.
  const mutating = savingReview || undoing || ordering;
  const busy = mutating || isFetchingCountry || refreshing || refreshFailed;

  // Reset inline UI state when switching countries or filter (leaving a country hides Undo & clears drafts)
  useEffect(() => {
    setReviewAction('none');
    setConfirmed(null);
    setReviewError(null);
  }, [data.selectedCountry]);

  useEffect(() => {
    setReviewAction('none');
    setReviewError(null);
  }, [filter, selectedGame]);

  const currentItem = data.reviewQueue[index] ?? null;
  // Only shown: it is the question that says which is the next one. An older server sends the first page alone.
  const place = (data.from ?? 0) + index;
  const listTotal = data.from === undefined ? data.reviewQueue.length : data.reviewTotal;

  // A note belongs to the question it was written for, and to its text: with another one it is gone.
  const currentId = currentItem ? itemKey(currentItem) : null;
  const currentKey = currentItem ? `${currentId}:${currentItem.textHash ?? ''}` : null;
  const [newText, setNewText] = useState<string | null>(null);
  // When another question took the place of the one before: what a hand does right then was meant for that one.
  const cardShown = useRef<{ id: string | null; at: number } | null>(null);
  useEffect(() => {
    setReviewAction('none');
    // The same question with another text, under the eyes of whoever reads it.
    setNewText(currentId && cardShown.current?.id === currentId ? currentKey : null);
    cardShown.current = { id: currentId, at: cardShown.current ? Date.now() : 0 };
  }, [currentId, currentKey]);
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

  const gameCounts = filter === 'failed' ? data.failedCountsByGame : data.openCountsByGame;
  const gameFilterChoices = useMemo(() => {
    // Without counts from the server all games stand there, without a number.
    if (!gameCounts) return REVIEWABLE_GAME_ORDER.map((g) => ({ key: g, count: null }));
    return REVIEWABLE_GAME_ORDER.filter((g) => (gameCounts[g] ?? 0) > 0 || g === selectedGame).map((g) => ({
      key: g,
      count: gameCounts[g] ?? 0,
    }));
  }, [gameCounts, selectedGame]);
  // Somebody said yes to these already, or a check holds them: they are looked through, and taken out when they are wrong.
  const approved = filter === 'seen' || filter === 'held';
  const currentBlocked = approved || Boolean(currentItem && isBlocked(currentItem));

  const countryBatches = useMemo(
    () => data.madeBatches.filter((b) => b.country === data.selectedCountry),
    [data.madeBatches, data.selectedCountry],
  );

  const lastConfirmed = confirmed && confirmed.market === data.selectedCountry ? confirmed : null;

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
          ...(item.textHash ? { seen: item.textHash } : {}),
        });
        const reason = REJECTION_REASONS.find((r) => r.id === opts?.reason);
        const labelIn = (code: DeskLang) => {
          const c = wordsFor(code, data.gate);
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
    [currentItem, busy, onReview, onRefresh, t, nameIn, data.gate],
  );

  const bringBack = async () => {
    if (!currentItem?.against?.length || !onBringBack || busy || tooSoon()) return;
    const item = currentItem;
    setSavingReview(true);
    setReviewError(null);
    try {
      const { left } = await onBringBack(item.id, { game: item.game, market: item.country, ...(item.textHash ? { text: item.textHash } : {}), seen: currentItem.against.map(({ id, at }) => ({ id, at })) });
      if (left > 0) {
        setConfirmed(null);
        setReviewError(lists.stillOut(GAME_LABELS[item.game][lang]));
      } else {
        const say = (code: DeskLang) => LIST_WORDS[code].broughtBack(GAME_LABELS[item.game][code], goesLive);
        setConfirmed({ market: item.country, label: { en: say('en'), ka: say('ka') } });
      }
    } catch (err) {
      setConfirmed(null);
      setReviewError(statusOf(err) === 409 ? t.alreadyDone : t.saveFailed);
      await onRefresh?.();
    } finally {
      setSavingReview(false);
    }
  };

  const readIt = async () => {
    const read = currentItem?.held?.read;
    if (!currentItem?.textHash || !read || !onReadIt || busy || tooSoon()) return;
    const item = currentItem;
    setSavingReview(true);
    setReviewError(null);
    try {
      const { decisionId, live: isLive } = await onReadIt(item.id, { game: item.game, market: item.country, text: currentItem.textHash, whole: read.whole, parts: read.parts.map((p) => p.part) });
      const say = (code: DeskLang) => LIVE_WORDS[code].readDone(GAME_LABELS[item.game][code], isLive);
      setConfirmed({ decisionId, market: item.country, label: { en: say('en'), ka: say('ka') } });
      cardTopRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    } catch (err) {
      setConfirmed(null);
      setReviewError(statusOf(err) === 409 ? t.alreadyDone : t.saveFailed);
      await onRefresh?.();
    } finally {
      setSavingReview(false);
    }
  };

  // Rule 2 & 3 & Decision 7: undo strictly by server-returned decisionId; server returns fresh `desk`.
  const handleUndo = useCallback(async () => {
    if (!lastConfirmed?.decisionId || mutating || isFetchingCountry || refreshing) return;
    setUndoing(true);
    setReviewError(null);
    try {
      const { missing } = await onUndoDecision(lastConfirmed.decisionId);
      setConfirmed(missing ? { market: lastConfirmed.market, label: { en: LIST_WORDS.en.undoneElsewhere, ka: LIST_WORDS.ka.undoneElsewhere } } : null);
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

  const lookAt = useCallback((step: 'next' | 'previous') => {
    if (busy || (step === 'next' ? place >= listTotal - 1 : place === 0)) return;
    onLook?.(step);
    cardTopRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [busy, place, listTotal, onLook]);

  // Keyboard shortcuts for review card (disabled while mutating or loading a country)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return;
      }
      // The window that asks about every country has keys of its own.
      if (!checking || reviewAction === 'fact_wrong' || e.metaKey || e.ctrlKey || e.altKey || e.repeat || mutating || isFetchingCountry || refreshing) return;
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && reviewAction === 'none') {
        e.preventDefault();
        lookAt(e.key === 'ArrowRight' ? 'next' : 'previous');
        return;
      }
      if (tooSoon()) return;
      const key = e.key.toLowerCase();
      if (key === 'escape') {
        setReviewAction('none');
        return;
      }
      if (key === 'z' && lastConfirmed?.decisionId) {
        e.preventDefault();
        void handleUndo();
        return;
      }
      if (!currentItem || refreshFailed || currentItem.against?.length) return;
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
  }, [checking, currentItem, currentBlocked, reviewAction, lastConfirmed, mutating, isFetchingCountry, refreshing, refreshFailed, lang, submitReview, handleUndo, lookAt]);

  const badgeMap = data.openCountsByCountry ?? data.reviewCountsByCountry;

  return (
    <div className="mx-auto max-w-3xl space-y-2.5 pb-10 sm:space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className={cn('font-semibold leading-tight tracking-tight text-slate-950 sm:text-xl', lang === 'ka' ? 'text-[15px]' : 'text-lg')}>{t.pageTitle}</h1>
          {checking && <p className="text-[13px] font-medium text-slate-700 sm:text-sm" data-testid="left-today-line">{live ? live.count(data.live?.total ?? 0, data.live?.seen ?? 0, Boolean(activeCountry?.ownerLive)) : t.leftToday(openCount, doneTodayCount)}</p>}
          {checking && <p className="text-[12px] text-slate-600 sm:text-[13px]">{t.yesDoes}</p>}
        </div>
        <LangSwitch label={t.pageLang} lang={lang} onLang={chooseLang} disabled={mutating} />
      </div>

      {(hasOrders || manage) && (
        <div role="tablist" aria-label={t.pageTitle} className="inline-flex max-w-full flex-wrap rounded-lg border border-slate-200 bg-white p-0.5 text-[13px] font-medium sm:text-sm">
          {([['check', live?.tabCheck ?? ORDERS_COPY[lang].tabCheck], ...(hasOrders ? [['orders', `${ORDERS_COPY[lang].tabOrders}${ideas ? ` (${ideas})` : ''}`] as const] : []), ...(manage ? [['manage', t.tabManage] as const] : [])] as const).map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} disabled={mutating} onClick={() => setTab(key)} className={cn('min-h-9 rounded-md px-2.5 transition-colors sm:px-3', tab === key ? 'bg-slate-950 text-white' : 'text-slate-600 hover:text-slate-950')}>
              {label}
            </button>
          ))}
        </div>
      )}
      {/* On every tab: its buttons are off until the list is here. */}
      {refreshFailed && (
        <div role="alert" className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950">
          <span className="min-w-0 flex-1">{t.refreshFailed}</span>
          <button type="button" onClick={() => void onRefresh?.()} className="min-h-9 shrink-0 underline underline-offset-2">{t.tryAgain}</button>
        </div>
      )}
      {tab === 'orders' && (
        <DeskOrders data={data} lang={lang} busy={busy} onBusy={setOrdering} onRefresh={onRefresh} onCreateOrder={onCreateOrder} onAskPress={onAskPress} onGiveUpPress={onGiveUpPress} onCancelOrder={onCancelOrder} onStopCampaign={onStopCampaign} onStopTopic={onStopTopic} onConfirmIdea={onConfirmIdea} onDeclineIdea={onDeclineIdea} />
      )}

      {tab !== 'orders' && (<>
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
              {countryFlag(c)} {countryName(c, lang)}{managing || c.gate === 'spot_check' ? '' : ` (${badgeMap[c.code] ?? 0})`}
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
              {!managing && c.gate !== 'spot_check' && (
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

      </>)}

      {checking && (<>
      {/* Single clear filter bar: light segmented state tabs on the left, subtle Game dropdown on the right */}
      {(onSelectFilter || (onSelectGame && (gameFilterChoices.length > 1 || selectedGame))) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {onSelectFilter && (
            <div
              role="group"
              aria-label="Queue filter"
              className={cn('w-full rounded-lg bg-slate-100 p-0.5 text-xs font-medium sm:inline-flex sm:w-auto', data.live ? 'grid grid-cols-2' : 'inline-flex')}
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
              {data.live && ([['seen', live ? live.tabSeen(data.live.seen) : lists.tabLive(data.live.total)], ['out', lists.tabOut(data.live.out)]] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={filter === key}
                  disabled={busy}
                  onClick={() => onSelectFilter(key)}
                  className={cn('flex-1 rounded-md px-3 py-1.5 transition-colors disabled:opacity-50 sm:flex-initial', filter === key ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600 hover:text-slate-950')}
                >
                  {label}
                </button>
              ))}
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

      {/* What was decided last, with its way back: until the next decision. */}
      {lastConfirmed && (
        <div role="status" className="flex items-center justify-between gap-3 rounded-lg border border-emerald-300 bg-emerald-50 py-1.5 pl-3 pr-1.5 text-sm text-emerald-950">
          <span className="min-w-0 flex-1 font-medium">{lastConfirmed.label[lang]}</span>
          {lastConfirmed.decisionId && <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={mutating || isFetchingCountry || refreshing}
            onClick={() => void handleUndo()}
            className="h-auto min-h-10 max-w-[45%] shrink-0 gap-1.5 whitespace-normal py-1 text-left leading-tight text-slate-950"
          >
            {undoing ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <RotateCcw className="h-3.5 w-3.5" aria-hidden />}
            {undoing ? t.undoing : t.undo}
          </Button>}
        </div>
      )}

      {newText !== null && newText === currentKey && (
        <p role="status" data-testid="text-is-new" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm font-medium text-amber-950">{lists.textIsNew}</p>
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
            {selectedGame ? t.gameEmptyTitle(GAME_LABELS[selectedGame][lang], activeCountryName) : filter === 'out' ? lists.outNoneTitle(activeCountryName) : filter === 'held' ? LIVE_WORDS[lang].heldNoneTitle(activeCountryName) : filter === 'seen' && !live ? lists.liveNoneTitle(activeCountryName) : filter === 'failed' ? t.failedEmptyTitle(activeCountryName) : live && filter === 'seen' ? live.seenNoneTitle : live && !data.live?.total ? live.noneTitle(activeCountryName) : t.reviewEmptyTitle(activeCountryName)}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            {selectedGame ? t.gameEmptyBody : filter === 'out' ? lists.outNoneBody : filter === 'seen' && !live ? lists.liveNoneBody : filter === 'failed' ? t.failedEmptyBody : live && filter === 'seen' ? live.seenNoneBody : t.reviewEmptyBody}
          </p>
        </Panel>
      ) : (
        <ReviewCard
          key={currentKey}
          item={currentItem}
          lang={lang}
          countryName={activeCountryName}
          gate={data.gate}
          approved={approved}
          busy={busy}
          saving={savingReview}
          step={reviewAction}
          place={place}
          total={onLook ? listTotal : 0}
          onLook={lookAt}
          onStep={setReviewAction}
          onBringBack={currentItem.against?.length ? () => void bringBack() : undefined}
          onReadIt={onReadIt && currentItem.held?.read && currentItem.textHash ? () => void readIt() : undefined}
          onDecide={(action, opts) => void submitReview(action, opts)}
        />
      )}

      {live && Boolean(data.live?.held) && <p data-testid="held-back" className="text-xs text-slate-600">{live.held(data.live!.held)}{onSelectFilter && <>{' '}<button type="button" disabled={busy} onClick={() => onSelectFilter(filter === 'held' ? 'open' : 'held')} className="min-h-8 font-medium text-slate-950 underline underline-offset-2 disabled:opacity-50">{filter === 'held' ? live.heldBack : live.heldShow}</button></>}</p>}
      </>)}

      {managing && (
        <>
          <DaysLeft data={data} lang={lang} busy={busy} onBusy={setOrdering} onCancel={data.canOrder ? onCancelRefill : undefined} onRefresh={onRefresh} />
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
