import { cleanup, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import FreecrocoDeliveriesPage from '../(dashboard)/freecroco/deliveries/page';

const h = vi.hoisted(() => ({ role: 'admin' }));
vi.mock('@/providers', () => ({ useAuth: () => ({ user: { role: h.role } }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }));

beforeEach(() => vi.stubEnv('NEXT_PUBLIC_FREECROCO_MOCK', '1'));
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FreecrocoDeliveriesPage />
    </QueryClientProvider>,
  );
}

it('offers Resend to admins on dead deliveries only', async () => {
  h.role = 'admin';
  renderPage();
  await within(await screen.findByRole('table')).findAllByText('Failed');
  const dead = within(screen.getByRole('table')).getAllByText('Failed').length;
  expect(screen.getAllByRole('button', { name: /Resend/ })).toHaveLength(dead);
});
