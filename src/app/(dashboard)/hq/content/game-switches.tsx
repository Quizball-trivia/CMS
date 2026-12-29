'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { useHarnessOverview, useSetHarnessPolicy } from '@/hooks';
import type { HarnessPolicy } from '@/types';
import { errorMessage, Panel, Section } from '../hq-ui';
import { Toggle } from './makers';

// The switches that belong to one game, on that game's page: what brings it questions by itself.

interface GameSwitch { key: string; name: string; on: string; off: string }
const SWITCHES: Readonly<Record<string, readonly GameSwitch[]>> = {
  aproximado: [{
    key: 'closest_wins.kick_off', name: "Use Kick Off's number questions",
    on: 'Good, checked number questions of Kick Off are asked here too. A new one comes in within the hour; one that is corrected or removed there leaves here in half an hour.',
    off: "Only the questions a person loaded are asked. Turned on, Kick Off's good number questions come in within half an hour. Turned off again, they leave within half an hour.",
  }],
  'daily-challenges': [{
    key: 'types.on', name: 'Daily questions maker',
    on: 'Each day HQ takes some of the waiting drafts. Agents judge each one, answer it without seeing our answer, check its facts on web pages and read all 12 languages. The good ones go into the game by themselves; the others are kept under "Drafts the checkers turned down", with the reason.',
    off: 'The waiting drafts stay where they are, and no agent works on them. Turned off after it was on, what is already in the game stays. A question somebody calls bad leaves the game within half an hour, and players without an account may still get it until 04:00 at night (Georgia), because their set of the day is already made.',
  }, {
    key: 'types.missing_xi', name: 'New line-ups for Missing XI',
    on: 'The Daily questions maker also takes the line-ups that wait. One agent names the eleven without seeing ours, another checks the match, the men, their shirts and places on web pages, and all 12 languages are read. Works only while the Daily questions maker is on.',
    off: 'The line-ups stay where they are, and no agent works on them. Those in the game stay.',
  }, {
    key: 'types.pass_chain', name: 'New puzzles for Pass Chain',
    on: 'The Daily questions maker also takes the puzzles that wait. One agent looks for a club both footballers played for, without seeing our way, another proves each man at each club of the way on web pages, and all 12 languages are read. Works only while the Daily questions maker is on.',
    off: 'The puzzles stay where they are, and no agent works on them. Those in the game stay.',
  }],
  'guess-the-goal': [{
    key: 'goals.on', name: 'Goal maker',
    on: 'Each day agents take some goals, watch the clip of each one and draw it, compare the drawing with the clip and look up its texts. Then it waits here for a person, or for the gate below when that is on.',
    off: 'No new goal is drawn, and what is on its way stands still. You can still decide on the ones that wait, and what is in the game stays.',
  }, {
    key: 'goals.auto', name: 'Goals go into the game by themselves',
    on: 'A second AI of another make watches the clip without our drawing. When it sees the same passes, places, times and finish, and our football database has the same scorer, minute and score, the goal goes into the game, two a day at most. Any difference is drawn once more, then it waits here with the reason. Each goal stays here next to its clip, and "Take out of the game" works as always. Needs the Goal maker to be on.',
    off: 'Every goal waits here, and only a person puts it in the game. Those that went in by themselves stay.',
  }],
  'zone-match': [{
    key: 'classic.second_reader.on', name: 'Second reader of translations',
    on: 'When a checker rewrites a translation of a new Classic/Kick Off question or a Play-page day round (Football Clues, What Minute?), an AI of the other maker reads it first (refused twice or waiting past 48 hours: set aside). Rewritten English clues in Football Clues are also checked and removed if refused.',
    off: 'What the checkers rewrite goes into the game without another look.',
  }],
  'partner-games': [{
    key: 'types.partner', name: 'Give new daily questions to the partner games',
    on: 'A question the Daily questions maker puts in the game also goes to the partner games that ask its kind, the next day at the latest.',
    off: 'The partner games ask only what a person copied for them, and what was shared while this was on.',
  }],
};

/** Pure: the switches this server knows: one it has no setting for is not shown. */
export const switchesOf = (game: string, policies: readonly HarnessPolicy[]): Array<GameSwitch & { isOn: boolean }> =>
  (SWITCHES[game] ?? []).flatMap((s) => { const p = policies.find((x) => x.key === s.key); return p?.editable ? [{ ...s, isOn: p.value === true }] : []; });

export const GameSwitches = ({ game }: { game: string }) => (game in SWITCHES ? <Switches game={game} /> : null);

function Switches({ game }: { game: string }) {
  const { data } = useHarnessOverview();
  const change = useSetHarnessPolicy();
  const [busy, setBusy] = useState<string | null>(null);
  const list = switchesOf(game, data?.policies ?? []);
  if (list.length === 0) return null;
  const set = (s: GameSwitch, on: boolean) => {
    setBusy(s.key);
    change.mutateAsync({ key: s.key, value: on })
      .then(() => toast.success(`${s.name}: ${on ? 'on' : 'off'}`), (e: unknown) => toast.error(errorMessage(e, 'Only a founder can change this.')))
      .finally(() => setBusy(null));
  };
  return (
    <Section title="Switches">
      <Panel className="divide-y divide-slate-100">
        {list.map((s) => (
          <div key={s.key} className="flex items-start gap-3 px-4 py-3">
            <span className="pt-0.5"><Toggle on={s.isOn} busy={busy === s.key} label={`${s.name}: ${s.isOn ? 'on' : 'off'}`} onChange={(on) => set(s, on)} /></span>
            <span className="min-w-0 text-sm">
              <span className="block font-semibold text-slate-950">{s.name}</span>
              <span className="block max-w-3xl leading-relaxed text-slate-700">{s.isOn ? s.on : s.off}</span>
            </span>
          </div>
        ))}
      </Panel>
    </Section>
  );
}
