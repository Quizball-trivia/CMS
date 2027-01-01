'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AGENT_PLAN, GOES_ON, PROGRAM_GROUPS, PROGRAM_PLAN } from './agents-plan';
import type { Worker } from './agents-team';
import { useFocusBack } from './focus-back';
import { useAgentSwitch, useMakerActions } from './makers';
import { listed, ownGames } from './play';

// The switch of an agent or a program on the new pages. Off is asked once, with what stops, what goes on and for which
// games; on is not. The words for each agent stand in agents-plan.ts, those for a program come from the server.

export interface Switches { busy: (w: Worker) => boolean; onSwitch: (w: Worker, on: boolean) => void }

export interface Stops { stops: string; goesOn: string; /** The games by name. */ names: string[]; where: string; /** What happens when it stays off for long. */ long: string | null; /** What happens to the work in hand. */ now: string | null }
/** Pure: what stops when somebody is switched off, what goes on, and for which games. */
export function stopsWhat(w: Pick<Worker, 'id' | 'group' | 'does' | 'agent' | 'program' | 'games' | 'state'>, games: ReadonlyArray<{ key: string; name: string }>): Stops {
  const own = ownGames(games.filter((g) => w.games.has(g.key))).sort((a, b) => a.game.name.localeCompare(b.game.name));
  const names = own.map((x) => x.game.name);
  const where = names.length === 0 ? (w.games.size === 0 ? 'No game by itself: it works for HQ as a whole' : 'Only games that players cannot open') : names.length === ownGames(games).length && names.length > 1 ? `All ${names.length} games` : listed(own.map((x) => (x.also.length ? `${x.game.name} (with ${listed(x.also.map((g) => g.name))})` : x.game.name)));
  const plan = Object.hasOwn(AGENT_PLAN, w.id) ? AGENT_PLAN[w.id]!.off : null;
  if (w.agent) return { names, where, long: null, now: 'What it works on now is finished first.', stops: plan?.stops ?? 'It takes no new work: that waits until it is on again. HQ does not know yet what else waits for it.', goesOn: plan?.goesOn ?? 'What is in the games now.' };
  const group = PROGRAM_GROUPS.find((g) => g.key === (PROGRAM_PLAN[w.id]?.group ?? w.group));
  return { names, where, long: w.program?.offFor ?? null, now: w.state === 'working' ? 'The run in progress ends by itself.' : null, stops: `This work: ${w.does.replace(/^./, (c) => c.toLowerCase())}`, goesOn: group ? GOES_ON[group.key] : 'What is in the games now.' };
}

/** The same four lines in the window that asks and in the panel of an agent. */
export function StopList({ stops: s }: { stops: Stops }) {
  const rows = [['Stops', s.stops], ['Goes on', s.goesOn], ['Games', s.where], ['If it stays off', s.long]] as const;
  return (
    <dl className="grid gap-2 text-left text-sm leading-snug sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:gap-x-3">
      {rows.map(([label, text]) => text && [<dt key={label} className="font-semibold text-slate-950 max-sm:-mb-1.5">{label}</dt>, <dd key={`${label}-text`} className="text-slate-700">{text}</dd>])}
    </dl>
  );
}

export function useSwitches(games: ReadonlyArray<{ key: string; name: string }>): { switches: Switches; dialog: React.ReactNode } {
  const maker = useMakerActions();
  const agent = useAgentSwitch();
  const focusBack = useFocusBack();
  const [asking, setAsking] = useState<Worker | null>(null);
  const set = (w: Worker, on: boolean) => {
    if (w.agent) agent.onAgent(w.agent, on);
    // It was asked here already: `live` would make it ask a second time.
    else if (w.program) maker.onSwitch({ ...w.program, live: false }, on);
  };
  const stops = asking && stopsWhat(asking, games);
  return {
    switches: { busy: (w) => (w.agent ? agent.busy.has(w.agent.slug) : w.program ? maker.busy.has(w.program.id) : false), onSwitch: (w, on) => (on ? set(w, true) : setAsking(w)) },
    dialog: (
      <Dialog open={asking !== null} onOpenChange={(open) => !open && setAsking(null)}>
        <DialogContent {...focusBack}>
          <DialogHeader>
            <DialogTitle>Switch off {asking?.name}?</DialogTitle>
            <DialogDescription className="text-slate-700">{['What is in the games now stays there.', stops?.now].filter(Boolean).join(' ')}</DialogDescription>
          </DialogHeader>
          {stops && <StopList stops={stops} />}
          <DialogFooter>
            <Button onClick={() => setAsking(null)}>Keep it on</Button>
            <Button variant="outline" onClick={() => { if (asking) set(asking, false); setAsking(null); }}>Switch it off</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    ),
  };
}
