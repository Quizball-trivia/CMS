import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { HarnessItemMark, HarnessMarks, HarnessShelfItem } from '@/types';

const h = vi.hoisted(() => ({ marks: vi.fn(), setMark: vi.fn(), settleMark: vi.fn(), gameItems: vi.fn() }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: h }));
vi.mock('@/services', () => ({ apiClient: {}, ApiClientError: class extends Error {} }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { MarkedBad, MarkItem, said, TeamMarks } = await import('../content/marks');
const { useHarnessGameItems } = await import('@/hooks/use-harness');

// Invented questions only.
const mark = (over: Partial<HarnessItemMark> = {}): HarnessItemMark => ({ mark: 'bad', reasons: ['easy'], note: '', by: 'Tester', at: '2026-12-24T10:00:00Z', mine: true, ...over });
const item = (over: Partial<HarnessShelfItem> = {}): HarnessShelfItem => ({
  id: 'q1', title: 'Which moon is green?', lines: [{ text: 'The green one', mark: 'right' }], tags: ['easy'], missing: [], madeBy: '', madeAt: null, live: true, sources: [], note: '', marks: [], ...over,
});
const marks = (over: Partial<HarnessMarks> = {}): HarnessMarks => ({
  reasons: { good: {}, bad: {} }, makers: [{ game: 'moon', madeBy: 'A script', good: 4, bad: 3, why: [{ reason: 'easy', n: 2 }, { reason: 'given_away', n: 1 }] }],
  marks: [{ ...mark({ note: 'Everybody knows' }), id: 'm1', game: 'moon', shelf: 'days', itemId: 'q1', title: 'Which moon is green?', lines: [{ text: 'The green one', mark: 'right' }], madeBy: 'A script', settledBy: null }], open: { moon: 1, gone: 2 }, ...over,
});
const show = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

beforeEach(() => {
  h.marks.mockReset().mockResolvedValue(marks());
  h.setMark.mockReset().mockImplementation((_game: string, _shelf: string, b: { itemId: string; mark: 'good' | 'bad' | null; reasons: string[]; note: string }) =>
    Promise.resolve({ itemId: b.itemId, marks: b.mark ? [mark({ mark: b.mark, reasons: b.reasons, note: b.note })] : [] }));
  h.settleMark.mockReset().mockResolvedValue({ id: 'm1', settledBy: 'Tester' });
});
afterEach(cleanup);

it('saves with one press, as the item reads now, with who makes it', async () => {
  show(<MarkItem game="moon" shelf="days" item={item()} maker="A script" />);
  expect(screen.queryByText('Why?')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Bad' }));
  await waitFor(() => expect(h.setMark).toHaveBeenCalledWith('moon', 'days', { itemId: 'q1', mark: 'bad', reasons: [], note: '', title: 'Which moon is green?', lines: [{ text: 'The green one', mark: 'right' }], tags: ['easy'], madeBy: 'A script' }));
});

it('adds and removes reasons, keeps the note, and takes a mark back', async () => {
  show(<MarkItem game="moon" shelf="days" item={item({ marks: [mark({ note: 'Everybody knows' })] })} maker="" />);
  fireEvent.click(screen.getByRole('button', { name: 'Boring' }));
  await waitFor(() => expect(h.setMark).toHaveBeenLastCalledWith('moon', 'days', expect.objectContaining({ mark: 'bad', reasons: ['easy', 'boring'], note: 'Everybody knows' })));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Too easy' }).hasAttribute('disabled')).toBe(false));
  fireEvent.click(screen.getByRole('button', { name: 'Too easy' }));
  await waitFor(() => expect(h.setMark).toHaveBeenLastCalledWith('moon', 'days', expect.objectContaining({ reasons: ['boring'] })));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Bad' }).hasAttribute('disabled')).toBe(false));
  fireEvent.click(screen.getByRole('button', { name: 'Bad' }));
  await waitFor(() => expect(h.setMark).toHaveBeenLastCalledWith('moon', 'days', expect.objectContaining({ mark: null })));
});

it('goes by the saved word until the list shows it, then by the list, also when the mark is gone there', async () => {
  const page = (marks: HarnessItemMark[]) => ({ items: [item({ marks })], total: 1, groups: [] });
  // A colleague's mark, which the answer to a save writes with its fields in another order.
  const theirs = mark({ mark: 'good', reasons: [], by: 'Colleague', mine: false });
  h.gameItems.mockReset().mockResolvedValue(page([theirs]));
  h.setMark.mockResolvedValue({ itemId: 'q1', marks: [Object.fromEntries(Object.entries(theirs).reverse()), mark({ reasons: [] })] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function List() {
    const { data } = useHarnessGameItems('moon', 'days', {});
    return <>{data?.pages.flatMap((p) => p.items).map((i) => <MarkItem key={i.id} game="moon" shelf="days" item={i} maker="" />)}</>;
  }
  render(<QueryClientProvider client={client}><List /></QueryClientProvider>);
  const bad = () => screen.getByRole('button', { name: 'Bad' }).getAttribute('aria-pressed');
  await screen.findByRole('button', { name: 'Bad' });
  // A read that began before the save, and answers after it, does not bring the old word back.
  let late: () => void = () => undefined;
  h.gameItems.mockReturnValueOnce(new Promise((ok) => { late = () => ok(page([theirs])); }));
  void client.refetchQueries();
  await waitFor(() => expect(h.gameItems).toHaveBeenCalledTimes(2));
  fireEvent.click(screen.getByRole('button', { name: 'Bad' }));
  await waitFor(() => expect(bad()).toBe('true'));
  late();
  await new Promise((r) => setTimeout(r, 20));
  expect(bad()).toBe('true');
  // Taken back in another tab.
  await client.refetchQueries();
  await waitFor(() => expect(bad()).toBe('false'));
});

it('keeps a note begun while an empty one is being saved', async () => {
  let answer: () => void = () => undefined;
  h.setMark.mockReturnValue(new Promise((ok) => { answer = () => ok({ itemId: 'q1', marks: [mark()] }); }));
  show(<MarkItem game="moon" shelf="days" item={item({ marks: [mark({ note: 'Old' })] })} maker="" />);
  fireEvent.click(screen.getByRole('button', { name: 'Change your note' }));
  const box = () => screen.getByRole('textbox', { name: 'Your note' }) as HTMLInputElement;
  fireEvent.change(box(), { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(h.setMark).toHaveBeenCalled());
  fireEvent.change(box(), { target: { value: 'New' } });
  answer();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save' }).hasAttribute('disabled')).toBe(false));
  expect(box().value).toBe('New');
});

it('keeps what is typed while a note is being saved', async () => {
  let answer: () => void = () => undefined;
  h.setMark.mockReturnValue(new Promise((ok) => { answer = () => ok({ itemId: 'q1', marks: [mark({ note: 'Greek' })] }); }));
  show(<MarkItem game="moon" shelf="days" item={item({ marks: [mark()] })} maker="" />);
  fireEvent.click(screen.getByRole('button', { name: 'Add a note' }));
  const box = () => screen.getByRole('textbox', { name: 'Your note' }) as HTMLInputElement;
  fireEvent.change(box(), { target: { value: 'Greek' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(h.setMark).toHaveBeenCalled());
  fireEvent.change(box(), { target: { value: 'Greek is wrong' } });
  answer();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save' }).hasAttribute('disabled')).toBe(false));
  expect(box().value).toBe('Greek is wrong');
});

it('takes a note', async () => {
  show(<MarkItem game="moon" shelf="days" item={item({ marks: [mark()] })} maker="" />);
  fireEvent.click(screen.getByRole('button', { name: 'Add a note' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Your note' }), { target: { value: ' Ask about the red one ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(h.setMark).toHaveBeenCalledWith('moon', 'days', expect.objectContaining({ mark: 'bad', reasons: ['easy'], note: 'Ask about the red one' })));
});

it('keeps the mark it just saved while the list still shows the old one, and asks which language is wrong', async () => {
  show(<MarkItem game="moon" shelf="days" item={item({ marks: [mark({ reasons: [] })] })} maker="" />);
  expect(screen.getByRole('group', { name: 'Which moon is green?' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Bad translation' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Bad translation' }).getAttribute('aria-pressed')).toBe('true'));
  // The note opens by itself, and the answer to the first save does not close what is being typed.
  const box = screen.getByPlaceholderText('Which language, and what should it say?');
  fireEvent.change(box, { target: { value: 'Greek' } });
  fireEvent.click(screen.getByRole('button', { name: 'Boring' }));
  await waitFor(() => expect(h.setMark).toHaveBeenLastCalledWith('moon', 'days', expect.objectContaining({ reasons: ['language', 'boring'], note: '' })));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Boring' }).hasAttribute('disabled')).toBe(false));
  expect((screen.getByRole('textbox', { name: 'Your note' }) as HTMLInputElement).value).toBe('Greek');
});

it('shows what others said, and nothing on a server that keeps no marks', () => {
  expect(said(mark({ by: 'Second', reasons: ['easy', 'given_away'], note: 'Look at the title' }))).toBe('Second: bad, too easy, gives the answer away. “Look at the title”');
  show(<MarkItem game="moon" shelf="days" item={item({ marks: [mark({ mine: false, by: 'Second' })] })} maker="" />);
  expect(screen.getByText('Second: bad, too easy.')).toBeTruthy();
  cleanup();
  const { container } = show(<MarkItem game="moon" shelf="days" item={item({ marks: undefined })} maker="" />);
  expect(container.textContent).toBe('');
});

it('says how each maker does, and lets somebody deal with a bad one', async () => {
  show(<TeamMarks game="moon" />);
  const row = (await screen.findByText('A script')).closest('li')!;
  expect(within(row).getByText('Mostly: too easy (2), gives the answer away (1)')).toBeTruthy();
  expect(screen.getByText('Tester: bad, too easy. “Everybody knows”')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Dealt with' }));
  await waitFor(() => expect(h.settleMark).toHaveBeenCalledWith('m1', true));
});

it('names the games where something still waits', async () => {
  const open = vi.fn();
  show(<MarkedBad names={new Map([['moon', 'Moon Quiz']])} onOpen={open} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Moon Quiz (1)' }));
  expect(open).toHaveBeenCalledWith('moon');
});
