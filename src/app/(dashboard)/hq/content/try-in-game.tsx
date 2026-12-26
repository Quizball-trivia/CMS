'use client';

import { useState } from 'react';
import { Check, CircleHelp, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useDebouncedValue, useTrialGames, useTrialQuestions, useTryInGame } from '@/hooks';
import { cn } from '@/lib/utils';
import type { HarnessTrial } from '@/types';
import { Panel, Section } from '../hq-ui';

const FIELD = 'mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-950 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-brand disabled:bg-slate-50';
const LABEL = 'text-[13px] font-medium text-slate-800';

/** Pure: what the game says, in words. */
export function trialWords({ verdict, means, note }: Pick<HarnessTrial, 'verdict' | 'means' | 'note'>): { say: string; more: string; good: boolean | null } {
  const more = [means && (verdict === 'accepted' ? `Taken as ${means}.` : `The game reads it as ${means}.`), note].filter(Boolean).join(' ');
  switch (verdict) {
    case 'accepted': return { say: 'Accepted.', more, good: true };
    case 'refused': return { say: 'Refused.', more: more || 'It is not one of the answers.', good: false };
    case 'unclear': return { say: 'Not clear.', more, good: null };
    case 'no_data': return { say: 'No data.', more, good: null };
    case 'not_ready': return { say: 'Not ready.', more: 'The server is still loading the names. Try again in a minute.', good: null };
  }
}

export function TrialResult({ data }: { data: HarnessTrial }) {
  const { say, more, good } = trialWords(data);
  const { kind, total, answers } = data.question;
  const Icon = good === null ? CircleHelp : good ? Check : X;
  return (
    <div className="border-t border-slate-100 px-4 py-3" aria-live="polite">
      <p className="flex items-start gap-2 text-sm text-slate-800">
        <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', good === null ? 'text-amber-700' : good ? 'text-emerald-600' : 'text-red-600')} aria-hidden />
        <span><span className={cn('font-semibold', good === null ? 'text-amber-800' : good ? 'text-emerald-700' : 'text-red-700')}>{say}</span> {more}</span>
      </p>
      {answers.length > 0 && (
        <details className="mt-3 text-[13px] text-slate-700">
          <summary className="cursor-pointer font-semibold text-slate-950">{kind === 'one' ? 'What the question accepts' : total === null || total > answers.length ? `Answers we have: the first ${answers.length}${total ? ` of ${total}` : ''}` : `All ${total} answers we have`}</summary>
          <p className="mt-1 leading-relaxed">{answers.join(', ')}</p>
        </details>
      )}
    </div>
  );
}

export function TryInGame() {
  const [game, setGame] = useState('');
  const [search, setSearch] = useState('');
  const [question, setQuestion] = useState('');
  const [typed, setTyped] = useState('');
  const games = useTrialGames();
  const q = useDebouncedValue(search.trim(), 300);
  const questions = useTrialQuestions(game, q);
  const ask = useTryInGame();
  const list = questions.data?.questions ?? [];
  const chosen = list.some((x) => x.id === question) ? question : (list[0]?.id ?? '');
  const body = { game, question: chosen, typed: typed.trim() };
  // A verdict stands only beside the question and the words it was given for.
  const own = ask.variables?.game === body.game && ask.variables.question === body.question && ask.variables.typed === body.typed;
  const about = games.data?.games.find((g) => g.id === game)?.about;
  return (
    <Section title="Try an answer in a game" description="Pick a game and one of its questions, then type an answer as a player would, in any language. The game's own rules decide. Nothing is stored.">
      <Panel>
        <form
          className="grid items-end gap-3 px-4 py-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (body.question && body.typed) ask.mutate(body);
          }}
        >
          <label className={LABEL}>
            Game
            <select value={game} onChange={(e) => { setGame(e.target.value); setQuestion(''); setSearch(''); }} className={FIELD}>
              <option value="" disabled>{games.error ? 'The games could not be loaded' : 'Pick a game'}</option>
              {games.data?.games.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </label>
          <label className={LABEL}>
            Find a question
            <input value={search} onChange={(e) => setSearch(e.target.value)} disabled={!game} maxLength={80} autoComplete="off" placeholder="A word from it, or its answer" className={FIELD} />
          </label>
          <label className={cn(LABEL, 'sm:col-span-2')}>
            Question
            <select value={chosen} onChange={(e) => setQuestion(e.target.value)} disabled={!list.length} className={FIELD}>
              {!list.length && <option value="">{!game ? 'Pick a game first' : questions.isPending ? 'Loading the questions' : questions.error ? 'The questions could not be loaded' : 'No such question'}</option>}
              {list.map((x) => <option key={x.id} value={x.id}>{x.day ? `${x.day}: ${x.title}` : x.title}</option>)}
            </select>
          </label>
          <div className="flex items-end gap-3 sm:col-span-2">
            <label className={cn(LABEL, 'min-w-0 flex-1')}>
              A player types
              <input value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={80} autoComplete="off" spellCheck={false} className={FIELD} />
            </label>
            <Button type="submit" className="h-9" disabled={!body.question || !body.typed || ask.isPending}>
              {ask.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Try
            </Button>
          </div>
          {about && <p className="text-[13px] text-slate-600 sm:col-span-2">{about}</p>}
        </form>
        {own && ask.error && <p className="border-t border-slate-100 px-4 py-3 text-sm text-red-700">{ask.error.message || 'It could not be tried'}</p>}
        {own && ask.data && !ask.error && <TrialResult data={ask.data} />}
      </Panel>
    </Section>
  );
}
