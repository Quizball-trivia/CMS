import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { getFreecrocoMock } from '@/lib/freecroco/mock';
import FreecrocoPlayersPage from '../(dashboard)/freecroco/players/page';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

beforeEach(() => vi.stubEnv('NEXT_PUBLIC_FREECROCO_MOCK', '1'));
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <FreecrocoPlayersPage />
    </QueryClientProvider>,
  );
}

const row = (name: string) => screen.getByText(name).closest('tr') as HTMLElement;

it('bans from the list with a reason and unbans, sending the reason only on a ban', async () => {
  renderPage();
  const spy = vi.spyOn(getFreecrocoMock(), 'setPlayerStatus');
  await screen.findByText('Player 2004');

  fireEvent.click(within(row('Player 2004')).getByRole('button', { name: 'Ban' }));
  fireEvent.change(await screen.findByLabelText('Reason (optional)'), { target: { value: '  bot account  ' } });
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ban player' }));
  await waitFor(() => expect(within(row('Player 2004')).getByText('Banned')).toBeTruthy());
  expect(within(row('Player 2004')).getByText('bot account')).toBeTruthy();
  expect(spy).toHaveBeenLastCalledWith('fc-2004', 'block', 'bot account');
  expect(toast.success).toHaveBeenCalledWith('Player 2004 is banned');

  fireEvent.click(within(row('Player 2004')).getByRole('button', { name: 'Unban' }));
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Unban' }));
  await waitFor(() => expect(within(row('Player 2004')).getByText('Active')).toBeTruthy());
  expect(spy).toHaveBeenLastCalledWith('fc-2004', 'unblock', null);
});
