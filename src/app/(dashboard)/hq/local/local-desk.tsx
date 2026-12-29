'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ExternalLink,
  Globe,
  Lock,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  WifiOff,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Meter, Panel } from '../hq-ui';
import { ToneMark, type Tone } from '../content/top';
import {
  CHECK_LABELS,
  CHECK_STATE_LABELS,
  COPY,
  GAME_LABELS,
  HARD_RULES,
  LEVEL_LABELS,
  REJECTION_REASONS,
  SCENARIO_LABELS,
  countryName,
  countryNameDativeKa,
  parseIdeaPrompt,
} from './local-desk.copy';
import type {
  CountryGateMode,
  DeskLang,
  LocalDeskData,
  LocalDeskReviewPayload,
  LocalGameKey,
  LocalNeed,
  MadeBatch,
  PlannedOrder,
  PreviewScenario,
  ReviewItem,
} from './local-desk.types';
import { PlayerPreviewCard } from './player-preview';

interface ReviewDecision {
  item: ReviewItem;
  action: 'good' | 'change' | 'not_good' | 'rewrite' | 'drop';
  note?: string;
  hardStop?: boolean;
}

const WEEKLY_LIMITS = [40, 60, 80, 100] as const;

const EXAMPLE_PROMPTS: ReadonlyArray<{ en: string; ka: string }> = [
  { en: '10 easy questions about the Turkish league', ka: '10 მარტივი კითხვა თურქეთის ლიგაზე' },
  { en: '10 medium Georgian Missing XI line-ups', ka: '10 საშუალო ქართული შემადგენლობა' },
  { en: '8 easy Spanish Career Path players', ka: '8 მარტივი ესპანური კარიერა' },
];

function checkTone(state: 'passed' | 'open' | 'failed'): Tone {
  if (state === 'passed') return 'good';
  if (state === 'failed') return 'bad';
  return 'soon';
}

function batchTone(status: MadeBatch['status']): Tone {
  if (status === 'live') return 'good';
  if (status === 'blocked') return 'bad';
  if (status === 'stuck' || status === 'ready_off') return 'soon';
  return 'off';
}

export function LocalDesk({
  initial,
  isPreview = false,
  onReview,
  onUndoReview,
}: {
  initial: LocalDeskData;
  isPreview?: boolean;
  onReview?: (itemId: string, body: LocalDeskReviewPayload) => Promise<unknown>;
  onUndoReview?: (itemId: string, query: { game: string; market: string }) => Promise<unknown>;
}) {
  const [lang, setLang] = useState<DeskLang>('en');
  const [scenario, setScenario] = useState<PreviewScenario>('normal');
  const [countryFilter, setCountryFilter] = useState<string>('all');
  const [view, setView] = useState<'desk' | 'review'>('desk');

  // Agent controls (one-line top bar + collapsible limit settings)
  const seatConnected = initial.agent.seatConnected ?? true;
  const [agentOn, setAgentOn] = useState<boolean>(seatConnected && initial.agent.isOn);
  const [weeklyUsed, setWeeklyUsed] = useState<number>(initial.agent.weeklyUsed ?? 0);
  const [weeklyLimit, setWeeklyLimit] = useState<number>(initial.agent.weeklyLimit ?? 60);
  const [agentOpen, setAgentOpen] = useState<boolean>(false);

  // Per-country review gate setting (built in: starts wait_for_good for first 2 weeks, then spot_check)
  const [countryGates, setCountryGates] = useState<Record<string, CountryGateMode>>(() =>
    Object.fromEntries(initial.countries.map((c) => [c.code, c.gate]))
  );

  // Ordered needs & custom orders
  const [orderedNeedIds, setOrderedNeedIds] = useState<Record<string, string>>({});
  const [customBatches, setCustomBatches] = useState<MadeBatch[]>([]);
  const [retriedStuck, setRetriedStuck] = useState<boolean>(false);
  const [cancelledStuck, setCancelledStuck] = useState<boolean>(false);

  // Your own idea
  const [ideaText, setIdeaText] = useState<string>('');
  const [plan, setPlan] = useState<PlannedOrder | null>(null);
  const [editingPlan, setEditingPlan] = useState<boolean>(false);

  // Look at these (dedicated full review view)
  const [decisions, setDecisions] = useState<ReviewDecision[]>([]);
  const [reviewAction, setReviewAction] = useState<'none' | 'change' | 'not_good'>('none');
  const [changeNote, setChangeNote] = useState<string>('');

  // Closed lines on page 1
  const [madeOpen, setMadeOpen] = useState<boolean>(false);
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);

  const ideaInputRef = useRef<HTMLInputElement>(null);
  const orderSeqRef = useRef(0);

  const t = COPY[lang];
  const countryByCode = useMemo(
    () => new Map(initial.countries.map((c) => [c.code, c])),
    [initial.countries]
  );

  // Scenario-adjusted state
  const isOffline = scenario === 'offline';
  const effectiveUsed = scenario === 'quota' ? Math.max(weeklyUsed, weeklyLimit) : weeklyUsed;
  const accountFull = seatConnected && effectiveUsed >= weeklyLimit;
  const canOrder = isPreview && !isOffline && seatConnected && agentOn && !accountFull;

  // Needs list (at most 5)
  const visibleNeeds = useMemo<LocalNeed[]>(() => {
    if (scenario === 'empty') return [];
    const base = countryFilter === 'all'
      ? initial.needs
      : initial.needs.filter((n) => n.country === countryFilter);
    return base.slice(0, 5);
  }, [initial.needs, countryFilter, scenario]);

  // Review queue (one item at a time)
  const decidedIds = useMemo(() => new Set(decisions.map((d) => d.item.id)), [decisions]);
  const fullReviewQueue = useMemo<ReviewItem[]>(() => {
    if (scenario === 'empty') return [];
    const base = scenario === 'check_failed' && initial.failedCheckItem
      ? [initial.failedCheckItem, ...initial.reviewQueue]
      : initial.reviewQueue;
    const filtered = countryFilter === 'all' ? base : base.filter((i) => i.country === countryFilter);
    return filtered.filter((i) => !decidedIds.has(i.id));
  }, [initial.reviewQueue, initial.failedCheckItem, scenario, countryFilter, decidedIds]);

  const currentItem = fullReviewQueue[0] ?? null;
  const currentBlocked = Boolean(currentItem?.blockedReason);
  const nonGreenChecks = useMemo(
    () => (currentItem ? currentItem.checks.filter((ck) => ck.state !== 'passed') : []),
    [currentItem]
  );

  // What you made batches (truthful: 0 live, 78 built & switched off, 1,173 waiting for checks)
  const allBatches = useMemo<MadeBatch[]>(() => {
    const list: MadeBatch[] = [...customBatches];
    if (scenario === 'stuck' && initial.stuckOrder && !cancelledStuck) {
      list.unshift(
        retriedStuck
          ? {
              ...initial.stuckOrder,
              status: 'making',
              daysLabel: 'Retried just now — second reader running',
              daysLabelKa: 'თავიდან გაეშვა — მეორე წამკითხველი მუშაობს',
            }
          : initial.stuckOrder
      );
    }
    return [...list, ...initial.madeBatches];
  }, [customBatches, initial.madeBatches, initial.stuckOrder, scenario, retriedStuck, cancelledStuck]);

  const visibleBatches = useMemo(() => {
    if (countryFilter === 'all') return allBatches;
    return allBatches.filter((b) => b.country === countryFilter);
  }, [allBatches, countryFilter]);

  const waitingChecksCount = useMemo(() => {
    if (countryFilter === 'all') {
      return initial.madeSummary.waitingChecks + customBatches.reduce((s, b) => s + b.waitingChecks, 0);
    }
    return visibleBatches.reduce((s, b) => s + b.waitingChecks, 0);
  }, [initial.madeSummary.waitingChecks, customBatches, visibleBatches, countryFilter]);

  const builtOffCount = useMemo(() => {
    if (countryFilter === 'all') return initial.madeSummary.builtSwitchedOffDays;
    return visibleBatches.reduce((s, b) => s + b.builtOff, 0);
  }, [initial.madeSummary.builtSwitchedOffDays, visibleBatches, countryFilter]);

  const activeOrder = customBatches.find((b) => b.status === 'making');
  const topNeed = visibleNeeds[0] ?? null;

  // Headline sentence (a)
  const headlineSentence = useMemo(() => {
    if (!topNeed) return t.needsEmptyHeadline;
    const c = countryByCode.get(topNeed.country);
    const place = c ? countryName(c, lang) : topNeed.country;
    const game = lang === 'ka' ? topNeed.gameNameKa : topNeed.gameName;
    const unit = lang === 'ka' ? topNeed.unitKa : topNeed.unit;
    if (lang === 'ka') {
      const placeDative = countryNameDativeKa(topNeed.country, place);
      return `${placeDative} ყველაზე მეტად სჭირდება: ${topNeed.count} ${game} (${unit}).`;
    }
    return `${place} needs you most: ${topNeed.count} ${game} ${unit}.`;
  }, [topNeed, countryByCode, lang, t.needsEmptyHeadline]);

  const openView = useCallback((next: 'desk' | 'review') => {
    setView(next);
    setReviewAction('none');
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0 });
    }
  }, []);

  // Actions
  const handleMakeNeed = (need: LocalNeed) => {
    if (!canOrder || orderedNeedIds[need.id]) return;
    const country = countryByCode.get(need.country);
    orderSeqRef.current += 1;
    const batchId = `order-${need.id}-${orderSeqRef.current}`;
    const newBatch: MadeBatch = {
      id: batchId,
      country: need.country,
      game: need.game,
      gameName: need.gameName,
      gameNameKa: need.gameNameKa,
      title: `${country?.name ?? need.country.toUpperCase()} · ${need.count} ${need.unit}`,
      titleKa: `${country?.nameKa ?? need.country.toUpperCase()} · ${need.count} ${need.unitKa}`,
      status: 'making',
      ownerLive: false,
      waitingChecks: need.count,
      builtOff: 0,
      live: 0,
      daysLabel: `${need.readyTime} · checks a–g run automatically`,
      daysLabelKa: `${need.readyTimeKa} · a–g შემოწმება ავტომატურად გაეშვება`,
      plays: 0,
      solveRate: null,
    };
    setOrderedNeedIds((prev) => ({ ...prev, [need.id]: batchId }));
    setCustomBatches((prev) => [newBatch, ...prev]);
    setWeeklyUsed((u) => Math.min(100, u + need.estPct));
    toast.success(
      lang === 'ka'
        ? `შეკვეთილია: ${need.count} ${need.unitKa} · ${need.readyTimeKa}`
        : `Ordered: ${need.count} ${need.unit} · ${need.readyTime}`
    );
  };

  const handleCancelNeed = (need: LocalNeed) => {
    const batchId = orderedNeedIds[need.id];
    if (!batchId) return;
    setOrderedNeedIds((prev) => {
      const next = { ...prev };
      delete next[need.id];
      return next;
    });
    setCustomBatches((prev) => prev.filter((b) => b.id !== batchId));
    setWeeklyUsed((u) => Math.max(initial.agent.weeklyUsed ?? 0, u - need.estPct));
    toast(lang === 'ka' ? 'შეკვეთა გაუქმდა.' : 'Order cancelled.');
  };

  const handleCreatePlan = (rawPrompt?: string) => {
    const text = (rawPrompt ?? ideaText).trim();
    if (text.length < 3) return;
    if (rawPrompt !== undefined) setIdeaText(rawPrompt);
    setPlan(parseIdeaPrompt(text, initial, countryFilter));
    setEditingPlan(false);
  };

  const handleConfirmPlan = () => {
    if (!plan || !canOrder) return;
    const country = countryByCode.get(plan.countryCode);
    const gameInfo = GAME_LABELS[plan.game];
    const levelInfo = LEVEL_LABELS[plan.level];
    orderSeqRef.current += 1;
    const batch: MadeBatch = {
      id: `idea-${orderSeqRef.current}`,
      country: plan.countryCode,
      game: plan.game,
      gameName: gameInfo.en,
      gameNameKa: gameInfo.ka,
      title: `${country?.name ?? plan.countryCode.toUpperCase()} · ${plan.count} ${gameInfo.unitEn} (${levelInfo.en})`,
      titleKa: `${country?.nameKa ?? plan.countryCode.toUpperCase()} · ${plan.count} ${gameInfo.unitKa} (${levelInfo.ka})`,
      status: 'making',
      ownerLive: false,
      waitingChecks: plan.count,
      builtOff: 0,
      live: 0,
      daysLabel: `${plan.readyTime} · from "${plan.prompt.slice(0, 50)}"`,
      daysLabelKa: `${plan.readyTimeKa} · „${plan.prompt.slice(0, 50)}“`,
      plays: 0,
      solveRate: null,
    };
    setCustomBatches((prev) => [batch, ...prev]);
    setWeeklyUsed((u) => Math.min(100, u + plan.estPct));
    setPlan(null);
    setEditingPlan(false);
    setIdeaText('');
    toast.success(
      lang === 'ka'
        ? `შეკვეთილია: ${plan.count} ${gameInfo.unitKa} · ${plan.readyTimeKa}`
        : `Ordered: ${plan.count} ${gameInfo.unitEn} · ${plan.readyTime}`
    );
  };

  const recordDecision = useCallback(
    (action: ReviewDecision['action'], note?: string, hardStop?: boolean, reasonId?: LocalDeskReviewPayload['reason']) => {
      if (!currentItem || isOffline) return;
      const item = currentItem;
      setDecisions((prev) => [{ item, action, note, hardStop }, ...prev]);
      setReviewAction('none');
      setChangeNote('');

      if (onReview && item.game !== 'ticTacToe' && (action === 'good' || action === 'change' || action === 'not_good')) {
        void onReview(item.id, {
          game: item.game,
          market: item.country,
          action,
          ...(reasonId && { reason: reasonId }),
          ...(note && { note }),
        }).catch(() => {
          setDecisions((prev) => prev.filter((d) => d.item.id !== item.id));
          toast.error(lang === 'ka' ? 'ვერ შეინახა — სცადე თავიდან.' : 'Could not save decision — try again.');
        });
      }

      if (action === 'good') {
        toast.success(
          lang === 'ka'
            ? 'მონიშნულია როგორც კარგი.'
            : 'Marked good.'
        );
      } else if (action === 'change') {
        toast(lang === 'ka' ? 'ცვლილება გაეგზავნა აგენტს.' : 'Change sent to your agent.');
      } else if (action === 'not_good') {
        if (hardStop) {
          toast.error(
            lang === 'ka'
              ? 'მაშინვე გაჩერდა — ფაქტი არასწორად მოინიშნა.'
              : 'Stopped at once — blocked from every game.'
          );
        } else {
          toast(lang === 'ka' ? `უარყოფილია: ${note ?? ''}` : `Refused: ${note ?? ''}`);
        }
      } else if (action === 'rewrite') {
        toast(lang === 'ka' ? 'აგენტს გაეგზავნა თავიდან დასაწერად.' : 'Sent back to agent for rewrite.');
      } else if (action === 'drop') {
        toast(lang === 'ka' ? 'ელემენტი წაიშალა.' : 'Item dropped.');
      }
    },
    [currentItem, isOffline, lang, onReview]
  );

  const handleUndoDecision = useCallback(() => {
    const last = decisions[0];
    setDecisions((prev) => prev.slice(1));
    setReviewAction('none');
    setChangeNote('');
    if (last && onUndoReview && last.item.game !== 'ticTacToe') {
      void onUndoReview(last.item.id, { game: last.item.game, market: last.item.country }).catch(() => {
        toast.error(lang === 'ka' ? 'დაბრუნება ვერ მოხერხდა.' : 'Could not undo decision.');
      });
    }
  }, [decisions, onUndoReview, lang]);

  // Keyboard shortcuts active inside the full Look at these view
  useEffect(() => {
    if (view !== 'review') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && decisions.length > 0) {
        e.preventDefault();
        handleUndoDecision();
        return;
      }
      if (!currentItem || isOffline) return;
      if (reviewAction === 'not_good' && /^[1-6]$/.test(key)) {
        const reason = REJECTION_REASONS[Number(key) - 1];
        if (reason) {
          e.preventDefault();
          recordDecision('not_good', lang === 'ka' ? reason.labelKa : reason.label, reason.hardStop, reason.id as LocalDeskReviewPayload['reason']);
        }
        return;
      }
      if (currentBlocked) return;
      if (key === 'g') {
        e.preventDefault();
        recordDecision('good');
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
  }, [view, currentItem, currentBlocked, isOffline, reviewAction, decisions.length, handleUndoDecision, recordDecision, lang]);

  const agentDotClass = !seatConnected || !agentOn
    ? 'bg-slate-400'
    : accountFull
      ? 'bg-red-500'
      : activeOrder
        ? 'bg-amber-500'
        : 'bg-emerald-500';

  const agentStatusText = !seatConnected
    ? lang === 'ka'
      ? initial.agent.seatLabelKa ?? initial.agent.seatLabel
      : initial.agent.seatLabel
    : !agentOn
      ? t.agentPaused
      : accountFull
        ? t.agentEmpty
        : activeOrder
          ? t.agentWorking(lang === 'ka' ? activeOrder.titleKa : activeOrder.title)
          : t.agentIdle;

  const selectedCountryObj = countryFilter === 'all' ? null : countryByCode.get(countryFilter) ?? null;

  // =========================================================================
  // FULL VIEW: "LOOK AT THESE" (focused, distraction-free review screen)
  // =========================================================================
  if (view === 'review') {
    const totalRemaining = fullReviewQueue.length;
    const itemCountry = currentItem ? countryByCode.get(currentItem.country) : null;

    return (
      <div className="hq-content mx-auto w-full max-w-2xl space-y-5 pb-16">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" onClick={() => openView('desk')} className="h-9">
              <ArrowLeft className="h-4 w-4" aria-hidden />
              {t.backToDesk}
            </Button>
            <h1 className="font-display text-xl font-semibold text-slate-950">
              {t.reviewTitle}
              {totalRemaining > 0 && (
                <span className="ml-2 text-sm font-medium tabular-nums text-slate-500">({totalRemaining})</span>
              )}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden text-xs text-slate-500 sm:inline">{t.reviewKeys}</span>
            <div
              role="group"
              aria-label="Page language"
              className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium"
            >
              {(['en', 'ka'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  aria-pressed={lang === code}
                  onClick={() => setLang(code)}
                  className={cn(
                    'h-7 rounded-md px-2 transition-colors',
                    lang === code ? 'bg-slate-950 text-white' : 'text-slate-600 hover:text-slate-950'
                  )}
                >
                  {code === 'en' ? 'EN' : 'ქარ'}
                </button>
              ))}
            </div>
          </div>
        </header>

        {/* Inline Undo strip right where Tato is looking */}
        {decisions.length > 0 && (
          <div
            role="status"
            className={cn(
              'flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-[13px]',
              decisions[0]!.hardStop
                ? 'border-red-200 bg-red-50 text-red-900'
                : 'border-slate-200 bg-slate-50 text-slate-800'
            )}
          >
            <span className="min-w-0">
              {decisions[0]!.hardStop
                ? lang === 'ka'
                  ? 'მაშინვე გაჩერდა — ფაქტი არასწორად მოინიშნა.'
                  : 'Stopped at once — blocked from every game (fact marked wrong).'
                : decisions[0]!.action === 'good'
                  ? lang === 'ka'
                    ? 'მონიშნულია როგორც კარგი.'
                    : 'Marked good.'
                  : decisions[0]!.action === 'change'
                    ? lang === 'ka'
                      ? `ცვლილება გაიგზავნა: „${decisions[0]!.note}“`
                      : `Change sent: "${decisions[0]!.note}"`
                    : lang === 'ka'
                      ? `უარყოფილია: ${decisions[0]!.note ?? ''}`
                      : `Refused: ${decisions[0]!.note ?? ''}`}
            </span>
            <button
              type="button"
              onClick={handleUndoDecision}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100"
            >
              <RotateCcw className="h-3 w-3" aria-hidden />
              {t.undo}
            </button>
          </div>
        )}

        {!currentItem ? (
          <Panel className="flex flex-col items-start gap-3 p-6">
            <div className="flex items-start gap-3">
              <ToneMark tone="good" className="mt-0.5" />
              <div>
                <p className="text-base font-semibold text-slate-950">{t.reviewEmptyTitle}</p>
                <p className="mt-0.5 text-sm text-slate-600">{t.reviewEmptyBody}</p>
              </div>
            </div>
            <Button variant="outline" onClick={() => openView('desk')} className="h-10">
              <ArrowLeft className="h-4 w-4" aria-hidden />
              {t.backToDesk}
            </Button>
          </Panel>
        ) : (
          <Panel className="space-y-4 p-4 sm:p-5">
            {currentBlocked && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-900">
                <p className="font-semibold">{t.blockedBannerTitle}</p>
                <p className="mt-0.5">{lang === 'ka' ? currentItem.blockedReasonKa : currentItem.blockedReason}</p>
                <p className="mt-1 text-xs text-red-800">{t.blockedBannerHint}</p>
              </div>
            )}

            {/* 1. Question as the player sees it + Answer */}
            <PlayerPreviewCard
              key={currentItem.id}
              item={currentItem}
              uiLang={lang}
              countryLabel={
                itemCountry
                  ? `${itemCountry.flag} ${countryName(itemCountry, lang)}`
                  : currentItem.country
              }
            />

            {/* 2. Proof in one line */}
            <p className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-[13px] leading-snug text-slate-800">
              <b className="font-semibold text-slate-950">{t.proofLabel}:</b>{' '}
              “{currentItem.proof.quote}”{' '}
              <a
                href={currentItem.proof.sourceUrl}
                onClick={(e) => {
                  e.preventDefault();
                  toast(currentItem.proof.sourceTitle);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 underline underline-offset-2 hover:text-sky-900"
              >
                <span>{currentItem.proof.sourceTitle}</span>
                <ExternalLink className="h-3 w-3" aria-hidden />
              </a>
            </p>

            {/* 3. Checks ONLY when one is not green */}
            {nonGreenChecks.length === 0 ? (
              <p className="flex items-center gap-1.5 text-xs text-emerald-700">
                <Check className="h-3.5 w-3.5" aria-hidden />
                {t.allChecksPassed}
              </p>
            ) : (
              <div
                className={cn(
                  'space-y-1.5 rounded-lg border px-3.5 py-2.5 text-xs',
                  nonGreenChecks.some((c) => c.state === 'failed')
                    ? 'border-red-200 bg-red-50/70'
                    : 'border-amber-200 bg-amber-50/70'
                )}
              >
                <p className="font-semibold text-slate-900">{t.checksAttention}:</p>
                <ul className="space-y-1">
                  {nonGreenChecks.map((ck) => (
                    <li key={ck.key} className="flex items-start gap-2">
                      <ToneMark tone={checkTone(ck.state)} className="mt-0.5 h-3.5 w-3.5" />
                      <span className="min-w-0 text-slate-800">
                        <b className="font-medium text-slate-950">{ck.key}. {CHECK_LABELS[ck.key][lang]}:</b>{' '}
                        <span className={cn(ck.state === 'failed' && 'font-medium text-red-700')}>
                          {lang === 'ka' ? CHECK_STATE_LABELS[ck.state].ka : ck.detail}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* 4. Three buttons (or Rewrite / Drop when blocked) */}
            {currentBlocked ? (
              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                <Button
                  disabled={isOffline || !agentOn || accountFull}
                  onClick={() => recordDecision('rewrite')}
                  className="h-11 flex-1 sm:flex-none"
                >
                  {t.btnRewrite}
                </Button>
                <Button
                  variant="outline"
                  disabled={isOffline}
                  onClick={() => recordDecision('drop')}
                  className="h-11 flex-1 text-red-700 hover:bg-red-50 hover:text-red-800 sm:flex-none"
                >
                  {t.btnDrop}
                </Button>
              </div>
            ) : (
              <div className="space-y-3 border-t border-slate-100 pt-3">
                <div className="grid grid-cols-3 gap-2">
                  <Button
                    disabled={isOffline}
                    onClick={() => recordDecision('good')}
                    className="h-11 bg-emerald-700 text-white hover:bg-emerald-800"
                  >
                    <Check className="h-4 w-4" aria-hidden />
                    <span>{t.btnGood}</span>
                    <kbd className="ml-1 hidden rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px] sm:inline">G</kbd>
                  </Button>
                  <Button
                    variant="outline"
                    disabled={isOffline}
                    aria-expanded={reviewAction === 'change'}
                    onClick={() => setReviewAction((v) => (v === 'change' ? 'none' : 'change'))}
                    className={cn('h-11', reviewAction === 'change' && 'border-slate-950 bg-slate-100')}
                  >
                    <span>{t.btnChange}</span>
                    <kbd className="ml-1 hidden rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 sm:inline">C</kbd>
                  </Button>
                  <Button
                    variant="outline"
                    disabled={isOffline}
                    aria-expanded={reviewAction === 'not_good'}
                    onClick={() => setReviewAction((v) => (v === 'not_good' ? 'none' : 'not_good'))}
                    className={cn(
                      'h-11 border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800',
                      reviewAction === 'not_good' && 'border-red-600 bg-red-50'
                    )}
                  >
                    <X className="h-4 w-4" aria-hidden />
                    <span>{t.btnNotGood}</span>
                    <kbd className="ml-1 hidden rounded bg-red-100 px-1.5 py-0.5 font-mono text-[10px] text-red-700 sm:inline">N</kbd>
                  </Button>
                </div>

                {reviewAction === 'change' && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (changeNote.trim().length > 0) recordDecision('change', changeNote.trim());
                    }}
                    className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:flex-row"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={changeNote}
                      onChange={(e) => setChangeNote(e.target.value)}
                      placeholder={t.changePlaceholder}
                      aria-label={t.changePlaceholder}
                      className="h-10 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-950 focus-visible:outline-2 focus-visible:outline-brand sm:flex-1"
                    />
                    <Button type="submit" disabled={changeNote.trim().length === 0} className="h-10 shrink-0">
                      {t.changeSend}
                    </Button>
                  </form>
                )}

                {reviewAction === 'not_good' && (
                  <div className="space-y-2 rounded-lg border border-red-200 bg-red-50/60 p-3">
                    <p className="text-xs font-medium text-red-900">{t.notGoodPick}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {REJECTION_REASONS.map((reason, idx) => (
                        <button
                          key={reason.id}
                          type="button"
                          onClick={() =>
                            recordDecision(
                              'not_good',
                              lang === 'ka' ? reason.labelKa : reason.label,
                              reason.hardStop,
                              reason.id as LocalDeskReviewPayload['reason']
                            )
                          }
                          className={cn(
                            'min-h-10 rounded-lg border px-3 py-1.5 text-left text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brand',
                            reason.hardStop
                              ? 'border-red-400 bg-red-600 text-white hover:bg-red-700'
                              : 'border-red-200 bg-white text-slate-900 hover:bg-red-50'
                          )}
                        >
                          <span className="mr-1.5 hidden font-mono text-[11px] opacity-70 sm:inline">{idx + 1}</span>
                          {lang === 'ka' ? reason.labelKa : reason.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </Panel>
        )}
      </div>
    );
  }

  // =========================================================================
  // PAGE 1: SIMPLE 5-MINUTE WORKSPACE
  //   Top: one-line agent strip (On/Off, 34% used, Limit behind it) + EN/ქარ
  //   (a) One headline sentence
  //   (b) The 5 needs
  //   (c) "6 to look at" as one button
  //   (d) "Your own idea"
  //   Below: 2 closed 1-line disclosures ("What you made" + "Always on")
  // =========================================================================
  return (
    <div className="hq-content mx-auto w-full max-w-4xl space-y-6 pb-16">
      {/* Top utility bar: Title + One-line Agent control + Georgian switch */}
      <header className="space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
            {t.pageTitle}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {/* One-line agent bar: 1-click On/Off + usage + Limit drawer toggle (or honest unconnected seat state) */}
            <div className="inline-flex min-h-10 flex-wrap items-center gap-x-2 gap-y-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[13px]">
              {seatConnected ? (
                <>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={agentOn}
                    aria-label={agentOn ? `Stop ${initial.agent.name}` : `Start ${initial.agent.name}`}
                    disabled={isOffline}
                    onClick={() => {
                      const next = !agentOn;
                      setAgentOn(next);
                      toast(next ? t.agentIdle : t.agentPaused);
                    }}
                    className={cn(
                      'inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-40',
                      agentOn
                        ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    )}
                  >
                    <span className={cn('h-2 w-2 rounded-full', agentDotClass)} aria-hidden />
                    {agentOn ? t.agentOn : t.agentOff}
                  </button>

                  <span className="font-medium text-slate-900">{initial.agent.name}</span>
                  <span className="text-slate-600 tabular-nums">· {t.agentUsedShort(effectiveUsed)}</span>

                  <button
                    type="button"
                    aria-expanded={agentOpen}
                    onClick={() => setAgentOpen((v) => !v)}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-brand"
                  >
                    <SlidersHorizontal className="h-3 w-3" aria-hidden />
                    <span>{t.agentLimitBtn(weeklyLimit)}</span>
                  </button>
                </>
              ) : (
                <>
                  <span className="h-2 w-2 rounded-full bg-slate-400" aria-hidden />
                  <span className="font-medium text-slate-900">{initial.agent.name}</span>
                  <span className="text-slate-600">
                    · {lang === 'ka' ? (initial.agent.seatLabelKa ?? initial.agent.seatLabel) : initial.agent.seatLabel}
                  </span>
                </>
              )}
            </div>

            {/* Small EN / ქარ switch */}
            <div
              role="group"
              aria-label="Page language"
              className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white p-0.5 text-[13px] font-medium"
            >
              <Globe className="mx-1.5 h-3.5 w-3.5 text-slate-500" aria-hidden />
              {(['en', 'ka'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  aria-pressed={lang === code}
                  onClick={() => setLang(code)}
                  className={cn(
                    'h-8 rounded-md px-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-brand',
                    lang === code ? 'bg-slate-950 text-white' : 'text-slate-600 hover:text-slate-950'
                  )}
                >
                  {code === 'en' ? 'EN' : 'ქარ'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Collapsible Agent limit panel (behind the Limit button) */}
        {agentOpen && (
          <Panel className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <div className="flex items-center gap-2">
                <span className={cn('h-2 w-2 rounded-full', agentDotClass)} aria-hidden />
                <span className="font-medium text-slate-950">{agentStatusText}</span>
              </div>
              <span className="text-xs text-slate-600">
                {lang === 'ka' ? (initial.agent.seatLabelKa ?? initial.agent.seatLabel) : initial.agent.seatLabel} ·{' '}
                {lang === 'ka' ? (initial.agent.resetsAtKa ?? initial.agent.resetsAt) : initial.agent.resetsAt}
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-700">
                <span>{t.agentLimitLabel}</span>
                <span className="font-semibold tabular-nums">{effectiveUsed}% / {weeklyLimit}%</span>
              </div>
              <Meter
                pct={(effectiveUsed / Math.max(1, weeklyLimit)) * 100}
                tone={accountFull ? 'bad' : effectiveUsed / weeklyLimit > 0.8 ? 'attention' : 'good'}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div role="group" aria-label={t.agentLimitLabel} className="inline-flex rounded-lg bg-slate-100 p-0.5">
                {WEEKLY_LIMITS.map((lim) => (
                  <button
                    key={lim}
                    type="button"
                    disabled={isOffline}
                    aria-pressed={weeklyLimit === lim}
                    onClick={() => {
                      setWeeklyLimit(lim);
                      if (scenario === 'quota' && lim > effectiveUsed) setScenario('normal');
                    }}
                    className={cn(
                      'h-8 rounded-md px-3 text-xs font-medium tabular-nums transition-colors disabled:opacity-40',
                      weeklyLimit === lim ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-950'
                    )}
                  >
                    {lim}%
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={isOffline}
                onClick={() => {
                  const next = !agentOn;
                  setAgentOn(next);
                  toast(next ? t.agentIdle : t.agentPaused);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                {agentOn ? <Pause className="h-3.5 w-3.5" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}
                {agentOn ? (lang === 'ka' ? 'აგენტის გაჩერება' : 'Stop agent') : (lang === 'ka' ? 'აგენტის ჩართვა' : 'Start agent')}
              </button>
            </div>
            <p className="text-xs text-slate-600">{t.agentScopeText}</p>
          </Panel>
        )}

        {/* (a) ONE HEADLINE SENTENCE */}
        <h1 className="font-display text-[24px] font-semibold leading-tight tracking-tight text-slate-950 sm:text-[30px]">
          {headlineSentence}
        </h1>

        {/* Compact country selector + once-per-country owner-switch note */}
        <div className="space-y-2">
          <div className="sm:hidden">
            <select
              aria-label="Filter by country"
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-950 focus-visible:outline-2 focus-visible:outline-brand"
            >
              <option value="all">{t.allCountries}</option>
              {initial.countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {countryName(c, lang)}
                  {c.shortGames > 0 && scenario !== 'empty' ? ` (${c.shortGames})` : ''}
                </option>
              ))}
            </select>
          </div>
          <nav aria-label="Filter by country" className="hidden flex-wrap gap-1.5 sm:flex">
            <button
              type="button"
              aria-pressed={countryFilter === 'all'}
              onClick={() => setCountryFilter('all')}
              className={cn(
                'inline-flex h-8 items-center rounded-lg border px-2.5 text-[13px] font-medium transition-colors',
                countryFilter === 'all'
                  ? 'border-slate-950 bg-slate-950 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              )}
            >
              {t.allCountries}
            </button>
            {initial.countries.map((c) => {
              const active = countryFilter === c.code;
              return (
                <button
                  key={c.code}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCountryFilter(c.code)}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[13px] font-medium transition-colors',
                    active
                      ? 'border-slate-950 bg-slate-950 text-white'
                      : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                  )}
                >
                  <span aria-hidden>{c.flag}</span>
                  <span>{countryName(c, lang)}</span>
                </button>
              );
            })}
          </nav>

          {/* Shown ONCE per country (not repeated on each need line) */}
          <p className="text-[13px] text-slate-600">
            {selectedCountryObj
              ? `${t.ownerOffOne(countryName(selectedCountryObj, lang))} · ${
                  countryGates[selectedCountryObj.code] === 'wait_for_good' ? t.gateWait : t.gateSpot
                }.`
              : t.ownerOffAll}
          </p>
        </div>
      </header>

      {/* Scenario / system alerts (only shown when something needs attention) */}
      {isOffline && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <WifiOff className="h-4 w-4 shrink-0 text-amber-700" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{t.bannerOfflineTitle}</p>
            <p className="text-[13px] text-amber-900">{t.bannerOfflineBody}</p>
          </div>
          <Button size="sm" variant="outline" onClick={() => setScenario('normal')}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden />
            {t.bannerTryAgain}
          </Button>
        </div>
      )}

      {!isOffline && accountFull && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{t.bannerQuotaTitle}</p>
            <p className="text-[13px] text-red-800">{t.bannerQuotaBody}</p>
          </div>
        </div>
      )}

      {!isOffline && !agentOn && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[13px] text-slate-800">
          <span>{t.agentPaused}</span>
          <Button size="sm" variant="outline" onClick={() => setAgentOn(true)}>
            {lang === 'ka' ? 'ჩართვა' : 'Turn on'}
          </Button>
        </div>
      )}

      {!isOffline && scenario === 'check_failed' && currentBlocked && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <ToneMark tone="bad" className="h-4 w-4" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{t.bannerCheckFailedTitle}</p>
            <p className="text-[13px] text-red-800">{t.bannerCheckFailedBody}</p>
          </div>
          <Button size="sm" variant="outline" onClick={() => openView('review')}>
            {t.openReview}
          </Button>
        </div>
      )}

      {!isOffline && scenario === 'stuck' && !retriedStuck && !cancelledStuck && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <ToneMark tone="soon" className="h-4 w-4" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{t.bannerStuckTitle}</p>
            <p className="text-[13px] text-amber-900">{t.bannerStuckBody}</p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => { setRetriedStuck(true); toast.success(t.retryOrder); }}>
              {t.retryOrder}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => { setCancelledStuck(true); toast(t.cancelOrder); }}>
              {t.cancelOrder}
            </Button>
          </div>
        </div>
      )}

      {/* (b) THE 5 NEEDS */}
      <section aria-labelledby="needs-heading" className="space-y-2.5">
        <h2 id="needs-heading" className="font-display text-base font-semibold text-slate-950">
          {t.needsTitle}
        </h2>

        {visibleNeeds.length === 0 ? (
          <Panel className="flex items-start gap-3 p-4">
            <ToneMark tone="good" className="mt-0.5" />
            <p className="text-sm text-slate-700">{t.needsEmptyBody}</p>
          </Panel>
        ) : (
          <Panel className="overflow-hidden">
            <ul className="divide-y divide-slate-100">
              {visibleNeeds.map((need) => {
                const country = countryByCode.get(need.country);
                const ordered = Boolean(orderedNeedIds[need.id]);
                const tone: Tone = need.have === 0 ? 'bad' : 'soon';
                return (
                  <li
                    key={need.id}
                    className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <ToneMark tone={ordered ? 'good' : tone} className="h-4 w-4" />
                        <span className="text-sm font-semibold text-slate-950">
                          <span aria-hidden className="mr-1">{country?.flag}</span>
                          {country ? countryName(country, lang) : need.country} · {lang === 'ka' ? need.gameNameKa : need.gameName}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-800">
                          {need.count} {lang === 'ka' ? need.unitKa : need.unit}
                        </span>
                      </div>
                      <p className="text-sm text-slate-800">{lang === 'ka' ? need.whyKa : need.why}</p>
                      {ordered ? (
                        <p className="text-[13px] text-emerald-800">
                          {lang === 'ka' ? need.afterNextKa : need.afterNext}
                        </p>
                      ) : (
                        <p className="text-[13px] text-slate-600">
                          {lang === 'ka' ? need.whereKa : need.where} ·{' '}
                          <span className="font-medium text-slate-800">
                            {lang === 'ka' ? need.readyTimeKa : need.readyTime}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2 sm:pl-2">
                      {ordered ? (
                        <>
                          <span className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-emerald-50 px-3 text-[13px] font-medium text-emerald-800">
                            <Check className="h-4 w-4" aria-hidden />
                            {t.ordered}
                          </span>
                          <button
                            type="button"
                            disabled={isOffline}
                            onClick={() => handleCancelNeed(need)}
                            className="h-10 rounded-lg px-2 text-[13px] font-medium text-slate-600 underline underline-offset-2 hover:text-slate-950 disabled:opacity-40"
                          >
                            {t.cancel}
                          </button>
                        </>
                      ) : need.makerAvailable === false ? (
                        <span className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-600">
                          {lang === 'ka'
                            ? need.makerNoteKa ?? 'HQ-დან ჯერ ვერ იწყება'
                            : need.makerNote ?? 'Cannot start from HQ yet'}
                        </span>
                      ) : (
                        <Button
                          onClick={() => handleMakeNeed(need)}
                          disabled={!canOrder}
                          aria-label={`${t.makeThese}: ${country?.name ?? need.country} ${need.gameName}`}
                          className="h-10 w-full sm:w-auto"
                        >
                          {t.makeThese}
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Panel>
        )}
      </section>

      {/* (c) "6 TO LOOK AT" AS ONE BUTTON (opens dedicated full review view) */}
      <Panel className="overflow-hidden">
        {fullReviewQueue.length === 0 ? (
          <div className="flex items-center gap-3 px-4 py-3.5 text-sm text-slate-600">
            <ToneMark tone="good" className="h-4 w-4" />
            <span>{t.toLookAtEmpty}</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => openView('review')}
            className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
          >
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-base font-semibold text-slate-950">
                {currentBlocked && <ToneMark tone="bad" className="h-4 w-4" />}
                <span>{t.toLookAtButton(fullReviewQueue.length)}</span>
              </p>
              <p className="text-[13px] text-slate-600">{t.toLookAtSub}</p>
            </div>
            <span className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-slate-950 px-4 text-sm font-medium text-white">
              <span>{t.openReview}</span>
              <ArrowRight className="h-4 w-4" aria-hidden />
            </span>
          </button>
        )}
      </Panel>

      {/* (d) YOUR OWN IDEA */}
      <section aria-labelledby="idea-heading" className="space-y-2.5">
        <h2 id="idea-heading" className="font-display text-base font-semibold text-slate-950">
          {t.ideaTitle}
        </h2>
        <Panel className="space-y-3 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleCreatePlan();
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <input
              ref={ideaInputRef}
              type="text"
              value={ideaText}
              onChange={(e) => setIdeaText(e.target.value)}
              disabled={isOffline}
              placeholder={t.ideaPlaceholder}
              aria-label={t.ideaTitle}
              className="h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-950 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-brand disabled:bg-slate-50 disabled:text-slate-400 sm:flex-1"
            />
            <Button
              type="submit"
              disabled={isOffline || ideaText.trim().length < 3}
              className="h-11 shrink-0"
            >
              <Send className="h-4 w-4" aria-hidden />
              {t.planIt}
            </Button>
          </form>

          {!plan && (
            <div className="flex flex-wrap gap-1.5">
              {EXAMPLE_PROMPTS.map((ex) => {
                const label = lang === 'ka' ? ex.ka : ex.en;
                return (
                  <button
                    key={ex.en}
                    type="button"
                    disabled={isOffline}
                    onClick={() => handleCreatePlan(label)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-left text-xs text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          {plan && (
            <div className="space-y-3.5 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold uppercase tracking-[0.1em] text-slate-600">{t.planHeader}</span>
                <span className="font-medium text-slate-700">
                  {lang === 'ka' ? plan.readyTimeKa : plan.readyTime}
                </span>
              </div>

              {editingPlan ? (
                <div className="space-y-2">
                  <p className="text-xs text-slate-600">{t.planEditHint}</p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <label className="grid gap-1 text-xs font-medium text-slate-700">
                      {t.countryLabel}
                      <select
                        value={plan.countryCode}
                        onChange={(e) => setPlan({ ...plan, countryCode: e.target.value })}
                        className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-950"
                      >
                        {initial.countries.map((c) => (
                          <option key={c.code} value={c.code}>{countryName(c, lang)}</option>
                        ))}
                      </select>
                    </label>
                    <label className="grid gap-1 text-xs font-medium text-slate-700">
                      {t.gameLabel}
                      <select
                        value={plan.game}
                        onChange={(e) => setPlan({ ...plan, game: e.target.value as LocalGameKey })}
                        className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-950"
                      >
                        {(Object.keys(GAME_LABELS) as LocalGameKey[]).map((gk) => (
                          <option key={gk} value={gk}>{GAME_LABELS[gk][lang]}</option>
                        ))}
                      </select>
                    </label>
                    <label className="grid gap-1 text-xs font-medium text-slate-700">
                      {t.countLabel}
                      <select
                        value={plan.count}
                        onChange={(e) => setPlan({ ...plan, count: Number(e.target.value) })}
                        className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-950"
                      >
                        {[5, 10, 15, 20, 30].map((num) => (
                          <option key={num} value={num}>{num}</option>
                        ))}
                      </select>
                    </label>
                    <label className="grid gap-1 text-xs font-medium text-slate-700">
                      {t.levelLabel}
                      <select
                        value={plan.level}
                        onChange={(e) => setPlan({ ...plan, level: e.target.value as PlannedOrder['level'] })}
                        className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-950"
                      >
                        {(['easy', 'medium', 'hard', 'mixed'] as const).map((lv) => (
                          <option key={lv} value={lv}>{LEVEL_LABELS[lv][lang]}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2 text-sm">
                  <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-950">
                    {countryByCode.get(plan.countryCode)?.flag}{' '}
                    {countryByCode.get(plan.countryCode)
                      ? countryName(countryByCode.get(plan.countryCode)!, lang)
                      : plan.countryCode}
                  </span>
                  <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-950">
                    {GAME_LABELS[plan.game][lang]}
                  </span>
                  <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium tabular-nums text-slate-950">
                    {plan.count} {lang === 'ka' ? GAME_LABELS[plan.game].unitKa : GAME_LABELS[plan.game].unitEn}
                  </span>
                  <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-slate-700">
                    {LEVEL_LABELS[plan.level][lang]}
                  </span>
                </div>
              )}

              {plan.examples.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-slate-600">{t.planExamples}</p>
                  <ol className="space-y-1.5">
                    {plan.examples.map((ex, i) => (
                      <li
                        key={ex.en}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] leading-snug text-slate-800"
                      >
                        <span className="mr-1.5 font-semibold text-slate-500">{i + 1}.</span>
                        {lang === 'ka' ? ex.ka : ex.en}
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {plan.question && (
                <div className="space-y-2 border-t border-slate-200 pt-3">
                  <p className="text-[13px] font-medium text-slate-800">
                    {lang === 'ka' ? plan.question.textKa : plan.question.text}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {plan.question.options.map((opt) => {
                      const selected = plan.selectedOption === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            const nextGame: LocalGameKey =
                              opt.id === 'moneyDrop' || opt.id === 'countdown' ? opt.id : plan.game;
                            setPlan({ ...plan, selectedOption: opt.id, game: nextGame });
                          }}
                          className={cn(
                            'rounded-lg border px-3 py-1.5 text-[13px] font-medium transition-colors',
                            selected
                              ? 'border-slate-950 bg-slate-950 text-white'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                          )}
                        >
                          {lang === 'ka' ? opt.labelKa : opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button onClick={handleConfirmPlan} disabled={!canOrder} className="h-10">
                  {t.planConfirm}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setEditingPlan((v) => !v);
                    ideaInputRef.current?.focus();
                  }}
                  className="h-10"
                >
                  {t.planChange}
                </Button>
              </div>
            </div>
          )}
        </Panel>
      </section>

      {/* CLOSED LINE 1: "What you made" (truthful: 0 live, 78 built off, 1,173 waiting for checks) */}
      <Panel className="overflow-hidden">
        <button
          type="button"
          aria-expanded={madeOpen}
          onClick={() => setMadeOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
        >
          <span className="min-w-0 text-sm">
            <b className="font-semibold text-slate-950">{t.madeClosedTitle}</b>
            <span className="mx-2 text-slate-300">·</span>
            <span className="text-slate-700">{t.madeClosedSummary(0, builtOffCount, waitingChecksCount)}</span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-slate-600">
            <span>{madeOpen ? t.hide : t.show}</span>
            <ChevronDown className={cn('h-4 w-4 transition-transform', madeOpen && 'rotate-180')} aria-hidden />
          </span>
        </button>

        {madeOpen && (
          <div className="space-y-4 border-t border-slate-100 px-4 py-4">
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-[13px] text-slate-700">{t.madeNoLiveNote}</p>

            {/* Per-country first-2-weeks gate setting */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">{t.countryGateTitle}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {initial.countries
                  .filter((c) => countryFilter === 'all' || c.code === countryFilter)
                  .slice(0, countryFilter === 'all' ? 4 : 1)
                  .map((c) => {
                    const mode = countryGates[c.code] ?? 'wait_for_good';
                    return (
                      <div key={c.code} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs">
                        <span className="font-medium text-slate-900">
                          <span aria-hidden className="mr-1">{c.flag}</span>
                          {countryName(c, lang)}
                        </span>
                        <div className="inline-flex rounded-md bg-slate-100 p-0.5">
                          <button
                            type="button"
                            disabled={isOffline}
                            aria-pressed={mode === 'wait_for_good'}
                            onClick={() => setCountryGates((g) => ({ ...g, [c.code]: 'wait_for_good' }))}
                            className={cn(
                              'rounded px-2 py-1 font-medium',
                              mode === 'wait_for_good' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
                            )}
                          >
                            {lang === 'ka' ? 'ელოდება „კარგია“-ს' : 'Wait for Good'}
                          </button>
                          <button
                            type="button"
                            disabled={isOffline}
                            aria-pressed={mode === 'spot_check'}
                            onClick={() => setCountryGates((g) => ({ ...g, [c.code]: 'spot_check' }))}
                            className={cn(
                              'rounded px-2 py-1 font-medium',
                              mode === 'spot_check' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
                            )}
                          >
                            {lang === 'ka' ? 'შერჩევით' : 'Spot-check'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Batches list */}
            <ul className="divide-y divide-slate-100 border-t border-slate-100">
              {visibleBatches.map((b) => {
                const country = countryByCode.get(b.country);
                const badge =
                  b.status === 'ready_off'
                    ? t.statusReadyOff
                    : b.status === 'making'
                      ? t.statusMaking
                      : b.status === 'stuck'
                        ? t.statusStuck
                        : t.statusChecks;
                return (
                  <li key={b.id} className="flex flex-col gap-1.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-950">
                        <ToneMark tone={batchTone(b.status)} className="h-3.5 w-3.5" />
                        <span>
                          <span aria-hidden className="mr-1">{country?.flag}</span>
                          {lang === 'ka' ? b.titleKa : b.title}
                        </span>
                      </p>
                      <p className="text-xs text-slate-600">
                        <b className="font-medium text-slate-800">{badge}</b> · {lang === 'ka' ? b.daysLabelKa : b.daysLabel} · {t.ownerOff}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 text-xs tabular-nums">
                      {b.builtOff > 0 && (
                        <span className="rounded bg-amber-50 px-2 py-0.5 font-medium text-amber-800">
                          {b.builtOff} {lang === 'ka' ? 'დღე (გამორთული)' : 'days (off)'}
                        </span>
                      )}
                      {b.waitingChecks > 0 && (
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                          {b.waitingChecks} {lang === 'ka' ? 'შემოწმებაზე' : 'in checks'}
                        </span>
                      )}
                      {b.status === 'stuck' && (
                        <>
                          <Button size="sm" variant="outline" onClick={() => setRetriedStuck(true)}>
                            {t.retryOrder}
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setCancelledStuck(true)}>
                            {t.cancelOrder}
                          </Button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </Panel>

      {/* CLOSED LINE 2: "Always on — rules no button can skip" */}
      <Panel className="overflow-hidden bg-slate-50/60">
        <button
          type="button"
          aria-expanded={rulesOpen}
          onClick={() => setRulesOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-100/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
        >
          <span className="flex min-w-0 items-center gap-2 text-sm">
            <Lock className="h-3.5 w-3.5 shrink-0 text-slate-600" aria-hidden />
            <span className="min-w-0">
              <b className="font-semibold text-slate-950">{t.rulesClosedTitle}</b>
              <span className="mx-2 hidden text-slate-300 sm:inline">·</span>
              <span className="hidden text-slate-600 sm:inline">{t.rulesClosedSummary}</span>
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-slate-600">
            <span>{rulesOpen ? t.hide : t.show}</span>
            <ChevronDown className={cn('h-4 w-4 transition-transform', rulesOpen && 'rotate-180')} aria-hidden />
          </span>
        </button>

        {rulesOpen && (
          <ul className="space-y-2 border-t border-slate-200/80 px-4 py-3.5 text-[13px] leading-snug text-slate-700">
            {HARD_RULES.map((rule) => (
              <li key={rule.en} className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden />
                <span>{rule[lang]}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {/* Discreet prototype state bar (dev preview only) */}
      {isPreview && (
        <footer className="rounded-xl border border-dashed border-slate-300 bg-white/80 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-semibold text-slate-600">{t.previewBarLabel}</span>
            {(['normal', 'empty', 'quota', 'check_failed', 'stuck', 'offline'] as const).map((sc) => (
              <button
                key={sc}
                type="button"
                aria-pressed={scenario === sc}
                onClick={() => {
                  setScenario(sc);
                  setReviewAction('none');
                  if (sc === 'stuck') {
                    setRetriedStuck(false);
                    setCancelledStuck(false);
                  }
                }}
                className={cn(
                  'h-7 rounded-md border px-2 font-medium transition-colors',
                  scenario === sc
                    ? 'border-slate-950 bg-slate-950 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                )}
              >
                {SCENARIO_LABELS[sc][lang]}
              </button>
            ))}
          </div>
        </footer>
      )}
    </div>
  );
}
