'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { KICK_OFF_DIFFICULTIES, kickOffApi, type KickOffCare, type KickOffCategory, type KickOffCheck, type KickOffChecked, type KickOffDifficulty, type KickOffItem, type KickOffOverview, type KickOffRound, type KickOffText } from '@/lib/kick-off-api';
import { RANKED_KEYS, RankedRunway } from '../ranked-runway';
import { KickOffAgents } from './agents';
import { CountPill, EmptyState, errorMessage, HQ_LABEL, HQ_PAGE, LoadErrorState, PageHeader, Panel, RefreshErrorBanner, Section } from '../../hq-ui';

// Kick Off in HQ: which categories players can draft, what each one holds, and every question with its answer and
// where the answer comes from. A wrong question is switched off here.

const KEYS = { all: ['kick-off'] as const, overview: ['kick-off', 'overview'] as const, care: ['kick-off', 'care'] as const, category: (id: string) => ['kick-off', 'category', id] as const };
const FIELD = 'rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 outline-none focus:border-slate-500';
const LANGUAGES: Array<[string, string]> = [['en', 'English'], ['ka', 'Georgian'], ['es', 'Spanish'], ['tr', 'Turkish'], ['ru', 'Russian'], ['pt', 'Portuguese'], ['de', 'German'], ['fr', 'French'], ['el', 'Greek'], ['it', 'Italian'], ['id', 'Indonesian'], ['ar', 'Arabic']];
/** What a number question asks, by its stored kind. A kind this page does not know is shown as it is stored. */
const KIND: Record<string, string> = {
  goal_minute: 'Minute of a goal', tournament_goals: 'Player’s goals at a tournament', team_goals: 'Team’s goals at a tournament', total_goals: 'Goals in a whole tournament', shirt_number: 'Shirt number',
  age: 'Age at a tournament', career_matches: 'World Cup matches in a career', conceded: 'Goals a keeper conceded', stadium_goals: 'Goals at a stadium', stadium_matches: 'Matches at a stadium',
  stadium_attendance: 'Crowd at a stadium', attendance: 'Crowd at a match', cl_attendance: 'Crowd at a Champions League match', season_points: 'Club’s points in a season', season_goals: 'Club’s goals in a season',
  season_conceded: 'Goals a club conceded in a season', league_total: 'Goals in a whole league season', league_goals: 'Player’s league goals in a season', cl_goals: 'Player’s Champions League goals', cl_club_goals: 'Club’s Champions League goals',
  transfer_fee: 'Transfer fee', transfer_age: 'Age at a transfer', transfer_year: 'Year of a transfer', height: 'Height', peak_value: 'Peak market value', league_attendance: 'Crowd at a league match', final_attendance: 'Crowd at a Champions League final',
  cl_club_wins: 'Club’s Champions League wins', shirt_year: 'World Cup of a shirt number', team_no_goals: 'Goals of a team’s shirt number', top_no: 'Highest shirt number to score', final_year: 'Year of a stadium’s final', stadium_count: 'Stadiums at a tournament', birth_year: 'Year of birth', debut_year: 'Year of a first World Cup match',
  tournament_matches: 'Player’s matches at a tournament', team_conceded: 'Goals a team conceded at a tournament', ballon_year: 'Year of a Ballon d’Or', cwc_attendance: 'Crowd at a Club World Cup', cwc_year: 'Year of a Club World Cup title', cwc_goals: 'Goals at a Club World Cup',
  bank: 'From the question bank',
};
const kindLabel = (kind: string | null) => (kind ? KIND[kind] ?? kind.replace(/_/g, ' ') : 'Not stated');
const total = (by: Record<KickOffDifficulty, number>) => KICK_OFF_DIFFICULTIES.reduce((sum, d) => sum + by[d], 0);
const inLanguage = (text: KickOffText, language: string) => text[language] ?? '';
const nameOf = (text: KickOffText) => text.en ?? 'No name';

// A year has no unit and no thousands separator.
const shownNumber = (item: KickOffItem) => (!item.unit.en && item.value !== null && item.value >= 1800 && item.value <= 2100 ? String(item.value) : (item.value ?? 0).toLocaleString('en-US'));

/** Each question counted once, so the parts add up to the total. */
function checkedNote(c: KickOffChecked): string {
  const n = (x: number) => x.toLocaleString('en-US');
  const parts = [
    c.byPerson > 0 ? `${n(c.byPerson)} kept by a person` : null,
    c.doubted > 0 ? `${n(c.doubted)} a checker says are wrong` : null,
    c.waiting > 0 ? `${n(c.waiting)} not agreed by two yet` : null,
  ].filter(Boolean);
  if (parts.length === 0) return 'Two different AI models agree with every answer.';
  return `${n(c.byTwo)} agreed by two AI models; ${parts.join(', ')}.`;
}

function Fact({ label, value, note, tone }: { label: string; value: string; note: string; tone: 'good' | 'short' | 'bad' }) {
  return (
    <Panel className="p-4">
      <p className={HQ_LABEL}>{label}</p>
      <p className={cn('mt-1 text-2xl font-semibold tabular-nums', tone === 'good' ? 'text-emerald-700' : tone === 'short' ? 'text-amber-700' : 'text-red-700')}>{value}</p>
      <p className="mt-0.5 text-[13px] text-slate-600">{note}</p>
    </Panel>
  );
}

function Facts({ data }: { data: KickOffOverview }) {
  const { rules } = data;
  // A category with nothing live is retired: it is not short of anything (as on HQ's Ranked games).
  const categories = data.categories.filter((c) => total(c.questions) + total(c.stats) > 0);
  const offered = categories.filter((c) => c.offered).length;
  const thinnest = categories.reduce<KickOffCategory | null>((least, c) => (!least || total(c.stats) < total(least.stats) ? c : least), null);
  const questions = categories.reduce((n, c) => n + total(c.questions), 0);
  const stats = categories.reduce((n, c) => n + total(c.stats), 0);
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Fact label="Categories in the draft" value={`${offered} of ${categories.length}`} tone={offered < rules.draftMin ? 'bad' : offered < categories.length ? 'short' : 'good'}
        note={offered < rules.draftMin ? `Below ${rules.draftMin}, players get no draft: categories are dealt at random, as long as 12 have enough questions.` : `A match shows ${rules.draftShown} of them.`} />
      <Fact label="Multiple-choice questions" value={questions.toLocaleString('en-US')} tone={categories.some((c) => total(c.questions) < rules.questionsNeeded) ? 'short' : 'good'}
        note={`A category needs ${rules.questionsNeeded} to be in the draft.`} />
      <Fact label="Number questions" value={stats.toLocaleString('en-US')} tone={categories.some((c) => total(c.stats) < rules.statsNeeded) ? 'bad' : 'good'}
        note={thinnest ? `A category needs ${rules.statsNeeded}. The fewest: ${nameOf(thinnest.name)}, ${total(thinnest.stats)}.` : `A category needs ${rules.statsNeeded}.`} />
      <Fact label="Agreed by two AI models" value={`${data.checked.byTwo.toLocaleString('en-US')} of ${data.checked.total.toLocaleString('en-US')}`} tone={data.checked.byTwo + data.checked.byPerson === data.checked.total ? 'good' : 'short'}
        note={checkedNote(data.checked)} />
    </div>
  );
}

function WhereFrom({ data }: { data: KickOffOverview }) {
  const { rules, categories } = data;
  const questions = categories.reduce((n, c) => n + total(c.questions), 0);
  const stats = categories.reduce((n, c) => n + total(c.stats), 0);
  const steps: Array<[string, string]> = [
    ['Categories', rules.draftShown >= rules.draftMin
      ? `The ${categories.length} categories come from the question bank. A match shows ${rules.draftShown}; each player bans two, the rest are shuffled and dealt, five each, and every round is played in one of them.`
      : `The ${categories.length} categories come from the question bank. Only ${rules.draftShown} can be drafted now (${rules.draftMin} are needed), so matches deal 12 categories at random, as long as 12 have enough questions, until more are ready.`],
    ['Multiple-choice questions', `${questions.toLocaleString('en-US')} in all: most copied from the published question bank, the rest written for HQ by the Kick Off Writer (each names the page its answer comes from). Four answers, one right, no picture needed, nothing that stops being true by itself. A change in the bank does not reach this copy.`],
    ['Number questions', `${stats.toLocaleString('en-US')} for when both players answer right: the closest guess wins. Always about the category of the round. ${data.statSources.matchData.toLocaleString('en-US')} counted from match, squad, league and transfer data, in the style of Stat Sniper, never written by AI; ${data.statSources.bank.toLocaleString('en-US')} taken from the question bank, where the answer is a number. Each one names its source.`],
    [`${rules.languages} languages`, 'A question or an answer that is missing or left in English in any language cannot be loaded or switched on.'],
    ['Two reviewers', 'Two AI models from different makers work out every answer without seeing ours, and look it up when they are not certain. For a number question they find the number themselves, and it has to be exactly ours. It goes live only when both agree with us and nobody objects, or when a person here approves it (counted apart). Every translation is read too, and corrected where it said something else.'],
    ['Enough of them', `A category with fewer than ${rules.questionsNeeded} multiple-choice or ${rules.statsNeeded} number questions leaves the draft by itself.`],
  ];
  return (
    <Section title="Where it comes from" description="How a question gets into a match, step by step.">
      <Panel className="px-4">
        <ol className="divide-y divide-slate-100">
          {steps.map(([label, text], i) => (
            <li key={label} className="grid gap-1 py-3 text-sm sm:grid-cols-[15rem_1fr]">
              <p className="font-semibold text-slate-900"><span className="mr-2 tabular-nums text-slate-500">{i + 1}</span>{label}</p>
              <p className="max-w-3xl text-slate-700">{text}</p>
            </li>
          ))}
        </ol>
      </Panel>
    </Section>
  );
}

const dayName = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Tbilisi' });
const ACTION: Record<string, string> = { added: 'Added', switched_on: 'Switched on', switched_off: 'Switched off', rewritten: 'Rewritten', removed: 'Removed' };
const ROUND: Record<KickOffRound['status'], string> = { checking: 'Being checked now', done: 'Done', held: 'Stopped', failed: 'Did not finish' };
const outcome = (r: KickOffRound) => (r.result && r.status === 'done'
  ? [`${r.result.confirmed} confirmed`, `${r.result.switchedOff} switched off`, `${r.result.added} added`, r.result.secondLook ? `${r.result.secondLook} to look at again` : '', r.result.turnedDown ? `${r.result.turnedDown} new ones turned down` : ''].filter(Boolean).join(', ')
  : r.error ?? `${r.size} questions`);

function DailyCheck() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: KEYS.care, queryFn: kickOffApi.care });
  const change = useMutation({
    mutationFn: (on: boolean) => kickOffApi.setCare(on),
    // The runway shows whether written questions can be checked: it reads the switch too.
    onSuccess: (r) => { toast.success(r.on ? 'The daily check is switched on. Its state below says when rounds can run.' : 'The daily check is off.'); void client.invalidateQueries({ queryKey: KEYS.care }); void client.invalidateQueries({ queryKey: RANKED_KEYS.runway }); },
    onError: (error) => toast.error(errorMessage(error, 'Could not change the daily check.')),
  });
  const care = query.data;
  return (
    <Section title="Getting better every day" description="Every day two AI checkers answer some of these questions again, try new ones from the question bank, and read them in all 12 languages.">
      {query.isError && !care ? <LoadErrorState error={query.error} fallback="Could not load the daily check." onRetry={() => void query.refetch()} />
        : !care ? <p className="text-sm text-slate-600">Loading…</p>
        : <DailyCheckBody care={care} pending={change.isPending} onSwitch={() => change.mutate(!care.on)} />}
    </Section>
  );
}

function DailyCheckBody({ care, pending, onSwitch }: { care: KickOffCare; pending: boolean; onSwitch: () => void }) {
  // Switched on is not the same as running: a round starts only when both checker agents are active.
  const idle = care.agents.length < 2 ? ['a checker agent is missing'] : care.agents.filter((a) => a.status !== 'active').map((a) => `${a.name} is ${a.status}`);
  // The backend's own reason, when it gives one (production only, the agents paused).
  if (idle.length === 0 && care.notRunning) idle.push(care.notRunning);
  return (
    <>
      <Panel className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
        <div className="min-w-0">
          <p className={cn('font-semibold', care.on && idle.length === 0 ? 'text-emerald-700' : 'text-amber-800')}>
            {!care.on ? 'Off: nothing is checked by itself' : idle.length ? `On, but not running: ${idle.join(', ')}` : `On: ${care.perDay} questions a day`}
          </p>
          <p className="max-w-3xl text-slate-700">Both agree with us: confirmed. Both object in the same round: switched off at once. One objects: it stays on and is asked again in a later round. An objection counts only when the checker knows it or names the page; a wrong translation counts as one. A new question comes in only when both agree. At most 10 a day are switched off, and when a checker objects to too much at once nothing changes and the check stops until you have looked. A question you switch back on yourself is left alone.</p>
        </div>
        <Button size="sm" variant={care.on ? 'outline' : 'default'} disabled={pending} onClick={onSwitch}>{care.on ? 'Switch off' : 'Switch on'}</Button>
      </Panel>
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="px-4 pt-3 text-left font-semibold text-slate-900">What changed, day by day</caption>
            <thead><tr className="border-b border-slate-200 text-left text-[12px] text-slate-600"><th className="px-4 py-2 font-medium">Day</th><th className="px-3 py-2 font-medium">Added</th><th className="px-3 py-2 font-medium">Switched off</th><th className="px-4 py-2 font-medium">Rewritten</th></tr></thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {care.days.length === 0 && <tr><td colSpan={4} className="px-4 py-3 text-slate-600">Nothing changed in the last 30 days.</td></tr>}
              {care.days.slice(0, 14).map((d) => (
                <tr key={d.day}><td className="px-4 py-2">{dayName(`${d.day}T12:00:00Z`)}</td><td className="px-3 py-2">{((d.added ?? 0) + (d.switched_on ?? 0)).toLocaleString('en-US')}</td><td className="px-3 py-2">{((d.switched_off ?? 0) + (d.removed ?? 0)).toLocaleString('en-US')}</td><td className="px-4 py-2">{(d.rewritten ?? 0).toLocaleString('en-US')}</td></tr>
              ))}
            </tbody>
          </table>
        </Panel>
        <Panel>
          <p className="px-4 pt-3 text-sm font-semibold text-slate-900">Last rounds</p>
          <ul className="divide-y divide-slate-100 text-sm">
            {care.rounds.length === 0 && <li className="px-4 py-3 text-slate-600">No round yet.</li>}
            {care.rounds.map((r) => (
              <li key={r.number} className="px-4 py-2"><span className={cn('font-medium', r.status === 'held' || r.status === 'failed' ? 'text-red-700' : 'text-slate-950')}>{dayName(r.at)}, round {r.number}: {ROUND[r.status]}.</span> <span className="text-slate-700">{outcome(r)}</span></li>
            ))}
          </ul>
        </Panel>
      </div>
      {care.changes.length > 0 && (
        <Panel>
          <p className="px-4 pt-3 text-sm font-semibold text-slate-900">Last changes and why</p>
          <ul className="divide-y divide-slate-100 text-sm">
            {care.changes.map((c, i) => (
              <li key={`${c.id}-${i}`} className="px-4 py-2"><span className="font-medium text-slate-950">{ACTION[c.action] ?? c.action}: {c.prompt ?? c.id}</span> <span className="text-slate-700">{c.reason}</span> <span className="text-[12px] text-slate-600">{dayName(c.at)}, {c.actor}</span></li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

const split = (by: Record<KickOffDifficulty, number>) => KICK_OFF_DIFFICULTIES.map((d) => by[d]).join(' / ');

function Categories({ categories, rules, onOpen }: { categories: KickOffCategory[]; rules: KickOffOverview['rules']; onOpen: (id: string) => void }) {
  return (
    <Section title="Categories" count={categories.length} description="Open one to read every question with its answer.">
      {categories.length === 0 ? <EmptyState>No question is loaded: Kick Off cannot start a match.</EmptyState> : (
        <Panel className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-[12px] text-slate-600">
                <th className="px-4 py-2 font-medium">Category</th><th className="px-3 py-2 font-medium">In the draft</th><th className="px-3 py-2 font-medium">Multiple choice<span className="block font-normal">easy / medium / hard</span></th>
                <th className="px-3 py-2 font-medium">Number questions<span className="block font-normal">easy / medium / hard</span></th><th className="min-w-[12rem] px-3 py-2 font-medium">What the numbers are about</th><th className="px-3 py-2 font-medium">Agreed by two AI models</th><th className="px-3 py-2 font-medium">To check</th><th className="px-4 py-2 font-medium">Switched off</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categories.map((c) => (
                <tr key={c.id} className="align-top">
                  <td className="px-4 py-3"><button type="button" className="text-left font-semibold text-slate-950 underline-offset-2 hover:underline" onClick={() => onOpen(c.id)}>{nameOf(c.name)}</button></td>
                  <td className="px-3 py-3">{c.offered ? <span className="font-medium text-emerald-700">Yes</span> : <span className="font-medium text-red-700">No: {c.blocked.join(', ')}</span>}</td>
                  <td className="px-3 py-3"><span className={cn('font-semibold tabular-nums', total(c.questions) < rules.questionsNeeded ? 'text-red-700' : 'text-slate-950')}>{total(c.questions)}</span><span className="block whitespace-nowrap text-[12px] text-slate-600">{split(c.questions)}</span></td>
                  <td className="px-3 py-3"><span className={cn('font-semibold tabular-nums', total(c.stats) < rules.statsNeeded ? 'text-red-700' : 'text-slate-950')}>{total(c.stats)}</span><span className="block whitespace-nowrap text-[12px] text-slate-600">{split(c.stats)}</span></td>
                  <td className="max-w-sm px-3 py-3 text-[13px] text-slate-700">{c.kinds.slice(0, 3).map((k) => `${kindLabel(k.kind)} (${k.count})`).join(', ') || 'None'}{c.kinds.length > 3 && <span className="text-slate-500"> and {c.kinds.length - 3} more kinds</span>}</td>
                  <td className="whitespace-nowrap px-3 py-3 tabular-nums"><span className={cn('font-semibold', c.checked.total === 0 ? 'text-slate-500' : c.checked.byTwo + c.checked.byPerson === c.checked.total ? 'text-emerald-700' : 'text-amber-700')}>{c.checked.byTwo} of {c.checked.total}</span>{c.checked.byPerson > 0 && <span className="block text-[12px] text-slate-600">{c.checked.byPerson} kept by a person</span>}{c.checked.last && <span className="block text-[12px] text-slate-600">last {dayName(c.checked.last)}</span>}</td>
                  <td className="px-3 py-3">{c.problems > 0 ? <CountPill n={c.problems} tone="attention" /> : <span className="text-slate-600">0</span>}</td>
                  <td className="px-4 py-3 tabular-nums text-slate-600">{c.off}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </Section>
  );
}

type Show = 'question' | 'stat' | 'check' | 'off';

const CHECKER: Record<string, string> = { fable: 'Fable 5.2', neon: 'Neon', codex: 'Codex', claude: 'Claude', person: 'A person in HQ' };
/** The daily checkers can be set to another model: name the one that answered. */
const checkedBy = (c: KickOffCheck) => (c.checker === 'codex' && c.model && !/^(gpt|codex)/.test(c.model) ? (/^gemini/.test(c.model) ? 'Gemini' : c.model) : CHECKER[c.checker] ?? c.checker);
const VERDICT: Record<string, string> = { ok: 'agrees', wrong: 'says it is wrong', other_answer: 'gave another answer', translation: 'says a translation is wrong', ambiguous: 'sees more than one right answer', stale: 'says it changes with time', off_category: 'says it is off the category', weak: 'says it gives itself away', unsure: 'could not confirm it' };

/** Who checked the question, what they said and the page they looked at. */
function Checks({ checks }: { checks: KickOffCheck[] }) {
  if (checks.length === 0) return <p className="text-[12px] font-medium text-amber-800" dir="ltr">Not checked by anyone yet</p>;
  return (
    <p className="text-[12px] text-slate-600" dir="ltr">
      {checks.map((c, i) => (
        <span key={c.checker}>
          {i > 0 && ' · '}
          <span title={c.model ?? undefined} className={cn('font-medium', c.verdict === 'ok' ? 'text-emerald-700' : 'text-red-700')}>{checkedBy(c)} {VERDICT[c.verdict] ?? c.verdict}</span>
          {c.url ? <> (<a className="underline underline-offset-2" href={c.url} target="_blank" rel="noreferrer noopener">looked it up</a>)</> : c.how === 'web' ? ' (looked it up)' : ''}, {dayName(c.at)}{c.verdict !== 'ok' && c.note ? `: ${c.note}` : ''}
        </span>
      ))}
    </p>
  );
}

/** The backend's note on a switched-off question a show or the Weekend League holds (zone-match.hq.ts). */
const HELD = 'A show or a Weekend League uses it';

function Item({ item, language, pending, onSwitch }: { item: KickOffItem; language: string; pending: boolean; onSwitch: () => void }) {
  const prompt = inLanguage(item.prompt, language);
  return (
    <li className={cn('grid gap-3 px-4 py-3 sm:grid-cols-[1fr_auto]', !item.enabled && 'bg-slate-50')}>
      <div className="min-w-0 space-y-1.5" dir={language === 'ar' ? 'rtl' : undefined}>
        <p className="text-sm font-medium text-slate-950">{prompt || <span className="text-red-700">Not written in this language</span>}</p>
        {item.type === 'question' ? (
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
            {item.options.map((option, i) => (
              <li key={i} className={i === item.correctIndex ? 'font-semibold text-emerald-700' : 'text-slate-600'}>{inLanguage(option, language) || 'Not written'}{i === item.correctIndex ? ' (right answer)' : ''}</li>
            ))}
          </ul>
        ) : (
          <p className="text-[13px] text-slate-600"><span className="text-base font-semibold tabular-nums text-emerald-700">{item.value === null ? 'No number' : shownNumber(item)}</span> {inLanguage(item.unit, language)}</p>
        )}
        <p className="text-[12px] text-slate-600" dir="ltr">{[item.difficulty, item.type === 'stat' ? kindLabel(item.kind) : null, `Source: ${item.source ?? (item.type === 'stat' ? 'not stated' : 'Question bank')}`, `Updated ${new Date(item.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`, item.id].filter(Boolean).join(' · ')}</p>
        <Checks checks={item.checks} />
        {item.problems.length > 0 && <p className="text-[13px] font-medium text-amber-800" dir="ltr">{item.problems.join('. ')}.</p>}
      </div>
      <Button size="sm" variant="outline" disabled={pending || (!item.enabled && !item.canSwitchOn)} title={!item.enabled && item.incomplete ? 'Needs every language first' : !item.enabled && item.problems.includes(HELD) ? 'A show or a Weekend League uses it: it cannot be live in Kick Off too' : !item.enabled && !item.canSwitchOn ? 'Another live question asks the same, or two AI models have not agreed with it and this version was never live' : undefined} onClick={onSwitch}>{item.enabled ? 'Switch off' : 'Switch on'}</Button>
    </li>
  );
}

function Category({ id, first, rules, onClose }: { id: string; first: Show; rules: KickOffOverview['rules']; onClose: () => void }) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: KEYS.category(id), queryFn: () => kickOffApi.category(id) });
  const [show, setShow] = useState<Show>(first);
  const [language, setLanguage] = useState('en');
  const [search, setSearch] = useState('');
  const change = useMutation({
    mutationFn: ({ item, enabled }: { item: KickOffItem; enabled: boolean }) => kickOffApi.setEnabled(item.id, enabled, item.hash, item.revision),
    onSuccess: (r) => { toast.success(r.enabled ? 'Switched on. New matches can deal it.' : 'Switched off. New matches will not deal it.'); void client.invalidateQueries({ queryKey: KEYS.all }); },
    onError: (error) => {
      toast.error(errorMessage(error, 'Could not change the question.'));
      // A refused switch (the question changed meanwhile): the row reads its current version before the next click.
      void client.invalidateQueries({ queryKey: KEYS.category(id) });
    },
  });
  const items = useMemo(() => query.data?.items ?? [], [query.data]);
  const tabs: Record<Show, { label: string; items: KickOffItem[] }> = useMemo(() => {
    const live = items.filter((i) => i.enabled);
    return {
      // Same kind together under its own heading, smallest answer first: a number that does not belong stands out.
      stat: { label: 'Number questions', items: live.filter((i) => i.type === 'stat').sort((a, b) => kindLabel(a.kind).localeCompare(kindLabel(b.kind)) || (a.value ?? 0) - (b.value ?? 0)) },
      question: { label: 'Multiple choice', items: live.filter((i) => i.type === 'question') },
      check: { label: 'To check', items: live.filter((i) => i.problems.length > 0 || !i.approved) },
      off: { label: 'Switched off', items: items.filter((i) => !i.enabled) },
    };
  }, [items]);
  const needle = search.trim().toLowerCase();
  const shown = tabs[show].items.filter((i) => !needle || [i.prompt, ...i.options].some((t) => [t.en, t[language]].some((s) => s?.toLowerCase().includes(needle))) || [i.id, i.source ?? '', i.type === 'stat' ? kindLabel(i.kind) : '', String(i.value ?? ''), i.type === 'stat' ? shownNumber(i) : ''].some((s) => s.toLowerCase().includes(needle)));
  // Switching off the one that takes a category below its floor takes the whole category out of the draft: say so first.
  const floor = (item: KickOffItem) => item.enabled && tabs[item.type].items.length === (item.type === 'question' ? rules.questionsNeeded : rules.statsNeeded);
  const [confirming, setConfirming] = useState<KickOffItem | null>(null);
  const onSwitch = (item: KickOffItem) => (floor(item) ? setConfirming(item) : change.mutate({ item, enabled: !item.enabled }));

  return (
    <Section
      title={query.data ? nameOf(query.data.name) : 'Category'}
      actions={<button type="button" className="inline-flex items-center gap-1.5 text-sm text-slate-700 hover:text-slate-950" onClick={onClose}><ArrowLeft className="size-4" /> All categories</button>}
    >
      {query.isError && !query.data ? <LoadErrorState error={query.error} fallback="Could not load the category." onRetry={() => void query.refetch()} />
        : !query.data ? <p className="text-sm text-slate-600">Loading…</p>
        : (
          <>
            {query.isError && <RefreshErrorBanner />}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-1" role="group" aria-label="What to show">
                {(Object.keys(tabs) as Show[]).map((key) => (
                  <button key={key} type="button" aria-pressed={show === key} onClick={() => setShow(key)} className={cn('rounded-lg px-3 py-1.5 text-sm font-medium', show === key ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-100')}>
                    {tabs[key].label} {tabs[key].items.length}
                  </button>
                ))}
              </div>
              <input aria-label="Search" className={cn(FIELD, 'w-56')} placeholder="Find a question or answer" value={search} onChange={(e) => setSearch(e.target.value)} />
              <select aria-label="Language" className={FIELD} value={language} onChange={(e) => setLanguage(e.target.value)}>
                {LANGUAGES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
              </select>
            </div>
            {confirming && (
              <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <span className="min-w-0 flex-1">Without “{confirming.prompt.en}” this category has too few questions and leaves the draft.</span>
                <Button size="sm" variant="outline" onClick={() => setConfirming(null)}>Keep it</Button>
                <Button size="sm" onClick={() => { change.mutate({ item: confirming, enabled: false }); setConfirming(null); }}>Switch off anyway</Button>
              </div>
            )}
            {shown.length === 0 ? <EmptyState>{needle ? 'Nothing matches the search.' : 'Nothing here.'}</EmptyState> : (
              <Panel>
                <ul className="divide-y divide-slate-100">
                  {shown.map((item, i) => [
                    show === 'stat' && (i === 0 || kindLabel(item.kind) !== kindLabel(shown[i - 1].kind)) && (
                      <li key={`kind-${item.kind}`} className="bg-slate-50 px-4 py-2 text-[13px] font-semibold text-slate-700">{kindLabel(item.kind)} {shown.filter((x) => x.kind === item.kind).length}</li>
                    ),
                    <Item key={item.id} item={item} language={language} pending={change.isPending} onSwitch={() => onSwitch(item)} />,
                  ])}
                </ul>
              </Panel>
            )}
          </>
        )}
    </Section>
  );
}

export default function KickOffPage() {
  const query = useQuery({ queryKey: KEYS.overview, queryFn: kickOffApi.overview });
  const [open, setOpen] = useState<{ id: string; first: Show } | null>(null);
  const data = query.data;
  return (
    <div className={HQ_PAGE}>
      <PageHeader eyebrow="Content" title="Kick Off" description="Where its questions come from, who checked them, what changes every day, and every question with its answer." />
      {query.isError && !data ? <LoadErrorState error={query.error} fallback="Could not load Kick Off." onRetry={() => void query.refetch()} />
        : !data ? <p className="text-sm text-slate-600">Loading…</p>
        : open ? <Category key={open.id} id={open.id} first={open.first} rules={data.rules} onClose={() => setOpen(null)} />
        : (
          <>
            {query.isError && <RefreshErrorBanner />}
            <Facts data={data} />
            {data.uncategorised > 0 && (
              <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                {data.uncategorised} number questions belong to no category, so the game never asks them. They are left over from before every number question had one.
              </p>
            )}
            {data.problems.length > 0 && (
              <Section title="Faults found" count={data.problems.length} countTone="attention" description="Faults found by the automatic checks. They do not tell whether an answer is true.">
                <Panel>
                  <ul className="divide-y divide-slate-100">
                    {data.problems.map((p) => (
                      <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
                        <span className="min-w-0"><span className="font-medium text-slate-950">{p.prompt || p.id}</span> <span className="text-amber-800">{p.problems.join('. ')}.</span></span>
                        <button type="button" className="text-[13px] text-slate-700 underline underline-offset-2 hover:text-slate-950" onClick={() => setOpen({ id: p.categoryId, first: 'check' })}>Open {nameOf(data.categories.find((c) => c.id === p.categoryId)?.name ?? {})}</button>
                      </li>
                    ))}
                  </ul>
                </Panel>
              </Section>
            )}
            <WhereFrom data={data} />
            <KickOffAgents />
            <DailyCheck />
            <RankedRunway writerOnly />
            <Categories categories={data.categories} rules={data.rules} onOpen={(id) => setOpen({ id, first: 'stat' })} />
          </>
        )}
    </div>
  );
}
