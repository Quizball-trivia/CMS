import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { toast } from 'sonner';
import { afterEach, expect, it, vi } from 'vitest';
import type { HqShort, HqShorts, HqShortVideo, ShortAccount, ShortAsk, ShortPost, ShortsSocial, ShortVisits } from '@/types';

const h = vi.hoisted(() => ({ data: undefined as unknown, add: vi.fn(), comment: vi.fn(), decide: vi.fn(), names: vi.fn(), post: vi.fn(), unpost: vi.fn(), posted: vi.fn(), settings: vi.fn(), visits: [] as unknown, file: vi.fn(async () => 'http://files.test/s.mp4') }));
const mutation = (sent = vi.fn()) => ({ mutateAsync: async (v: unknown) => (await sent(v)) ?? { waiting: false }, isPending: false });
vi.mock('@/hooks', () => ({
  useShorts: () => ({ data: h.data, error: null, refetch: vi.fn() }),
  useAddShortVideo: () => mutation(h.add),
  useShortSettings: () => mutation(h.settings),
  useShortCreator: () => mutation(),
  useShortNames: () => mutation(h.names),
  useCommentShort: () => mutation(h.comment),
  useTakeBackComment: () => mutation(),
  useDecideShort: () => mutation(h.decide),
  usePostShort: () => mutation(h.post),
  useUnpostShort: () => mutation(h.unpost),
  usePostedShort: () => mutation(h.posted),
  useShortVisits: () => ({ data: h.visits, error: null }),
  useShortFile: (_id: string, version: number) => ({ data: `http://files.test/v${version}.mp4` }),
  useShortFace: () => ({ data: undefined }),
}));
vi.mock('@/lib/shorts-api', () => ({ shortsApi: { file: h.file } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.stubGlobal('IntersectionObserver', class {
  constructor(private seen: (e: Array<{ isIntersecting: boolean }>) => void) {}
  observe() { this.seen([{ isIntersecting: true }]); }
  unobserve() {}
  disconnect() {}
});
const { default: ShortsPage } = await import('../marketing/shorts/page');
const { default: PostsPage } = await import('../marketing/shorts/posts/page');

const short = (over: Partial<HqShort> = {}): HqShort => ({
  id: 's1', videoId: 'abcdefghijk', videoTitle: 'Two friends play', channel: 'Made-up channel', state: 'check', at: '2026-12-25T08:00:00Z', version: 2, seconds: 31, title: 'A made-up title',
  description: 'A made-up description', why: null, faults: [], step: null, downloads: 0, postedUrl: null, versions: [{ n: 1, at: '2026-12-25T07:00:00Z', seconds: 40 }, { n: 2, at: '2026-12-25T08:00:00Z', seconds: 31 }], comments: [], ...over,
});
const video = (over: Partial<HqShortVideo> = {}): HqShortVideo => ({
  id: 'abcdefghijk', title: 'Two friends play', channel: 'Made-up channel', duration: 700, views: 59000, by: 'person', addedAt: '2026-12-25T07:00:00Z', state: 'done', doing: null, problem: null, note: null, canTry: null,
  people: [{ id: 'p1', looks: 'red hat', name: null }], names: { p1: 'Ana' }, shorts: 1, blocked: false, ...over,
});
const page = (shorts: HqShort[], videos: HqShortVideo[], closed: string | null, asks: ShortAsk[], social?: ShortsSocial) => ({ maker: { on: true, auto: false, perDay: 2, searchedAt: null, searchProblem: null, youtubeClosedUntil: closed, waiting: 0 }, videos, shorts, asks, social } satisfies HqShorts);
const show = (shorts: HqShort[], videos = [video()], closed: string | null = null, asks: ShortAsk[] = [], social?: ShortsSocial, Page = ShortsPage) => {
  h.data = page(shorts, videos, closed, asks, social);
  return render(<Page />);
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

const account = (network: ShortAccount['network'], over: Partial<ShortAccount> = {}): ShortAccount => ({ network, byItself: network !== 'tiktok', connected: network !== 'tiktok', name: 'Made-up account', problem: null, link: `https://quizball.io/?utm_source=${network}`, ...over });
const social = (over: Partial<ShortsSocial> = {}): ShortsSocial => ({ on: true, times: ['13:00', '19:00'], accounts: [account('youtube'), account('instagram'), account('facebook', { connected: false }), account('tiktok')], totals: { youtube: { posts: 0 }, instagram: { posts: 0 }, facebook: { posts: 0 }, tiktok: { posts: 0 } }, days: [], ...over });
const posted = (over: Partial<ShortPost> = {}): ShortPost => ({ state: 'posted', at: '2026-12-25T09:00:00Z', by: 'Ana', url: 'https://www.youtube.com/shorts/abc', problem: null, stats: { views: 1200 }, statsAt: null, byHand: false, now: false, settling: false, ...over });

it('approves and puts it in the line of every connected account, and only when it was approved', async () => {
  h.decide.mockRejectedValueOnce(new Error('There is a newer version')).mockResolvedValueOnce({ waiting: false });
  show([short()], undefined, null, [], social());
  fireEvent.click(screen.getByRole('button', { name: 'Approve and post' }));
  await waitFor(() => expect(toast.error).toHaveBeenCalled());
  expect(h.post).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Approve and post' }));
  await waitFor(() => expect(h.post).toHaveBeenCalledWith({ id: 's1', version: 2, networks: ['youtube', 'instagram'], now: false, looked: {} }));
});

it('approves and posts also when the maker is slow, and leaves out where it may be out already', async () => {
  h.decide.mockResolvedValueOnce({ waiting: true });
  show([short({ posts: { youtube: posted({ state: 'unsure', url: null, stats: null }) } })], undefined, null, [], social());
  fireEvent.click(screen.getByRole('button', { name: 'Approve and post' }));
  await waitFor(() => expect(h.post).toHaveBeenCalledWith({ id: 's1', version: 2, networks: ['instagram'], now: false, looked: {} }));
});

it('offers no posting while no account is connected', () => {
  show([short()], undefined, null, [], social({ accounts: [account('youtube', { connected: false }), account('tiktok')] }));
  expect(screen.queryByRole('button', { name: 'Approve and post' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Approve and download' })).toBeTruthy();
});

it('never ticks a network by itself where the Short may be out already', () => {
  show([short({ state: 'approved', posts: { youtube: posted({ state: 'unsure', url: null, stats: null, problem: 'No clear answer' }) } })], undefined, null, [], social());
  expect((screen.getByRole('checkbox', { name: 'YouTube' }) as HTMLInputElement).checked).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Post now' }));
  expect(h.post.mock.calls[0][0]).toEqual({ id: 's1', version: 2, networks: ['instagram'], now: true, looked: {} });
  fireEvent.click(screen.getByRole('checkbox', { name: 'YouTube' }));
  fireEvent.click(screen.getByRole('button', { name: 'Post now' }));
  expect(h.post.mock.calls[1][0]).toMatchObject({ networks: ['youtube', 'instagram'], looked: { youtube: '2026-12-25T09:00:00Z' } });
  expect((screen.getByRole('checkbox', { name: 'YouTube' }) as HTMLInputElement).checked).toBe(false);
});

it('offers no second try while the network is still looking at the first', () => {
  show([short({ state: 'approved', posts: { youtube: posted({ state: 'unsure', stats: null, problem: 'It is still looking at it', settling: true }) } })], undefined, null, [], social());
  expect(screen.queryByRole('checkbox', { name: 'YouTube' })).toBeNull();
  expect(screen.queryByText(/post it again/)).toBeNull();
});

it('forgets a tick when the Short was tried again since', () => {
  const at = (when: string) => [short({ state: 'approved' as const, posts: { youtube: posted({ state: 'unsure', url: null, stats: null, problem: 'No clear answer', at: when }) } })];
  const { rerender } = show(at('2026-12-25T09:00:00Z'), undefined, null, [], social());
  const ticked = () => (screen.getByRole('checkbox', { name: 'YouTube' }) as HTMLInputElement).checked;
  fireEvent.click(screen.getByRole('checkbox', { name: 'YouTube' }));
  expect(ticked()).toBe(true);
  h.data = page(at('2026-12-25T10:00:00Z'), [video()], null, [], social());
  rerender(<ShortsPage />);
  expect(ticked()).toBe(false);
});

it('takes the link of a post a person made, and knows whose it is', () => {
  show([short({ state: 'approved' })], undefined, null, [], social());
  const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
  const field = screen.getByLabelText(/Posted it yourself/);
  fireEvent.change(field, { target: { value: 'https://nottiktok.com/@a/video/1' } });
  expect(save.disabled).toBe(true);
  fireEvent.change(field, { target: { value: ' https://www.tiktok.com/@a/video/1 ' } });
  fireEvent.click(save);
  expect(h.posted.mock.calls[0][0]).toEqual({ id: 's1', network: 'tiktok', url: 'https://www.tiktok.com/@a/video/1' });
});

it('shows what all posts brought, also of Shorts no longer on the page, and says when a network gives no number', () => {
  h.visits = [{ network: 'youtube', link: 'profile', visitors: 40, players: 25, accounts: 6 }, { network: 'facebook', link: 's1', visitors: 7, players: 3, accounts: 1 }] satisfies ShortVisits[];
  const totals = { youtube: { posts: 420, views: 1500 }, instagram: { posts: 0 }, facebook: { posts: 0 }, tiktok: { posts: 1 } };
  show([short({ state: 'approved', posts: { youtube: posted() } })], undefined, null, [], social({ totals }), PostsPage);
  const row = (name: string) => within(within(screen.getAllByRole('table')[0]).getByRole('rowheader', { name }).closest('tr')!).getAllByRole('cell').map((c) => c.textContent);
  expect(row('YouTube')).toEqual(['420', '1,500', '–', '–', '–', '–', '40', '25', '6']);
  expect(row('TikTok').slice(0, 2)).toEqual(['1', '–']);
});

it('saves the posting times in order, each once', () => {
  show([], [], null, [], social(), PostsPage);
  fireEvent.click(screen.getByRole('button', { name: 'Add a time' }));
  fireEvent.change(screen.getByLabelText('Posting time 3'), { target: { value: '09:30' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(h.settings.mock.calls[0][0]).toEqual({ times: ['09:30', '13:00', '19:00'] });
});

it('lets a schedule go that the maker took later, so that a newer one is shown', async () => {
  h.settings.mockResolvedValueOnce({ waiting: true });
  const { rerender } = show([], [], null, [], social(), PostsPage);
  const first = () => (screen.getByLabelText('Posting time 1') as HTMLInputElement).value;
  const now = (times: string[]) => {
    h.data = page([], [], null, [], social({ times }));
    rerender(<PostsPage />);
  };
  fireEvent.change(screen.getByLabelText('Posting time 1'), { target: { value: '14:00' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(toast.success).toHaveBeenCalled());
  now(['13:00', '19:00']);
  expect(first()).toBe('14:00');
  now(['14:00', '19:00']);
  now(['15:00', '19:00']);
  expect(first()).toBe('15:00');
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
});
