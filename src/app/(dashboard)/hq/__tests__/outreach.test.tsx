import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { HarnessOutreach } from '@/types';

const h = vi.hoisted(() => ({ data: undefined as unknown, error: null as unknown, update: vi.fn(), setInvestor: vi.fn() }));
vi.mock('@/hooks', () => ({
  useHarnessOutreach: () => ({ data: h.data, error: h.error, isLoading: !h.data && !h.error, refetch: vi.fn() }),
  useUpdateOutreach: () => ({ mutate: h.update, isPending: false }),
  useSetInvestor: () => ({ mutate: h.setInvestor, isPending: false }),
  useInvestorMessages: () => ({ data: [{ id: 'm1', direction: 'out', channel: 'email', kind: 'first', status: 'sent', to_address: 'pitch@fund.vc', subject: 'QuizBall', body: 'Hi Fund team', error: null, created_at: '2026-12-14T10:00:00Z', sent_at: '2026-12-14T10:00:00Z' }], error: null, isLoading: false }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { ApiClientError } = await import('@/services');
const { Outreach } = await import('../outreach');

const investor = (over: Partial<HarnessOutreach['investors'][number]>): HarnessOutreach['investors'][number] => ({
  id: 'i1', name: 'Games Fund', kind: 'fund', person: null, email: 'pitch@fund.vc', form_url: null, where_text: 'Cyprus', why: 'Backed Matchday.', source: 'https://fund.vc',
  status: 'contacted', channel: 'email', follow_ups: 0, first_contacted_at: '2026-12-14T10:00:00Z', last_contacted_at: '2026-12-14T10:00:00Z', next_follow_up_at: '2026-12-19T10:00:00Z',
  last_reply_at: null, reply_summary: null, note: null, created_at: '2026-12-13T10:00:00Z', stuck: false, ...over,
});
const data = (over: Partial<HarnessOutreach> = {}): HarnessOutreach => ({
  settings: { enabled: true, dailyNew: 15, followUpDays: 5, maxFollowUps: 2, forms: true, raise: 'Pre-seed', revenue: 'Ads', deckUrl: '', founder: '', highlights: '', factsUpdatedAt: null, hasFacts: true, gmail: { connected: false, address: null, checkedAt: null, error: null } },
  agentActive: true,
  blockers: ['Gmail is not connected yet.', 'No deck link yet: every email links the deck.'],
  counts: { waiting: 4, contacted: 1, answered: 1, interested: 1, declined: 0, bounced: 0, sent_today: 1, follow_ups: 0, cap: 15 },
  investors: [investor({}), investor({ id: 'i2', name: 'Courtside', status: 'interested', reply_summary: 'Wants a call on Thursday.' })],
  ...over,
});

afterEach(() => {
  cleanup();
  h.data = undefined;
  h.error = null;
  vi.clearAllMocks();
});

it('is not shown to someone who is not a founder', () => {
  h.error = new ApiClientError({ message: 'Only the founder can see investor outreach.', code: 'FORBIDDEN' } as never, 403);
  const { container } = render(<Outreach />);
  expect(container.innerHTML).toBe("");
});

it('says plainly why nothing is being sent, and lists who needs the owner first', () => {
  h.data = data();
  render(<Outreach />);
  expect(screen.getByText(/Not sending: Gmail is not connected yet\. No deck link yet/)).toBeTruthy();
  expect(screen.getByText('Wants a call on Thursday.')).toBeTruthy();
  expect(screen.getByRole('button', { name: /Needs you \(1\)/ })).toBeTruthy();
  // Everyone else is one click away.
  fireEvent.click(screen.getByRole('button', { name: /Everyone \(2\)/ }));
  expect(screen.getByText('Games Fund')).toBeTruthy();
});

it('switches outreach off, saves the deck link, and rules an investor out', () => {
  h.data = data();
  render(<Outreach />);
  fireEvent.click(screen.getByRole('button', { name: /On: switch off/ }));
  expect(h.update).toHaveBeenCalledWith({ enabled: false }, expect.anything());
  fireEvent.change(screen.getByPlaceholderText('https://…'), { target: { value: ' https://deck.example/q ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(h.update).toHaveBeenLastCalledWith({ deckUrl: 'https://deck.example/q' }, expect.anything());
  fireEvent.click(screen.getByRole('button', { name: /Everyone/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Never contact' }));
  expect(h.setInvestor).toHaveBeenCalledWith({ id: 'i1', status: 'do_not_contact' }, expect.anything());
});

it('opens the emails sent to an investor', () => {
  h.data = data({ blockers: [] });
  render(<Outreach />);
  expect(screen.getByText(/Sending on weekdays/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Everyone/ }));
  fireEvent.click(screen.getAllByRole('button', { name: /Emails/ })[0]!);
  expect(screen.getByText('Hi Fund team')).toBeTruthy();
});
