import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { QuestionChecker } from '@/types';

const h = vi.hoisted(() => ({ questionChecker: vi.fn(), switchQuestionChecker: vi.fn(), putQuestionBack: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: h }));
vi.mock('@/services', () => ({ apiClient: {} }));
vi.mock('sonner', () => ({ toast }));
const { QuestionCheckerPage, nightsOf } = await import('../content/question-checker');

// Invented questions.
const tests = { planted: 2, codex: 2, claude: 1 };
const data = (over: Partial<QuestionChecker> = {}): QuestionChecker => ({
  on: true, perNight: 360, productionOnly: false, languages: 12, total: 15000, asked: 3600, tests: 85,
  rounds: [
    { number: 3, status: 'done', size: 20, result: { confirmed: 17, switchedOff: 1, repaired: 1, tests }, error: null, at: '2026-12-26T21:00:00Z' },
    { number: 2, status: 'done', size: 20, result: { confirmed: 18, tests }, error: null, at: '2026-12-26T19:10:00Z' },
    { number: 1, status: 'failed', size: 20, result: null, error: 'no account', at: '2026-12-25T21:00:00Z' },
  ],
  off: [
    { id: 'a', prompt: 'Which moon club won the first cup?', category: 'Moon League', reason: 'Codex: more than one answer is right', at: '2026-12-26T21:10:00Z', repair: 'failed', note: 'It keeps changing' },
    { id: 'b', prompt: 'Which star club won the first cup?', category: 'Star League', reason: 'Claude: gave another answer', at: '2026-12-26T21:20:00Z', repair: 'proposed', note: null },
  ],
  doubts: [{ id: 'c', prompt: 'Who scored on Mars?', category: 'Moon League', reason: 'claude: stale (will change)', at: '2026-12-26T21:30:00Z' }],
  repaired: [{ id: 'd', before: 'Who won?', after: 'Who won in 2041?', category: 'Moon League', objections: 'x', note: 'The year was missing', source: 'https://moon', at: '2026-12-26T22:00:00Z' }],
  ...over,
});
const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><QuestionCheckerPage /></QueryClientProvider>);
const row = (text: string) => screen.getByText(text).closest('div.flex')! as HTMLElement;

beforeEach(() => {
  h.questionChecker.mockReset().mockResolvedValue(data());
  h.switchQuestionChecker.mockReset().mockResolvedValue({ on: false });
  h.putQuestionBack.mockReset().mockResolvedValue({ id: 'a' });
});
afterEach(cleanup);

it('puts the rounds of one night together, across midnight', () => {
  expect(nightsOf(data().rounds)).toEqual([
    { day: '2026-12-26', asked: 36, off: 1, back: 1, planted: 8, noticed: 6, stopped: null },
    { day: '2026-12-25', asked: 0, off: 0, back: 0, planted: 0, noticed: 0, stopped: null },
  ]);
});

it('says how far it is, what is out and where each repair stands', async () => {
  show();
  expect(await screen.findByText('3,600')).toBeTruthy();
  expect(screen.getByText('Of 15,000, about 32 nights left')).toBeTruthy();
  expect(screen.getByText('75%')).toBeTruthy();
  expect(within(row('Which moon club won the first cup?')).getByText('Not repaired, a person has to look')).toBeTruthy();
  expect(within(row('Which star club won the first cup?')).getByText('Repaired, waits for both checkers')).toBeTruthy();
  expect(screen.getByText('Who won in 2041?')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Who scored on Mars?' }).getAttribute('href')).toBe('/questions/c');
});

it('puts a question back, and switches off', async () => {
  show();
  await screen.findByText('Which moon club won the first cup?');
  fireEvent.click(within(row('Which moon club won the first cup?')).getByRole('button', { name: 'Put back' }));
  await waitFor(() => expect(h.putQuestionBack).toHaveBeenCalledWith('a'));
  await waitFor(() => expect((screen.getByRole('button', { name: 'Switch off' }) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByRole('button', { name: 'Switch off' }));
  await waitFor(() => expect(h.switchQuestionChecker).toHaveBeenCalledWith(false));
});

it('cannot be switched on without questions known to be wrong, and says why it stopped', async () => {
  h.questionChecker.mockResolvedValue(data({ on: false, tests: 0, rounds: [{ number: 4, status: 'held', size: 20, result: null, error: 'one checker noticed only 2 of the last 20', at: '2026-12-26T21:00:00Z' }] }));
  show();
  expect(await screen.findByText(/It stopped by itself: one checker noticed only 2 of the last 20/)).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Switch on' }) as HTMLButtonElement).disabled).toBe(true);
});
