'use client';

import { CircleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatRelative } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessGameQuality, HarnessReadVerdict, HarnessShelfItem } from '@/types';
import { DoubtCheck } from './doubt-checker';
import { Panel, Section } from '../hq-ui';

// How good a game's questions are, as an AI editor (the Quality Reader) says: it reads a part of every game each day.
// It only says so: what looks untrue goes to the Doubt Checker (doubt-checker.tsx), and a question leaves a game by the checkers or a person.

const WORD: Record<HarnessReadVerdict, { name: string; bar: string; ink: string }> = {
  good: { name: 'Good', bar: 'bg-emerald-600', ink: 'text-emerald-800' },
  medium: { name: 'So-so', bar: 'bg-slate-300', ink: 'text-slate-700' },
  bad: { name: 'Weak', bar: 'bg-red-500', ink: 'text-red-700' },
};
const ORDER = ['good', 'medium', 'bad'] as const;
const n = (v: number) => v.toLocaleString('en-US');

/** Pure: a share in whole percent, and "under 1%" for a few of very many. */
export const shareText = (part: number, of: number) => (part > 0 && part / of < 0.005 ? 'under 1%' : `${Math.round((100 * part) / Math.max(1, of))}%`);

/** Pure: who settles what looks untrue. */
export function doubtLine({ doubts, checking, person, maker = 0 }: Pick<HarnessGameQuality, 'doubts' | 'checking' | 'person' | 'maker'>): string {
  const found = doubts === 1 ? 'One has something that looks untrue.' : `${n(doubts)} have something that looks untrue.`;
  if (checking === undefined || person === undefined) return found;
  const idle = doubts - checking - person - maker;
  const which = (k: number) => (k === doubts ? (k === 1 ? 'it' : 'them') : n(k));
  return [
    found,
    checking > 0 && `Two AIs look ${which(checking)} up, some every day.`,
    maker > 0 && `The Darts maker corrects ${which(maker)}.`,
    person > 0 && (person === doubts ? `Only a person can decide about ${which(person)}.` : `${n(person)} ${person === 1 ? 'is' : 'are'} left for a person.`),
    idle > 0 && `The Doubt Checker is switched off, so nobody checks ${idle === doubts ? which(idle) : idle === 1 ? 'the other one' : `the other ${n(idle)}`}.`,
  ].filter(Boolean).join(' ');
}

export function QualityBar({ quality, className }: { quality: HarnessGameQuality; className?: string }) {
  return (
    <span className={cn('flex h-2 w-full gap-[2px] overflow-hidden rounded-full', className)} aria-hidden>
      {ORDER.map((v) => quality[v] > 0 && <span key={v} className={cn('min-w-[2px]', WORD[v].bar)} style={{ flexGrow: quality[v], flexBasis: 0 }} />)}
    </span>
  );
}

/** One game: how much was read, how good it is, why the weak ones are weak, and a way to see them. */
export function QualityPanel({ quality, unit, now, onOpen }: { quality: HarnessGameQuality | null; unit: [string, string]; now: number; onOpen?: (group: 'good' | 'medium' | 'bad' | 'doubt') => void }) {
  if (!quality) return <Section title="How good they are"><Panel><p className="px-4 py-4 text-sm text-slate-600">The Quality Reader has not read any of these yet.</p></Panel></Section>;
  const top = Math.max(1, ...quality.why.map((w) => w.n));
  return (
    <Section title="How good they are" description={`The Quality Reader, an AI agent, read ${n(quality.read)} of them, the last ${formatRelative(quality.lastAt, now)}. It takes nothing out of the game.`}>
      <Panel className="grid gap-x-10 gap-y-5 p-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="min-w-0">
          <QualityBar quality={quality} className="h-3" />
          <ul className="mt-3 flex flex-wrap gap-x-8 gap-y-3">
            {ORDER.map((v) => (
              <li key={v}>
                <p className="flex items-center gap-2 text-[13px] text-slate-700"><span className={cn('h-2.5 w-2.5 rounded-full', WORD[v].bar)} aria-hidden />{WORD[v].name}</p>
                <p className="font-display text-xl font-semibold leading-tight tabular-nums text-slate-950">{shareText(quality[v], quality.read)}</p>
                {onOpen && quality[v] > 0 ? <button type="button" onClick={() => onOpen(v)} className="text-[13px] font-medium tabular-nums text-sky-700 hover:underline">See {n(quality[v])}</button> : <p className="text-[13px] tabular-nums text-slate-600">{n(quality[v])}</p>}
              </li>
            ))}
          </ul>
          {quality.doubts > 0 && (
            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-slate-800">
              <span className="flex items-center gap-1.5"><CircleAlert className="h-4 w-4 shrink-0 text-red-600" aria-hidden />{doubtLine(quality)}</span>
              {onOpen && <Button size="sm" variant="outline" onClick={() => onOpen('doubt')}>See {quality.doubts === 1 ? 'it' : 'them'}</Button>}
            </p>
          )}
        </div>
        <div className="min-w-0">
          <h3 className="text-[13px] font-semibold text-slate-950">Why the weak ones are weak</h3>
          {quality.why.length === 0 ? <p className="mt-1.5 text-[13px] text-slate-600">{quality.bad ? 'No reason was given.' : `No weak ${unit[1]} among those it read.`}</p> : (
            <ul className="mt-2 space-y-1.5">
              {quality.why.map((w) => (
                <li key={w.reason} className="grid grid-cols-[9.5rem_minmax(0,1fr)_2rem] items-center gap-x-3 text-[13px]">
                  <span className="truncate text-slate-900 first-letter:uppercase">{w.reason}</span>
                  <span className="h-1.5 rounded-full bg-slate-100" aria-hidden><span className="block h-full rounded-full bg-red-500" style={{ width: `${(100 * w.n) / top}%` }} /></span>
                  <span className="text-right tabular-nums text-slate-900">{n(w.n)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>
    </Section>
  );
}

/** The editor's word at one question. */
export function ItemQuality({ quality: q }: { quality: NonNullable<HarnessShelfItem['quality']> }) {
  const word = WORD[q.verdict] ?? WORD.medium;
  return (
    <div className="mt-1.5 space-y-0.5 text-[13px] leading-snug">
      <p className="text-slate-700">
        <span className={cn('font-semibold', word.ink)}>The Quality Reader: {[word.name.toLowerCase(), ...q.reasons].join(', ')}.</span> {q.why}
        {q.right !== null && <span className="text-slate-500"> About {q.right} of 100 fans would get it right.</span>}
      </p>
      {q.doubt && <p className="flex items-start gap-1.5 text-red-700"><CircleAlert className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden /><span><b className="font-semibold">Looks untrue:</b> {q.doubt}</span></p>}
      {q.check && <DoubtCheck check={q.check} closed={!q.doubt} />}
    </div>
  );
}
