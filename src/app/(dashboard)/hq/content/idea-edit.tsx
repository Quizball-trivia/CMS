'use client';

import { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { HarnessAskAction } from '@/types';

// Changing an idea before accepting it. Each step of the idea can be left out
// or have its values changed: a name, how many questions, a topic, a date, the
// brief for the engineers. What a step is, and which category it is about,
// stays as suggested (the server refuses anything else).

type Step = { type: string } & Record<string, unknown>;

interface Field {
  key: string;
  label: string;
  kind: 'text' | 'long' | 'number' | 'date' | 'choice';
  /** Shortest and longest text, or smallest and largest number. */
  min?: number;
  max?: number;
  /** May be left empty (sent as nothing). */
  optional?: boolean;
  options?: Array<{ value: string; label: string }>;
  rows?: number;
}

const LEVELS = [
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
];

/** What can be changed in each kind of step, with the same limits as the server. */
const FIELDS: Record<string, Field[]> = {
  category: [
    { key: 'name', label: 'Name of the category', kind: 'text', min: 2, max: 80 },
    { key: 'target', label: 'Questions to write first', kind: 'number', min: 10, max: 100 },
    { key: 'why', label: 'What it covers (for the writers)', kind: 'long', min: 0, max: 1000, rows: 2 },
  ],
  order: [
    { key: 'count', label: 'How many questions', kind: 'number', min: 1, max: 20 },
    { key: 'difficulty', label: 'Difficulty', kind: 'choice', options: LEVELS },
    { key: 'topic', label: 'Topic', kind: 'text', min: 3, max: 300 },
    { key: 'deadline', label: 'Ready by (optional)', kind: 'date', optional: true },
  ],
  event: [
    { key: 'title', label: 'Name of the event', kind: 'text', min: 3, max: 200 },
    { key: 'happensOn', label: 'Date', kind: 'date' },
    { key: 'perCategory', label: 'Questions for each category', kind: 'number', min: 1, max: 20 },
    { key: 'difficulty', label: 'Difficulty', kind: 'choice', options: [...LEVELS, { value: 'mixed', label: 'Mixed' }] },
    { key: 'notes', label: 'Notes for the writers', kind: 'long', min: 0, max: 1000, rows: 2 },
  ],
  priority: [
    {
      key: 'priority',
      label: 'Priority',
      kind: 'choice',
      options: [
        { value: 'boost', label: 'Boost: filled first' },
        { value: 'normal', label: 'Normal' },
        { value: 'hold', label: 'Hold: no new questions' },
      ],
    },
  ],
  // Left empty, the step takes the direction away: that is a step the server accepts too.
  direction: [{ key: 'text', label: 'What the writers should do more or less of (empty takes the direction away)', kind: 'long', min: 0, max: 1000, rows: 3 }],
  engineering: [
    { key: 'title', label: 'What to build', kind: 'text', min: 3, max: 140 },
    { key: 'what', label: 'What it is and why', kind: 'long', min: 10, max: 1000, rows: 3 },
    { key: 'prompt', label: 'The brief for Claude Code', kind: 'long', min: 40, max: 6000, rows: 12 },
  ],
};

/** Pure: a step as it can be edited, or null when it is not one HQ can read or change. */
export function editableStep(a: HarnessAskAction): Step | null {
  const raw = a.action as Step | null;
  if (!a.valid || !raw || typeof raw !== 'object' || typeof raw.type !== 'string' || !FIELDS[raw.type]) return null;
  return raw;
}

/** One step while it is being edited: whether it will be done, and its values as typed. */
export interface StepDraft {
  on: boolean;
  step: Step;
  values: Record<string, string>;
}

/** Pure: the drafts a person starts from. A step that cannot be edited has none: it is left out. */
export function startDrafts(actions: HarnessAskAction[]): Array<StepDraft | null> {
  return actions.map((a) => {
    const step = editableStep(a);
    if (!step) return null;
    const values: Record<string, string> = {};
    for (const f of FIELDS[step.type]!) values[f.key] = step[f.key] === null || step[f.key] === undefined ? '' : String(step[f.key]);
    return { on: true, step, values };
  });
}

/** Pure: what is wrong with a value, in plain words, or null. */
function fieldProblem(f: Field, raw: string): string | null {
  const v = raw.trim();
  if (f.kind === 'number') {
    const n = Number(v);
    return v !== '' && Number.isInteger(n) && n >= f.min! && n <= f.max! ? null : `${f.label}: a whole number from ${f.min} to ${f.max}`;
  }
  if (f.kind === 'date') {
    if (v === '') return f.optional ? null : `${f.label}: pick a date`;
    // A real day: 2026-02-30 has the shape of a date and is not one.
    const t = /^\d{4}-\d{2}-\d{2}$/.test(v) ? Date.parse(`${v}T00:00:00Z`) : NaN;
    return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v ? null : `${f.label}: not a date`;
  }
  if (f.kind === 'choice') return f.options!.some((o) => o.value === v) ? null : `${f.label}: pick one`;
  // Counted the way the server counts (an emoji is two), so what passes here is saved there.
  const length = v.length;
  if (length < (f.min ?? 0)) return f.min === 1 ? `${f.label}: cannot be empty` : `${f.label}: at least ${f.min} characters`;
  return length > f.max! ? `${f.label}: at most ${f.max} characters (now ${length})` : null;
}

/** Pure: the first thing that stops these changes from being accepted, or null when they can go. */
export function draftsProblem(drafts: Array<StepDraft | null>): string | null {
  const on = drafts.filter((d): d is StepDraft => !!d?.on);
  if (on.length === 0) return 'Every step is switched off. Switch one on, or go back and refuse the idea.';
  for (const d of on) for (const f of FIELDS[d.step.type]!) {
    const problem = fieldProblem(f, d.values[f.key] ?? '');
    if (problem) return problem;
  }
  return null;
}

/** Pure: what is sent: one entry per step of the idea, the changed step or null for one left out. */
export function draftsToSend(drafts: Array<StepDraft | null>): Array<Step | null> {
  return drafts.map((d) => {
    if (!d?.on) return null;
    const out: Step = { ...d.step };
    for (const f of FIELDS[d.step.type]!) {
      const v = (d.values[f.key] ?? '').trim();
      out[f.key] = f.kind === 'number' ? Number(v) : f.kind === 'date' && v === '' ? null : v;
    }
    return out;
  });
}

function FieldInput({ id, field, value, onChange, disabled }: { id: string; field: Field; value: string; onChange: (v: string) => void; disabled: boolean }) {
  if (field.kind === 'choice')
    return (
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {field.options!.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  if (field.kind === 'long') return <Textarea id={id} rows={field.rows ?? 3} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} className={cn(field.key === 'prompt' && 'font-mono text-[12.5px]')} />;
  return (
    <Input
      id={id}
      type={field.kind === 'number' ? 'number' : field.kind === 'date' ? 'date' : 'text'}
      min={field.kind === 'number' ? field.min : undefined}
      max={field.kind === 'number' ? field.max : undefined}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
    />
  );
}

export function IdeaEdit({
  ideaId,
  actions,
  busy,
  onAccept,
  onBack,
}: {
  ideaId: string;
  actions: HarnessAskAction[];
  busy: boolean;
  onAccept: (drafts: Array<StepDraft | null>) => void;
  onBack: () => void;
}) {
  const [drafts, setDrafts] = useState(() => startDrafts(actions));
  const problem = draftsProblem(drafts);
  const change = (i: number, next: Partial<StepDraft>) => setDrafts((all) => all.map((d, j) => (j === i && d ? { ...d, ...next } : d)));
  return (
    <div className="space-y-3">
      <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">Change what you want, then accept</div>
      {actions.map((a, i) => {
        const d = drafts[i];
        if (!d) return null;
        const boxId = `idea-${ideaId}-step-${i}`;
        return (
          <fieldset key={i} className={cn('rounded-lg border px-3 py-2.5', d.on ? 'border-slate-300 bg-white' : 'border-slate-200 bg-slate-50')}>
            <label htmlFor={boxId} className="flex cursor-pointer items-start gap-2 text-sm">
              <input id={boxId} type="checkbox" className="mt-1 h-4 w-4 accent-slate-900" checked={d.on} disabled={busy} onChange={(e) => change(i, { on: e.target.checked })} />
              <span className={cn('min-w-0', d.on ? 'text-slate-900' : 'text-slate-500 line-through')}>{a.summary}</span>
            </label>
            {d.on && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {FIELDS[d.step.type]!.map((f) => {
                  const id = `${boxId}-${f.key}`;
                  return (
                    <div key={f.key} className={cn('grid gap-1.5', (f.kind === 'long' || f.kind === 'text') && 'sm:col-span-2')}>
                      <Label htmlFor={id} className="text-[13px]">
                        {f.label}
                      </Label>
                      <FieldInput id={id} field={f} value={d.values[f.key] ?? ''} disabled={busy} onChange={(v) => change(i, { values: { ...d.values, [f.key]: v } })} />
                    </div>
                  );
                })}
              </div>
            )}
          </fieldset>
        );
      })}
      {problem && (
        <p role="status" className="text-[13px] text-amber-800">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy || !!problem} onClick={() => onAccept(drafts)}>
          {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Check className="mr-1.5 h-4 w-4" />} Accept with changes
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={onBack}>
          Back
        </Button>
      </div>
    </div>
  );
}
