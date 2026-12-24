'use client';

import { useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTryAnswer } from '@/hooks';
import { cn } from '@/lib/utils';
import type { HarnessAlphabet, HarnessTriedAnswer } from '@/types';
import { Panel, Section } from '../hq-ui';

const FIELD = 'h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-950 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-brand';
const ALPHABET: Record<HarnessAlphabet | 'cyrillic', string> = { latin: 'Latin', georgian: 'Georgian', russian: 'Russian', cyrillic: 'Russian', greek: 'Greek', arabic: 'Arabic' };
const MEANS: Record<HarnessTriedAnswer['men'][number]['why'], string> = { name: 'His name', surname: 'His surname', sound: 'Sounds like him', slip: 'A slip away' };

/** Pure: why the text counts or not, in a sentence. */
export function whyOf({ result, men }: HarnessTriedAnswer): string {
  if (!result) return '';
  const his = result.answer;
  const other = men.find((m) => m.name !== his && (m.why === 'name' || m.why === 'surname'));
  switch (result.why) {
    case 'name': return `It is a name of ${his}.`;
    case 'surname': return `It is a surname of ${his}, or sounds like one.`;
    case 'order': return `It is the name of ${his}, surname first.`;
    case 'first_name': return result.accepted ? `Everybody means ${his} by this first name.` : 'It is only a first name. The game asks for the surname.';
    case 'typo': return `It is close enough to ${his}: a small slip is forgiven.`;
    case 'other': return other ? `It is the name of another footballer, ${other.name}.` : 'It is the name of another footballer.';
    case 'several': return 'It fits more than one answer.';
    case 'loading': return 'The server is still loading the names. Try again in a minute.';
    case 'unknown': return other ? `It is ${other.name}, not ${his}.` : `It is too far from every name we have of ${his}.`;
  }
}

export function TryAnswerResult({ data }: { data: HarnessTriedAnswer }) {
  const { result, men } = data;
  return (
    <div className="border-t border-slate-100 px-4 py-3" aria-live="polite">
      {result && (
        <p className="flex items-start gap-2 text-sm text-slate-800">
          {result.accepted ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden /> : <X className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden />}
          <span>
            <span className={cn('font-semibold', result.accepted ? 'text-emerald-700' : 'text-red-700')}>{result.accepted ? 'Accepted.' : 'Refused.'}</span> {whyOf(data)}
            {!result.known && <span className="block text-[13px] text-slate-600">We do not know a footballer called {result.answer}, so only the name you gave was used.</span>}
          </span>
        </p>
      )}
      <h4 className={cn('text-[13px] font-semibold text-slate-950', result && 'mt-3')}>{men.length ? 'Footballers it may mean' : 'No footballer we know fits this text'}</h4>
      {men.length > 0 && (
        <ul className="mt-1 divide-y divide-slate-100 text-sm">
          {men.map((m) => (
            <li key={`${m.name}-${m.why}-${m.fame}`} className="flex items-baseline justify-between gap-4 py-1.5">
              <span className="min-w-0 truncate text-slate-950">{m.name}</span>
              <span className="shrink-0 text-[13px] text-slate-600">{MEANS[m.why]}<span className="ml-3 tabular-nums">Fame {m.fame}</span></span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[13px] text-slate-600">Read as {ALPHABET[data.alphabet]}.{data.ready ? '' : ' The names are still loading, so this may change.'}</p>
    </div>
  );
}

export function TryAnswer() {
  const [typed, setTyped] = useState('');
  const [answer, setAnswer] = useState('');
  const ask = useTryAnswer();
  const body = { typed: typed.trim(), ...(answer.trim() ? { answer: answer.trim() } : {}) };
  // A verdict stands only beside the words it was given for.
  const own = ask.variables?.typed === body.typed && ask.variables?.answer === body.answer;
  return (
    <Section title="Try an answer" description="Type a name as a player would, in any language. It is read by the rules the games share. Tic Tac Toe, Tenable, Darts, the Monday show and Sky Shot have their own.">
      <Panel>
        <form
          className="grid items-end gap-3 px-4 py-3 sm:grid-cols-[1fr_1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            if (body.typed) ask.mutate(body);
          }}
        >
          <label className="text-[13px] font-medium text-slate-800">
            A player types
            <input value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={80} autoComplete="off" spellCheck={false} className={cn(FIELD, 'mt-1')} />
          </label>
          <label className="text-[13px] font-medium text-slate-800">
            The right answer, if you have one
            <input value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={80} autoComplete="off" spellCheck={false} className={cn(FIELD, 'mt-1')} />
          </label>
          <Button type="submit" className="h-9" disabled={!typed.trim() || ask.isPending}>
            {ask.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Try
          </Button>
        </form>
        {own && ask.error && <p className="border-t border-slate-100 px-4 py-3 text-sm text-red-700">{ask.error.message || 'It could not be tried'}</p>}
        {own && ask.data && !ask.error && <TryAnswerResult data={ask.data} />}
      </Panel>
    </Section>
  );
}
