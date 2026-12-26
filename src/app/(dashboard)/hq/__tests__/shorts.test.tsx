import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { toast } from 'sonner';
import { afterEach, expect, it, vi } from 'vitest';
import type { HqShort, HqShorts, HqShortVideo, ShortAsk } from '@/types';

const h = vi.hoisted(() => ({ data: undefined as unknown, add: vi.fn(), comment: vi.fn(), decide: vi.fn(), names: vi.fn(), file: vi.fn(async () => 'http://files.test/s.mp4') }));
const mutation = (sent = vi.fn()) => ({ mutateAsync: async (v: unknown) => (await sent(v)) ?? { waiting: false }, isPending: false });
vi.mock('@/hooks', () => ({
  useShorts: () => ({ data: h.data, error: null, refetch: vi.fn() }),
  useAddShortVideo: () => mutation(h.add),
  useShortSettings: () => mutation(),
  useShortCreator: () => mutation(),
  useShortNames: () => mutation(h.names),
  useCommentShort: () => mutation(h.comment),
  useTakeBackComment: () => mutation(),
  useDecideShort: () => mutation(h.decide),
  usePostedShort: () => mutation(),
  useShortFile: (_id: string, version: number) => ({ data: `http://files.test/v${version}.mp4` }),
  useShortFace: () => ({ data: undefined }),
}));
vi.mock('@/lib/shorts-api', () => ({ shortsApi: { file: h.file } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.stubGlobal('IntersectionObserver', class {
  constructor(private seen: (e: Array<{ isIntersecting: boolean }>) => void) {}
  observe() { this.seen([{ isIntersecting: true }]); }
  disconnect() {}
});
const { default: ShortsPage } = await import('../marketing/shorts/page');

const short = (over: Partial<HqShort> = {}): HqShort => ({
  id: 's1', videoId: 'abcdefghijk', videoTitle: 'Two friends play', channel: 'Made-up channel', state: 'check', at: '2026-12-25T08:00:00Z', version: 2, seconds: 31, title: 'A made-up title',
  description: 'A made-up description', why: null, faults: [], step: null, downloads: 0, postedUrl: null, versions: [{ n: 1, at: '2026-12-25T07:00:00Z', seconds: 40 }, { n: 2, at: '2026-12-25T08:00:00Z', seconds: 31 }], comments: [], ...over,
});
const video = (over: Partial<HqShortVideo> = {}): HqShortVideo => ({
  id: 'abcdefghijk', title: 'Two friends play', channel: 'Made-up channel', duration: 700, views: 59000, by: 'person', addedAt: '2026-12-25T07:00:00Z', state: 'done', doing: null, problem: null, note: null, canTry: null,
  people: [{ id: 'p1', looks: 'red hat', name: null }], names: { p1: 'Ana' }, shorts: 1, blocked: false, ...over,
});
const show = (shorts: HqShort[], videos = [video()], closed: string | null = null, asks: ShortAsk[] = []) => {
  h.data = { maker: { on: true, auto: false, perDay: 2, searchedAt: null, searchProblem: null, youtubeClosedUntil: closed, waiting: 0 }, videos, shorts, asks } satisfies HqShorts;
  render(<ShortsPage />);
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('takes a link and a wish', () => {
  show([]);
  fireEvent.change(screen.getByLabelText('YouTube link'), { target: { value: ' https://youtu.be/abcdefghijk ' } });
  fireEvent.change(screen.getByLabelText(/What do you want/), { target: { value: 'the goal' } });
  fireEvent.click(screen.getByRole('button', { name: 'Make Shorts' }));
  expect(h.add.mock.calls[0][0]).toEqual({ url: 'https://youtu.be/abcdefghijk', note: 'the goal' });
});

it('still takes links while YouTube wants a pause', () => {
  show([], [], '2026-12-25T10:30:00Z');
  expect(screen.getByText(/start by themselves after .*14:30/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText('YouTube link'), { target: { value: 'https://youtu.be/abcdefghijk' } });
  fireEvent.click(screen.getByRole('button', { name: 'Make Shorts' }));
  expect(h.add).toHaveBeenCalledOnce();
});

it('approves the version on the screen, then downloads it, also when the card has moved in the meantime', async () => {
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  let answer: (a: { waiting: boolean }) => void = () => undefined;
  h.decide.mockReturnValue(new Promise((r) => { answer = r; }));
  show([short()]);
  fireEvent.click(screen.getByRole('button', { name: 'Approve and download' }));
  expect(h.decide.mock.calls[0][0]).toEqual({ id: 's1', version: 2, state: 'approved' });
  expect(click).not.toHaveBeenCalled();
  cleanup();
  answer({ waiting: false });
  await waitFor(() => expect(click).toHaveBeenCalled());
  expect(h.file).toHaveBeenCalledWith('s1', 2, true);
});

it('does not download what the maker has not approved yet, or refused', async () => {
  h.decide.mockResolvedValueOnce({ waiting: true }).mockRejectedValueOnce(new Error('There is a newer version'));
  show([short()]);
  fireEvent.click(screen.getByRole('button', { name: 'Approve and download' }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/^Saved/)));
  fireEvent.click(screen.getByRole('button', { name: 'Approve and download' }));
  await waitFor(() => expect(toast.error).toHaveBeenCalled());
  expect(h.file).not.toHaveBeenCalled();
});

it('shows what waits for the maker, and what it refused later', () => {
  const ask = (over: Partial<ShortAsk>): ShortAsk => ({ id: 1, what: 'comment', about: 'A made-up title', text: 'shorter', by: 'Ana', at: '2026-12-25T08:00:00Z', refused: null, ...over });
  show([], [], null, [ask({}), ask({ id: 2, what: 'decide', text: 'approved', refused: 'There is a newer version' })]);
  const list = within(screen.getByRole('list', { name: 'Asked for' }));
  expect(list.getByText(/Change “shorter”/).textContent).toContain('on A made-up title. Waiting for the maker');
  expect(list.getByText(/Mark as approved/).textContent).toContain('Not done: There is a newer version');
});

it('sends a comment about the version on the screen', () => {
  show([short()]);
  fireEvent.change(screen.getByLabelText('Ask for a change'), { target: { value: 'end on his reaction' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  expect(h.comment.mock.calls[0][0]).toEqual({ id: 's1', version: 2, text: 'end on his reaction' });
});

it('lets an old version be watched, never approved or commented', () => {
  show([short()]);
  fireEvent.click(screen.getByRole('button', { name: 'v1' }));
  expect(screen.getByLabelText('A made-up title', { selector: 'video' }).getAttribute('src')).toBe('http://files.test/v1.mp4');
  expect(screen.queryByRole('button', { name: 'Approve and download' })).toBeNull();
  expect(screen.queryByLabelText('Ask for a change')).toBeNull();
});

it('cannot approve while a new version is being made', () => {
  show([short({ step: 'change', comments: [{ id: 'c1', version: 2, by: 'You', at: '2026-12-25T08:00:00Z', text: 'shorter', reply: null, state: 'waiting' }] })]);
  expect(screen.queryByRole('button', { name: 'Approve and download' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Take the comment back' })).toBeTruthy();
});

it('says why it cannot be approved while name tags are put on', () => {
  show([short({ step: 'names' })]);
  expect((screen.getByRole('button', { name: 'Approve and download' }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText(/New name tags are being put on/)).toBeTruthy();
});

it('asks who is who when nobody has said it', () => {
  show([], [video({ names: null })]);
  fireEvent.change(screen.getByLabelText('Name of: red hat'), { target: { value: 'Bo' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save names' }));
  expect(h.names.mock.calls[0][0]).toEqual({ videoId: 'abcdefghijk', names: { p1: 'Bo' } });
});

it('says why a video was refused, and a person may overrule it', () => {
  show([], [video({ state: 'refused', problem: 'This does not look like QuizBall', canTry: true, people: null })]);
  const row = screen.getByText('This does not look like QuizBall').closest('li')!;
  fireEvent.click(within(row).getByRole('button', { name: 'It is QuizBall, make them' }));
  expect(h.add.mock.calls[0][0]).toEqual({ url: 'https://www.youtube.com/watch?v=abcdefghijk', force: true });
});
