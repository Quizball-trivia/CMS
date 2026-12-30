import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '@/providers/auth-provider';
import HqLocalDeskPage from '../local/page';
import type { LocalDeskData, LocalDeskEditorItem } from '../local/local-desk.types';

const apiMocks = vi.hoisted(() => ({
  localDesk: vi.fn(),
  localDeskReview: vi.fn(),
  localDeskUndoDecision: vi.fn(),
  localDeskCreateOrder: vi.fn(),
  localDeskCancelOrder: vi.fn(),
  localDeskCreateIdea: vi.fn(),
  localDeskConfirmIdea: vi.fn(),
  localDeskCancelIdea: vi.fn(),
  localDeskEditors: vi.fn(),
  localDeskEditorsAdd: vi.fn(),
  localDeskEditorsDisable: vi.fn(),
}));

vi.mock('@/lib/harness-api', () => ({
  harnessApi: apiMocks,
}));

function makeDesk(): LocalDeskData {
  return {
    takenAt: '2026-12-29T18:00:00Z',
    targetDays: 30,
    alarmDays: 10,
    selectedCountry: 'ge',
    filter: 'open',
    pageSize: 20,
    reviewTotal: 0,
    openTotal: 0,
    failedTotal: 0,
    hasMore: false,
    reviewCountsByCountry: { ge: 0 },
    openCountsByCountry: { ge: 0 },
    failedCountsByCountry: { ge: 0 },
    reviewedToday: 0,
    agent: {
      name: "Tato's Scout",
      seatConnected: false,
      seatLabel: 'No seat',
      seatLabelKa: 'არა',
      isOn: false,
      status: 'unconnected',
      weeklyUsed: null,
      weeklyLimit: null,
      resetsAt: null,
      resetsAtKa: null,
    },
    countries: [
      { code: 'ge', name: 'Georgia', nameKa: 'საქართველო', flag: '🇬🇪', ownerLive: false, shortGames: 0, firstWave: true, reviewCount: 0 },
    ],
    needs: [],
    reviewQueue: [],
    orders: [],
    nightlyCap: {
      nightDay: '2026-12-29',
      maxTotal: 20,
      usedTotal: 0,
      remainingTotal: 20,
      maxPerGameCountry: 5,
      usedByGameCountry: {},
    },
    madeSummary: { liveDays: 0, builtSwitchedOffDays: 0, openQuestions: 0, failedQuestions: 0 },
    madeBatches: [],
  };
}

function renderWithRole(role: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <AuthContext.Provider
      value={{
        user: { id: 'u-1', email: 'test@example.invalid', role, nickname: 'Test' } as never,
        isLoading: false,
        isAuthenticated: true,
        login: async () => undefined,
        logout: async () => undefined,
      }}
    >
      <QueryClientProvider client={client}>
        <HqLocalDeskPage />
      </QueryClientProvider>
    </AuthContext.Provider>,
  );
}

const openManage = async () => fireEvent.click(await screen.findByRole('tab', { name: 'Manage' }));

describe('LocalDeskEditorsBox (admin-only)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.localDesk.mockResolvedValue(makeDesk());
  });

  afterEach(cleanup);

  it('is hidden for local editors and never calls /local-desk-editors', async () => {
    renderWithRole('local_editor');
    await waitFor(() => expect(apiMocks.localDesk).toHaveBeenCalledTimes(1));
    expect(await screen.findByTestId('left-today-line')).toBeTruthy();
    expect(screen.queryByText('People who can work here')).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Manage' })).toBeNull();
    expect(screen.queryByText('All countries together')).toBeNull();
    expect(apiMocks.localDeskEditors).not.toHaveBeenCalled();
  });

  it('is on a tab of its own with what is made, out of the way of checking questions', async () => {
    apiMocks.localDeskEditors.mockResolvedValue({ items: [] });
    renderWithRole('admin');
    expect(await screen.findByTestId('left-today-line')).toBeTruthy();
    expect(screen.queryByText('People who can work here')).toBeNull();
    expect(apiMocks.localDeskEditors).not.toHaveBeenCalled();
    await openManage();
    expect(screen.getByText('People who can work here')).toBeTruthy();
    expect(screen.getByText('All countries together')).toBeTruthy();
    expect(screen.queryByTestId('left-today-line')).toBeNull();
  });

  it('shows Retry (never "None") when the list fails, and shows "None" only after a successful empty answer', async () => {
    apiMocks.localDeskEditors
      .mockRejectedValueOnce(new Error('Server unreachable'))
      .mockResolvedValueOnce({ items: [] });

    renderWithRole('admin');
    await openManage();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Server unreachable'));
    expect(screen.queryByText('None')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.getByText('None')).toBeTruthy());
  });

  it('disables ALL "Remove access" buttons while one runs, shows verified email, and passes through unknown-person wording', async () => {
    let list: LocalDeskEditorItem[] = [
      {
        userId: 'ed-1',
        email: 'tato@alazani.invalid',
        name: 'Tato Alazani',
        addedAt: '2026-12-29T10:00:00Z',
        lastSignInAt: null,
      },
      {
        userId: 'ed-2',
        email: 'nino@kura.invalid',
        name: 'Nino Kura',
        addedAt: '2026-12-29T11:00:00Z',
        lastSignInAt: null,
      },
    ];
    let resolveDisable!: () => void;
    apiMocks.localDeskEditors.mockImplementation(async () => ({ items: [...list] }));
    apiMocks.localDeskEditorsAdd.mockRejectedValueOnce(
      new Error('Ask this person to sign in to Quizball once, then try again.'),
    );
    apiMocks.localDeskEditorsDisable.mockImplementation(
      (userId: string) =>
        new Promise((resolve) => {
          resolveDisable = () => {
            list = list.filter((i) => i.userId !== userId);
            resolve({ userId, active: false as const, changed: true });
          };
        }),
    );

    renderWithRole('admin');
    await openManage();
    await waitFor(() => expect(screen.getByText('tato@alazani.invalid')).toBeTruthy());
    expect(screen.getByText('nino@kura.invalid')).toBeTruthy();

    // Unknown person -> shows clear message
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@example.invalid' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('Ask this person to sign in to Quizball once, then try again.'),
    );

    // Start switching off first person -> ALL "Remove access" buttons become disabled while pending
    const offButtons = screen.getAllByRole('button', { name: 'Remove access' });
    expect(offButtons).toHaveLength(2);
    fireEvent.click(offButtons[0]!);

    await waitFor(() => {
      const pendingBtn = screen.getByRole('button', { name: 'Removing…' }) as HTMLButtonElement;
      const otherBtn = screen.getByRole('button', { name: 'Remove access' }) as HTMLButtonElement;
      expect(pendingBtn.disabled).toBe(true);
      expect(otherBtn.disabled).toBe(true);
    });

    resolveDisable();
    await waitFor(() => expect(screen.queryByText('tato@alazani.invalid')).toBeNull());
    expect(screen.getByText('nino@kura.invalid')).toBeTruthy();
  });
});
