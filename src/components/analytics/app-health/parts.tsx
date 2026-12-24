'use client';

import Link from 'next/link';
import { ArrowLeft, Loader2, RotateCw } from 'lucide-react';
import { kindColor, kindLabel, platformLabel, stateWords, stepWords, type StepTone } from '@/lib/app-health/words';
import type { AppStep, ProblemState, SessionProblem } from '@/lib/app-health/types';
import { cn } from '@/lib/utils';

export const CARD = 'rounded-md border border-[#D0D1C9] bg-white';
export const BUTTON = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-[#D0D1C9] bg-white px-3 text-sm font-medium text-[#1E1F23] hover:bg-[#F7F8F5] disabled:opacity-40';
export const HOME = '/analytics/app-health';
export const problemHref = (fingerprint: string, includeTest = false) => `${HOME}/problems/${fingerprint}${includeTest ? '?test=1' : ''}`;
export const sessionHref = (id: string) => `${HOME}/sessions/${id}`;

export function Spinner() {
  return <div role="status" aria-label="Loading" className={cn(CARD, 'py-16 text-center')}><Loader2 className="mx-auto h-5 w-5 animate-spin text-[#1d4aff]" /></div>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className={cn(CARD, 'px-6 py-12 text-center text-sm text-[#5B5E6B]')}>{children}</div>;
}

export function LoadFailed({ what, retry }: { what: string; retry?: () => void }) {
  return (
    <div className={cn(CARD, 'px-6 py-12 text-center')}>
      <p className="text-[17px] font-semibold text-[#1E1F23]">Could not load {what}</p>
      <p className="mt-1 text-sm text-[#5B5E6B]">The server did not answer.</p>
      {retry && <button type="button" onClick={retry} className={cn(BUTTON, 'mt-4')}><RotateCw className="h-4 w-4" />Try again</button>}
    </div>
  );
}

export function BackLink({ tab, label }: { tab: 'problems' | 'sessions'; label: string }) {
  return (
    <Link href={`${HOME}?tab=${tab}`} className="mb-3 inline-flex items-center gap-1.5 text-sm text-[#5B5E6B] hover:text-[#1d4aff]">
      <ArrowLeft className="h-4 w-4" />{label}
    </Link>
  );
}

const PILL = 'inline-flex shrink-0 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[12px] font-medium leading-tight';

export function KindPill({ kind }: { kind: string }) {
  const color = kindColor(kind);
  return <span className={PILL} style={{ color, borderColor: color }}>{kindLabel(kind)}</span>;
}

export function PlatformPill({ platform }: { platform: string }) {
  return <span className={cn(PILL, platform === 'ios' ? 'border-[#7a5cff] text-[#5b3fd6]' : 'border-[#3a9d5d] text-[#1f7a43]')}>{platformLabel(platform)}</span>;
}

export function StatePill({ state }: { state: ProblemState }) {
  const words = stateWords(state);
  return <span className={cn(PILL, words.className)} title={words.hint}>{words.label}</span>;
}

export function StatCard({ label, value, sub, title, alarm }: { label: string; value: React.ReactNode; sub?: React.ReactNode; title?: string; alarm?: boolean }) {
  return (
    <div className={cn(CARD, 'px-4 py-3')} title={title}>
      <div className="text-[12px] font-semibold uppercase tracking-wide text-[#5B5E6B]">{label}</div>
      <div className={cn('mt-1 truncate text-[20px] font-semibold tabular-nums', alarm ? 'text-red-600' : 'text-[#1E1F23]')}>{value}</div>
      {sub != null && <div className="mt-0.5 text-[13px] text-[#5B5E6B]">{sub}</div>}
    </div>
  );
}

const TONE: Record<StepTone, { dot: string; text: string }> = {
  screen: { dot: 'bg-[#1d4aff]', text: 'font-semibold text-[#1E1F23]' },
  plain: { dot: 'bg-[#9A9CA6]', text: 'text-[#1E1F23]' },
  bad: { dot: 'bg-[#e4a604]', text: 'text-[#8A5A00]' },
  problem: { dot: 'bg-red-600', text: 'font-semibold text-red-700' },
  quiet: { dot: 'bg-[#D0D1C9]', text: 'text-[#5B5E6B]' },
};

/** Steps top to bottom, one line each, with the time given by the caller. */
export function Timeline({ steps, time, problems, highlight }: {
  steps: AppStep[]; time: (ms: number) => string; problems?: ReadonlyMap<string, SessionProblem>; highlight?: React.ReactNode;
}) {
  return (
    <ol className="py-1">
      {steps.map((step, i) => {
        const words = stepWords(step, problems);
        const tone = TONE[words.tone];
        const at = time(Number(step[0]));
        return (
          <li key={i} className="flex items-start gap-3 px-4 py-1.5 text-sm">
            <span className="w-[92px] shrink-0 pt-px text-right font-mono text-[12px] tabular-nums text-[#5B5E6B] sm:w-28">
              {i > 0 && time(Number(steps[i - 1]![0])) === at ? '' : at}
            </span>
            <span aria-hidden className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', tone.dot)} />
            <span className={cn('min-w-0 flex-1 break-words', tone.text)}>
              {words.fingerprint ? <Link href={problemHref(words.fingerprint, problems?.get(String(step[2]).toLowerCase())?.test)} className="underline decoration-dotted underline-offset-2 hover:text-[#1d4aff]">{words.text}</Link> : words.text}
            </span>
            <span className="hidden shrink-0 text-[12px] text-[#9A9CA6] sm:block">{words.label}</span>
          </li>
        );
      })}
      {highlight}
    </ol>
  );
}
