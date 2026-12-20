import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ questions: vi.fn(), question: vi.fn(), days: vi.fn(), judgements: vi.fn(), progress: vi.fn(), updateQuestion: vi.fn(), swap: vi.fn(), buildDays: vi.fn(), createQuestion: vi.fn(), decide: vi.fn() }));
vi.mock('@/lib/sky-shot-api', async (original) => ({ ...(await original<object>()), skyShotApi: api }));

import SkyShotHqPage from '../content/sky-shot/page';

// Invented clubs: the repository is public.
const name = { en: 'Northfield United', ka: 'ნორთფილდი', it: 'Northfield (it)', ar: 'نورثفيلد', xx: 'a language this page does not list' };
const answers = ['north', 'answer', 'answer-2'].map((id, tier) => ({ id, name: { ...name, en: id }, alt: [], tier }));
const content = { kind: 'club', question: { ...name, en: 'Name a club of league 0' }, rule: 'Any club.', open: true, answers };
const summary = (id: string, usedOn: string | null) => ({
  id, status: 'ready', source: 'agent', kind: 'club', question: { en: `Question ${id}` }, open: true, answers: 3, note: '', version: 1, usedOn,
  pendingJudgements: 0, updatedAt: '', tiers: [1, 1, 1, 0, 0], missingLanguages: usedOn ? ['ar'] : [],
  reviews: usedOn ? [] : [{ by: 'Reviewer A', verdict: 'approved', note: '', at: '2026-12-20', changedSince: false }, { by: 'Reviewer B', verdict: 'approved', note: 'All fine.', at: '2026-12-20', changedSince: true }],
});
const day = (date: string) => ({ day: date, number: 1, locked: date === '2026-12-21', kicks: [{ id: 'used', question: { en: 'Question used' }, answers: 3, open: true }] });

beforeEach(() => {
  api.questions.mockResolvedValue({ questions: [summary('used', '2026-12-21'), summary('spare', null)] });
  api.question.mockResolvedValue({ id: 'spare', status: 'ready', source: 'agent', note: '', version: 4, content, problems: [],
    origin: {
      found: { data: 2, lists: 1 }, proved: { 'Looked up one by one': 2 }, sources: ['https://example.test/list', 'Our data'], leftOut: [{ name: 'Tarnwick', why: 'No page says so.' }], reviews: summary('spare', null).reviews,
      answers: { north: { from: ['data', 'lists'], fact: 'League 0, 1950', check: 'Two sources agree' } },
    },
    changes: [{ id: '1', at: '2026-12-20T10:00:00Z', questionId: 'spare', actor: 'learner', kind: 'answer', detail: 'Ostra', source: 'https://www.example.test/ostra' }],
  });
  api.progress.mockResolvedValue({
    total: { questions: 2, answers: 6, waiting: 1 }, perDay: [{ day: '2026-12-21', games: 40, unknown: 12, searched: 3, answers: 5, spellings: 2, questions: 0, edits: 0 }],
    changes: [{ id: '2', at: '2026-12-20T11:00:00Z', questionId: 'used', actor: 'learner', kind: 'disputed', detail: 'Varen: two looks disagree', source: null, question: { en: 'Question used' } }],
  });
  api.days.mockResolvedValue({ today: '2026-12-21', perDay: 7, waiting: 1, liveCheck: false, days: [day('2026-12-21'), day('2026-12-22'), day('2026-12-24')] });
  api.judgements.mockResolvedValue({ judgements: [] });
  api.updateQuestion.mockResolvedValue({ id: 'spare', version: 5, daysUpdated: 0 });
  api.swap.mockResolvedValue({ day: '2026-12-22' });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const open = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SkyShotHqPage /></QueryClientProvider>);

it('saving a question keeps every language of it and of its answers', async () => {
  open();
  fireEvent.click(await screen.findByRole('button', { name: /Question spare/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Save' }));
  await waitFor(() => expect(api.updateQuestion).toHaveBeenCalled());
  const sent = api.updateQuestion.mock.calls[0][1];
  expect(sent.version).toBe(4);
  expect(sent.content.question).toEqual(content.question);
  expect(sent.content.answers).toEqual(answers);
});

it('says what would stop the game: days in a row, the live check and missing languages', async () => {
  open();
  // 24 December is stored, 23 is not: players have two days.
  expect((await screen.findByText('Days ready')).parentElement!.textContent).toContain('2Today to Tue');
  expect(screen.getByText('Live check').parentElement!.textContent).toContain('Off');
  expect(screen.getByText('Incomplete in: Arabic')).toBeTruthy();
});

it('changes a question of a later day, never of today', async () => {
  open();
  const buttons = await screen.findAllByRole('button', { name: 'change' });
  expect(buttons).toHaveLength(2);
  fireEvent.click(buttons[0]);
  fireEvent.change(screen.getByLabelText('Another question'), { target: { value: 'spare' } });
  expect(api.swap).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Use it' }));
  await waitFor(() => expect(api.swap).toHaveBeenCalledWith('2026-12-22', 0, 'spare', 'used'));
});

it('shows for every answer where it was found and how it was proved, and who reviewed the question', async () => {
  open();
  expect(await screen.findByText('Reviewer B: approved, changed since')).toBeTruthy();
  fireEvent.click(await screen.findByRole('button', { name: /Question spare/ }));
  fireEvent.click(await screen.findByRole('tab', { name: 'Where it comes from' }));
  const row = screen.getByText('League 0, 1950').closest('tr')!;
  expect(row.textContent).toContain('our football data, published lists');
  expect(row.textContent).toContain('Two sources agree');
  // An answer nobody recorded a source for says so.
  expect(screen.getAllByText('written by a person in HQ')).toHaveLength(2);
  expect(screen.getByText(/1 left out, not proved/)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'example.test' }).getAttribute('href')).toBe('https://www.example.test/ostra');
});

it('shows what was learned each day and what needs a person', async () => {
  open();
  expect(await screen.findByText(/1 typed answer needs a person/)).toBeTruthy();
  expect(screen.getByText('Varen: two looks disagree')).toBeTruthy();
});

it('an answer can be written in every language, gets an id of its own, and is never dropped for want of an English name', async () => {
  open();
  fireEvent.click(await screen.findByRole('button', { name: /Question spare/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Add an answer' }));
  fireEvent.click(screen.getByRole('button', { name: 'All languages of' }));
  fireEvent.change(screen.getByLabelText('Turkish'), { target: { value: 'Brenmoor (tr)' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(api.updateQuestion).not.toHaveBeenCalled();
  fireEvent.change(screen.getAllByLabelText('English name')[0], { target: { value: 'Brenmoor' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(api.updateQuestion).toHaveBeenCalled());
  const sent = api.updateQuestion.mock.calls[0][1].content.answers;
  expect(sent[0]).toEqual({ id: 'brenmoor', name: { en: 'Brenmoor', tr: 'Brenmoor (tr)' }, alt: [], tier: 2 });
  expect(sent.slice(1)).toEqual(answers);
});
