import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { HarnessAskAction } from '@/types';

const { draftsProblem, draftsToSend, editableStep, IdeaEdit, startDrafts } = await import('../content/idea-edit');

const CAT = '11111111-1111-4111-8111-111111111111';
const step = (summary: string, action: unknown, valid = true): HarnessAskAction => ({ valid, summary, action });
const category = step('Start a new category: Dinamo Tbilisi', { type: 'category', name: 'Dinamo Tbilisi', why: 'The biggest Georgian club', target: 30 });
const order = step('Order 10 easy questions for Georgia: The 1981 final', { type: 'order', categoryId: CAT, difficulty: 'easy', count: 10, topic: 'The 1981 final', deadline: null });
const unreadable = step('An action that could not be read', { type: 'nonsense' }, false);

afterEach(cleanup);

it('knows which steps can be edited', () => {
  expect(editableStep(category)).toMatchObject({ type: 'category' });
  expect(editableStep(unreadable)).toBeNull();
  expect(editableStep(step('x', { type: 'delete' }))).toBeNull();
  expect(editableStep(step('x', null))).toBeNull();
  expect(startDrafts([category, unreadable]).map((d) => d?.values ?? null)).toEqual([{ name: 'Dinamo Tbilisi', target: '30', why: 'The biggest Georgian club' }, null]);
});

it('sends one entry per step: the changed step, or nothing for one left out', () => {
  const drafts = startDrafts([category, order, unreadable]);
  drafts[0]!.values.name = '  FC Dinamo Tbilisi ';
  drafts[0]!.values.target = '50';
  drafts[1]!.on = false;
  expect(draftsToSend(drafts)).toEqual([{ type: 'category', name: 'FC Dinamo Tbilisi', why: 'The biggest Georgian club', target: 50 }, null, null]);
  // An empty optional date goes as nothing; the category of a step is sent back untouched.
  drafts[1]!.on = true;
  drafts[1]!.values.count = '5';
  expect(draftsToSend(drafts)[1]).toEqual({ type: 'order', categoryId: CAT, difficulty: 'easy', count: 5, topic: 'The 1981 final', deadline: null });
});

it('says what is wrong before anything is sent', () => {
  const drafts = startDrafts([category, order]);
  expect(draftsProblem(drafts)).toBeNull();
  drafts[0]!.values.target = '500';
  expect(draftsProblem(drafts)).toBe('Questions to write first: a whole number from 10 to 100');
  drafts[0]!.values.target = '12.5';
  expect(draftsProblem(drafts)).toMatch(/whole number/);
  drafts[0]!.values.target = '40';
  drafts[0]!.values.name = ' ';
  expect(draftsProblem(drafts)).toBe('Name of the category: at least 2 characters');
  // A step that is switched off is not checked.
  drafts[0]!.on = false;
  expect(draftsProblem(drafts)).toBeNull();
  drafts[1]!.values.deadline = 'soon';
  expect(draftsProblem(drafts)).toBe('Ready by (optional): not a date');
  drafts[1]!.values.deadline = '2026-02-30';
  expect(draftsProblem(drafts)).toBe('Ready by (optional): not a date');
  drafts[1]!.values.deadline = '2026-12-31';
  expect(draftsProblem(drafts)).toBeNull();
  drafts[1]!.on = false;
  expect(draftsProblem(drafts)).toMatch(/Every step is switched off/);
  // An emoji counts as two, as it does on the server.
  const task = startDrafts([step('Put a task…', { type: 'engineering', title: `${'a'.repeat(139)}🏆`, what: 'Two players take turns.', prompt: 'x'.repeat(40) })]);
  expect(draftsProblem(task)).toMatch(/What to build: at most 140 characters \(now 141\)/);
  // A direction left empty takes the direction away: allowed.
  expect(draftsProblem(startDrafts([step('Remove the direction for Georgia', { type: 'direction', categoryId: CAT, text: '' })]))).toBeNull();
});

it('lets a person change a step, leave one out, and accept', () => {
  const onAccept = vi.fn();
  const onBack = vi.fn();
  render(<IdeaEdit ideaId="i1" actions={[category, order, unreadable]} busy={false} onAccept={onAccept} onBack={onBack} />);
  // The step that cannot be read is not offered.
  expect(screen.getAllByRole('checkbox')).toHaveLength(2);
  fireEvent.change(screen.getByLabelText('Name of the category'), { target: { value: 'FC Dinamo Tbilisi' } });
  fireEvent.change(screen.getByLabelText('Questions to write first'), { target: { value: '500' } });
  expect(screen.getByRole('status').textContent).toMatch(/from 10 to 100/);
  expect((screen.getByRole('button', { name: /Accept with changes/ }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Questions to write first'), { target: { value: '50' } });
  // Leaving the order out hides its fields.
  fireEvent.click(screen.getByRole('checkbox', { name: /Order 10 easy questions/ }));
  expect(screen.queryByLabelText('How many questions')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Accept with changes/ }));
  expect(draftsToSend(onAccept.mock.calls[0]![0])).toEqual([{ type: 'category', name: 'FC Dinamo Tbilisi', why: 'The biggest Georgian club', target: 50 }, null, null]);
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(onBack).toHaveBeenCalled();
});
