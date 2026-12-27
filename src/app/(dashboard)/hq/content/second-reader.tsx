'use client';

import { useState } from 'react';
import { Check, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatRelative } from '@/lib/hq-time';
import { cn } from '@/lib/utils';
import type { HarnessSecondReader } from '@/types';
import { Panel, Section } from '../hq-ui';
import { LANGUAGES, readerAlarm } from './plain';
import { Meta, QuestionBody, useItemDecision } from './questions';

// The second reader of translations: an AI of the other maker reads every corrected translation. What waits for it is
// shown with its age; what it refused twice is set aside. Nobody has to act on either: a person may still use one.

const questions = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'question' : 'questions'}`;

/** Pure: the language an objection is about: "ka, refused by the second reader: …". */
export const refusedLanguage = (issues: readonly string[]) => LANGUAGES.find((l) => issues.some((i) => i.startsWith(`${l.code}, refused`)))?.code ?? 'en';

export function SecondReader({ reader }: { reader: HarnessSecondReader | undefined }) {
  const [open, setOpen] = useState(false);
  const { run, pending } = useItemDecision();
  if (!reader || (reader.waiting === 0 && reader.setAsideTotal === 0)) return null;
  const alarm = readerAlarm(reader);
  return (
    <Section title="Second reader of translations" description="When the language check rewrites a translation, an AI of the other maker reads it before it goes into the game.">
      {reader.waiting > 0 && (
        <Panel className={cn('flex items-start gap-3 px-4 py-3 text-sm', alarm ? 'border-red-300 bg-red-50 text-red-900' : 'text-slate-700')}>
          <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p role={alarm ? 'alert' : undefined}>
            {alarm ?? `${questions(reader.waiting)} ${reader.waiting === 1 ? 'waits' : 'wait'} for the second reader.`}
            {reader.since && ` The oldest came ${formatRelative(reader.since)}.`} They are read first when a subscription of the other maker is free.
          </p>
        </Panel>
      )}
      {reader.setAsideTotal > 0 && (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-3 text-sm font-medium text-slate-700 underline decoration-slate-300 underline-offset-4 hover:text-slate-950">
          {questions(reader.setAsideTotal)} set aside in the last 30 days{open ? '' : ': look'}
        </button>
      )}
      {open && (
        <>
          <p className="mt-1 text-[13px] text-slate-600">Refused twice, so the agents make other questions instead. If the reader was wrong, you can still use one.{reader.setAsideTotal > reader.setAside.length ? ` The newest ${reader.setAside.length} of ${reader.setAsideTotal}.` : ''}</p>
          <div className="mt-3 grid gap-3 lg:grid-cols-2 [&>*]:min-w-0">
            {reader.setAside.map((it) => {
              const lang = refusedLanguage(it.issues);
              return (
                <Panel key={it.id} className="min-w-0 space-y-3 p-4">
                  <Meta category={it.category} difficulty={it.difficulty} when={it.updatedAt} />
                  {lang !== 'en' && <p className="text-[13px] text-slate-600">English: {it.question.prompt.en}</p>}
                  <QuestionBody q={it.question} lang={lang} />
                  <ul className="space-y-1 rounded-md bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
                    {it.issues.map((i, n) => <li key={n} className="[overflow-wrap:anywhere]">{i}</li>)}
                  </ul>
                  <Button size="sm" variant="outline" disabled={pending} onClick={() => run(it, 'use')}>
                    <Check className="mr-1.5 h-4 w-4" /> Use it
                  </Button>
                </Panel>
              );
            })}
          </div>
        </>
      )}
    </Section>
  );
}
