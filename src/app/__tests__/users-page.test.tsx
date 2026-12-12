import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { apiClient } from '@/services/api-client';
import UsersPage from '../(dashboard)/users/page';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/services/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/api-client')>();
  return { ...actual, apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } };
});

// No `tickets` field: this is what the backend returns once ticket support is removed.
const user = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ada@example.test',
  nickname: 'Ada',
  country: 'GB',
  avatar_url: null,
  total_xp: 1200,
  level: 7,
  rp: 1500,
  tier: 'Gold',
  placement_status: 'placed',
  coins: 100,
  created_at: '2026-01-01T00:00:00.000Z',
  is_banned: false,
};

beforeEach(() => {
  vi.mocked(apiClient.get).mockResolvedValue({ items: [user], page: 1, limit: 25, total: 1, totalPages: 1 });
  vi.mocked(apiClient.post).mockResolvedValue({ applied: true, wallet: { coins: 250 }, inventoryApplied: [] });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <UsersPage />
    </QueryClientProvider>,
  );
}

it('renders a user without a tickets field and shows no tickets column', async () => {
  renderPage();
  const row = (await screen.findByText('Ada')).closest('tr') as HTMLElement;
  expect(within(row).getByText('1,200')).toBeTruthy();
  expect(within(row).getByText('100')).toBeTruthy();
  expect(screen.queryByRole('columnheader', { name: /tickets/i })).toBeNull();
  expect(screen.getAllByRole('columnheader')).toHaveLength(8);
});

it('saves a coin change as a coins-only adjustment with no ticketsDelta', async () => {
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
  const dialog = await screen.findByRole('dialog');
  expect(within(dialog).queryByText(/ticket/i)).toBeNull();
  expect(within(dialog).queryByRole('button', { name: /reset window/i })).toBeNull();

  const coinsInput = within(dialog).getByText('Coins').closest('div')!.querySelector('input')!;
  fireEvent.change(coinsInput, { target: { value: '250' } });
  fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'support grant' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

  await waitFor(() => expect(apiClient.post).toHaveBeenCalledTimes(1));
  const [path, body] = vi.mocked(apiClient.post).mock.calls[0];
  expect(path).toBe('/store/admin/adjustments');
  expect(body).toMatchObject({ userId: user.id, coinsDelta: 150, reason: 'support grant' });
  expect(body).not.toHaveProperty('ticketsDelta');
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Updated Ada'));
});

it('leaves the wallet endpoint alone when only XP changes', async () => {
  vi.mocked(apiClient.patch).mockResolvedValue({});
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
  const dialog = await screen.findByRole('dialog');

  const xpInput = within(dialog).getByText('XP').closest('div')!.querySelector('input')!;
  fireEvent.change(xpInput, { target: { value: '2000' } });
  fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'event correction' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

  await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
  expect(apiClient.post).not.toHaveBeenCalled();
});
