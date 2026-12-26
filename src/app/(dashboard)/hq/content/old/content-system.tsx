'use client';

import { useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { departmentOfAgent } from '@/lib/hq-agents';
import { cn } from '@/lib/utils';
import type { HarnessOverview } from '@/types';
import { AgentsView } from '../agents-view';
import { AnswerChecks } from '../answer-checks';
import { AnswerTesterPage } from '../answer-tester';
import { EachGame } from '../each-game';
import { Football } from '../football';
import { FullFlow } from './full-flow';
import { LiveMap } from './live-map';
import { Makers } from '../makers';
import { QuestionCheckerPage } from '../question-checker';
import { Refused } from '../refused';
import { Transfers } from '../transfers';

// HQ → Content → Live map: the whole content system in one place. It opens on everybody who works here; the overview
// explains it as one loop; the map shows what runs this minute; the other views are its parts up close.

const VIEWS = [
  { key: 'agents', label: 'Who does what' },
  { key: 'flow', label: 'Overview' },
  { key: 'games', label: 'Each game' },
  { key: 'map', label: 'Map' },
  { key: 'makers', label: 'Makers' },
  { key: 'football', label: 'Football database' },
  { key: 'questions', label: 'Question Checker' },
  { key: 'checks', label: 'Answer checks' },
  { key: 'tester', label: 'Answer Tester' },
  { key: 'refused', label: 'Refused answers' },
  { key: 'transfers', label: 'Transfers' },
] as const;
type View = (typeof VIEWS)[number]['key'];
const viewOf = (v: string | null): View => VIEWS.find((x) => x.key === v)?.key ?? 'agents';

export function ContentSystem({ data }: { data: HarnessOverview }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const fromUrl = params.get('view');
  const [view, setView] = useState<View>(viewOf(fromUrl));
  const [seen, setSeen] = useState(fromUrl);
  if (fromUrl !== seen) {
    setSeen(fromUrl);
    setView(viewOf(fromUrl));
  }
  const open = (next: View) => {
    setView(next);
    const q = new URLSearchParams(params);
    if (next === 'agents') q.delete('view');
    else q.set('view', next);
    q.delete('club');
    q.delete('game');
    q.delete('agent');
    router.replace(`${pathname}?${q}`, { scroll: false });
  };
  const openCheck = (game: string) => {
    setView('checks');
    const q = new URLSearchParams(params);
    q.set('view', 'checks');
    q.set('game', game);
    router.push(`${pathname}?${q}`, { scroll: false });
  };
  // A club and a game are pages of their own: the browser's back button returns to the list.
  // An agent opens over its list, which stays where it is.
  const openPage = (name: 'club' | 'game' | 'agent', over = false) => (id: string | null) => {
    const q = new URLSearchParams(params);
    if (id) q.set(name, id);
    else q.delete(name);
    // Back in the list, the one that was open is in view again. Closing a panel is no page of its own.
    (over && !id ? router.replace : router.push)(`${pathname}?${q}`, { scroll: Boolean(id) && !over });
  };
  return (
    <div className="space-y-5">
      <div role="tablist" aria-label="Content system" className="flex gap-x-6 overflow-x-auto border-b border-slate-200">
        {VIEWS.map((v) => (
          <button
            key={v.key}
            type="button"
            role="tab"
            aria-selected={view === v.key}
            onClick={() => open(v.key)}
            className={cn('shrink-0 border-b-2 pb-2.5 pt-1 text-sm font-medium transition-colors', view === v.key ? 'border-slate-950 text-slate-950' : 'border-transparent text-slate-500 hover:text-slate-900')}
          >
            {v.label}
          </button>
        ))}
      </div>
      {view === 'agents' && <AgentsView data={data} open={params.get('agent')} onOpen={openPage('agent', true)} game={params.get('game')} onGame={openPage('game', true)} />}
      {view === 'games' && <EachGame game={params.get('game')} onGame={openPage('game')} />}
      {view === 'map' && <LiveMap onCheck={openCheck} />}
      {view === 'flow' && <FullFlow onMakers={() => open('makers')} onCheck={openCheck} onFaults={open} />}
      {view === 'checks' && <AnswerChecks game={params.get('game')} />}
      {view === 'questions' && <QuestionCheckerPage />}
      {view === 'tester' && <AnswerTesterPage />}
      {view === 'refused' && <Refused />}
      {view === 'transfers' && <Transfers />}
      {view === 'football' && <Football club={params.get('club')} onClub={openPage('club')} />}
      {view === 'makers' && <Makers agents={data.agents.filter((a) => departmentOfAgent(a.slug) === 'content')} allPaused={data.settings.paused} />}
    </div>
  );
}
