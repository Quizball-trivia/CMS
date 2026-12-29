'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { cn } from '@/lib/utils';
import { skyShotApi, type SkyAnswer, type SkyChange, type SkyOrigin, type SkyQuestion, type SkyReview } from '@/lib/sky-shot-api';
import { EmptyState, HQ_LABEL, LoadErrorState, Panel, Section } from '../../hq-ui';

// Where the content comes from and how it grows: for the whole library, and for one question answer by answer.

const FROM: Record<string, string> = {
  data: 'our football data', lists: 'published lists', sweep: 'web, region by region', memory: 'AI memory', fans: 'simulated fans', famous: 'going through the famous names', players: 'a player typed it',
};
const POINTS = [10, 30, 60, 85, 100];
const ACTOR: Record<SkyChange['actor'], string> = { pipeline: 'Question builder', learner: 'Learning from players', hq: 'A person in HQ' };
const KIND: Record<SkyChange['kind'], string> = {
  question: 'Question', edit: 'Edited', answer: 'New answer', spelling: 'New spelling', settled: 'Looked up again', disputed: 'Needs a person',
};
const WHEN = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tbilisi' });
const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const isPage = (source: string) => /^https?:\/\//.test(source);
const siteOf = (source: string) => { try { return new URL(source).hostname.replace(/^www\./, ''); } catch { return source; } };
const pathOf = (source: string) => { try { return new URL(source).pathname; } catch { return ''; } };

/** The facts read or the players' read: a reviewer replaced by another model keeps its place (as the backend counts them). */
const slotOf = (r: SkyReview) => r.slot ?? (/fable|\(facts\)/i.test(r.by) ? 'facts' : /neon|\(players/i.test(r.by) ? 'players' : r.by);

/** A question is read in rounds until both reviews approve: the list shows where each place stands now. */
export const latestReviews = (reviews: SkyReview[]): SkyReview[] => [...new Map([...reviews].sort((a, b) => a.at.localeCompare(b.at)).map((r) => [slotOf(r), r])).values()];

export function Reviews({ reviews }: { reviews: SkyReview[] }) {
  if (reviews.length === 0) return <span className="text-[12px] text-slate-500">Not reviewed yet</span>;
  return (
    <>
      {reviews.map((r) => (
        <span key={`${r.by}-${r.at}`} title={r.note || undefined} className={cn('rounded-full px-2 py-0.5 text-[12px] font-medium', r.verdict === 'changes' && r.changedSince ? 'bg-slate-100 text-slate-600' : r.verdict === 'approved' && !r.changedSince ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800')}>
          {r.by}: {r.verdict === 'approved' ? `approved${r.changedSince ? ', changed since' : ''}` : r.changedSince ? 'asked for changes, changed since' : 'wants changes'}
        </span>
      ))}
    </>
  );
}

const STEPS = [
  ['The idea', 'An agent writes ideas in the style of the Monday show. Only those with both easy and very rare answers go on.'],
  ['Four searches', 'Our football data and Wikidata, published lists, the web region by region, and what the AI knows.'],
  ['Famous names', 'With the full list in hand, the AI goes through the famous clubs, players and places one by one: does this one fit too? Every open list gets this step.'],
  ['Proof', 'Two sources that agree, or one look at the page that proves it. What stays in doubt is left out and listed.'],
  ['Rarity', 'Forty simulated fans answer. What everyone says gives 10 points, what almost nobody says gives 100.'],
  ['12 languages', 'Every question, answer and common spelling. A question that lacks one cannot be played.'],
  ['Two reviewers', 'Two AIs from different makers. First Opus checks the facts on the web. Then GPT (Astra 6.3) reads the question as players in the 12 languages will. Both must approve the same version. When GPT has no room the question waits; Opus never approves it alone. Questions made before GPT took this place had Opus for both.'],
  ['Players', 'An answer that is not on the list is refused. Only while the live check is on is it looked up as the player waits, and added the day after when a second look agrees.'],
] as const;

export function HowItIsMade() {
  return (
    <Section title="How a question is made">
      <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {STEPS.map(([title, text], i) => (
          <li key={title}><Panel className="h-full p-3"><p className="text-[13px] font-semibold text-slate-950">{i + 1}. {title}</p><p className="mt-0.5 text-[13px] text-slate-600">{text}</p></Panel></li>
        ))}
      </ol>
    </Section>
  );
}

function Changes({ changes, withQuestion = false }: { changes: Array<SkyChange & { question?: { en: string } | null }>; withQuestion?: boolean }) {
  return (
    <ul className="divide-y divide-slate-100">
      {changes.map((c) => (
        <li key={c.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-1.5 text-[13px]">
          <span className="w-24 shrink-0 tabular-nums text-slate-500">{WHEN.format(new Date(c.at))}</span>
          <span className={cn('w-28 shrink-0 font-medium', c.kind === 'disputed' ? 'text-amber-800' : 'text-slate-900')}>{KIND[c.kind]}</span>
          <span className="min-w-[12rem] flex-1 text-slate-800">
            {c.detail}{c.source && isPage(c.source) && <> · <a href={c.source} target="_blank" rel="noreferrer" className="underline underline-offset-2">{siteOf(c.source)}</a></>}
            {withQuestion && c.question && <span className="block text-slate-500">{c.question.en}</span>}
          </span>
          <span className="text-[12px] text-slate-500">{ACTOR[c.actor]}</span>
        </li>
      ))}
    </ul>
  );
}

export function Progress() {
  const query = useQuery({ queryKey: ['sky-shot', 'progress'], queryFn: skyShotApi.progress });
  const [all, setAll] = useState(false);
  const data = query.data;
  return (
    <Section title="Getting better every day" description="What players typed that no list knew, and what was added because of it. Days are Georgia time.">
      {query.isError ? <LoadErrorState error={query.error} fallback="Could not load the progress." onRetry={() => void query.refetch()} />
        : !data ? <p className="text-sm text-slate-500">Loading…</p>
        : (
          <div className="grid gap-3 xl:grid-cols-2">
            <Panel className="overflow-x-auto p-4">
              <p className="text-[13px] text-slate-600">{data.total.questions} questions with {data.total.answers.toLocaleString('en-GB')} answers in the library{data.total.waiting ? `. ${data.total.waiting} typed answer${data.total.waiting === 1 ? ' needs' : 's need'} a person` : ''}.</p>
              <table className="mt-2 w-full min-w-[520px] text-[13px] tabular-nums [&_td]:pr-3 [&_th]:pr-3">
                <thead><tr className="text-left text-[12px] text-slate-500"><th className="pb-1 font-medium">Day</th><th className="pb-1 text-right font-medium">Games</th><th className="pb-1 text-right font-medium">Unknown answers</th><th className="pb-1 text-right font-medium">Answers added</th><th className="pb-1 text-right font-medium">Spellings added</th><th className="pb-1 text-right font-medium">New questions</th></tr></thead>
                <tbody>
                  {data.perDay.slice(0, all ? undefined : 7).map((d) => (
                    <tr key={d.day} className="border-t border-slate-100 text-slate-800">
                      <td className="py-1">{DAY.format(new Date(`${d.day}T00:00:00Z`))}</td>
                      {[d.games, d.unknown, d.answers, d.spellings, d.questions].map((n, i) => <td key={i} className={cn('py-1 text-right', n === 0 && 'text-slate-400')}>{n}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
              <button type="button" className="mt-2 text-[13px] text-slate-600 underline underline-offset-2" onClick={() => setAll((v) => !v)}>{all ? 'Show one week' : 'Show two weeks'}</button>
            </Panel>
            <Panel className="max-h-96 overflow-y-auto p-4">
              <p className={HQ_LABEL}>Latest changes</p>
              {data.changes.length === 0 ? <p className="mt-2 text-[13px] text-slate-500">Nothing has changed yet.</p> : <Changes changes={data.changes} withQuestion />}
            </Panel>
          </div>
        )}
    </Section>
  );
}

const Counts = ({ title, counts, names }: { title: string; counts: Record<string, number>; names?: Record<string, string> }) => (
  <Panel className="p-4">
    <p className={HQ_LABEL}>{title}</p>
    <dl className="mt-1.5 space-y-1 text-[13px]">
      {Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([key, n]) => <div key={key} className="flex justify-between gap-3"><dt className="text-slate-700">{names?.[key] ?? key}</dt><dd className="tabular-nums font-medium text-slate-950">{n}</dd></div>)}
    </dl>
  </Panel>
);

const SHOWN = 80;
function Proofs({ answers, origin }: { answers: SkyAnswer[]; origin: SkyOrigin }) {
  const [filter, setFilter] = useState('');
  const needle = filter.trim().toLowerCase();
  const rows = useMemo(() => answers.filter((a) => !needle || Object.values(a.name).some((n) => n?.toLowerCase().includes(needle))).sort((a, b) => a.tier - b.tier), [answers, needle]);
  return (
    <div className="space-y-2">
      <input aria-label="Find an answer" placeholder="Find an answer…" className="w-64 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-slate-500" value={filter} onChange={(e) => setFilter(e.target.value)} />
      {rows.length > SHOWN && <span className="ml-2 text-[12px] text-slate-500">Showing the first {SHOWN} of {rows.length}: use the search to find the rest.</span>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-[13px]">
          <thead><tr className="text-left text-[12px] text-slate-500"><th className="pb-1 font-medium">Answer</th><th className="pb-1 font-medium">Points</th><th className="pb-1 font-medium">Found in</th><th className="pb-1 font-medium">What it says</th><th className="pb-1 font-medium">How it was checked</th></tr></thead>
          <tbody>
            {rows.slice(0, SHOWN).map((a) => {
              const proof = origin.answers[a.id];
              return (
                <tr key={a.id} className="border-t border-slate-100 align-top text-slate-800">
                  <td className="py-1.5 pr-3 font-medium text-slate-950">{a.name.en}</td><td className="py-1.5 pr-3 tabular-nums">{POINTS[a.tier]}</td>
                  <td className="py-1.5 pr-3">{proof ? proof.from.map((f) => FROM[f] ?? f).join(', ') : 'written by a person in HQ'}</td>
                  <td className="py-1.5 pr-3">{proof?.fact}</td><td className="py-1.5">{proof?.check}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** One question: who reviewed it, where its answers were found, how each was proved, what was left out, and its history. */
export function Origin({ question }: { question: SkyQuestion }) {
  const { origin, changes, content } = question;
  const built = Object.keys(origin.answers).length > 0;
  const pages = origin.sources.filter(isPage);
  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <p className={HQ_LABEL}>Reviewers</p>
        {origin.reviews.length === 0 ? <p className="text-[13px] text-slate-500">Nobody has reviewed it yet.</p> : origin.reviews.map((r) => (
          <div key={`${r.by}-${r.at}`} className="flex flex-wrap items-baseline gap-2 text-[13px]"><Reviews reviews={[r]} /><span className="text-slate-700">{r.note}</span></div>
        ))}
      </div>
      {!built ? <EmptyState>This question was written by hand, so there is no record of where its answers come from.</EmptyState> : (
        <>
          <div className="grid gap-3 md:grid-cols-3">
            <Counts title="Where the answers were found" counts={origin.found} names={FROM} />
            <Counts title="How they were proved" counts={origin.proved} />
            <Panel className="max-h-56 overflow-y-auto p-4">
              <p className={HQ_LABEL}>Pages read ({pages.length})</p>
              <ul className="mt-1.5 space-y-0.5 text-[13px]">{pages.map((page) => <li key={page} className="truncate"><a href={page} target="_blank" rel="noreferrer" className="text-slate-700 underline-offset-2 hover:underline" title={page}>{siteOf(page)}{pathOf(page)}</a></li>)}</ul>
            </Panel>
          </div>
          <div className="space-y-2"><p className={HQ_LABEL}>Every answer and its proof</p><Proofs answers={content.answers} origin={origin} /></div>
          {origin.leftOut.length > 0 && (
            <details className="rounded-lg border border-slate-200 p-3 text-[13px]">
              <summary className="cursor-pointer font-medium text-slate-900">{origin.leftOut.length} left out, not proved. A player who types one is refused, unless the live check is on.</summary>
              <ul className="mt-2 max-h-72 space-y-1 overflow-y-auto">{origin.leftOut.map((a) => <li key={a.name} className="text-slate-600"><span className="font-medium text-slate-900">{a.name}</span>{a.why ? `: ${a.why}` : ''}</li>)}</ul>
            </details>
          )}
        </>
      )}
      <div className="space-y-1"><p className={HQ_LABEL}>History</p>{changes.length === 0 ? <p className="text-[13px] text-slate-500">No changes yet.</p> : <Changes changes={changes} />}</div>
    </div>
  );
}
