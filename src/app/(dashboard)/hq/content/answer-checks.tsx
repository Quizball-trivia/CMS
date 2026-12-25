'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';
import { useHarnessAnswerChecks } from '@/hooks';
import { formatTbilisi } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessAlphabet, HarnessAnswerCheck, HarnessAnswerChecks, HarnessFixState } from '@/types';
import { TryAnswer } from './try-answer';
import { TryInGame } from './try-in-game';
import { EmptyState, LoadErrorState, Panel, RefreshErrorBanner, Section, Stat } from '../hq-ui';

// HQ → Content → Live map → Answer checks: how every game decides that an answer is right, how often it is wrong about
// it, why, and what is done about it.

export const CHECK_HEALTH: Record<HarnessAnswerCheck['health'], { label: string; dot: string; text: string }> = {
  bad: { label: 'Often wrong', dot: 'bg-red-500', text: 'text-red-700' },
  weak: { label: 'Has faults', dot: 'bg-amber-500', text: 'text-amber-800' },
  blind: { label: 'Nobody can see', dot: 'bg-slate-400', text: 'text-slate-600' },
  good: { label: 'Works', dot: 'bg-emerald-500', text: 'text-emerald-700' },
};
const FIX: Record<HarnessFixState, { label: string; text: string }> = {
  open: { label: 'To do', text: 'text-red-700' },
  fixing: { label: 'Being fixed', text: 'text-sky-700' },
  staging: { label: 'On staging', text: 'text-amber-800' },
  live: { label: 'Live', text: 'text-emerald-700' },
};
const KINDS: Array<[HarnessAnswerCheck['kind'], string, string]> = [
  ['typed', 'The player types a name', 'The hardest to judge: every spelling in 12 languages.'],
  ['choice', 'The player picks', 'The stored answer decides, so it must be right.'],
  ['number', 'The player gives a number', 'The closest one wins.'],
  ['none', 'No right answer', 'Bids and ratings decide.'],
];
const ORDER = ['bad', 'weak', 'blind', 'good'];
/** Pure: a share of the hand-read answers. None read is not the same as none wrong. */
export const shareOf = ({ wrong, judged }: { wrong: number; judged: number }) => (judged === 0 ? 'Not checked' : `${((100 * wrong) / judged).toFixed(wrong && (100 * wrong) / judged < 1 ? 1 : 0)}%`);

/** Pure: what the check found for one game, in a sentence. */
export function foundOf(c: HarnessAnswerCheck): string {
  const said = [
    c.numbers?.refused && `${c.numbers.refused.wrong} of ${c.numbers.refused.judged} refused answers were right`,
    c.numbers?.accepted && `${c.numbers.accepted.wrong} of ${c.numbers.accepted.judged} accepted ones were wrong`,
    c.keys && `${c.keys.wrong} of ${c.keys.judged} stored answers were wrong${c.keys.doubtful ? `, ${c.keys.doubtful} doubtful` : ''}`,
  ].filter((x): x is string => Boolean(x));
  if (!said.length) return c.note || (c.health === 'blind' ? 'What players type is not kept, so nothing could be checked' : 'Not checked by hand');
  return said.join('. ');
}

/** Pure: the hand-read answers of all games together. */
export function totalsOf(games: readonly HarnessAnswerCheck[]) {
  const sum = (of: (c: HarnessAnswerCheck) => { judged: number; wrong: number } | null | undefined) =>
    games.reduce((a, c) => ({ judged: a.judged + (of(c)?.judged ?? 0), wrong: a.wrong + (of(c)?.wrong ?? 0) }), { judged: 0, wrong: 0 });
  return { refused: sum((c) => c.numbers?.refused), accepted: sum((c) => c.numbers?.accepted), keys: sum((c) => c.keys) };
}

const ALPHABETS: Array<[HarnessAlphabet, string]> = [['latin', 'Latin'], ['georgian', 'Georgian'], ['russian', 'Russian'], ['greek', 'Greek'], ['arabic', 'Arabic']];
/** Below this, players of that alphabet notice. */
const FAIR = 97;
const share = (value: number) => (value > 99.9 && value < 100 ? '99.9%' : `${value.toFixed(1)}%`);

/** Pure: how much fairer or not the next rules are, in words; null when they are the same to a tenth. */
export function changeOf(live: number, next: number | null): { text: string; worse: boolean } | null {
  const by = next === null ? 0 : Math.round((next - live) * 10) / 10;
  return by === 0 ? null : { text: `${share(next!)} soon`, worse: by < 0 };
}

function Alphabets({ games }: { games: readonly HarnessAnswerCheck[] }) {
  const mine = games.filter((g) => g.alphabets?.length);
  if (!mine.length) return null;
  const shown = ALPHABETS.filter(([id]) => mine.some((g) => g.alphabets!.some((a) => a.alphabet === id)));
  return (
    <Section title="Right answers accepted, by alphabet" description="Right answers in many spellings are typed into every game's checker by a script. Amber: more than 3 of 100 are refused. “Soon” is the same test with the rules that wait for your yes.">
      <Panel className="overflow-x-auto">
        <table className="w-full min-w-[21rem] text-left text-sm">
          <thead className="text-[13px] text-slate-500">
            <tr className="[&>th]:px-3 sm:[&>th]:px-4 [&>th]:py-2 [&>th]:font-medium"><th>Game</th>{shown.map(([id, name]) => <th key={id}>{name}</th>)}</tr>
          </thead>
          <tbody>
            {mine.map((g) => (
              <tr key={g.id} className="border-t border-slate-100 align-top [&>*]:px-3 sm:[&>*]:px-4 [&>*]:py-2.5">
                <th scope="row" className="font-semibold text-slate-950">{g.name}</th>
                {shown.map(([id]) => {
                  const a = g.alphabets!.find((x) => x.alphabet === id);
                  if (!a) return <td key={id} className="text-slate-400">–</td>;
                  const change = changeOf(a.live, a.next);
                  return (
                    <td key={id} className="tabular-nums">
                      <span className={cn('block', a.live < FAIR ? 'font-semibold text-amber-800' : 'text-slate-800')}>{share(a.live)}</span>
                      {change && <span className={cn('block text-[13px]', change.worse ? 'text-red-700' : 'text-emerald-700')}>{change.text}</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </Section>
  );
}

const Fix = ({ state }: { state: HarnessFixState }) => <span className={cn('shrink-0 text-[13px] font-medium', FIX[state].text)}>{FIX[state].label}</span>;

function GameRow({ c, startOpen }: { c: HarnessAnswerCheck; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (startOpen) row.current?.scrollIntoView({ block: 'start' });
  }, [startOpen]);
  const h = CHECK_HEALTH[c.health];
  return (
    <div ref={row} className="scroll-mt-20 border-b border-slate-100 last:border-b-0">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-4 px-4 py-2.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-950">{c.name}</span>
          <span className="block truncate text-[13px] text-slate-600">{foundOf(c)}</span>
        </span>
        <span className={cn('flex w-32 shrink-0 items-center gap-2 text-[13px]', h.text)}>
          <span className={cn('h-2 w-2 shrink-0 rounded-full', h.dot)} aria-hidden />
          {c.kind === 'none' ? 'Nothing to judge' : h.label}
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-slate-400 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div className="grid gap-x-10 gap-y-5 px-4 pb-5 pt-1 text-[13px] leading-relaxed lg:grid-cols-2">
          <div>
            <h4 className="font-semibold text-slate-950">How it decides</h4>
            <ol className="mt-1.5 space-y-1.5">
              {c.how.map((step, i) => (
                <li key={step} className="grid grid-cols-[1.25rem_1fr] text-slate-800">
                  <span className="tabular-nums text-slate-500">{i + 1}</span>
                  {step}
                </li>
              ))}
            </ol>
          </div>
          <div>
            <h4 className="font-semibold text-slate-950">{c.causes.length ? 'What goes wrong' : 'Nothing goes wrong that we know of'}</h4>
            <ul className="mt-1.5 space-y-2.5">
              {c.causes.map((x) => (
                <li key={x.what} className="flex items-start justify-between gap-4">
                  <span className="min-w-0">
                    <span className="block text-slate-800">{x.what}</span>
                    <span className="block text-slate-600">{x.fix}</span>
                  </span>
                  <Fix state={x.state} />
                </li>
              ))}
            </ul>
            {c.note && (c.numbers || c.keys) && <p className="mt-2 text-slate-600">{c.note}</p>}
          </div>
          {c.examples.length > 0 && (
            <div className="min-w-0 overflow-x-auto lg:col-span-2">
              <h4 className="font-semibold text-slate-950">Judged wrongly</h4>
              <table className="mt-1 w-full min-w-[40rem] text-left">
                <thead className="text-slate-500">
                  <tr className="[&>th]:py-1 [&>th]:pr-4 [&>th]:font-medium"><th>Typed</th><th>Question</th><th>The game said</th><th>Why</th></tr>
                </thead>
                <tbody>
                  {c.examples.map((e, i) => (
                    <tr key={`${e.typed}-${i}`} className="border-t border-slate-100 align-top [&>td]:py-1.5 [&>td]:pr-4">
                      <td className="font-semibold text-slate-950">{e.typed}</td>
                      <td className="text-slate-700">{e.question}</td>
                      <td className="text-slate-700">{e.verdict === 'accepted' ? 'Right' : e.verdict === 'refused' ? 'Wrong' : e.verdict}</td>
                      <td className="text-slate-600">{e.why}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AnswerChecksView({ data, game }: { data: HarnessAnswerChecks; game?: string | null }) {
  const t = totalsOf(data.games);
  return (
    <div className="space-y-8">
      <Panel className="grid grid-cols-2 divide-x divide-slate-100 sm:grid-cols-4">
        <Stat label="Right, but refused" value={shareOf(t.refused)} tone="attention" hint={`${t.refused.wrong} of ${t.refused.judged.toLocaleString('en-US')} refused answers`} />
        <Stat label="Wrong, but accepted" value={shareOf(t.accepted)} hint={`${t.accepted.wrong} of ${t.accepted.judged.toLocaleString('en-US')} accepted answers`} />
        <Stat label="Stored answer wrong" value={shareOf(t.keys)} hint={`${t.keys.wrong} of ${t.keys.judged.toLocaleString('en-US')} questions`} />
        <Stat label="Games that work" value={data.games.filter((g) => g.health === 'good').length} hint={`of ${data.games.length}`} />
      </Panel>
      {data.causes.length > 0 && (
        <Section title="Why answers are judged wrongly" description="The faults that hurt the most players come first.">
          <Panel>
            <ol className="divide-y divide-slate-100">
              {data.causes.map((c, i) => (
                <li key={c.title} className="flex items-start gap-4 px-4 py-2.5">
                  <span className="w-4 shrink-0 text-sm tabular-nums text-slate-500">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-950">{c.title}</span>
                    <span className="block text-[13px] text-slate-600">{c.where}</span>
                    <span className="block text-[13px] text-slate-800">{c.fix}</span>
                  </span>
                  <Fix state={c.state} />
                </li>
              ))}
            </ol>
          </Panel>
        </Section>
      )}
      <TryInGame />
      <TryAnswer />
      <Alphabets games={data.games} />
      {KINDS.map(([kind, title, description]) => {
        const mine = data.games.filter((g) => g.kind === kind).sort((a, b) => ORDER.indexOf(a.health) - ORDER.indexOf(b.health) || a.name.localeCompare(b.name));
        return mine.length ? (
          <Section key={kind} title={title} count={mine.length} description={description}>
            <Panel className="overflow-hidden">{mine.map((c) => <GameRow key={c.id === game ? `${c.id} asked` : c.id} c={c} startOpen={c.id === game} />)}</Panel>
          </Section>
        ) : null;
      })}
    </div>
  );
}

export function AnswerChecks({ game }: { game?: string | null }) {
  const { data, error, refetch } = useHarnessAnswerChecks();
  if (!data) {
    return error ? (
      <LoadErrorState error={error} fallback="Could not load the answer checks" onRetry={() => void refetch()} />
    ) : (
      <div className="flex items-center gap-2 text-sm text-slate-600">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading…
      </div>
    );
  }
  if (!data.checkedAt) return <EmptyState>No answers have been checked yet.</EmptyState>;
  return (
    <div className="space-y-4">
      {error && <RefreshErrorBanner />}
      <p className="text-[13px] text-slate-600">Real answers of players, read one by one on {formatTbilisi(data.checkedAt)}.</p>
      <AnswerChecksView data={data} game={game} />
    </div>
  );
}
