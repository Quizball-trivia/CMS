'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  Check,
  ExternalLink,
  Globe,
  Lock,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  WifiOff,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { EmptyState, Meter, Panel, Section } from '../hq-ui';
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
  parseIdeaPrompt,
} from './local-desk.copy';
import type {
  DeskLang,
  LocalDeskData,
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

type MadeFilter = 'all' | 'live' | 'waiting_checks' | 'ready_off' | 'orders';

function checkTone(state: 'passed' | 'open' | 'failed'): Tone {
  if (state === 'passed') return 'good';
  if (state === 'failed') return 'bad';
  return 'off';
}

function batchTone(status: MadeBatch['status']): Tone {
  if (status === 'live') return 'good';
  if (status === 'blocked') return 'bad';
  if (status === 'stuck' || status === 'ready_off') return 'soon';
  return 'off';
}

export function LocalDesk({ initial, isPreview = false }: { initial: LocalDeskData; isPreview?: boolean }) {
  const [lang, setLang] = useState<DeskLang>('en');
  const [scenario, setScenario] = useState<PreviewScenario>('normal');
  const [countryFilter, setCountryFilter] = useState<string>('all');

  // Agent controls
  const [agentOn, setAgentOn] = useState<boolean>(initial.agent.isOn);
  const [weeklyUsed, setWeeklyUsed] = useState<number>(initial.agent.weeklyUsed);
  const [weeklyLimit, setWeeklyLimit] = useState<number>(initial.agent.weeklyLimit);

  // Ordered needs & custom orders
  const [orderedNeedIds, setOrderedNeedIds] = useState<Record<string, string>>({});
  const [customBatches, setCustomBatches] = useState<MadeBatch[]>([]);
  const [retriedStuck, setRetriedStuck] = useState<boolean>(false);
  const [cancelledStuck, setCancelledStuck] = useState<boolean>(false);

  // Your own idea
  const [ideaText, setIdeaText] = useState<string>('');
  const [plan, setPlan] = useState<PlannedOrder | null>(null);
  const [editingPlan, setEditingPlan] = useState<boolean>(false);

  // Look at these (review queue)
  const [decisions, setDecisions] = useState<ReviewDecision[]>([]);
  const [reviewAction, setReviewAction] = useState<'none' | 'change' | 'not_good'>('none');
  const [changeNote, setChangeNote] = useState<string>('');

  // What you made
  const [madeFilter, setMadeFilter] = useState<MadeFilter>('all');

  const madeRef = useRef<HTMLDivElement>(null);
  const reviewRef = useRef<HTMLDivElement>(null);
  const agentRef = useRef<HTMLDivElement>(null);
  const ideaInputRef = useRef<HTMLInputElement>(null);
  const orderSeqRef = useRef(0);

  const t = COPY[lang];
  const countryByCode = useMemo(
    () => new Map(initial.countries.map((c) => [c.code, c])),
    [initial.countries]
  );

  // Scenario-adjusted derived values
  const isOffline = scenario === 'offline';
  const effectiveUsed = scenario === 'quota' ? Math.max(weeklyUsed, weeklyLimit) : weeklyUsed;
  const accountFull = effectiveUsed >= weeklyLimit;
  const canOrder = !isOffline && agentOn && !accountFull;

  // Needs list (max 5)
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
    const base = scenario === 'check_failed'
      ? [initial.failedCheckItem, ...initial.reviewQueue]
      : initial.reviewQueue;
    const filtered = countryFilter === 'all' ? base : base.filter((i) => i.country === countryFilter);
    return filtered.filter((i) => !decidedIds.has(i.id));
  }, [initial.reviewQueue, initial.failedCheckItem, scenario, countryFilter, decidedIds]);

  const currentItem = fullReviewQueue[0] ?? null;
  const currentBlocked = Boolean(currentItem?.blockedReason);

  // What you made batches
  const allBatches = useMemo<MadeBatch[]>(() => {
    const list: MadeBatch[] = [...customBatches];
    if (scenario === 'stuck' && !cancelledStuck) {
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

  const filteredBatches = useMemo(() => {
    const byCountry = countryFilter === 'all'
      ? allBatches
      : allBatches.filter((b) => b.country === countryFilter);
    if (madeFilter === 'all') return byCountry;
    if (madeFilter === 'live') return byCountry.filter((b) => b.status === 'live');
    if (madeFilter === 'waiting_checks') return byCountry.filter((b) => b.status === 'waiting_checks' || b.status === 'blocked');
    if (madeFilter === 'ready_off') return byCountry.filter((b) => b.status === 'ready_off');
    return byCountry.filter((b) => b.status === 'making' || b.status === 'stuck');
  }, [allBatches, countryFilter, madeFilter]);

  const liveBatches = useMemo(
    () => allBatches.filter((b) => b.status === 'live' && (countryFilter === 'all' || b.country === countryFilter)),
    [allBatches, countryFilter]
  );

  const liveDaysCount = useMemo(
    () => liveBatches.reduce((sum, b) => sum + b.live, 0),
    [liveBatches]
  );

  const waitingChecksCount = useMemo(() => {
    if (countryFilter === 'all') return initial.madeSummary.waitingChecks + customBatches.reduce((s, b) => s + b.waitingChecks, 0);
    return allBatches.filter((b) => b.country === countryFilter).reduce((s, b) => s + b.waitingChecks, 0);
  }, [initial.madeSummary.waitingChecks, allBatches, customBatches, countryFilter]);

  const readyOffCount = useMemo(() => {
    if (countryFilter === 'all') return initial.madeSummary.readySwitchOff;
    return allBatches.filter((b) => b.country === countryFilter && b.status === 'ready_off').reduce((s, b) => s + b.ready, 0);
  }, [initial.madeSummary.readySwitchOff, allBatches, countryFilter]);

  const activeOrder = customBatches.find((b) => b.status === 'making');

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
      ownerLive: need.ownerLive,
      waitingChecks: need.count,
      ready: 0,
      live: 0,
      daysLabel: `Making now (${need.level}) · then checks a–g`,
      daysLabelKa: `კეთდება (${need.levelKa}) · შემდეგ a–g შემოწმება`,
      plays: 0,
      solveRate: null,
      refusedNote: need.ownerLive ? 'Will enter game after checks' : 'Held until owner switches country on',
      refusedNoteKa: need.ownerLive ? 'შემოწმების შემდეგ შევა თამაშში' : 'დაიცდის მფლობელის ჩართვამდე',
    };
    setOrderedNeedIds((prev) => ({ ...prev, [need.id]: batchId }));
    setCustomBatches((prev) => [newBatch, ...prev]);
    setWeeklyUsed((u) => Math.min(initial.agent.weeklyCapacity, u + need.estUnits));
    toast.success(
      lang === 'ka'
        ? `შეკვეთა გაიგზავნა: ${need.count} ${need.unitKa}`
        : `Sent to ${initial.agent.name}: ${need.count} ${need.unit}`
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
    setWeeklyUsed((u) => Math.max(initial.agent.weeklyUsed, u - need.estUnits));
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
      ownerLive: country?.ownerLive ?? false,
      waitingChecks: plan.count,
      ready: 0,
      live: 0,
      daysLabel: `Making from your idea: "${plan.prompt.slice(0, 60)}"`,
      daysLabelKa: `კეთდება შენი იდეით: „${plan.prompt.slice(0, 60)}“`,
      plays: 0,
      solveRate: null,
      refusedNote: 'Then checks a–g & your review',
      refusedNoteKa: 'შემდეგ a–g შემოწმება და შენი ნახვა',
    };
    setCustomBatches((prev) => [batch, ...prev]);
    setWeeklyUsed((u) => Math.min(initial.agent.weeklyCapacity, u + plan.estUnits));
    setPlan(null);
    setEditingPlan(false);
    setIdeaText('');
    toast.success(
      lang === 'ka'
        ? `დაიწყო: ${plan.count} ${gameInfo.unitKa} (${country?.nameKa ?? ''})`
        : `Started: ${plan.count} ${gameInfo.unitEn} for ${country?.name ?? plan.countryCode}`
    );
  };

  const recordDecision = useCallback(
    (action: ReviewDecision['action'], note?: string, hardStop?: boolean) => {
      if (!currentItem || isOffline) return;
      setDecisions((prev) => [{ item: currentItem, action, note, hardStop }, ...prev]);
      setReviewAction('none');
      setChangeNote('');

      if (action === 'good') {
        toast.success(
          lang === 'ka'
            ? 'მონიშნულია როგორც კარგი (a–g შემოწმება ძალაშია).'
            : 'Marked good (checks a–g still apply).'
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
    [currentItem, isOffline, lang]
  );

  const handleUndoDecision = useCallback(() => {
    setDecisions((prev) => prev.slice(1));
    setReviewAction('none');
    setChangeNote('');
  }, []);

  // Keyboard shortcuts for "Look at these" (G Good, C Change, N Not good, 1-6 reason, Z Undo)
  useEffect(() => {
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
          recordDecision('not_good', lang === 'ka' ? reason.labelKa : reason.label, reason.hardStop);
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
  }, [currentItem, currentBlocked, isOffline, reviewAction, decisions.length, handleUndoDecision, recordDecision, lang]);

  const jumpToLive = () => {
    setMadeFilter('live');
    madeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const jumpToReview = () => {
    reviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const agentStatusText = !agentOn
    ? t.agentPaused
    : accountFull
      ? t.agentEmpty
      : activeOrder
        ? t.agentWorking(lang === 'ka' ? activeOrder.titleKa : activeOrder.title)
        : t.agentIdle;

  const agentDotClass = !agentOn
    ? 'bg-slate-400'
    : accountFull
      ? 'bg-red-500'
      : activeOrder
        ? 'bg-amber-500'
        : 'bg-emerald-500';

  const statusBadge = (status: MadeBatch['status']) => {
    if (status === 'live') return t.statusLive;
    if (status === 'ready_off') return t.statusReadyOff;
    if (status === 'waiting_checks') return t.statusChecks;
    if (status === 'making') return t.statusMaking;
    if (status === 'blocked') return t.statusBlocked;
    return t.statusStuck;
  };

  const liveCountryNames = useMemo(() => {
    const codes = new Set(liveBatches.map((b) => b.country));
    return initial.countries.filter((c) => codes.has(c.code)).map((c) => countryName(c, lang));
  }, [liveBatches, initial.countries, lang]);

  return (
    <div className="hq-content mx-auto w-full max-w-7xl space-y-6 pb-16">
      {/* Top header: clean flat HQ style, sentence case, EN/KA toggle & Agent quick status */}
      <header className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-[24px] font-semibold leading-tight tracking-tight text-slate-950 sm:text-[28px]">
              {t.pageTitle}
            </h1>
            <p className="mt-1 max-w-2xl text-sm leading-snug text-slate-600">{t.pageSubtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            {/* Compact agent status button (jumps to agent panel on mobile/desktop) */}
            <button
              type="button"
              onClick={() => agentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[13px] font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-brand"
            >
              <span className={cn('h-2 w-2 rounded-full', agentDotClass)} aria-hidden />
              <span>{initial.agent.name}</span>
              <span className="text-slate-500 tabular-nums">· {effectiveUsed}%/{weeklyLimit}%</span>
            </button>

            {/* Georgian / English switch */}
            <div
              role="group"
              aria-label="Page language"
              className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white p-0.5 text-[13px] font-medium"
            >
              <Globe className="mx-2 h-3.5 w-3.5 text-slate-500" aria-hidden />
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

        {/* Country quick filter: compact select on phone (<sm), chip bar on sm+ */}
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
              'inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brand',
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
                  'inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brand',
                  active
                    ? 'border-slate-950 bg-slate-950 text-white'
                    : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                )}
              >
                <span aria-hidden>{c.flag}</span>
                <span>{countryName(c, lang)}</span>
                {c.shortGames > 0 && scenario !== 'empty' && (
                  <span
                    className={cn(
                      'inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[11px] font-semibold tabular-nums',
                      active ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                    )}
                    title={lang === 'ka' ? 'თამაშები 30 დღეზე ნაკლებით' : 'Games under 30 days'}
                  >
                    {c.shortGames}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Top 4-number strip: answers "what is live" and "what waits" at a glance (0-1 clicks) */}
        <Panel className="grid grid-cols-2 divide-x divide-y divide-slate-100 overflow-hidden sm:grid-cols-4 sm:divide-y-0">
          <button
            type="button"
            onClick={jumpToLive}
            className="min-w-0 px-4 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
          >
            <div className="text-[11px] font-semibold uppercase tracking-[0.11em] text-slate-600">{t.statLive}</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-2xl font-semibold tabular-nums text-emerald-700">
                {liveDaysCount}
              </span>
              <span className="text-xs font-medium text-slate-600">
                {lang === 'ka' ? 'დღე' : 'days'}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[12px] text-slate-600">
              {liveCountryNames.length > 0
                ? lang === 'ka'
                  ? `ჯვარედინი · ${liveCountryNames.length} ქვეყანა`
                  : `Tic Tac Toe · ${liveCountryNames.length} ${liveCountryNames.length === 1 ? 'country' : 'countries'}`
                : lang === 'ka'
                  ? 'ამ ქვეყანაში ჩამრთველი გამორთულია'
                  : 'Owner switch off here'}
            </p>
          </button>

          <button
            type="button"
            onClick={jumpToReview}
            className="min-w-0 px-4 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
          >
            <div className="text-[11px] font-semibold uppercase tracking-[0.11em] text-slate-600">{t.statReview}</div>
            <div className="mt-1 font-display text-2xl font-semibold tabular-nums text-slate-950">
              {fullReviewQueue.length}
            </div>
            <p className="mt-0.5 truncate text-[12px] text-slate-600">{t.statReviewNote}</p>
          </button>

          <button
            type="button"
            onClick={() => {
              setMadeFilter('waiting_checks');
              madeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="min-w-0 px-4 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
          >
            <div className="text-[11px] font-semibold uppercase tracking-[0.11em] text-slate-600">{t.statWaiting}</div>
            <div className="mt-1 font-display text-2xl font-semibold tabular-nums text-slate-950">
              {waitingChecksCount.toLocaleString('en-US')}
            </div>
            <p className="mt-0.5 truncate text-[12px] text-slate-600">{t.statWaitingNote}</p>
          </button>

          <button
            type="button"
            onClick={() => {
              setMadeFilter('ready_off');
              madeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="min-w-0 px-4 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
          >
            <div className="text-[11px] font-semibold uppercase tracking-[0.11em] text-slate-600">{t.statReady}</div>
            <div className="mt-1 font-display text-2xl font-semibold tabular-nums text-amber-700">
              {readyOffCount}
            </div>
            <p className="mt-0.5 truncate text-[12px] text-slate-600">{t.statReadyNote}</p>
          </button>
        </Panel>
      </header>

      {/* Scenario / system alerts */}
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

      {!isOffline && scenario === 'check_failed' && currentBlocked && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <ToneMark tone="bad" className="h-4 w-4" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{t.bannerCheckFailedTitle}</p>
            <p className="text-[13px] text-red-800">{t.bannerCheckFailedBody}</p>
          </div>
          <Button size="sm" variant="outline" onClick={jumpToReview}>
            <ArrowDown className="h-3.5 w-3.5" aria-hidden />
            {t.reviewTitle}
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
            <Button size="sm" variant="ghost" onClick={() => { setCancelledStuck(true); toast(t.cancel); }}>
              {t.cancelOrder}
            </Button>
          </div>
        </div>
      )}

      {/* Main 2-column grid on xl, clean single column on smaller screens / 390px phone */}
      <div className="grid items-start gap-7 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-8">
          {/* 1. WHAT WE NEED THIS WEEK (max 5 lines) */}
          <Section title={t.needsTitle} count={visibleNeeds.length} description={t.needsDesc}>
            {visibleNeeds.length === 0 ? (
              <Panel className="flex items-start gap-3 p-5">
                <ToneMark tone="good" className="mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-slate-950">{t.needsEmptyTitle}</p>
                  <p className="mt-0.5 text-[13px] text-slate-600">{t.needsEmptyBody}</p>
                </div>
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
                        <div className="min-w-0 flex-1 space-y-1">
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
                          <p className="text-[13px] text-slate-600">
                            {lang === 'ka' ? need.whereKa : need.where}
                            {!need.ownerLive && (
                              <span className="text-slate-500"> · {t.heldUntilOwner}</span>
                            )}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2 sm:pl-2">
                          {ordered ? (
                            <>
                              <span className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-emerald-50 px-3 text-[13px] font-medium text-emerald-800">
                                <Check className="h-4 w-4" aria-hidden />
                                {t.queued}
                              </span>
                              <button
                                type="button"
                                disabled={isOffline}
                                onClick={() => handleCancelNeed(need)}
                                className="h-10 rounded-lg px-2.5 text-[13px] font-medium text-slate-600 underline underline-offset-2 hover:text-slate-950 disabled:opacity-40"
                              >
                                {t.cancel}
                              </button>
                            </>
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
          </Section>

          {/* 2. YOUR OWN IDEA */}
          <Section title={t.ideaTitle} description={t.ideaDesc}>
            <Panel className="space-y-4 p-4">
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

              {/* Subtle 1-tap example ideas when no plan is open */}
              {!plan && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {EXAMPLE_PROMPTS.map((ex) => {
                    const label = lang === 'ka' ? ex.ka : ex.en;
                    return (
                      <button
                        key={ex.en}
                        type="button"
                        disabled={isOffline}
                        onClick={() => handleCreatePlan(label)}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-xs text-slate-700 hover:border-slate-300 hover:bg-slate-100 disabled:opacity-40"
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Inline agent plan reply */}
              {plan && (
                <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-600">
                      {initial.agent.name} · {t.planHeader}
                    </p>
                    <span className="text-xs text-slate-600 tabular-nums">
                      ~{plan.estUnits} {lang === 'ka' ? 'ერთეული' : 'units'}
                    </span>
                  </div>

                  {/* Plan summary pills or inline editor */}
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

                  {/* 2 example questions */}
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

                  {/* At most one clarifying question with pre-selected default */}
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
                    {!canOrder && (
                      <span className="text-xs text-red-700">
                        {isOffline ? t.bannerOfflineTitle : accountFull ? t.bannerQuotaTitle : t.agentPaused}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </Panel>
          </Section>

          {/* 3. LOOK AT THESE (one finished item at a time) */}
          <div ref={reviewRef} className="scroll-mt-6">
            <Section
              title={t.reviewTitle}
              count={fullReviewQueue.length}
              countTone={currentBlocked ? 'attention' : 'neutral'}
              description={t.reviewDesc}
              actions={
                <div className="flex items-center gap-3">
                  {decisions.length > 0 && (
                    <button
                      type="button"
                      onClick={handleUndoDecision}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                      {t.undo}
                    </button>
                  )}
                  <span className="hidden text-xs text-slate-500 lg:inline">{t.reviewKeys}</span>
                </div>
              }
            >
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
                          ? 'მონიშნულია როგორც კარგი (a–g შემოწმება ძალაშია).'
                          : 'Marked good (checks a–g still apply).'
                        : decisions[0]!.action === 'change'
                          ? lang === 'ka'
                            ? `ცვლილება გაიგზავნა: „${decisions[0]!.note}“`
                            : `Change sent to agent: "${decisions[0]!.note}"`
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
                <Panel className="flex items-start gap-3 p-5">
                  <ToneMark tone="good" className="mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-slate-950">{t.reviewEmptyTitle}</p>
                    <p className="mt-0.5 text-[13px] text-slate-600">{t.reviewEmptyBody}</p>
                  </div>
                </Panel>
              ) : (
                <Panel className="space-y-4 p-4">
                  {/* Blocked item banner when check_failed */}
                  {currentBlocked && (
                    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-900">
                      <p className="font-semibold">{t.blockedBannerTitle}</p>
                      <p className="mt-0.5">{lang === 'ka' ? currentItem.blockedReasonKa : currentItem.blockedReason}</p>
                      <p className="mt-1 text-xs text-red-800">{t.blockedBannerHint}</p>
                    </div>
                  )}

                  {/* Player view card */}
                  <PlayerPreviewCard
                    key={currentItem.id}
                    item={currentItem}
                    uiLang={lang}
                    countryLabel={
                      countryByCode.get(currentItem.country)
                        ? `${countryByCode.get(currentItem.country)!.flag} ${countryName(countryByCode.get(currentItem.country)!, lang)}`
                        : currentItem.country
                    }
                  />

                  {/* Proof & Source + Checks a–g */}
                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-3.5">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-600">
                        {t.proofLabel}
                      </p>
                      <p className="text-[13px] leading-relaxed text-slate-800">“{currentItem.proof.quote}”</p>
                      <a
                        href={currentItem.proof.sourceUrl}
                        onClick={(e) => {
                          e.preventDefault();
                          toast(currentItem.proof.sourceTitle);
                        }}
                        className="inline-flex items-center gap-1 pt-0.5 text-xs font-medium text-sky-700 underline underline-offset-2 hover:text-sky-900"
                      >
                        <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
                        <span>{currentItem.proof.sourceTitle}</span>
                      </a>
                    </div>

                    <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3.5">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-600">
                        {t.checksLabel}
                      </p>
                      <ul className="space-y-1.5 text-xs">
                        {currentItem.checks.map((ck) => (
                          <li key={ck.key} className="flex items-start gap-2">
                            <ToneMark tone={checkTone(ck.state)} className="mt-0.5 h-3.5 w-3.5" />
                            <span className="min-w-0 text-slate-700">
                              <b className="font-medium text-slate-950">{ck.key}. {CHECK_LABELS[ck.key][lang]}:</b>{' '}
                              <span className={cn(ck.state === 'failed' && 'font-medium text-red-700')}>
                                {lang === 'ka' ? CHECK_STATE_LABELS[ck.state].ka : ck.detail}
                              </span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Three buttons (or Rewrite / Drop when blocked by automated check) */}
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

                      {/* Change: one line what */}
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
                            className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-950 focus-visible:outline-2 focus-visible:outline-brand"
                          />
                          <Button type="submit" disabled={changeNote.trim().length === 0} className="h-10 shrink-0">
                            {t.changeSend}
                          </Button>
                        </form>
                      )}

                      {/* Not good: one-tap why */}
                      {reviewAction === 'not_good' && (
                        <div className="space-y-2 rounded-lg border border-red-200 bg-red-50/60 p-3">
                          <p className="text-xs font-medium text-red-900">{t.notGoodPick}</p>
                          <div className="flex flex-wrap gap-1.5">
                            {REJECTION_REASONS.map((reason, idx) => (
                              <button
                                key={reason.id}
                                type="button"
                                onClick={() =>
                                  recordDecision('not_good', lang === 'ka' ? reason.labelKa : reason.label, reason.hardStop)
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
            </Section>
          </div>

          {/* 4. WHAT YOU MADE */}
          <div ref={madeRef} className="scroll-mt-6">
            <Section title={t.madeTitle} description={t.madeDesc}>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter what you made">
                {(
                  [
                    ['all', t.filterAll],
                    ['live', `${t.filterLive} (${liveBatches.length})`],
                    ['waiting_checks', t.filterChecks],
                    ['ready_off', t.filterReady],
                    ['orders', t.filterOrders],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={madeFilter === key}
                    onClick={() => setMadeFilter(key)}
                    className={cn(
                      'h-9 rounded-lg border px-3 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brand',
                      madeFilter === key
                        ? 'border-slate-950 bg-slate-950 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {filteredBatches.length === 0 ? (
                <EmptyState>
                  {lang === 'ka' ? 'ამ ფილტრში ჯერ არაფერია.' : 'Nothing in this view yet.'}
                </EmptyState>
              ) : (
                <Panel className="overflow-hidden">
                  <ul className="divide-y divide-slate-100">
                    {filteredBatches.map((b) => {
                      const country = countryByCode.get(b.country);
                      return (
                        <li
                          key={b.id}
                          className="grid grid-cols-1 gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <ToneMark tone={batchTone(b.status)} className="h-4 w-4" />
                              <span className="text-sm font-semibold text-slate-950">
                                <span aria-hidden className="mr-1">{country?.flag}</span>
                                {lang === 'ka' ? b.titleKa : b.title}
                              </span>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                                {lang === 'ka' ? b.gameNameKa : b.gameName}
                              </span>
                            </div>
                            <p className="text-[13px] text-slate-700">
                              <b className="font-medium text-slate-950">{statusBadge(b.status)}</b>
                              {' · '}
                              {lang === 'ka' ? b.daysLabelKa : b.daysLabel}
                            </p>
                            <p className="text-xs text-slate-600">
                              {t.playsFmt(b.plays, b.solveRate)}
                              {' · '}
                              {lang === 'ka' ? b.refusedNoteKa : b.refusedNote}
                              {' · '}
                              <span className={b.ownerLive ? 'text-emerald-700' : 'text-slate-500'}>
                                {b.ownerLive ? t.ownerOn : t.ownerOff}
                              </span>
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums sm:justify-end">
                            {b.live > 0 && (
                              <span className="rounded-md bg-emerald-50 px-2 py-1 font-semibold text-emerald-800">
                                {b.live} {lang === 'ka' ? 'დღე ლაივში' : 'days live'}
                              </span>
                            )}
                            {b.ready > 0 && b.live === 0 && (
                              <span className="rounded-md bg-amber-50 px-2 py-1 font-semibold text-amber-800">
                                {b.ready} {lang === 'ka' ? 'მზადაა' : 'ready'}
                              </span>
                            )}
                            {b.waitingChecks > 0 && (
                              <span className="rounded-md bg-slate-100 px-2 py-1 font-medium text-slate-700">
                                {b.waitingChecks} {lang === 'ka' ? 'შემოწმებაზე' : 'in checks'}
                              </span>
                            )}
                            {b.status === 'stuck' && (
                              <div className="flex gap-1.5">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setRetriedStuck(true);
                                    toast.success(t.retryOrder);
                                  }}
                                >
                                  {t.retryOrder}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setCancelledStuck(true);
                                    toast(t.cancelOrder);
                                  }}
                                >
                                  {t.cancelOrder}
                                </Button>
                              </div>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </Panel>
              )}
            </Section>
          </div>
        </div>

        {/* RIGHT RAIL: 5. THE AGENT & HARD RULES */}
        <aside className="min-w-0 space-y-5 xl:sticky xl:top-6">
          <div ref={agentRef} className="scroll-mt-6">
            <Panel className="space-y-4 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-600">
                    {t.agentTitle}
                  </p>
                  <h2 className="mt-0.5 font-display text-lg font-semibold text-slate-950">
                    {initial.agent.name}
                  </h2>
                  <p className="text-xs text-slate-600">
                    {lang === 'ka' ? (initial.agent.providerKa ?? initial.agent.provider) : initial.agent.provider}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={agentOn}
                  aria-label={t.agentTitle}
                  disabled={isOffline}
                  onClick={() => {
                    setAgentOn((v) => !v);
                    toast(agentOn ? t.agentPaused : t.agentIdle);
                  }}
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-40',
                    agentOn
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
                  )}
                >
                  {agentOn ? <Pause className="h-3.5 w-3.5" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}
                  {agentOn ? t.agentOn : t.agentOff}
                </button>
              </div>

              {/* What it does now */}
              <div className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2.5 text-[13px] text-slate-800">
                <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', agentDotClass)} aria-hidden />
                <span className="min-w-0 leading-snug">{agentStatusText}</span>
              </div>

              {/* Weekly account usage & limit Tato sets */}
              <div className="space-y-2 border-t border-slate-100 pt-3">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-700">{t.agentAccountLabel}</span>
                  <span className="tabular-nums text-slate-600">{effectiveUsed}% / {weeklyLimit}%</span>
                </div>
                <Meter
                  pct={(effectiveUsed / Math.max(1, weeklyLimit)) * 100}
                  tone={accountFull ? 'bad' : effectiveUsed / weeklyLimit > 0.8 ? 'attention' : 'good'}
                />
                <p className="text-xs text-slate-600">
                  {t.agentUsedOf(effectiveUsed, initial.agent.weeklyCapacity)} ·{' '}
                  {lang === 'ka' ? (initial.agent.resetsAtKa ?? initial.agent.resetsAt) : initial.agent.resetsAt}
                </p>

                <div className="pt-1">
                  <p className="mb-1.5 text-xs font-medium text-slate-700">{t.agentLimitLabel}</p>
                  <div role="group" aria-label={t.agentLimitLabel} className="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-0.5">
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
                          'h-8 rounded-md text-xs font-medium tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-40',
                          weeklyLimit === lim ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-950'
                        )}
                      >
                        {lim}%
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3 text-xs text-slate-600">
                <span className="font-medium text-slate-800">{t.agentScopeLabel}:</span> {t.agentScopeText}
              </div>
            </Panel>
          </div>

          {/* Locked hard rules — no switches, cannot be skipped */}
          <Panel className="space-y-3 bg-slate-50/70 p-4">
            <div className="flex items-start gap-2">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-700" aria-hidden />
              <div>
                <h3 className="text-sm font-semibold text-slate-950">{t.rulesTitle}</h3>
                <p className="text-xs text-slate-600">{t.rulesSubtitle}</p>
              </div>
            </div>
            <ul className="space-y-2 text-[13px] leading-snug text-slate-700">
              {HARD_RULES.map((rule) => (
                <li key={rule.en} className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden />
                  <span>{rule[lang]}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </aside>
      </div>

      {/* Discreet prototype state bar (dev preview only — lets reviewers test every state in 1 click) */}
      {isPreview && (
        <footer className="rounded-xl border border-dashed border-slate-300 bg-white/80 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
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
                  'h-8 rounded-md border px-2.5 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brand',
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
