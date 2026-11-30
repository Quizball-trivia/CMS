import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { HarnessEngTask } from '@/types';

const h = vi.hoisted(() => ({ data: undefined as unknown, error: null as unknown, set: vi.fn(), toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/hooks', () => ({
  useHarnessEngineering: () => ({ data: h.data, error: h.error, isLoading: !h.data && !h.error, refetch: vi.fn() }),
  useSetEngTask: () => ({ mutate: h.set, isPending: false }),
  useHqClock: () => new Date('2026-11-30T12:00:00Z'),
  useAcceptHarnessIdea: () => ({ mutate: vi.fn(), isPending: false }),
  useRefuseHarnessIdea: () => ({ mutate: vi.fn(), isPending: false }),
  useScoutHarnessIdeas: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('sonner', () => ({ toast: h.toast }));

const { default: EngineeringPage } = await import('../engineering/page');
const { pileTasks, taskOrigin } = await import('../engineering/engineering');
const { acceptedMessage, isEngineeringStep } = await import('../content/ideas');

const task = (number: number, over: Partial<HarnessEngTask> = {}): HarnessEngTask => ({
  id: `t${number}`, number, title: `Task ${number}`, what: 'What it is and why.', prompt: `The prompt for ${number}`, ideaNumber: 8, createdBy: 'Nika', status: 'open', statusBy: null,
  createdAt: '2026-11-30T10:00:00Z', updatedAt: '2026-11-30T10:00:00Z', ...over,
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  h.data = undefined;
  h.error = null;
  h.set.mockClear();
  h.toast.success.mockClear();
  h.toast.error.mockClear();
});

it('sorts the tasks into what is waiting, what is being built and what is over', () => {
  const p = pileTasks([task(1), task(2, { status: 'doing' }), task(3, { status: 'done' }), task(4, { status: 'dropped' }), task(5)]);
  expect([p.todo.map((t) => t.number), p.doing.map((t) => t.number), p.finished.map((t) => t.number), p.done]).toEqual([[1, 5], [2], [3, 4], 1]);
  expect(pileTasks(undefined)).toEqual({ todo: [], doing: [], finished: [], done: 0 });
  expect(taskOrigin(task(1))).toBe('From idea #8, accepted by Nika');
  expect(taskOrigin(task(1, { ideaNumber: null, createdBy: null }))).toBe('Added by hand');
  expect(taskOrigin(task(1, { ideaNumber: null }))).toBe('Added by Nika');
  expect(taskOrigin(task(1, { createdBy: null }))).toBe('From idea #8');
});

it('says where an accepted idea went: to the agents, to the engineers, or both', () => {
  const eng = { valid: true, summary: 'Put a task…', action: { type: 'engineering', title: 'A mode' } };
  const order = { valid: true, summary: 'Order…', action: { type: 'order' } };
  expect(isEngineeringStep(eng)).toBe(true);
  expect(isEngineeringStep({ ...eng, valid: false })).toBe(false);
  expect(isEngineeringStep(order)).toBe(false);
  expect(acceptedMessage({ actions: [eng] }, [{ index: 0, ok: true }])).toBe('Accepted: it is on the Engineering list now');
  expect(acceptedMessage({ actions: [order, eng] }, [{ index: 0, ok: true }, { index: 1, ok: true }])).toBe('Accepted: the agents start now, and the rest is on the Engineering list');
  expect(acceptedMessage({ actions: [order] }, [{ index: 0, ok: true }])).toBe('Accepted: the agents start on it now');
  expect(acceptedMessage({ actions: [] }, [])).toBe('Accepted: kept on the list');
});

it('shows each task with its prompt, and lets someone take it, finish it or drop it', async () => {
  const writeText = vi.fn(async () => undefined);
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
  h.data = { tasks: [task(1), task(2, { status: 'doing', statusBy: 'Tazi' }), task(3, { status: 'done', statusBy: 'Nika' })] };
  render(<EngineeringPage />);

  const one = screen.getByRole('article', { name: 'Task 1: Task 1' });
  expect(within(one).getByText(/From idea #8, accepted by Nika/)).toBeTruthy();
  // The prompt is one click away, and copied whole.
  expect(within(one).queryByText('The prompt for 1')).toBeNull();
  fireEvent.click(within(one).getByRole('button', { name: /Read the prompt/ }));
  expect(within(one).getByText('The prompt for 1')).toBeTruthy();
  fireEvent.click(within(one).getByRole('button', { name: /Copy the prompt/ }));
  await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith('Prompt copied. Paste it into Claude Code.'));
  expect(writeText).toHaveBeenCalledWith('The prompt for 1');

  fireEvent.click(within(one).getByRole('button', { name: /I am doing it/ }));
  expect(h.set).toHaveBeenLastCalledWith({ id: 't1', status: 'doing' }, expect.anything());

  const two = screen.getByRole('article', { name: 'Task 2: Task 2' });
  expect(within(two).getByText('Tazi is on it')).toBeTruthy();
  fireEvent.click(within(two).getByRole('button', { name: 'Done' }));
  expect(h.set).toHaveBeenLastCalledWith({ id: 't2', status: 'done' }, expect.anything());
  fireEvent.click(within(two).getByRole('button', { name: /Drop/ }));
  expect(h.set).toHaveBeenLastCalledWith({ id: 't2', status: 'dropped' }, expect.anything());

  const three = screen.getByRole('article', { name: 'Task 3: Task 3' });
  expect(within(three).getByText('Done by Nika')).toBeTruthy();
  expect(within(three).queryByRole('button', { name: /Drop/ })).toBeNull();
  fireEvent.click(within(three).getByRole('button', { name: /Put back on the list/ }));
  expect(h.set).toHaveBeenLastCalledWith({ id: 't3', status: 'open' }, expect.anything());
});

it('opens the prompt when the browser will not copy it', async () => {
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: vi.fn(async () => Promise.reject(new Error('denied'))) } });
  h.data = { tasks: [task(1)] };
  render(<EngineeringPage />);
  fireEvent.click(screen.getByRole('button', { name: /Copy the prompt/ }));
  await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
  expect(screen.getByText('The prompt for 1')).toBeTruthy();
});

it('says so when there is nothing to build, and when the list cannot be loaded', () => {
  h.data = { tasks: [] };
  const { unmount } = render(<EngineeringPage />);
  expect(screen.getByText(/Nothing waiting/)).toBeTruthy();
  expect(screen.queryByText('Being built', { selector: 'h2' })).toBeNull();
  unmount();
  h.data = undefined;
  h.error = new Error('The server is away');
  render(<EngineeringPage />);
  expect(screen.getByRole('alert').textContent).toContain('The server is away');
});
