'use client';

import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { HarnessGameLine, HarnessGameNeed } from '@/types';
import { Panel, Section } from '../hq-ui';

// HQ → Content → Games, at the bottom: what every game needs to run without a person, and what it still lacks. A new
// game gets its row by itself: the game server does not build before its needs are written down.

const NEEDS: ReadonlyArray<{ key: HarnessGameNeed['key']; name: string; miss: string }> = [
  { key: 'made', name: 'New content by itself', miss: 'content by itself' },
  { key: 'checked', name: 'Checked before players see it', miss: 'a checker' },
  { key: 'answers', name: 'Refused answers read again', miss: 'a second check of refused answers' },
  { key: 'reports', name: 'Report button in the game', miss: 'a report button' },
];
const lacks = (g: HarnessGameLine) => (g.needs ?? []).filter((x) => x.state === 'missing');

/** Pure: the games players can open that have their own content, the ones that lack most first. */
export function needRows(games: readonly HarnessGameLine[]): HarnessGameLine[] {
  return games.filter((g) => g.needs?.length && g.state === 'on' && !g.sameAs).sort((a, b) => lacks(b).length - lacks(a).length || a.name.localeCompare(b.name));
}

function Cell({ need }: { need?: HarnessGameNeed }) {
  if (!need) return <span className="text-[13px] text-slate-500">Not known</span>;
  const missing = need.state === 'missing';
  return (
    <span className={cn('flex items-start gap-1.5 text-[13px] leading-snug', missing ? 'text-red-700' : need.state === 'none' ? 'text-slate-500' : 'text-slate-700')}>
      {missing ? <X className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-label="Missing" /> : need.state === 'ok' ? <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" aria-label="There" /> : <span className="w-3.5 shrink-0 text-center" aria-hidden>–</span>}
      {need.says}
    </span>
  );
}

export function GameNeeds({ games, onOpen }: { games: readonly HarnessGameLine[]; onOpen: (game: string) => void }) {
  const rows = needRows(games);
  if (rows.length === 0) return null;
  const whole = rows.filter((g) => NEEDS.every((x) => g.needs!.some((l) => l.key === x.key && l.state !== 'missing'))).length;
  const gaps = NEEDS.map((x) => ({ ...x, n: rows.filter((g) => lacks(g).some((l) => l.key === x.key)).length })).filter((x) => x.n > 0);
  return (
    <Section title="Does every game have what it needs?" description={`${whole} of ${rows.length} have everything.${gaps.length ? ` Missing: ${gaps.map((x) => `${x.miss} in ${x.n}`).join(', ')}.` : ''} A new game appears here by itself.`}>
      <Panel className="overflow-x-auto">
        <table className="w-full min-w-[56rem] text-left">
          <thead><tr className="border-b border-slate-200 text-[13px] text-slate-600"><th scope="col" className="px-4 py-2 font-medium">Game</th>{NEEDS.map((x) => <th key={x.key} scope="col" className="px-3 py-2 font-medium">{x.name}</th>)}</tr></thead>
          <tbody>
            {rows.map((g) => (
              <tr key={g.key} className="border-b border-slate-100 align-top last:border-b-0">
                <th scope="row" className="px-4 py-2.5"><button type="button" onClick={() => onOpen(g.key)} className="rounded text-left text-sm font-semibold text-slate-950 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">{g.name}</button></th>
                {NEEDS.map((x) => <td key={x.key} className="px-3 py-2.5"><Cell need={g.needs?.find((l) => l.key === x.key)} /></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </Section>
  );
}
