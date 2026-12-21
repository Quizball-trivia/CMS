import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getFreecrocoMock } from '@/lib/freecroco/mock';
import { addDays, formatDay, georgiaToday } from '@/lib/td/georgia';
import FreecrocoCalendarPage from '../(dashboard)/freecroco/calendar/page';

const toast = vi.hoisted(() => ({ success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

beforeEach(() => vi.stubEnv('NEXT_PUBLIC_FREECROCO_MOCK', '1'));
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  Object.values(toast).forEach((fn) => fn.mockClear());
});

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <FreecrocoCalendarPage />
    </QueryClientProvider>,
  );
  return client;
}

async function editTomorrow(value: string) {
  const day = addDays(georgiaToday(), 1);
  fireEvent.click(await screen.findByLabelText(formatDay(day)));
  fireEvent.change(await screen.findByLabelText("Pick 'em override"), { target: { value } });
  fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
}

it('edits a day override, keeps it through a stale conflict, then saves', async () => {
  const day = addDays(georgiaToday(), 1);
  renderPage();
  fireEvent.click(await screen.findByLabelText(formatDay(day)));
  fireEvent.change(await screen.findByLabelText("Pick 'em override"), { target: { value: '0' } });
  fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

  const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
  expect(save.disabled).toBe(false);
  expect(screen.getAllByText('1 pending').length).toBeGreaterThan(0);

  getFreecrocoMock().simulateOtherEditor();
  fireEvent.click(save);
  await waitFor(() => expect(toast.warning).toHaveBeenCalledWith(expect.stringMatching(/pending changes were kept/)));
  expect(screen.getAllByText('1 pending').length).toBeGreaterThan(0);

  await waitFor(() => expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Saved 1 change'));
});

it('keeps the version the draft started from when the user changes month', async () => {
  renderPage();
  const mock = getFreecrocoMock();
  const putSpy = vi.spyOn(mock, 'putCalendar');
  await editTomorrow('2');
  const pinned = (await mock.getCalendar('2000-01-01', '2000-01-02')).version;

  mock.simulateOtherEditor();
  fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));

  // The month now shown is newer than the draft: saving is blocked until the user reloads and reviews.
  await screen.findByText(/The calendar changed after you started editing/);
  const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  fireEvent.click(save);
  expect(putSpy).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Reload and review' }));
  await waitFor(() => expect(screen.queryByText(/The calendar changed after you started editing/)).toBeNull());
  await waitFor(() => expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Saved 1 change'));
  expect(putSpy.mock.calls[0][0].version).toBe(pinned + 1);
});

it('locks editing while a save is on its way, so nothing typed meanwhile is dropped', async () => {
  renderPage();
  await editTomorrow('5');
  const day = addDays(georgiaToday(), 1);

  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await screen.findByText('Saving…');
  fireEvent.click(screen.getByLabelText(formatDay(day)));
  expect(((await screen.findByLabelText("Pick 'em override")) as HTMLInputElement).disabled).toBe(true);

  await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Saved 1 change'));
  await waitFor(() => expect(((screen.getByLabelText("Pick 'em override")) as HTMLInputElement).disabled).toBe(false));
});

it('refuses to rebase onto ranges that never agree: the old edit cannot be saved over a change it never saw', async () => {
  renderPage();
  const mock = getFreecrocoMock();
  const putSpy = vi.spyOn(mock, 'putCalendar');
  await editTomorrow('3');

  // Another editor saves; then every range read answers a different version.
  mock.simulateOtherEditor();
  let version = 1000;
  vi.spyOn(mock, 'getCalendar').mockImplementation(async () => ({ version: ++version, overrides: [] }));
  fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
  await screen.findByText(/The calendar changed after you started editing/);

  fireEvent.click(screen.getByRole('button', { name: 'Reload and review' }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/keeps changing/)));
  expect(screen.getByText(/The latest calendar could not be loaded/)).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
  expect(putSpy).not.toHaveBeenCalled();
});
