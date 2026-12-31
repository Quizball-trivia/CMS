'use client';

import { useState, type ReactNode } from 'react';
import { Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { harnessApi } from '@/lib/harness-api';
import type { EditorAnswerWord, EditorRefused, HarnessDoubtRow } from '@/types';
import { DoubtSays } from '../content/doubt-checker';
import { playName } from '../content/play';
import { whyItWaits } from '../content/refused';
import { EditorPageState, EditorTop, LastDecision } from '../editor/parts';
import { useEditorPage } from '../editor/use-editor';
import { EmptyState, Panel } from '../hq-ui';

// An editor's page: questions the two AIs could not agree about, and answers our games refused that may be right. The
// whole pages are under Content, for admins.

const SAID = { yes: 'you said it is right.', no: 'you said it is wrong.', unsure: 'you left it to the team.', again: '' };
const AT_FIRST = 10;
const gameName = (key: string) => playName({ key, name: key.replace(/[-_]/g, ' ').replace(/^./, (c) => c.toUpperCase()) });

function Decide({ about, busy, onSay }: { about: string; busy: boolean; onSay: (word: EditorAnswerWord) => void }) {
  return (
    <div className="flex gap-2 max-sm:[&>button]:h-11 max-sm:[&>button]:flex-auto max-sm:[&>button]:px-2">
      <Button size="sm" variant="outline" disabled={busy} aria-label={`Yes, it is right: ${about}`} className="border-emerald-600 text-emerald-900 hover:border-emerald-700 hover:bg-emerald-50 hover:text-emerald-900" onClick={() => onSay('yes')}><Check className="h-3.5 w-3.5" aria-hidden />Yes, right</Button>
      <Button size="sm" variant="outline" disabled={busy} aria-label={`No, it is wrong: ${about}`} onClick={() => onSay('no')}><X className="h-3.5 w-3.5" aria-hidden />No, wrong</Button>
      <Button size="sm" variant="ghost" disabled={busy} aria-label={`Not sure: ${about}`} onClick={() => onSay('unsure')}>Not sure</Button>
    </div>
  );
}

function Group<T extends { id: string }>({ title, about, all, row }: { title: string; about: string; all: readonly T[]; row: (one: T) => ReactNode }) {
  const [shown, setShown] = useState(AT_FIRST);
  if (all.length === 0) return null;
  return (
    <section aria-label={title} className="space-y-2">
      <div>
        <h2 className="font-semibold text-slate-950">{title}</h2>
        <p className="max-w-3xl text-[13px] text-slate-600">{about}</p>
      </div>
      <Panel className="overflow-hidden"><ul className="divide-y divide-slate-100">{all.slice(0, shown).map((one) => <li key={one.id} className="space-y-3 px-4 py-4 text-sm">{row(one)}</li>)}</ul></Panel>
      {all.length > shown && <Button variant="outline" size="sm" className="max-sm:h-11" onClick={() => setShown(shown + 20)}>Show more</Button>}
    </section>
  );
}

const Row = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="sm:grid sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-2"><dt className="text-[12px] text-slate-500 sm:text-[13px] sm:text-slate-600">{name}</dt><dd className="break-words text-slate-900">{children}</dd></div>
);

export default function EditorAnswersPage() {
  const { page, error, decide, undo, busy } = useEditorPage('answers', () => harnessApi.editorAnswers(), (v: { kind: 'doubts' | 'refused'; id: string; word: EditorAnswerWord }) => harnessApi.editorDecideAnswer(v), (id: string) => harnessApi.editorUndo('answers', id));
  const data = page.data;
  return (
    <div className="space-y-5">
      <EditorTop title="Doubtful answers" yes="A yes says that it is right: a question stays in the game as it is, and a typed answer counts from tomorrow, once the nightly tests pass." />
      <EditorPageState loaded={Boolean(data)} error={error} onRetry={() => void page.refetch()}>
        <LastDecision last={data?.last ?? null} said={SAID} busy={busy} onUndo={(id) => undo.mutate(id)} />
        {data && data.doubts.length + data.refused.length === 0 && <EmptyState>Nothing waits for you. New ones come by themselves.</EmptyState>}
        {data && (
          <>
            <Group title="Is this question right?" all={data.doubts} about="Two AIs looked it up and could not settle it. No: it is put right or leaves the game."
              row={(d: HarnessDoubtRow) => (
                <>
                  <div className="space-y-1.5">
                    <p className="text-[12px] text-slate-600">{[d.name, d.shelf === 'days' ? d.item.slice(0, 10) : ''].filter(Boolean).join(' · ')}</p>
                    <p className="break-words font-semibold text-slate-950">{d.title}</p>
                    <dl className="space-y-1.5 text-[13px]"><Row name="The doubt">{d.doubt}</Row><Row name="What we know">{d.note}</Row></dl>
                    <DoubtSays check={d} />
                    {!d.canOut && <p className="text-[13px] text-slate-600">No program can correct this one. With a no, the team does it by hand.</p>}
                  </div>
                  <Decide about={d.title} busy={busy} onSay={(word) => decide.mutate({ kind: 'doubts', id: d.id, word })} />
                </>
              )} />
            <Group title="Is this answer right?" all={data.refused} about="A player typed it and the game refused it. No: it stays refused."
              row={(a: EditorRefused) => (
                <>
                  <div className="space-y-1.5">
                    <p className="text-[12px] text-slate-600">{gameName(a.game)}</p>
                    <dl className="space-y-1.5 text-[13px]">
                      <Row name="Asked">{a.question}</Row>
                      <Row name="Typed"><b className="font-semibold text-slate-950">{a.answer}</b></Row>
                      <Row name="What we know">{whyItWaits(a)}</Row>
                    </dl>
                  </div>
                  <Decide about={a.answer} busy={busy} onSay={(word) => decide.mutate({ kind: 'refused', id: a.id, word })} />
                </>
              )} />
            {data.total > data.doubts.length + data.refused.length && <p className="text-[13px] text-slate-600">{data.total} wait in all. The next ones come up as these are done.</p>}
          </>
        )}
      </EditorPageState>
    </div>
  );
}
