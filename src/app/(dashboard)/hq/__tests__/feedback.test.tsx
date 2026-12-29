import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { HarnessFeedback, HarnessFeedbackItem } from '@/types';

const h = vi.hoisted(() => ({ data: undefined as unknown, read: vi.fn() }));
vi.mock('@/hooks', () => ({
  useHarnessFeedback: () => ({ data: h.data, error: null, isLoading: !h.data, refetch: vi.fn() }),
  useReadFeedback: () => ({ mutate: h.read, isPending: false }),
  useImportFeedbackEmails: () => ({ mutate: vi.fn(), isPending: false }),
  useHqClock: () => new Date('2026-11-28T10:00:00Z'),
  useSetSeatEmail: () => ({ mutate: vi.fn(), isPending: false }),
  useRefreshAccounts: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const { default: FeedbackPage } = await import('../feedback/page');
const { safeAttachment, safeEmail, sentFrom } = await import('../feedback/feedback');

const item = (number: number, over: Partial<HarnessFeedbackItem> = {}): HarnessFeedbackItem => ({
  id: `f${number}`, number, source: 'form', category: 'feedback', message: `Message ${number}`, language: 'en', english: null, nickname: null, email: null, hasAccount: false,
  context: null, attachments: [], game: null, rating: null, locale: null, receivedAt: '2026-11-27T10:00:00Z', ...over,
});
const feedback = (items: HarnessFeedbackItem[], over: Partial<HarnessFeedback> = {}): HarnessFeedback => ({
  items, total: items.length, stats: { last7Days: items.length, last30Days: items.length, bugs: items.filter((i) => i.category === 'bug').length, translated: items.filter((i) => i.english).length }, waiting: 0, newSinceRecap: 0, recap: null, reading: false, readError: null,
  pastEmails: { running: false, scanned: 0, found: 0, added: 0, error: null, startedBy: null, finishedAt: null, possible: true },
  ...over,
});

afterEach(() => {
  cleanup();
  h.data = undefined;
  h.read.mockClear();
});

it('asks for a new recap, and not while one is being written', () => {
  h.data = feedback([item(1)]);
  const view = render(<FeedbackPage />);
  expect(screen.getByText(/No recap yet/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'New recap' }));
  expect(h.read).toHaveBeenCalledTimes(1);
  h.data = feedback([item(1)], { reading: true });
  view.rerender(<FeedbackPage />);
  expect((screen.getByRole('button', { name: 'Reading…' }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText(/reading everything for the first time/)).toBeTruthy();
});

it('filters by kind, language and words', () => {
  h.data = feedback([item(4, { category: 'idea', source: 'season3', message: 'ახალი რეჟიმი', language: 'ka' }), item(3, { category: 'rating', source: 'game', game: 'tenable', rating: 2, message: 'Too hard' }), item(2, { category: 'bug', message: 'Lento', language: 'es', english: 'Slow' }), item(1)]);
  render(<FeedbackPage />);
  expect(screen.getAllByRole('article')).toHaveLength(4);
  expect(within(screen.getByRole('article', { name: 'Feedback 3' })).getByRole('img', { name: '2 of 5 stars' })).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'translated' } });
  expect(screen.getAllByRole('article').map((a) => a.getAttribute('aria-label'))).toEqual(['Feedback 2']);
  fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'ka' } });
  expect(screen.getAllByRole('article').map((a) => a.getAttribute('aria-label'))).toEqual(['Feedback 4']);
  fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'all' } });
  fireEvent.change(screen.getByLabelText('Search the feedback'), { target: { value: 'slow' } });
  expect(screen.getAllByRole('article').map((a) => a.getAttribute('aria-label'))).toEqual(['Feedback 2']);
  fireEvent.change(screen.getByLabelText('Search the feedback'), { target: { value: 'zzz' } });
  expect(screen.getByText(/Nothing matches/)).toBeTruthy();
});

it('says which app a message came from, and leads to the visit it was sent in', () => {
  const visit = '3f0c2a52-1111-4222-8333-444455556666';
  h.data = feedback([
    item(5, { platform: 'android', category: 'bug', context: `mobile:/feedback · app 1.1.0 (12) · android 12 · Samsung Galaxy A31 · session ${visit}` }),
    item(4, { platform: 'ios' }), item(3, { platform: 'web', context: '/play' }), item(2, { context: 'mobile:/feedback' }), item(1),
  ]);
  render(<FeedbackPage />);
  const card = within(screen.getByRole('article', { name: 'Feedback 5' }));
  expect(card.getByText('Android app')).toBeTruthy();
  expect(card.getByText('Sent from: mobile:/feedback · app 1.1.0 (12) · android 12 · Samsung Galaxy A31')).toBeTruthy();
  expect(card.getByRole('link', { name: 'What they did before writing' }).getAttribute('href')).toBe(`/analytics/app-health/sessions/${visit}`);
  expect(within(screen.getByRole('article', { name: 'Feedback 2' })).getByText('Phone app')).toBeTruthy();
  const listed = (value: string) => {
    fireEvent.change(screen.getByLabelText('Sent from'), { target: { value } });
    return screen.getAllByRole('article').map((a) => a.getAttribute('aria-label')!.slice(9));
  };
  expect(listed('apps')).toEqual(['5', '4', '2']);
  expect(listed('android')).toEqual(['5']);
  expect(listed('web')).toEqual(['3']);
  // Something else after "session" is text, not a link.
  expect(sentFrom('mobile:/feedback · session ../../users')).toEqual({ text: 'mobile:/feedback · session ../../users', session: null });
});

it('never turns what a player typed into a link it should not be', () => {
  expect(safeAttachment('https://x.supabase.co/a.png')).toBe('https://x.supabase.co/a.png');
  expect(safeAttachment('javascript:alert(1)')).toBeNull();
  expect(safeAttachment('http://x.example/a.png')).toBeNull();
  expect(safeEmail('a@b.co')).toBe('a@b.co');
  expect(safeEmail('a@b.co?subject=x<script>')).toBeNull();
  expect(safeEmail('not an email')).toBeNull();
  expect(safeEmail(null)).toBeNull();
});
