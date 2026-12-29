'use client';

import { ArrowLeft, Loader2 } from 'lucide-react';
import { useHarnessFootballSummary, useHarnessTransferScout } from '@/hooks';
import type { HarnessOverview } from '@/types';
import { everybody } from './agents-team';
import { FactsChecks, Football } from './football';
import { Jobs } from './jobs';
import { some } from './numbers';
import { PageTop } from './top';
import { lateFacts, missingSince, sourcesBehind, stillIn } from './trouble';
import { useHq } from './use-hq';
import { forPlayers, waitsForYes } from './way-plan';

const ofFacts = (g: { key: string }) => g.key === 'facts' || g.key === 'answers';

// HQ → Content → Football data, with the same word on what is broken as Today.

export function FootballClubs({ data, ...more }: { data: HarnessOverview; club: string | null; onClub: (id: string | null) => void; onPrograms: () => void; onTransfers: () => void }) {
  const { jobs, team } = useHq(data);
  const transfers = useHarnessTransferScout().data?.today.confirmed;
  const ttt = everybody(team.programs).find((w) => w.id === 'ttt-morning-live');
  const missingWho = !ttt
    ? undefined
    : ttt.state === 'off'
      ? 'Tic Tac Toe answers program is switched off'
      : ttt.state === 'failed'
        ? 'Tic Tac Toe answers program failed'
        : 'Tic Tac Toe answers program runs every morning';
  return <Football {...more} transfers={transfers} late={lateFacts(jobs)} missingWho={missingWho} comes={stillIn(jobs)} broken={jobs.filter((j) => j.state === 'new')} behind={jobs.some((j) => j.state === 'known') ? sourcesBehind(jobs) : undefined} />;
}

/** Over all three parts of Football data. */
export function FootballTop({ data, onSources, onYes, onBack }: { data: HarnessOverview; /** Missing: the list is on the page already. */ onSources?: () => void; /** To the programs that wait for a yes. */ onYes: () => void; /** From one of its lists to the page itself. */ onBack?: () => void }) {
  const { jobs, check, team } = useHq(data);
  const totals = useHarnessFootballSummary().data?.totals;
  if (!totals || !check) return null;
  const [broken, old] = [jobs.filter((j) => j.state === 'new').length, jobs.filter((j) => j.state === 'known').length];
  // The same one as on Today and on Agents.
  const yes = everybody(team.programs.filter(ofFacts)).filter((w) => forPlayers(w) && waitsForYes(w)).length;
  return (
    <>
    {onBack && <button type="button" onClick={onBack} className="-mt-2 mb-2 inline-flex min-h-9 items-center gap-1.5 rounded text-[13px] font-medium text-slate-700 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-brand"><ArrowLeft className="h-4 w-4" aria-hidden />Football data</button>}
    <PageTop
      tone={broken ? 'bad' : old || yes ? 'soon' : jobs.length === 0 ? 'off' : 'good'}
      title={[
        ...(!onBack && totals.people ? [{ text: `We know ${some(totals.people, 'footballer')}.` }] : []),
        ...(broken ? [{ text: `${some(broken, 'thing is', 'things are')} broken.`, bad: true }] : []),
        ...(old ? [{ text: onBack ? `${sourcesBehind(jobs)}.` : missingSince(jobs) }] : broken ? [] : [{ text: jobs.length === 0 ? 'Sources were not checked.' : 'Nothing is broken.' }]),
      ]}
      about="Where our games take their right answers from: who played where, who won and who scored."
      todo={broken ? 'look at what is broken.' : yes ? `say yes or no to ${some(yes, 'new automatic helper')}.` : null}
      act={onSources && broken > 0 ? { label: 'See what is broken', onClick: onSources } : !broken && yes ? { label: 'Read what it does', onClick: onYes } : undefined}
    />
    </>
  );
}

/** Where the facts come from, and whether the newest are safe. Who brings them stands on Agents. */
export function FactsPrograms({ data }: { data: HarnessOverview }) {
  const { jobs, check, pending } = useHq(data);
  if (pending) return <div className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />Loading…</div>;
  return <div className="space-y-8">{check && jobs.length > 0 && <Jobs jobs={jobs} at={check.at} />}<FactsChecks /></div>;
}
