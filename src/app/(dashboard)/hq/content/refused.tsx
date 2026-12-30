'use client';

import { useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Loader2, RotateCcw } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import { useContentFixes, useDecideRefused, useHarnessAnswerChecks, useHarnessRefused, useHarnessRefusedOf } from '@/hooks';
import { formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessOverview, HarnessRefused, HarnessRefusedAnswer, HarnessRefusedChecks, HarnessRefusedDay, HarnessRefusedLoads } from '@/types';
import { EmptyState, HQ_LABEL, LoadErrorState, Panel, RefreshErrorBanner, Section, Stat } from '../hq-ui';
import { Fold } from './fold';
import { LiveCheck } from './live-check';
import { PlayerReports } from './player-reports';
import { playName } from './play';
import { FixBadge, PageTop, type TitlePart, type Tone } from './top';
import { whoFixes } from './who-fixes';

// HQ → Content → Refused answers: every answer a player typed and a game refused is read again. How many were right
// after all, how many of those still wait, and who works on them. The number to bring to zero is on top.

const n = (v: number) => v.toLocaleString('en-US');
const pct = (part: number, of: number) => (of ? (100 * part) / of : 0);
const share = (part: number, of: number) => (of ? `${pct(part, of).toFixed(1)}%` : 'None read');
/** The server sends so many of each state at most. */
const LIST_FULL = 400;
const FIELD = 'h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand';

const ALWAYS = ['refused', 'judged', 'right', 'unsure', 'spentCents'] as const;
const LATER = ['different', 'fixed', 'open', 'unclear', 'sampled', 'sampleRight', 'readOnce', 'readTwice'] as const;
export type RefusedSum = Record<(typeof ALWAYS)[number], number> & Record<(typeof LATER)[number], number | null>;
/** A line that does not say how many: none, when nothing was refused or (fixed, open) nothing was right; else nobody knows. */
const said = (r: HarnessRefusedDay, k: (typeof LATER)[number]) => r[k] ?? (r.refused === 0 || (r.right === 0 && (k === 'fixed' || k === 'open')) ? 0 : null);
/** Pure: the counts of some lines together. One line that does not know makes the whole unknown (null), never smaller. */
export const sumOf = (rows: readonly HarnessRefusedDay[]): RefusedSum => ({
  ...Object.fromEntries(ALWAYS.map((k) => [k, rows.reduce((t, r) => t + r[k], 0)])),
  ...Object.fromEntries(LATER.map((k) => [k, rows.reduce<number | null>((t, r) => { const v = said(r, k); return t === null || v === null ? null : t + v; }, 0)])),
}) as RefusedSum;

const nothing = (d: HarnessRefusedDay) => d.refused === 0 && d.judged === 0;
/** Pure: games whose refused answers nobody collects, each once. An older report has a line without any number for each. */
export function notCollected(data: Pick<HarnessRefused, 'days' | 'checks'>): Array<{ game: string; why: string }> {
  const told = data.checks?.[0]?.notCollected;
  return told?.length ? told : data.days.filter((d) => d.day === data.days[0]?.day && nothing(d) && d.notRead).map((d) => ({ game: d.game, why: d.notRead ?? '' }));
}

/** Nearly every refusal of the day was read. A line of before 28 December 2026 has no `fixed`: only a part was read then. */
const wasRead = (d: HarnessRefusedDay) => !d.notRead && d.fixed != null && d.judged >= d.refused * 0.95;
/** Pure: the games of these days that were not read, or only in part, each once. One with nothing refused is not among them. */
export const unread = (days: readonly HarnessRefusedDay[]): string[] => [...new Set(days.filter((d) => !nothing(d) && !wasRead(d)).map((d) => d.game))];
/** Pure: 95 in 100 times the true share lies in here (Wilson), in percent; null when nothing was read. */
export function range(part: number, of: number): [number, number] | null {
  if (!of) return null;
  const z = 1.96, p = part / of, d = 1 + (z * z) / of;
  const mid = (p + (z * z) / (2 * of)) / d, off = (z * Math.sqrt((p * (1 - p)) / of + (z * z) / (4 * of * of))) / d;
  return [Math.max(0, 100 * (mid - off)), Math.min(100, 100 * (mid + off))];
}
const rangeText = (part: number, of: number) => { const r = range(part, of); return r ? `${r[0].toFixed(1)} to ${r[1].toFixed(1)}%` : ''; };

/** Pure: one line per day, oldest first, and one per game, the one that wrongs most players first. */
export function byDay(days: readonly HarnessRefusedDay[]): Array<RefusedSum & { day: string; /** Games not read, or only in part. */ missing: string[] }> {
  return [...new Set(days.map((d) => d.day))].sort().map((day) => { const rows = days.filter((d) => d.day === day); return { day, ...sumOf(rows), missing: unread(rows) }; });
}
export function byGame(days: readonly HarnessRefusedDay[]): Array<RefusedSum & { game: string; likely: number }> {
  return [...new Set(days.map((d) => d.game))]
    .map((game) => {
      const s = sumOf(days.filter((d) => d.game === game));
      // Not everything refused is read: the share found in what was read, over all that was refused.
      return { game, ...s, likely: Math.round((s.refused * pct(s.right, s.judged)) / 100) };
    })
    .sort((a, b) => b.likely - a.likely || b.refused - a.refused);
}
/** Pure: the last week the check ran, and the week before it. */
export function weeksOf(days: readonly HarnessRefusedDay[]) {
  const all = [...new Set(days.map((d) => d.day))].sort().reverse();
  const last = new Set(all.slice(0, 7));
  const before = new Set(all.slice(7, 14));
  return { days: last.size, now: days.filter((d) => last.has(d.day)), before: before.size === 7 ? days.filter((d) => before.has(d.day)) : [] };
}

/** How many outside readers stand behind what was read. */
const readers = (s: RefusedSum) => (s.readOnce && s.readTwice !== null ? ` Of the ${n(s.judged)} read, two outside readers read ${n(s.readTwice)}, and one read ${n(s.readOnce)} that were a clear no. The rest was clear from our own data.` : '');
const dayLabel = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

type Day = ReturnType<typeof byDay>[number];
/** The line joins only days when every game was read: a day read in part looks better than it was. */
function DayChart({ rows, nameOf }: { rows: Day[]; nameOf: (game: string) => string }) {
  const points = rows.map((r) => { const at = r.judged ? Number(pct(r.right, r.judged).toFixed(2)) : null; return { day: dayLabel(r.day), whole: r.missing.length ? null : at, part: r.missing.length ? at : null, row: r }; });
  const some = points.some((p) => p.part !== null);
  return (
    <div>
      <ul className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-slate-600">
        <li className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-sky-700" aria-hidden />Every game read</li>
        {some && <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full border-2 border-slate-400 bg-white" aria-hidden />Not every game read: do not compare</li>}
      </ul>
      <div className="h-52">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#475569' }} minTickGap={32} />
            <YAxis domain={[0, 'auto']} unit="%" tick={{ fontSize: 12, fill: '#475569' }} width={44} />
            <Tooltip content={({ payload }) => {
              const row = (payload?.[0]?.payload as { row: Day } | undefined)?.row;
              return row ? (
                <div className="max-w-72 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-700 shadow-sm">
                  <p className="font-semibold text-slate-950">{dayLabel(row.day)}: {share(row.right, row.judged)}</p>
                  <p>{n(row.right)} wrongly refused of {n(row.judged)} read</p>
                  {row.missing.length > 0 && <p>Not fully read: {row.missing.map(nameOf).join(', ')}</p>}
                </div>
              ) : null;
            }} />
            <Line type="linear" dataKey="whole" stroke="#0369a1" strokeWidth={2} dot={{ r: 3, fill: '#0369a1' }} connectNulls isAnimationActive={false} />
            <Line type="linear" dataKey="part" stroke="transparent" dot={{ r: 4, fill: '#fff', stroke: '#94a3b8', strokeWidth: 2 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

const HEAD = cn(HQ_LABEL, 'border-b border-slate-200 [&>th]:px-4 [&>th]:py-2.5 [&>th:not(:first-child)]:text-right');
const ROW = 'border-b border-slate-100 last:border-b-0 [&>td]:px-4 [&>td]:py-2 [&>td:not(:first-child)]:text-right [&>td:not(:first-child)]:tabular-nums';
/** Refused · read · wrongly refused · fixed · still open: the same five numbers for a day and for a game. */
function Numbers({ of: s }: { of: RefusedSum }) {
  return (
    <>
      <td className="text-slate-700">{n(s.refused)}</td>
      <td className="text-slate-700">{n(s.judged)}</td>
      <td className={pct(s.right, s.judged) > 5 ? 'text-red-700' : 'text-slate-900'}>{s.judged ? `${n(s.right)} (${share(s.right, s.judged)})` : 'Not read'}</td>
      <td className="text-slate-700">{s.judged && s.fixed !== null ? n(s.fixed) : '–'}</td>
      <td className={s.open ? 'font-semibold text-amber-700' : 'text-slate-700'}>{s.judged && s.open !== null ? n(s.open) : '–'}</td>
    </>
  );
}
const FIVE = <><th>Refused</th><th>Read</th><th>Wrongly refused</th><th>Fixed</th><th>Still open</th></>;

/** Pure: what the last check of the checking found wrong, in plain words. Empty: nothing. */
export function checkFaults(c: HarnessRefusedChecks | undefined): Array<{ text: string; bad: boolean }> {
  if (!c) return [];
  return [
    ...(c.wrongMenIn > 0 ? [{ text: `Games accepted ${n(c.wrongMenIn)} wrong ${c.wrongMenIn === 1 ? 'footballer' : 'footballers'} in the last test.`, bad: true }] : []),
    ...(c.testsBroken > 0 ? [{ text: `${n(c.testsBroken)} ${c.testsBroken === 1 ? 'answer' : 'answers'} fixed before ${c.testsBroken === 1 ? 'is' : 'are'} refused again.`, bad: true }] : []),
    ...(c.late > 0 ? [{ text: `${n(c.late)} ${c.late === 1 ? 'answer has' : 'answers have'} waited more than two days to be read.`, bad: false }] : []),
    ...(c.skippedRight * 200 > c.skipped ? [{ text: 'Too many right answers are among those we do not send to the readers.', bad: false }] : []),
  ];
}

/** What watches the checking itself. */
function Checks({ checks: c }: { checks: HarnessRefusedChecks }) {
  const lines: Array<[string, string, boolean]> = [
    ['Wrong footballers a game let in', `${n(c.wrongMenIn)} of ${n(c.wrongMen)} tried`, c.wrongMenIn > 0],
    ['Answers fixed before that a game refuses again', `${n(c.testsBroken)} of ${n(c.tests)} tried`, c.testsBroken > 0],
    ['Right answers among those we do not send to the readers', `${n(c.skippedRight)} of ${n(c.skipped)} read`, c.skippedRight * 200 > c.skipped],
    ['Answers without a verdict for more than two days', n(c.late), c.late > 0],
  ];
  return (
    <Panel as="section" aria-label="Checks on the checking"><dl className="divide-y divide-slate-100">
      {lines.map(([what, count, bad]) => <div key={what} className="flex justify-between gap-4 px-4 py-2 text-[13px]"><dt className="text-slate-700">{what}</dt><dd className={cn('shrink-0 tabular-nums', bad ? 'font-semibold text-amber-700' : 'text-slate-900')}>{count}</dd></div>)}
    </dl></Panel>
  );
}

const LOADED = { in: 'In the games now', undone: 'Taken back', 'left out': 'Left out' } as const;
/** Pure: last night's loading in one sentence. */
export function loadLine(l: HarnessRefusedLoads): string {
  const put = l.spellings + l.facts;
  const what = [l.spellings && `${n(l.spellings)} ${l.spellings === 1 ? 'spelling' : 'spellings'}`, l.facts && `${n(l.facts)} Tic Tac Toe ${l.facts === 1 ? 'fact' : 'facts'}`].filter(Boolean).join(' and ');
  if (!l.on) return `Switched off. ${n(l.waiting)} proven ${l.waiting === 1 ? 'fix waits' : 'fixes wait'}.`;
  return [put ? `${what} went in.` : l.undone ? 'Nothing stayed in.' : 'Nothing went in.', l.undone ? `${n(l.undone)} ${l.undone === 1 ? 'was' : 'were'} taken back automatically.` : '', l.waiting ? `${n(l.waiting)} more ${l.waiting === 1 ? 'waits' : 'wait'} for the next night.` : '', l.note].filter(Boolean).join(' ');
}
function Loads({ loads, nameOf }: { loads: HarnessRefusedLoads; nameOf: (game: string) => string }) {
  return (
    <Panel as="section" aria-label="Fixes that went in by themselves" className="px-4 py-3 text-[13px] text-slate-700">
      <p className={loads.undone ? 'font-semibold text-amber-800' : 'text-slate-900'}>{loadLine(loads)}</p>
      {loads.items.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer rounded text-slate-600 focus-visible:outline-2 focus-visible:outline-brand">Show {n(loads.items.length)} {loads.items.length === 1 ? 'fix' : 'fixes'}</summary>
          <ul className="mt-1 divide-y divide-slate-100">
            {loads.items.map((i, at) => (
              <li key={`${i.game}|${i.answer}|${at}`} className="flex justify-between gap-4 py-1.5">
                <span className="min-w-0 break-words"><span className="font-semibold text-slate-950">{i.answer}</span> means {i.means} · {nameOf(i.game)}{i.why && <span className="block text-slate-600">{i.why}</span>}</span>
                <span className={cn('shrink-0', i.state === 'in' ? 'text-emerald-700' : 'text-amber-800')}>{LOADED[i.state]}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Panel>
  );
}

type Cause = NonNullable<HarnessRefused['causes']>[number];
const PARTS = [
  { key: 'added', label: 'The game accepts it now', bar: 'bg-emerald-600' },
  { key: 'ready', label: 'Proven, waits for the next load', bar: 'bg-sky-600' },
  { key: 'held', label: 'Held, not proven yet', bar: 'bg-amber-500' },
] as const;
function Causes({ causes, on, onPick }: { causes: Cause[]; on: string; onPick: (cause: string) => void }) {
  const top = Math.max(...causes.map((c) => c.answers));
  return (
    <div className="px-4 pb-3 pt-3">
      <ul className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-slate-600">
        {PARTS.map((p) => <li key={p.key} className="flex items-center gap-1.5"><span className={cn('h-2.5 w-2.5 rounded-sm', p.bar)} aria-hidden />{p.label}</li>)}
      </ul>
      <ul>
        {causes.map((c) => {
          const part = { added: c.added, ready: c.ready, held: c.answers - c.added - c.ready };
          return (
            <li key={c.cause}>
              <button type="button" aria-pressed={on === c.cause} onClick={() => onPick(c.cause)} className={cn('grid w-full grid-cols-[15rem_1fr_3rem] items-center gap-3 rounded px-1 py-1.5 text-left text-[13px] hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-brand max-sm:grid-cols-[1fr_3rem]', on === c.cause && 'bg-sky-50')}
                title={PARTS.filter((p) => part[p.key]).map((p) => `${p.label}: ${n(part[p.key])}`).join('\n')}>
                <span className="text-slate-900">{c.cause}</span>
                <span className="flex h-3 gap-[2px] max-sm:order-last max-sm:col-span-2">
                  {PARTS.map((p) => part[p.key] > 0 && <span key={p.key} className={cn('min-w-[2px] rounded-sm', p.bar)} style={{ width: `${(100 * part[p.key]) / top}%` }} />)}
                </span>
                <span className="text-right tabular-nums text-slate-700">{n(c.answers)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const VERDICT: Record<HarnessRefusedAnswer['verdict'], { label: string; tone: string }> = {
  right: { label: 'Right', tone: 'text-emerald-700' },
  unsure: { label: 'Not sure', tone: 'text-amber-800' },
  wrong: { label: 'Wrong', tone: 'text-slate-600' },
};
const STATE: Record<HarnessRefusedAnswer['state'], string> = {
  found: 'Found',
  ready: 'Waits for the next load',
  added: 'Fixed: the game accepts it now',
  held: 'Held until proven',
  rejected: 'Stays refused',
};
const SHOWS: Array<{ key: string; label: string; fits: (a: HarnessRefusedAnswer) => boolean }> = [
  { key: 'open', label: 'Wrongly refused, still open', fits: (a) => a.verdict === 'right' && a.state !== 'added' && a.state !== 'rejected' },
  { key: 'unsure', label: 'Not sure yet', fits: (a) => a.verdict === 'unsure' && a.state !== 'added' && a.state !== 'rejected' },
  { key: 'added', label: 'Fixed', fits: (a) => a.state === 'added' },
  { key: 'wrong', label: 'Really wrong', fits: (a) => a.verdict === 'wrong' },
  { key: '', label: 'All', fits: () => true },
];

/** Pure: ONLY answers a person really must judge — not already fixed/rejected/approved, not wrong, not already settled, and not owned by an automated rule or program. */
export function needsPersonAnswers(answers: readonly HarnessRefusedAnswer[]): HarnessRefusedAnswer[] {
  return answers.filter((a) =>
    a.verdict !== 'wrong'
    && (a.state === 'held' || a.state === 'found')
    && !a.stateBy
    && (!a.owner || /^(person|owner|human)$/i.test(a.owner.trim()))
  );
}

/** Pure: sort person-held answers strictly by the server verdict, never by English phrases in the explanation. */
export function splitPersonAnswers(answers: readonly HarnessRefusedAnswer[]): { looksRight: HarnessRefusedAnswer[]; unsure: HarnessRefusedAnswer[]; capped: { right: boolean; unsure: boolean } } {
  const mine = needsPersonAnswers(answers);
  const foundCapped = answers.filter((a) => a.state === 'found').length >= LIST_FULL;
  const heldCapped = answers.filter((a) => a.state === 'held').length >= LIST_FULL;
  return {
    looksRight: mine.filter((a) => a.verdict === 'right'),
    unsure: mine.filter((a) => a.verdict === 'unsure'),
    capped: { right: foundCapped || heldCapped, unsure: heldCapped || foundCapped },
  };
}

/** Pure: counts of refused answers waiting for a person (for Today and Refused answers), with truncation honesty. */
export function refusedWaitCounts(data: Pick<HarnessRefused, 'answers'>): { looksRight: number; unsure: number; total: number; capped: boolean } {
  const { looksRight, unsure, capped } = splitPersonAnswers(data.answers);
  return { looksRight: looksRight.length, unsure: unsure.length, total: looksRight.length + unsure.length, capped: capped.right || capped.unsure };
}

const normName = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
/** Pure: plain-English explanation for why an answer waits, keeping every factual caveat intact without AI jargon or false "1 letter away" text. */
export function whyItWaits(a: Pick<HarnessRefusedAnswer, 'reason' | 'action'> & Partial<Pick<HarnessRefusedAnswer, 'answer'>>): string {
  const clean = (text: string) => text
    .trim()
    .replace(/Two AI readers of different makers must agree before it counts\./gi, 'Only one check confirmed this so far.')
    .replace(/A fact this answer needs was taken back earlier by a person or a check\./gi, 'A fact behind this answer was removed earlier.')
    .replace(/\s+/g, ' ')
    .trim();
  let reason = clean(a.reason);
  const action = clean(a.action);
  // Shorten verbose ambiguity phrasing to plain English.
  const ambig = /^(.+?) is on the list of this question, and the name is his\. But (.+?) is better known under this name and does not fit\.$/i.exec(reason);
  if (ambig) return `Could be ${ambig[1]} (right) or ${ambig[2]} (not on this list).`;
  const shortName = /^(.+?) is on the list of this question, and the name is his\. But only one source gives him this short name\.$/i.exec(reason);
  if (shortName) return `Could be ${shortName[1]} (right), but only one source confirms this short name.`;
  const oneSource = /^(.+?) seems right, but one source is all we have(?: \(.+\))?\.$/i.exec(reason);
  if (oneSource) return `${oneSource[1]} may be right, but only one source says so.`;
  // Fix misleading "N letter(s) away" when the player typed a first name, partial name, or different script.
  const away = /^(\d+) letters? away from (.+?), who is right\.(.*)$/i.exec(reason);
  if (away && a.answer) {
    const claimed = Number(away[1]);
    const expected = away[2]!.trim();
    const tail = away[3]!.trim();
    const typedN = normName(a.answer);
    const expN = normName(expected);
    const words = expN.split(/\s+/).filter(Boolean);
    if (words.length > 1 && typedN === words[0]) {
      reason = [`First name only of ${expected} (right).`, tail].filter(Boolean).join(' ');
    } else if (words.length > 1 && words.slice(1).includes(typedN)) {
      reason = [`Part of the name ${expected} (right).`, tail].filter(Boolean).join(' ');
    } else if (Math.abs(typedN.length - expN.length) > claimed) {
      reason = [`Close to ${expected} (right).`, tail].filter(Boolean).join(' ');
    }
  }
  const redundantAction = Boolean(reason && /^Accept\s+[“"'].+[”"']\s+as\s+/i.test(action) && /(who is right|\(right\))/i.test(reason));
  if (reason && action && !redundantAction && !reason.includes(action)) return `${reason} ${action}`;
  return reason || action || 'No explanation sent by the server.';
}

/** Pure: plain count without "+" — says "more than 400" only when hitting the 400-row cap. */
const plainCount = (v: number, isCapped: boolean) => (isCapped && v >= LIST_FULL ? `more than ${n(LIST_FULL)}` : n(v));

/** Pure: connects confirmed right answers (open) and separate unclear answers (unsure) in one plain sentence. */
export function refusedBreakdown(data: Pick<HarnessRefused, 'answers' | 'totals'>): string {
  const open = data.totals.open ?? data.answers.filter(SHOWS[0].fits).length;
  const { looksRight, unsure, capped } = splitPersonAnswers(data.answers);
  const onHold = data.answers.filter((a) => a.verdict === 'right' && a.state === 'held' && Boolean(a.stateBy)).length;
  const autoInList = data.answers.filter((a) => a.verdict === 'right' && (a.state === 'ready' || ((a.state === 'found' || a.state === 'held') && !a.stateBy && !/^(|person|owner|human)$/i.test((a.owner ?? '').trim())))).length;
  const auto = capped.right ? autoInList : Math.max(0, open - looksRight.length - onHold);
  const are = (v: number) => (v === 1 ? 'is' : 'are');
  const parts: string[] = [];
  if (open > 0) {
    if (looksRight.length === 0 && onHold === 0 && auto > 0) {
      parts.push(`${n(open)} other confirmed right ${open === 1 ? 'answer is' : 'answers are'} being fixed automatically.`);
    } else {
      const rightParts = [
        auto > 0 && `${capped.right && auto >= LIST_FULL ? `More than ${n(LIST_FULL)}` : n(auto)} ${are(auto)} being fixed automatically.`,
        looksRight.length > 0 && `${plainCount(looksRight.length, capped.right)} ${looksRight.length === 1 ? 'needs' : 'need'} your decision.`,
        onHold > 0 && `${n(onHold)} ${are(onHold)} kept refused.`,
      ].filter(Boolean);
      if (rightParts.length) parts.push(rightParts.join(' '));
    }
  }
  if (unsure.length > 0 && looksRight.length > 0) {
    parts.push(`${plainCount(unsure.length, capped.unsure)} more ${unsure.length === 1 ? 'is' : 'are'} unclear.`);
  }
  return parts.join(' ');
}

/** Pure: whether the live answer checker is down (login, limit, or unresponsive). Null when working or absent. */
export function liveCheckProblem(overview?: Pick<HarnessOverview, 'accounts'>): string | null {
  const c = overview?.accounts.find((a) => a.liveChecks)?.liveChecks;
  if (!c || c.open) return null;
  if (c.why === 'limit') return 'The live answer checker is stopped at its limit';
  if (c.why === 'login') return 'The live answer checker needs a new login';
  return 'The live answer checker is down';
}

/** Pure: the three games with the most right answers still refused. */
export function topRefusedGames(data: Pick<HarnessRefused, 'days' | 'totals'>, nameOf: (game: string) => string): Array<{ game: string; name: string; open: number }> {
  const byServer = data.totals.openByGame;
  if (byServer) {
    return Object.entries(byServer)
      .filter(([, count]) => count > 0)
      .map(([game, open]) => ({ game, name: nameOf(game), open }))
      .sort((a, b) => b.open - a.open || a.name.localeCompare(b.name))
      .slice(0, 3);
  }
  return byGame(weeksOf(data.days).now)
    .map((g) => ({ game: g.game, name: nameOf(g.game), open: g.open ?? g.likely }))
    .filter((g) => g.open > 0)
    .sort((a, b) => b.open - a.open || a.name.localeCompare(b.name))
    .slice(0, 3);
}

/** Pure: one short headline with today's truth; only claims "Getting better/worse" when both periods have complete coverage, and surfaces a down live answer checker in the headline. */
export function refusedTruth(data: Pick<HarnessRefused, 'days' | 'answers' | 'totals'>, nameOf: (game: string) => string, extraAttention = false, liveCheckDown: string | null = null, faults: ReadonlyArray<{ text: string; bad: boolean }> = []): { tone: Tone; title: TitlePart[]; about: string; notes: string[] } {
  const weeks = weeksOf(data.days);
  const now = sumOf(weeks.now);
  const allDays = [...new Set(data.days.map((d) => d.day))].sort().reverse();
  const earlierDays = allDays.slice(7, 14);
  const prevDays = weeks.before.length > 0 ? 7 : earlierDays.length >= 3 ? earlierDays.length : 0;
  const prevRows = prevDays === 7 ? weeks.before : prevDays >= 3 ? data.days.filter((d) => earlierDays.includes(d.day)) : [];
  const prev = prevRows.length > 0 ? sumOf(prevRows) : null;
  const unreadNow = unread(weeks.now);
  const unreadPrev = unread(prevRows);
  const fullCoverage = unreadNow.length === 0 && unreadPrev.length === 0;
  const { looksRight, unsure, capped } = splitPersonAnswers(data.answers);
  const open = data.totals.open ?? data.answers.filter(SHOWS[0].fits).length;
  const span = weeks.days === 1 ? 'day' : `${weeks.days} days`;
  const coverageNote = unreadNow.length > 0
    ? `${unreadNow.length} ${unreadNow.length === 1 ? 'game was' : 'games were'} not fully read in the last ${span}: there may be more right answers, and we cannot say yet if it gets better.`
    : unreadPrev.length > 0 && prev
      ? ' Earlier days did not read every game, so we cannot compare with them yet.'
      : '';
  const breakdown = open > 0 || looksRight.length > 0 || unsure.length > 0 ? refusedBreakdown(data) : '';
  const allFaultNotes = faults.map((f) => f.text);
  const decisionTotal = looksRight.length + unsure.length;
  const decisionCap = (capped.right && looksRight.length >= LIST_FULL) || (capped.unsure && unsure.length >= LIST_FULL);
  if (now.judged === 0) {
    const title: TitlePart[] = [
      ...(liveCheckDown ? [{ text: `${liveCheckDown}.`, bad: true }] : []),
      { text: `No refused answers were read in the last ${span}.` },
    ];
    return { tone: liveCheckDown ? 'bad' : 'off', title, about: 'Every day we re-read answers that players typed and a game refused.', notes: [...allFaultNotes, coverageNote.trim()].filter(Boolean) };
  }
  let trendKind: 'better' | 'worse' | 'same' | 'unknown' = 'unknown';
  let trendShort = '';
  let trendDetail = '';
  if (fullCoverage && prev && prev.judged > 0) {
    const nowP = pct(now.right, now.judged);
    const prevP = pct(prev.right, prev.judged);
    const diff = nowP - prevP;
    const prevSpan = prevDays === 7 ? 'the week before' : `the ${prevDays} days before`;
    if (diff <= -0.1) {
      trendKind = 'better';
      trendShort = ' Getting better.';
      trendDetail = ` (${share(now.right, now.judged)}, down from ${share(prev.right, prev.judged)} in ${prevSpan})`;
    } else if (diff >= 0.1) {
      trendKind = 'worse';
      trendShort = ' Getting worse.';
      trendDetail = ` (${share(now.right, now.judged)}, up from ${share(prev.right, prev.judged)} in ${prevSpan})`;
    } else {
      trendKind = 'same';
      trendShort = ' About the same.';
      trendDetail = ` (${share(now.right, now.judged)}, about the same as ${prevSpan})`;
    }
  }
  const head = decisionTotal > 0
    ? `${decisionCap ? `More than ${n(LIST_FULL)}` : n(decisionTotal)} ${decisionTotal === 1 && !decisionCap ? 'answer needs' : 'answers need'} your decision.`
    : open > 0
      ? `${n(open)} right ${open === 1 ? 'answer is' : 'answers are'} still refused.`
      : 'No right answers are still refused.';
  const title: TitlePart[] = [
    ...(liveCheckDown ? [{ text: `${liveCheckDown}.`, bad: true }] : []),
    { text: `${head}${decisionTotal === 0 ? trendShort : ''}` },
  ];
  const about = breakdown || 'Every day we re-read answers that players typed and a game refused.';
  const notes = [...allFaultNotes, `${n(now.right)} right ${now.right === 1 ? 'answer was' : 'answers were'} refused in the last ${span}${trendDetail}.`, coverageNote.trim()].filter(Boolean);
  const tone: Tone = liveCheckDown || trendKind === 'worse'
    ? 'bad'
    : decisionTotal === 0 && open === 0 && unreadNow.length === 0 && !extraAttention && !(data.totals.open === undefined && capped.right)
      ? 'good'
      : 'none';
  return { tone, title, about, notes };
}

interface ViewProps {
  data: HarnessRefused; nameOf: (game: string) => string; busy: string | null; onDecide: (id: string, state: 'ready' | 'held') => void;
  game: string; onGame: (game: string) => void;
  /** The answers of the chosen game: null while they load, or when they could not be loaded. */
  ofGame?: HarnessRefused | null;
  failed?: boolean;
  onRetryGame?: () => void;
  /** True when older fixes wait/failed or player reports wait, preventing a false green tick. */
  extraAttention?: boolean;
  /** Non-null when the live answer checker is down (limit, login, or unresponsive). */
  liveCheckDown?: string | null;
  /** Shown between the top truth and Looks right (e.g. older held fixes when > 0 or error, failing/waiting player reports). */
  beforeTasks?: ReactNode;
  /** Technical details placed inside the closed For the programmer fold. */
  programmerExtra?: ReactNode;
}
export function RefusedView({ data, nameOf, busy, onDecide, game, onGame, ofGame = null, failed = false, onRetryGame, extraAttention = false, liveCheckDown = null, beforeTasks, programmerExtra }: ViewProps) {
  const [show, setShow] = useState(() => SHOWS.find((s) => s.key && data.answers.some(s.fits))?.key ?? '');
  const [cause, setCause] = useState('');
  const [shown, setShown] = useState(40);
  const [rightShown, setRightShown] = useState(3);
  const [unsureShown, setUnsureShown] = useState(3);
  const [allDays, setAllDays] = useState(false);
  const [progOpen, setProgOpen] = useState(false);
  const [reopened, setReopened] = useState<ReadonlySet<string>>(() => new Set());
  const [lastDecision, setLastDecision] = useState<{ id: string; answer: string; choice: 'right' | 'wrong' } | null>(null);
  const effectiveAnswers = useMemo(
    () => (reopened.size === 0 ? data.answers : data.answers.map((a) => (reopened.has(a.id) ? { ...a, state: 'held' as const, stateBy: null } : a))),
    [data.answers, reopened],
  );
  const effectiveData = useMemo(
    () => (reopened.size === 0 ? data : { ...data, answers: effectiveAnswers }),
    [data, effectiveAnswers, reopened.size],
  );
  const decideCard = (a: HarnessRefusedAnswer, choice: 'right' | 'wrong') => {
    setReopened((prev) => { if (!prev.has(a.id)) return prev; const next = new Set(prev); next.delete(a.id); return next; });
    setLastDecision({ id: a.id, answer: a.answer, choice });
    onDecide(a.id, choice === 'right' ? 'ready' : 'held');
  };
  const undoDecision = () => {
    if (!lastDecision) return;
    const { id, choice } = lastDecision;
    setReopened((prev) => new Set(prev).add(id));
    setLastDecision(null);
    if (choice === 'right') onDecide(id, 'held');
  };
  const weeks = useMemo(() => weeksOf(data.days), [data.days]);
  const days = useMemo(() => byDay(data.days.filter((d) => !game || d.game === game)), [data.days, game]);
  const games = useMemo(() => byGame(weeks.now).filter((g) => g.refused > 0 || g.judged > 0), [weeks]);
  const now = sumOf(weeks.now);
  const paid = sumOf(weeks.now.filter((d) => !game || d.game === game)).spentCents;
  // The list of all games may lack this game's answers: its own is waited for.
  const waits = game !== '' && !ofGame;
  const full = (state: string) => (ofGame ?? data).answers.filter((a) => a.state === state).length >= LIST_FULL;
  // Which of the states was cut off before anything was picked out of it: how many more there are is not known.
  const cut = { added: full('added'), waiting: full('found') || full('ready') || full('held'), wrong: full('rejected') };
  const before = weeks.before.length ? sumOf(weeks.before) : null;
  const inGame = (ofGame ?? data).answers.filter((a) => (!game || a.game === game) && (!cause || a.cause === cause));
  const list = inGame.filter(SHOWS.find((s) => s.key === show)!.fits);
  // The page holds only the newest of each kind. The server knows how many are open, all and by game; what only the list can say has a + where the list is full.
  const byGameOpen = data.totals.openByGame;
  const openHere = game ? byGameOpen && (byGameOpen[game] ?? 0) : data.totals.open;
  const whole: Record<string, number | undefined> = { open: cause ? undefined : openHere, added: game || cause ? undefined : data.totals.states.added };
  const total = (s: (typeof SHOWS)[number]) => {
    if (!['open', 'unsure', 'added'].includes(s.key)) return null;
    const known = whole[s.key], here = inGame.filter(s.fits).length;
    if (known !== undefined) return n(known);
    const more = s.key === 'added' ? cut.added : cut.waiting;
    return waits || (more && here === 0) ? null : `${n(here)}${more ? '+' : ''}`;
  };
  const last = data.days.filter((d) => d.day === data.days[0]?.day && !nothing(d));
  const sample = data.checks?.[0]?.sample;
  const uncollected = notCollected(data);
  const notRead = unread(last);
  const why = new Map(last.map((d) => [d.game, d.notRead ?? '']));
  const open = data.totals.open ?? data.answers.filter(SHOWS[0].fits).length;
  const faults = useMemo(() => checkFaults(data.checks?.[0]), [data.checks]);
  const truth = useMemo(() => refusedTruth(effectiveData, nameOf, extraAttention, liveCheckDown, faults), [effectiveData, nameOf, extraAttention, liveCheckDown, faults]);
  const redMark = liveCheckDown ? whoFixes(liveCheckDown, undefined, /login/i.test(liveCheckDown) ? 'you' : 'nobody') : null;
  const { looksRight, unsure, capped } = useMemo(() => splitPersonAnswers(effectiveAnswers), [effectiveAnswers]);
  const topThree = useMemo(() => topRefusedGames(data, nameOf), [data, nameOf]);
  const allGamesOpenCount = byGameOpen ? Object.values(byGameOpen).filter((c) => c > 0).length : games.filter((g) => (g.open ?? g.likely) > 0).length;
  const answerRow = (a: HarnessRefusedAnswer) => (
    <li key={a.id} className="flex items-start gap-4 px-4 py-3 max-md:flex-col max-md:gap-2.5">
      <div className="min-w-0 flex-1 space-y-1.5 text-sm">
        <p className="flex flex-wrap items-center gap-2 text-[12px] text-slate-600">
          <span>{nameOf(a.game)} · typed {a.players === 1 ? 'once' : `${n(a.players)} times`} · {dayLabel(a.day)}</span>
        </p>
        <dl className="space-y-1.5 text-[13px] [&>div]:sm:grid [&>div]:sm:grid-cols-[6.5rem_minmax(0,1fr)] [&>div]:sm:gap-2">
          <div>
            <dt className="text-[12px] text-slate-500 sm:text-[13px] sm:text-slate-600">Asked</dt>
            <dd className="break-words text-slate-900">{a.question}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-slate-500 sm:text-[13px] sm:text-slate-600">Player typed</dt>
            <dd className="break-words font-semibold text-slate-950">{a.answer}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-slate-500 sm:text-[13px] sm:text-slate-600">Why it waits</dt>
            <dd className="break-words text-slate-700">{whyItWaits(a)}</dd>
          </div>
        </dl>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Button size="sm" variant="outline" className="hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-900" disabled={busy !== null} aria-label={`Right: ${a.answer}`} onClick={() => decideCard(a, 'right')}>
          {busy === a.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Right
        </Button>
        <Button size="sm" variant="outline" disabled={busy !== null} aria-label={`Wrong: ${a.answer}`} onClick={() => decideCard(a, 'wrong')}>
          Wrong
        </Button>
      </div>
    </li>
  );
  return (
    <div className="space-y-6">
      <PageTop tone={truth.tone} title={truth.title} about={truth.about}>
        {redMark && (
          <p className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-slate-700">
            <FixBadge mark={redMark} />
            <span>{redMark.owner === 'you' ? 'Needs a new login.' : 'Nothing for you to do about the checker.'}</span>
          </p>
        )}
      </PageTop>

      {lastDecision && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-800">
          <span>
            {lastDecision.choice === 'right'
              ? <>Marked right: <b className="font-semibold text-slate-950">{lastDecision.answer}</b> (adds tonight).</>
              : <>Marked wrong: <b className="font-semibold text-slate-950">{lastDecision.answer}</b> (kept refused).</>}
          </span>
          <Button size="sm" variant="outline" disabled={busy !== null} onClick={undoDecision}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />Undo
          </Button>
        </div>
      )}

      {beforeTasks}

      {(looksRight.length > 0 || unsure.length === 0) && (
        <Section
          title={`Looks right (${plainCount(looksRight.length, capped.right)})`}
          description="Right adds it tonight. Wrong keeps it refused."
        >
          {looksRight.length === 0 ? (
            <EmptyState>
              {capped.right
                ? 'None among the newest answers. Older ones could not all be checked here.'
                : 'Nothing marked right waits for your decision right now.'}
            </EmptyState>
          ) : (
            <Panel className="overflow-hidden">
              <ul className="divide-y divide-slate-100">
                {looksRight.slice(0, rightShown).map(answerRow)}
              </ul>
              {looksRight.length > rightShown && (
                <button
                  type="button"
                  onClick={() => setRightShown(rightShown + 15)}
                  className="w-full border-t border-slate-100 px-4 py-2.5 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
                >
                  Show more ({n(looksRight.length - rightShown)})
                </button>
              )}
            </Panel>
          )}
        </Section>
      )}

      {unsure.length > 0 && (
        <Section
          title={`You decide (${plainCount(unsure.length, capped.unsure)})`}
          description="Right adds it tonight. Wrong keeps it refused."
        >
          <Panel className="overflow-hidden">
            <ul className="divide-y divide-slate-100">
              {unsure.slice(0, unsureShown).map(answerRow)}
            </ul>
            {unsure.length > unsureShown && (
              <button
                type="button"
                onClick={() => setUnsureShown(unsureShown + 15)}
                className="w-full border-t border-slate-100 px-4 py-2.5 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
              >
                Show more ({n(unsure.length - unsureShown)})
              </button>
            )}
          </Panel>
        </Section>
      )}

      <Section
        title="Three games with the most still refused"
        description={allGamesOpenCount > 3 ? `Top 3 of ${n(allGamesOpenCount)} games with refused right answers.` : undefined}
      >
        {topThree.length === 0 ? (
          <EmptyState>
            {open > 0
              ? `The server did not say which games the ${n(open)} open ${open === 1 ? 'refusal belongs' : 'refusals belong'} to.`
              : notRead.length > 0
                ? 'None found in the games read so far, but some games were not fully read.'
                : 'No game has right answers still refused.'}
          </EmptyState>
        ) : (
          <Panel className="overflow-hidden">
            <ul className="divide-y divide-slate-100">
              {topThree.map((g) => (
                <li key={g.game} className="flex items-baseline justify-between gap-4 px-4 py-3 text-sm">
                  <span className="font-semibold text-slate-950">{g.name}</span>
                  <span className="shrink-0 tabular-nums text-amber-800">{n(g.open)} still refused</span>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </Section>

      <Panel className="overflow-hidden">
        <Fold
          title="Details"
          says="Charts, logs, costs, and all answers"
          open={progOpen}
          onOpen={setProgOpen}
        >
          <div className="space-y-8">
            {truth.notes.length > 0 && (
              <Section title="About this check">
                <Panel><ul className="divide-y divide-slate-100">
                  {truth.notes.map((note) => <li key={note} className="px-4 py-2.5 text-[13px] leading-snug text-slate-700">{note}</li>)}
                </ul></Panel>
              </Section>
            )}
            {programmerExtra}

            <Panel className="grid grid-cols-2 divide-x divide-slate-100 lg:grid-cols-4">
              <Stat label="Wrong refusals still open" value={n(open)} hint="Right answers a game still refuses" tone={open > 0 ? 'attention' : 'good'} />
              <Stat label="Wrongly refused" value={share(now.right, now.judged)} hint={before ? `${share(before.right, before.judged)} the week before` : `${n(now.right)} of ${n(now.judged)} read`} />
              <Stat label="Random check, all games" value={sample ? `${sample.wrong.share.toFixed(1)}%` : 'Not known yet'} hint={sample ? `${sample.wrong.low.toFixed(1)} to ${sample.wrong.high.toFixed(1)}% wrongly refused. Still refused: ${sample.open.share.toFixed(1)}%` : 'Read by outside readers only'} />
              <Stat label="Games read" value={`${last.length - notRead.length} of ${last.length}`} hint={`On ${dayLabel(last[0]?.day ?? '')}`} tone={notRead.length ? 'attention' : 'good'} />
            </Panel>

            <Section title="Is it going to zero?" description={`Share of refused answers that were right${game ? `, ${nameOf(game)}` : ''}. Every refused answer is read again.`}>
              <Panel className="px-4 pb-3 pt-4">{days.length ? <DayChart rows={days} nameOf={nameOf} /> : <p className="text-sm text-slate-600">Nothing for this game.</p>}</Panel>
            </Section>

            <Section title="By game" description={`The last ${weeks.days === 1 ? 'day' : `${weeks.days} days`}. Press a game to see only its answers. The random check is a small part of every game, read by two AIs that do not know our data.${readers(now)}`}>
              <Panel className="overflow-x-auto">
                <table className="w-full min-w-[48rem] text-left text-[13px]">
                  <thead><tr className={HEAD}><th>Game</th>{FIVE}<th>Random check</th></tr></thead>
                  <tbody>
                    {games.map((g) => (
                      <tr key={g.game} className={cn(ROW, game === g.game && 'bg-sky-50')}>
                        <td>
                          <button type="button" aria-pressed={game === g.game} onClick={() => onGame(game === g.game ? '' : g.game)} className="rounded text-left font-semibold text-slate-950 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-900 focus-visible:outline-2 focus-visible:outline-brand">{nameOf(g.game)}</button>
                          {why.get(g.game) && <span className="block text-amber-800">{why.get(g.game)}</span>}
                        </td>
                        <Numbers of={g} />
                        <td className="text-slate-700">{g.sampled && g.sampleRight !== null ? <>{share(g.sampleRight, g.sampled)} <span className="text-slate-500">({rangeText(g.sampleRight, g.sampled)})</span></> : '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
              {uncollected.length > 0 && <p className="text-[13px] text-slate-600">Not collected yet: {uncollected.map((g) => `${nameOf(g.game)} (${g.why.replace(/\.$/, '')})`).join(', ')}.</p>}
            </Section>

            <Section title="By day" description={`Newest first${game ? `, ${nameOf(game)}` : ''}. Paid in the last ${weeks.days} days: $${(paid / 100).toFixed(2)}.`}>
              <Panel className="overflow-x-auto">
                <table className="w-full min-w-[40rem] text-left text-[13px]">
                  <thead><tr className={HEAD}><th>Day</th>{FIVE}</tr></thead>
                  <tbody>
                    {[...days].reverse().slice(0, allDays ? undefined : 7).map((d) => (
                      <tr key={d.day} className={ROW}>
                        <td><span className="font-semibold text-slate-950">{dayLabel(d.day)}</span>{d.missing.length > 0 && <span className="block text-amber-800" title={d.missing.map(nameOf).join(', ')}>{d.missing.length === 1 ? `${nameOf(d.missing[0])} not fully read` : `${d.missing.length} games not fully read`}</span>}</td>
                        <Numbers of={d} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
              {days.length > 7 && !allDays && <Button variant="outline" size="sm" onClick={() => setAllDays(true)}>Show all {days.length} days</Button>}
            </Section>

            {data.checks?.[0]?.loads && <Section title="Fixes that went in by themselves" description={`On ${dayLabel(data.checks[0].day)}. At most 100 a night, each tried on the real games before and after.`}><Loads loads={data.checks[0].loads} nameOf={nameOf} /></Section>}

            {data.checks?.[0] && <Section title="Is the checking itself right?" description={`On ${dayLabel(data.checks[0].day)}. Each of these should be 0.`}><Checks checks={data.checks[0]} /></Section>}

            {data.causes && data.causes.length > 0 && (
              <Section title="Why good answers were refused" description="Different answers that are right, or may be. Press a reason to see its answers.">
                <Panel><Causes causes={data.causes} on={cause} onPick={(c) => { setCause(cause === c ? '' : c); setShow(''); setShown(40); }} /></Panel>
              </Section>
            )}

            <Section title="The answers" description={`${cause ? `Only “${cause}”. ` : ''}The newest of each kind. A right one is closed only when the real game accepts it.`}>
              <div className="flex flex-wrap items-center gap-2">
                <div role="group" aria-label="Which answers" className="flex flex-wrap gap-1.5">
                  {SHOWS.map((s) => (
                    <button key={s.key} type="button" aria-pressed={show === s.key} onClick={() => { setShow(s.key); setShown(40); }} className={cn('h-9 rounded-lg border px-3 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-brand', show === s.key ? 'border-slate-950 bg-slate-950 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400')}>
                      {s.label}{total(s) !== null && <span className="ml-1 tabular-nums opacity-70">{total(s)}</span>}
                    </button>
                  ))}
                </div>
                <select aria-label="Game" value={game} onChange={(e) => onGame(e.target.value)} className={FIELD}>
                  <option value="">All games</option>
                  {[...new Set(data.days.filter((d) => !nothing(d)).map((d) => d.game))].map((g) => [g, nameOf(g)] as const).sort((a, b) => a[1].localeCompare(b[1])).map(([g, label]) => <option key={g} value={g}>{label}</option>)}
                </select>
              </div>
              {waits ? (
                failed ? (
                  <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                    <span>These answers could not be loaded.</span>
                    {onRetryGame && <Button size="sm" variant="outline" onClick={onRetryGame}>Try again</Button>}
                  </div>
                ) : <p role="status" className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>
              ) : list.length === 0 ? (
                <EmptyState>{cut.added || cut.waiting || cut.wrong ? 'None among the newest ones.' : 'None here.'}</EmptyState>
              ) : (
                <Panel className="overflow-hidden">
                  {list.slice(0, shown).map((a) => (
                    <div key={a.id} className="flex items-start gap-4 border-b border-slate-100 px-4 py-3 last:border-b-0 max-md:flex-col max-md:gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm"><span className="font-semibold text-slate-950">{a.answer}</span> <span className="text-slate-600">to “{a.question}”</span></p>
                        <p className="mt-0.5 text-[13px] text-slate-600">
                          <span className={cn('font-medium', VERDICT[a.verdict].tone)}>{VERDICT[a.verdict].label}</span>{a.reason && `. ${a.reason}`}
                        </p>
                        {(a.cause || a.action) && a.verdict !== 'wrong' && <p className="mt-0.5 text-[13px] text-slate-600">{[a.cause && `Why it was refused: ${a.cause}`, a.action && `Fix: ${a.action}`].filter(Boolean).join('. ')}</p>}
                      </div>
                      <div className="w-56 shrink-0 text-[13px] text-slate-600 max-md:w-auto">
                        <p className="text-slate-900">{STATE[a.state]}</p>
                        {a.owner && a.state !== 'added' && a.state !== 'rejected' && <p>Works on it: {a.owner}</p>}
                        <p>{nameOf(a.game)}, typed {a.players === 1 ? 'once' : `${n(a.players)} times`}, last on {dayLabel(a.day)}</p>
                        {a.stateBy && <p>By {a.stateBy}, {formatTbilisi(a.stateAt)}</p>}
                      </div>
                      <div className="flex w-32 shrink-0 justify-end gap-2 max-md:w-auto">
                        {a.verdict !== 'wrong' && a.state !== 'added' && a.state !== 'ready' && <Button size="sm" disabled={busy !== null} onClick={() => onDecide(a.id, 'ready')}>{busy === a.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Accept it</Button>}
                        {a.state === 'ready' && <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => onDecide(a.id, 'held')}>{busy === a.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Hold</Button>}
                      </div>
                    </div>
                  ))}
                </Panel>
              )}
              {!waits && list.length > shown && <Button variant="outline" size="sm" onClick={() => setShown(shown + 80)}>Show more ({n(list.length - shown)} left)</Button>}
            </Section>
          </div>
        </Fold>
      </Panel>
    </div>
  );
}

/** One quiet line when older held fixes from Content gaps wait for a person, or an error with retry when they could not be checked. */
export function OlderFixes({ count, capped = false, error, onRetry }: { count?: number; capped?: boolean; error?: unknown; onRetry?: () => void }) {
  if (error && (count === undefined || count === 0)) {
    return (
      <div id="older-fixes" role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-950">
        <span>Could not check whether older fixes wait for a person.</span>
        <div className="flex items-center gap-3">
          {onRetry && <Button size="sm" variant="outline" onClick={onRetry}>Try again</Button>}
          <Link href="/hq/content-gaps?tab=fixes" className="font-medium text-slate-950 underline decoration-slate-400 underline-offset-4 hover:decoration-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
            Open them
          </Link>
        </div>
      </div>
    );
  }
  // The list itself never loses its way in: open ones can wait there too.
  if (!count || count <= 0) {
    return (
      <p id="older-fixes" className="text-[13px] text-slate-600">
        <Link href="/hq/content-gaps" className="rounded underline decoration-slate-300 underline-offset-4 hover:text-slate-950 hover:decoration-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">The older list of refused answers</Link>
      </p>
    );
  }
  return (
    <div id="older-fixes" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700">
      <span>
        {n(count)}{capped ? '+' : ''} older {count === 1 ? 'fix waits' : 'fixes wait'} for a person.
        {Boolean(error) && ' Could not refresh this count.'}
      </span>
      <div className="flex items-center gap-3">
        {Boolean(error) && onRetry && <Button size="sm" variant="outline" onClick={onRetry}>Try again</Button>}
        <Link href="/hq/content-gaps?tab=fixes" className="font-medium text-slate-950 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
          Open them
        </Link>
      </div>
    </div>
  );
}

export function Refused({ overview }: { overview?: Pick<HarnessOverview, 'accounts'> } = {}) {
  const { data, error, refetch } = useHarnessRefused();
  const heldFixes = useContentFixes({ status: 'held', limit: 100 });
  const [game, setGame] = useState('');
  const ofGame = useHarnessRefusedOf(game);
  const checks = useHarnessAnswerChecks();
  const decide = useDecideRefused();
  const heldUrgent = Boolean(heldFixes.error || (heldFixes.data?.length ?? 0) > 0);
  const olderLine = (
    <OlderFixes
      count={heldFixes.data?.length}
      capped={(heldFixes.data?.length ?? 0) >= 100}
      error={heldFixes.error}
      onRetry={() => void heldFixes.refetch()}
    />
  );
  const liveDown = liveCheckProblem(overview);
  const liveLine = liveDown && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-800">{liveDown}.</p>;
  if (!data) return error ? <div className="space-y-4">{liveLine}{olderLine}<LoadErrorState error={error} fallback="Could not load the refused answers" onRetry={() => void refetch()} /></div> : <div className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>;
  if (data.days.length === 0) return <div className="space-y-4">{liveLine}{olderLine}<PlayerReports mode="urgent" /><EmptyState>The daily check of refused answers has not run yet.</EmptyState></div>;
  const names = new Map(checks.data?.games.map((g) => [g.id, g.name]));
  const nameOf = (game: string) => playName({ key: game, name: names.get(game) ?? game.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()) });
  return (
    <div className="space-y-4">
      {(error || (ofGame.isError && ofGame.data)) && <RefreshErrorBanner />}
      <RefusedView
        data={data}
        game={game}
        onGame={setGame}
        ofGame={game ? ofGame.data : null}
        failed={ofGame.isError}
        onRetryGame={() => void ofGame.refetch()}
        extraAttention={Boolean(heldUrgent || (data.reports?.states.person ?? 0) > 0)}
        liveCheckDown={liveDown}
        nameOf={nameOf}
        busy={decide.isPending ? decide.variables.id : null}
        onDecide={(id, state) => decide.mutate({ id, state })}
        beforeTasks={(
          <>
            {heldUrgent && olderLine}
            <PlayerReports mode="urgent" />
          </>
        )}
        programmerExtra={(
          <>
            {!heldUrgent && olderLine}
            {overview && <LiveCheck data={overview} />}
            <PlayerReports mode="quiet" />
          </>
        )}
      />
    </div>
  );
}
