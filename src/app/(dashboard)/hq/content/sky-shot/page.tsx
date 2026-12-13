'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  SKY_KINDS, SKY_LOCALES, skyShotApi, type SkyAnswer, type SkyContent, type SkyJudgement, type SkyLocale, type SkyQuestion, type SkyQuestionSummary, type SkyStatus, type SkyText,
} from '@/lib/sky-shot-api';
import { EmptyState, errorMessage, HQ_LABEL, HQ_PAGE, LoadErrorState, PageHeader, Panel, Section } from '../../hq-ui';

// Sky Shot in HQ. A question has many right answers, each with its names in the nine languages and a rarity. The
// stored list answers players at once; an answer it does not know is read by a model, and every such decision lands
// here to be looked at. Days are built from the questions marked ready, seven a day, each question once.

const KEYS = { questions: ['sky-shot', 'questions'] as const, days: ['sky-shot', 'days'] as const, judgements: ['sky-shot', 'judgements'] as const };
const RARITY = ['Obvious (10)', 'Well known (30)', 'Keen fan (60)', 'Hard (85)', 'Rarest (100)'];
const LANGUAGE: Record<SkyLocale, string> = { en: 'English', ka: 'Georgian', es: 'Spanish', tr: 'Turkish', ru: 'Russian', pt: 'Portuguese', de: 'German', fr: 'French', el: 'Greek' };
const STATUS: Record<SkyStatus, { label: string; tone: string }> = {
  draft: { label: 'Draft', tone: 'bg-slate-100 text-slate-700' },
  ready: { label: 'Ready', tone: 'bg-brand-soft text-brand-deep' },
  dropped: { label: 'Dropped', tone: 'bg-red-50 text-red-700' },
};
const FIELD = 'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 outline-none focus:border-slate-500';
const BLANK: SkyContent = { kind: 'footballer', question: { en: '' }, rule: '', open: false, answers: [] };
/** Rows of answers shown at once: a question can hold thousands. */
const ANSWERS_SHOWN = 60;

const idOf = (name: string, taken: Set<string>): string => {
  const base = name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'answer';
  let id = base;
  for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
  return id;
};

/** A text with its empty languages left out (English always stays). */
const cleanText = (text: SkyText): SkyText => {
  const out: SkyText = { en: text.en.trim() };
  for (const locale of SKY_LOCALES) {
    const value = text[locale as Exclude<SkyLocale, 'en'>]?.trim();
    if (locale !== 'en' && value) out[locale] = value;
  }
  return out;
};

function useInvalidate() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ['sky-shot'] });
}

function Judgements() {
  const invalidate = useInvalidate();
  const query = useQuery({ queryKey: KEYS.judgements, queryFn: () => skyShotApi.judgements('pending') });
  const [draft, setDraft] = useState<Record<string, { name: string; tier: number }>>({});
  const decide = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Parameters<typeof skyShotApi.decide>[1] }) => skyShotApi.decide(id, body),
    onSuccess: () => void invalidate(),
    onError: (error) => toast.error(errorMessage(error, 'Could not save that decision.')),
  });
  const rows = query.data?.judgements ?? [];
  const of = (j: SkyJudgement) => draft[j.id] ?? { name: j.name ?? j.typed, tier: j.tier ?? 2 };

  return (
    <Section
      title="Answers the list did not know"
      count={rows.length}
      countTone={rows.some((j) => j.refused) ? 'attention' : 'neutral'}
      description="A player typed these and the stored list had no such answer, so a model decided. Check each one: agree, change it, or add it to the question's list."
    >
      {query.isError ? <LoadErrorState error={query.error} fallback="Could not load the answers to review." onRetry={() => void query.refetch()} />
        : query.isLoading ? <p className="text-sm text-slate-500">Loading…</p>
        : rows.length === 0 ? <EmptyState>Nothing to review.</EmptyState>
        : (
          <div className="space-y-2">
            {rows.map((j) => (
              <Panel key={j.id} className="space-y-2 p-4">
                <p className="text-[13px] text-slate-600">{j.question?.en ?? j.questionId}</p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="text-base font-semibold text-slate-950">“{j.typed}”</span>
                  <span className={cn('rounded-full px-2 py-0.5 text-[12px] font-medium', j.refused ? 'bg-amber-50 text-amber-800' : j.fits ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-700')}>
                    {j.refused ? `Refused, but the model says “${j.name}” fits: the list may be missing it`
                      : j.fits ? (j.knownAnswer ? `Accepted as the stored answer “${j.name}”` : `Accepted as “${j.name}” · ${RARITY[j.tier ?? 2]}`)
                      : j.name ? `Refused (read as “${j.name}”)` : 'Refused'}
                  </span>
                  {j.asked > 1 && <span className="text-[12px] text-slate-500">typed {j.asked} times</span>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input aria-label="The answer in English" className={cn(FIELD, 'w-56')} value={of(j).name} onChange={(e) => setDraft((d) => ({ ...d, [j.id]: { ...of(j), name: e.target.value } }))} />
                  <select aria-label="Rarity" className={cn(FIELD, 'w-40')} value={of(j).tier} onChange={(e) => setDraft((d) => ({ ...d, [j.id]: { ...of(j), tier: Number(e.target.value) } }))}>
                    {RARITY.map((label, tier) => <option key={label} value={tier}>{label}</option>)}
                  </select>
                  <Button size="sm" disabled={decide.isPending || !of(j).name.trim()} onClick={() => decide.mutate({ id: j.id, body: { action: 'merge', name: of(j).name.trim(), tier: of(j).tier } })}>Add to the list</Button>
                  <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => decide.mutate({ id: j.id, body: { action: 'agree' } })}>{j.refused ? 'Keep refusing it' : 'Agree'}</Button>
                  {j.refused ? null : j.fits
                    ? <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => decide.mutate({ id: j.id, body: { action: 'set', fits: false } })}>It is wrong: refuse it</Button>
                    : <Button size="sm" variant="outline" disabled={decide.isPending || !of(j).name.trim()} onClick={() => decide.mutate({ id: j.id, body: { action: 'set', fits: true, name: of(j).name.trim(), tier: of(j).tier } })}>It is right: accept it</Button>}
                </div>
              </Panel>
            ))}
          </div>
        )}
    </Section>
  );
}

function Days() {
  const invalidate = useInvalidate();
  const query = useQuery({ queryKey: KEYS.days, queryFn: skyShotApi.days });
  const build = useMutation({
    mutationFn: () => skyShotApi.buildDays(7),
    onSuccess: (r) => { toast.success(r.built ? `${r.built} day${r.built === 1 ? '' : 's'} built (${r.from} to ${r.through}).` : 'No day built: fewer than seven ready questions are waiting.'); void invalidate(); },
    onError: (error) => toast.error(errorMessage(error, 'Could not build days.')),
  });
  const data = query.data;
  return (
    <Section
      title="Days"
      count={data?.days.length}
      description={data ? `${data.waiting} ready question${data.waiting === 1 ? '' : 's'} not in a day yet. A day takes ${data.perDay}.` : undefined}
      actions={<Button size="sm" disabled={build.isPending || !data || data.waiting < data.perDay} onClick={() => build.mutate()}>{build.isPending ? <Loader2 className="size-4 animate-spin" /> : 'Build the next days'}</Button>}
    >
      {query.isError ? <LoadErrorState error={query.error} fallback="Could not load the days." onRetry={() => void query.refetch()} />
        : !data ? <p className="text-sm text-slate-500">Loading…</p>
        : data.days.length === 0 ? <EmptyState>No day is stored from today on. Mark seven questions ready and build.</EmptyState>
        : (
          <div className="grid gap-3 lg:grid-cols-2">
            {data.days.map((day) => (
              <Panel key={day.day} className="p-4">
                <p className={HQ_LABEL}>{day.day}{day.day === data.today ? ' · today' : ''} · day {day.number}</p>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-[13px] text-slate-800">
                  {day.kicks.map((kick) => <li key={kick.id}>{kick.question.en} <span className="text-slate-500">· {kick.answers} answers{kick.open ? ' + judge' : ''}</span></li>)}
                </ol>
              </Panel>
            ))}
          </div>
        )}
    </Section>
  );
}

function AnswerRows({ answers, onChange }: { answers: SkyAnswer[]; onChange: (next: SkyAnswer[]) => void }) {
  const [filter, setFilter] = useState('');
  // The ids found when the search text was typed: a found row stays on screen while its own text is being changed.
  const [found, setFound] = useState<Set<string> | null>(null);
  const search = (text: string) => {
    setFilter(text);
    const needle = text.trim().toLowerCase();
    setFound(needle ? new Set(answers.filter((answer) => [...Object.values(answer.name), ...answer.alt].some((s) => s?.toLowerCase().includes(needle))).map((a) => a.id)) : null);
  };
  const shown = useMemo(() => answers.map((answer, index) => ({ answer, index })).filter(({ answer }) => !found || found.has(answer.id)), [answers, found]);
  const set = (index: number, patch: Partial<SkyAnswer>) => onChange(answers.map((a, i) => (i === index ? { ...a, ...patch } : a)));
  const name = (index: number, locale: SkyLocale, value: string) => set(index, { name: { ...answers[index].name, [locale]: value } });
  const add = () => {
    const id = idOf(`answer-${answers.length + 1}`, new Set(answers.map((a) => a.id)));
    onChange([{ id, name: { en: '' }, alt: [], tier: 2 }, ...answers]);
    search('');
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input className={cn(FIELD, 'w-64')} placeholder="Find an answer…" value={filter} onChange={(e) => search(e.target.value)} />
        <Button size="sm" variant="outline" onClick={add}><Plus className="size-4" /> Add an answer</Button>
        <span className="text-[12px] text-slate-500">{answers.length} answers{shown.length > ANSWERS_SHOWN ? `, showing the first ${ANSWERS_SHOWN}: use the search to find the rest` : ''}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead>
            <tr className="text-left text-[12px] text-slate-500">
              <th className="pb-1 font-medium">English</th><th className="pb-1 font-medium">Georgian</th><th className="pb-1 font-medium">Russian</th><th className="pb-1 font-medium">Greek</th>
              <th className="pb-1 font-medium">Other spellings (comma separated)</th><th className="pb-1 font-medium">Rarity</th><th />
            </tr>
          </thead>
          <tbody>
            {shown.slice(0, ANSWERS_SHOWN).map(({ answer, index }) => (
              <tr key={answer.id} className="align-top">
                {(['en', 'ka', 'ru', 'el'] as const).map((locale) => (
                  <td key={locale} className="py-0.5 pr-1.5"><input aria-label={`${LANGUAGE[locale]} name`} className={FIELD} value={answer.name[locale] ?? ''} onChange={(e) => name(index, locale, e.target.value)} /></td>
                ))}
                <td className="py-0.5 pr-1.5"><input aria-label="Other spellings" className={FIELD} value={answer.alt.join(', ')} onChange={(e) => set(index, { alt: e.target.value.split(',').map((s) => s.trimStart()) })} /></td>
                <td className="py-0.5 pr-1.5">
                  <select aria-label="Rarity" className={FIELD} value={answer.tier} onChange={(e) => set(index, { tier: Number(e.target.value) })}>
                    {RARITY.map((label, tier) => <option key={label} value={tier}>{label}</option>)}
                  </select>
                </td>
                <td className="py-0.5"><button type="button" aria-label={`Remove ${answer.name.en}`} className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700" onClick={() => onChange(answers.filter((_, i) => i !== index))}><Trash2 className="size-4" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Editor({ question, onClose }: { question: SkyQuestion | null; onClose: () => void }) {
  const invalidate = useInvalidate();
  const [content, setContent] = useState<SkyContent>(question?.content ?? BLANK);
  const [status, setStatus] = useState<SkyStatus>(question?.status ?? 'draft');
  const [note, setNote] = useState(question?.note ?? '');
  // The version this draft was started from: a later read of the question must not lend its version to older text.
  const [version] = useState(question?.version ?? 0);
  const [allLanguages, setAllLanguages] = useState(false);
  const save = useMutation({
    mutationFn: async () => {
      // Other names of an answer (Spanish, Turkish…) are kept as they were; only empty spellings are dropped.
      const kept = content.answers.filter((a) => a.name.en.trim());
      const taken = new Set(kept.filter((a) => !a.id.startsWith('answer-')).map((a) => a.id));
      const answers = kept.map((a) => {
        const id = a.id.startsWith('answer-') ? idOf(a.name.en, taken) : a.id;
        taken.add(id);
        return { ...a, id, name: cleanText(a.name), alt: a.alt.map((s) => s.trim()).filter(Boolean) };
      });
      const body = { ...content, question: cleanText(content.question), rule: content.rule.trim(), answers };
      if (!question) return skyShotApi.createQuestion({ content: body, status: status === 'ready' ? 'ready' : 'draft', note });
      return skyShotApi.updateQuestion(question.id, { version, content: body, status, note });
    },
    onSuccess: (r) => { toast.success('daysUpdated' in r && r.daysUpdated ? `Saved. ${r.daysUpdated} coming day${r.daysUpdated === 1 ? '' : 's'} updated.` : 'Saved.'); void invalidate(); onClose(); },
    onError: (error) => toast.error(errorMessage(error, 'Could not save the question.')),
  });
  const languages = allLanguages ? SKY_LOCALES : (['en', 'ka'] as const);

  return (
    <Panel className="space-y-5 p-5">
      <div className="flex items-center justify-between gap-3">
        <button type="button" className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-950" onClick={onClose}><ArrowLeft className="size-4" /> All questions</button>
        <div className="flex items-center gap-2">
          <select aria-label="Status" className={cn(FIELD, 'w-32')} value={status} onChange={(e) => setStatus(e.target.value as SkyStatus)}>
            <option value="draft">Draft</option><option value="ready">Ready</option>{question && <option value="dropped">Dropped</option>}
          </select>
          <Button disabled={save.isPending || !content.question.en.trim()} onClick={() => save.mutate()}>{save.isPending ? <Loader2 className="size-4 animate-spin" /> : 'Save'}</Button>
        </div>
      </div>
      {question && question.problems.length > 0 && (
        <ul className="list-disc space-y-0.5 rounded-lg bg-amber-50 py-2 pl-7 pr-3 text-[13px] text-amber-900">
          {question.problems.map((problem) => <li key={problem}>{problem}</li>)}
        </ul>
      )}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className={HQ_LABEL}>The question</p>
          <button type="button" className="text-[13px] text-slate-600 underline-offset-2 hover:underline" onClick={() => setAllLanguages((v) => !v)}>{allLanguages ? 'English and Georgian only' : 'All nine languages'}</button>
        </div>
        {languages.map((locale) => (
          <label key={locale} className="grid grid-cols-[6rem_1fr] items-center gap-2 text-[13px] text-slate-600">
            {LANGUAGE[locale]}
            <input className={FIELD} maxLength={240} value={content.question[locale] ?? ''} onChange={(e) => setContent({ ...content, question: { ...content.question, [locale]: e.target.value } })} />
          </label>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-[12rem_1fr]">
        <label className="space-y-1 text-[13px] text-slate-600">An answer is a
          <select className={FIELD} value={content.kind} onChange={(e) => setContent({ ...content, kind: e.target.value as SkyContent['kind'] })}>
            {SKY_KINDS.map((kind) => <option key={kind} value={kind}>{kind.replace('_', ' ')}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-[13px] text-slate-600">What exactly counts (in English; the model that reads unknown answers follows this)
          <textarea className={cn(FIELD, 'min-h-20')} maxLength={1000} value={content.rule} onChange={(e) => setContent({ ...content, rule: e.target.value })} />
        </label>
      </div>
      <label className="flex items-start gap-2 text-[13px] text-slate-700">
        <input type="checkbox" className="mt-0.5" checked={content.open} onChange={(e) => setContent({ ...content, open: e.target.checked })} />
        <span>More answers fit than this list holds. A right answer that is not listed is accepted by the model and shown above for review. Leave it off when the list is complete: then only listed answers count.</span>
      </label>
      <label className="block space-y-1 text-[13px] text-slate-600">Note (sources, doubts, what to check)
        <textarea className={cn(FIELD, 'min-h-16')} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="space-y-2">
        <p className={HQ_LABEL}>Answers</p>
        <AnswerRows answers={content.answers} onChange={(answers) => setContent({ ...content, answers })} />
      </div>
    </Panel>
  );
}

function OpenQuestion({ id, onClose }: { id: string; onClose: () => void }) {
  // Read once when opened: a background refetch must never replace a question someone is editing.
  const query = useQuery({ queryKey: [...KEYS.questions, id], queryFn: () => skyShotApi.question(id), gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false });
  if (query.isError && !query.data) return <LoadErrorState error={query.error} fallback="Could not load the question." onRetry={() => void query.refetch()} />;
  if (!query.data) return <p className="text-sm text-slate-500">Loading…</p>;
  return <Editor key={id} question={query.data} onClose={onClose} />;
}

function QuestionList({ rows, onOpen }: { rows: SkyQuestionSummary[]; onOpen: (id: string) => void }) {
  return (
    <div className="space-y-1.5">
      {rows.map((q) => (
        <button key={q.id} type="button" onClick={() => onOpen(q.id)} className="hq-card flex w-full flex-wrap items-center gap-x-3 gap-y-1 p-3 text-left transition hover:border-slate-400">
          <span className={cn('rounded-full px-2 py-0.5 text-[12px] font-medium', STATUS[q.status].tone)}>{STATUS[q.status].label}</span>
          <span className="min-w-0 flex-1 text-sm font-medium text-slate-950">{q.question.en || q.id}</span>
          <span className="text-[12px] text-slate-500">
            {q.answers} answers{q.open ? ' + judge' : ''} · {q.source === 'owner' ? 'your list' : q.source === 'agent' ? 'written by an agent' : 'written in HQ'}
            {q.usedOn ? ` · in the day of ${q.usedOn}` : ''}{q.pendingJudgements ? ` · ${q.pendingJudgements} to review` : ''}
          </span>
        </button>
      ))}
    </div>
  );
}

export default function SkyShotHqPage() {
  const [open, setOpen] = useState<string | 'new' | null>(null);
  const query = useQuery({ queryKey: KEYS.questions, queryFn: skyShotApi.questions });
  const rows = query.data?.questions ?? [];

  return (
    <div className={HQ_PAGE}>
      <PageHeader
        eyebrow={<Link href="/hq/content?tab=runway" className="hover:underline">Content</Link>}
        title="Sky Shot"
        description="Questions with many right answers. Every answer a player could give should be in the list; the ones that are not are decided by a model and come here to be checked."
      />
      {open === null && <Judgements />}
      {open === null && <Days />}
      <Section
        title="Questions"
        count={open === null ? rows.length : undefined}
        actions={open === null ? <Button size="sm" onClick={() => setOpen('new')}><Plus className="size-4" /> New question</Button> : undefined}
      >
        {open === 'new' ? <Editor question={null} onClose={() => setOpen(null)} />
          : open ? <OpenQuestion id={open} onClose={() => setOpen(null)} />
          : query.isError ? <LoadErrorState error={query.error} fallback="Could not load the questions." onRetry={() => void query.refetch()} />
          : query.isLoading ? <p className="text-sm text-slate-500">Loading…</p>
          : rows.length === 0 ? <EmptyState>No question yet.</EmptyState>
          : <QuestionList rows={rows} onOpen={setOpen} />}
      </Section>
    </div>
  );
}
