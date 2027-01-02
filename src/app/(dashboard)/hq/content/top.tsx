import type { ReactNode } from 'react';
import { ArrowRight, Check, Minus, TriangleAlert, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { shortDated, type FixMark, type FixOwner } from './who-fixes';

// The top of every page of HQ → Content, always the same three answers in the first screen: is it good or bad (the
// title, with the number it rests on), what is this page, and what do I have to do.

/** good: as it should be. bad: a person has to look. soon: it goes on, but something will wait. off: switched off, or HQ cannot tell. none: calm headline with no sign. */
export type Tone = 'good' | 'bad' | 'soon' | 'off' | 'none';
export interface TitlePart { text: string; bad?: boolean; /** Set: it stands on a line of its own, with this sign. */ tone?: Tone }

const MARK: Record<Exclude<Tone, 'none'>, { icon: typeof Check; look: string; word: string }> = {
  good: { icon: Check, look: 'bg-emerald-600 text-white', word: 'Good' }, bad: { icon: X, look: 'bg-red-600 text-white', word: 'Look here' },
  soon: { icon: TriangleAlert, look: 'text-amber-700', word: 'Good to know' }, off: { icon: Minus, look: 'border border-slate-500 bg-white text-slate-600', word: 'Neither good nor bad' },
};
/** A sign and not only a colour: a tick, a cross or a dash; a triangle for what will wait. */
export function ToneMark({ tone, className }: { tone: Tone; className?: string }) {
  if (tone === 'none') return null;
  const { icon: Icon, look, word } = MARK[tone];
  return <span role="img" aria-label={word} className={cn('inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full', look, className)}><Icon className={tone === 'soon' ? 'h-5 w-5' : 'h-3.5 w-3.5'} strokeWidth={tone === 'soon' ? 2.25 : 3} aria-hidden /></span>;
}

const FIX_LOOK: Record<FixOwner, string> = {
  you: 'border-amber-300 bg-amber-50 text-amber-950',
  fixing: 'border-sky-200 bg-sky-50 text-sky-900',
  nobody: 'border-red-200 bg-red-50 text-red-800',
  'ask-again': 'border-slate-300 bg-slate-100 text-slate-800',
  again: 'border-orange-300 bg-orange-50 text-orange-900',
};
/** Plain mark on every red or orange item: You, Being fixed (+ when), Nobody yet, or Ask again. Colour never alone. */
export function FixBadge({ mark, className }: { mark: FixMark; className?: string }) {
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-1.5 text-[12px] leading-snug', className)}>
      <span className={cn('inline-flex items-center rounded border px-1.5 py-0.5 font-semibold whitespace-nowrap', FIX_LOOK[mark.owner])}>{mark.label}</span>
      {(mark.note || (mark.owner === 'fixing' && mark.dated)) && <span className="text-slate-600">{[mark.note, mark.owner === 'fixing' && mark.dated && `checked ${shortDated(mark.dated)}`].filter(Boolean).join(', ')}</span>}
    </span>
  );
}

export interface PageTopProps {
  id?: string;
  tone: Tone;
  title: string | readonly TitlePart[];
  /** What this page is, for somebody who never saw it. */
  about?: ReactNode;
  /** What a person has to do. Missing: nothing, and then the page does not speak of it. */
  todo?: ReactNode;
  /** Good to know, and nothing to do about it. */
  note?: ReactNode;
  /** The button beside "You have to do". */
  act?: { label: string; onClick: () => void };
  children?: ReactNode;
}

export function PageTop({ id, tone, title, about, todo, note, act, children }: PageTopProps) {
  const parts: readonly TitlePart[] = typeof title === 'string' ? [{ text: title }] : title;
  // Red words never stand beside a green tick.
  const mark = parts.some((p) => p.bad) ? 'bad' : tone;
  const words = (p: TitlePart, i = 0) => <span key={p.text} className={cn(p.bad && 'text-red-700')}>{i > 0 && ' '}{p.text}</span>;
  // A title with a good and a bad half has a sign for each.
  const halves = parts.some((p) => p.tone);
  return (
    <div>
      <h2 id={id} className="flex items-start gap-2.5 font-display text-[22px] font-semibold leading-7 tracking-tight text-slate-950 sm:text-2xl sm:leading-8">
        {!halves && <ToneMark tone={mark} className="mt-1 sm:mt-1.5" />}
        <span role="status" className={cn('min-w-0', halves && 'space-y-1')}>{halves ? parts.map((p) => <span key={p.text} className="flex items-start gap-2.5"><ToneMark tone={p.bad ? 'bad' : p.tone ?? tone} className="mt-1 sm:mt-1.5" />{words(p)}</span>) : parts.map(words)}</span>
      </h2>
      {about && <p className="mt-1 max-w-4xl text-sm leading-snug text-slate-600">{about}</p>}
      {note && <p className="mt-1 max-w-4xl text-sm leading-snug text-slate-700">{note}</p>}
      {(todo || act) && (
        <p className="mt-2 flex max-w-4xl flex-wrap items-center gap-x-3 gap-y-1 text-[15px] leading-snug text-slate-800">
          {todo && <span className="min-w-0"><b className="font-semibold text-slate-950">For you:</b> {todo}</span>}
          {act && <button type="button" onClick={act.onClick} className="inline-flex min-h-9 items-center gap-1 rounded text-sm font-medium text-slate-950 underline decoration-slate-400 underline-offset-4 hover:decoration-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">{act.label}<ArrowRight className="h-4 w-4" aria-hidden /></button>}
        </p>
      )}
      {children}
    </div>
  );
}
