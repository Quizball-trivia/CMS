import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { QuestionChecker } from '@/types';

const h = vi.hoisted(() => ({ questionChecker: vi.fn(), switchQuestionChecker: vi.fn(), putQuestionBack: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: h }));
vi.mock('@/services', () => ({ apiClient: {} }));
vi.mock('sonner', () => ({ toast }));
const { QuestionCheckerPage, changedAnswers, runLine } = await import('../content/question-checker');

// Invented questions.
const OPTIONS = ['Crater City', 'Dust United', 'Orbit Town', 'Rover FC'];
const night = { day: '2026-12-26', asked: 36, off: 1, back: 1, planted: 4, codex: 4, claude: 1, stopped: null, failed: 0, error: null };
const data = (over: Partial<QuestionChecker> = {}): QuestionChecker => ({
  on: true, state: 'running', why: null, repairer: true, perNight: 360, offPerNight: 20, total: 15000, asked: 3600, tests: 85,
  counts: { off: 2, person: 1, doubts: 3, repaired: 1 }, noticed: { planted: 40, codex: 40, claude: 10, least: 0.3 },
  nights: [night, { ...night, day: '2026-12-25', asked: 0, off: 0, back: 0, planted: 0, failed: 2, error: 'no account' }],
  off: [
    { id: 'a', prompt: 'Which moon club won the first cup?', category: 'Moon League', reason: 'Codex: more than one answer is right', at: '2026-12-26T21:10:00Z', repair: 'failed', note: 'It keeps changing' },
    { id: 'b', prompt: 'Which star club won the first cup?', category: 'Star League', reason: 'Claude: gave another answer', at: '2026-12-26T21:20:00Z', repair: 'proposed', note: null },
  ],
  doubts: [
    { id: 'c', prompt: 'Who scored on Mars?', category: 'Moon League', reason: 'Claude: no longer true', at: '2026-12-26T21:30:00Z', partly: false },
    { id: 'e', prompt: null, category: 'Moon League', reason: null, at: '2026-12-26T21:30:00Z', partly: false },
    { id: 'f', prompt: 'Who scored on Venus?', category: 'Moon League', reason: 'Codex: gave another answer', at: '2026-12-26T21:30:00Z', partly: true },
  ],
  repaired: [{ id: 'd', before: { prompt: 'Who won?', options: OPTIONS, right: 0 }, after: { prompt: 'Who won in 2041?', options: OPTIONS, right: 1 }, category: 'Moon League', note: 'The year was missing', source: 'https://moon', at: '2026-12-26T22:00:00Z' }],
  ...over,
});
const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } })}><QuestionCheckerPage /></QueryClientProvider>);
const row = (text: string) => screen.getByText(text).closest('div.flex')! as HTMLElement;
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const confirm = async (name: string) => fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name }));

beforeEach(() => {
  h.questionChecker.mockReset().mockResolvedValue(data());
  h.switchQuestionChecker.mockReset().mockResolvedValue({ on: false });
  h.putQuestionBack.mockReset().mockResolvedValue({ id: 'a', left: null });
  toast.error.mockReset(); toast.success.mockReset(); toast.warning.mockReset();
});
afterEach(cleanup);

it('says how far it is, what is out, where each repair stands and how each checker does', async () => {
  show();
  expect(await screen.findByText('3,600')).toBeTruthy();
  expect(screen.getByText('Of 15,000, about 32 nights left')).toBeTruthy();
  // One good checker must not hide a blind one.
  expect(screen.getByText('Codex 100%, Claude 25%')).toBeTruthy();
  expect(within(row('Which moon club won the first cup?')).getByText('Not repaired, a person has to look')).toBeTruthy();
  expect(within(row('Which star club won the first cup?')).getByText('Repaired, waits for both checkers')).toBeTruthy();
  expect(screen.getByText('Who won in 2041?')).toBeTruthy();
  expect(screen.getByText('Right answer: Dust United, before: Crater City')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Who scored on Mars?' }).getAttribute('href')).toBe('/questions/c');
  expect(screen.getByRole('link', { name: 'No English text' }).getAttribute('href')).toBe('/questions/e');
  expect(screen.getByText('2 rounds came to nothing: no account')).toBeTruthy();
  expect(screen.getByText(/It does not read questions with a picture/)).toBeTruthy();
});

it('says whether it really runs', () => {
  expect(runLine({ state: 'running', why: null })).toMatchObject({ bad: false });
  expect(runLine({ state: 'waiting', why: 'all agents are paused' })).toEqual({ title: 'On, but nothing runs', why: 'all agents are paused', bad: true });
  expect(runLine({ state: 'failing', why: 'no account' }).title).toMatch(/came to nothing/);
  expect(runLine({ state: 'stopped', why: 'one is blind' }).title).toBe('Off: it stopped by itself');
  expect(runLine({ state: 'off', why: null })).toEqual({ title: 'Off', why: null, bad: false });
});

it('says what a repair changed besides the words', () => {
  const text = { prompt: 'Who?', options: OPTIONS, right: 1 };
  expect(changedAnswers(text, { ...text, prompt: 'Who then?' })).toBeNull();
  expect(changedAnswers(text, { ...text, options: ['Crater City', 'Dust United', 'Orbit Town', 'Comet'] })).toBe('Options now: Crater City, Dust United, Orbit Town, Comet. Before: Crater City, Dust United, Orbit Town, Rover FC. Right answer: Dust United');
});

it('asks before it puts a question back, and says that one is right', async () => {
  show();
  await screen.findByText('Which moon club won the first cup?');
  fireEvent.click(within(row('Which moon club won the first cup?')).getByRole('button', { name: 'Put back' }));
  expect(h.putQuestionBack).not.toHaveBeenCalled();
  await confirm('Cancel');
  expect(h.putQuestionBack).not.toHaveBeenCalled();
  fireEvent.click(within(row('Which moon club won the first cup?')).getByRole('button', { name: 'Put back' }));
  await confirm('Put back');
  await waitFor(() => expect(h.putQuestionBack).toHaveBeenCalledWith('a'));
  await waitFor(() => expect(button('Switch off').disabled).toBe(false));
  // A question that cannot be read is corrected first.
  expect(screen.getAllByRole('button', { name: 'It is right' })).toHaveLength(1);
  fireEvent.click(button('It is right'));
  await confirm('It is right');
  await waitFor(() => expect(h.putQuestionBack).toHaveBeenLastCalledWith('c'));
  await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(2));
  // One somebody published again by hand: what is still off comes back too, and what could not is said.
  h.putQuestionBack.mockResolvedValue({ id: 'f', left: 'the old text is still there in Spanish' });
  await waitFor(() => expect(button('Put back everywhere').disabled).toBe(false));
  fireEvent.click(button('Put back everywhere'));
  await confirm('Put back everywhere');
  await waitFor(() => expect(toast.warning).toHaveBeenCalledWith('Saved, but the old text is still there in Spanish.', expect.anything()));
  expect(toast.success).toHaveBeenCalledTimes(2);
});

it('asks before it switches off, locks the buttons meanwhile and says when it is refused', async () => {
  let refuse: (e: Error) => void = () => undefined;
  h.switchQuestionChecker.mockReturnValue(new Promise((_, no) => { refuse = no; }));
  show();
  await screen.findByText('Which moon club won the first cup?');
  fireEvent.click(button('Switch off'));
  await confirm('Switch off');
  await waitFor(() => expect(h.switchQuestionChecker).toHaveBeenCalledWith(false));
  await waitFor(() => expect(button('It is right').disabled).toBe(true));
  refuse(new Error('Only a founder can switch it'));
  await waitFor(() => expect(toast.error).toHaveBeenCalled());
});

it('cannot be switched on without questions known to be wrong, and says why it stopped', async () => {
  h.questionChecker.mockResolvedValue(data({ on: false, state: 'stopped', why: 'one checker noticed only 2 of the last 20', tests: 0 }));
  show();
  expect((await screen.findByRole('alert')).textContent).toBe('one checker noticed only 2 of the last 20');
  expect(button('Switch on').disabled).toBe(true);
});

it('says that a list is empty or cut, and that it could not load', async () => {
  h.questionChecker.mockResolvedValue(data({ off: [], doubts: [], nights: [], counts: { off: 0, person: 0, doubts: 0, repaired: 1200 }, noticed: { planted: 0, codex: 0, claude: 0, least: 0.3 } }));
  show();
  expect(await screen.findByText('1 of 1,200 shown.')).toBeTruthy();
  expect(screen.getAllByText('None.')).toHaveLength(2);
  expect(screen.getByText('Not yet')).toBeTruthy();
  cleanup();
  h.questionChecker.mockReset().mockRejectedValue(new Error('down'));
  show();
  expect(await screen.findByRole('button', { name: /try again|retry/i }, { timeout: 4000 })).toBeTruthy();
});
