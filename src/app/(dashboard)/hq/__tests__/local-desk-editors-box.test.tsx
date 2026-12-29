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

describe('LocalDeskEditorsBox (admin-only)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.localDesk.mockResolvedValue(makeDesk());
  });

  afterEach(cleanup);

  it('is hidden for local editors and never calls /local-desk-editors', async () => {
    renderWithRole('local_editor');
    await waitFor(() => expect(apiMocks.localDesk).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('People who can work here')).toBeNull();
    expect(apiMocks.localDeskEditors).not.toHaveBeenCalled();
  });

  it('is visible for admins: lists people, adds by email, shows server error, and switches off', async () => {
    let list: LocalDeskEditorItem[] = [
      {
        userId: 'ed-1',
        email: 'tato@alazani.invalid',
        name: 'Tato Alazani',
        addedAt: '2026-12-29T10:00:00Z',
        lastSignInAt: null,
      },
    ];
    apiMocks.localDeskEditors.mockImplementation(async () => ({ items: [...list] }));
    apiMocks.localDeskEditorsAdd.mockImplementation(async (email: string) => {
      if (email === 'new@example.invalid') {
        throw new Error('This person must sign in once first.');
      }
      const added: LocalDeskEditorItem = {
        userId: 'ed-2',
        email,
        name: 'Nino Kura',
        addedAt: '2026-12-29T12:00:00Z',
        lastSignInAt: null,
      };
      list = [...list, added];
      return { editor: added, alreadyActive: false };
    });
    apiMocks.localDeskEditorsDisable.mockImplementation(async (userId: string) => {
      list = list.filter((i) => i.userId !== userId);
      return { userId, active: false as const, changed: true };
    });

    renderWithRole('admin');
    await waitFor(() => expect(screen.getByText('People who can work here')).toBeTruthy());
    await waitFor(() => expect(screen.getByText('tato@alazani.invalid')).toBeTruthy());

    // Unknown person -> shows clear server message
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@example.invalid' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('This person must sign in once first.'));

    // Valid person -> added and listed
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'nino@kura.invalid' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(screen.getByText('nino@kura.invalid')).toBeTruthy());

    // Switch off -> removed from list
    const offButtons = screen.getAllByRole('button', { name: 'Switch off' });
    fireEvent.click(offButtons[0]!);
    await waitFor(() => expect(apiMocks.localDeskEditorsDisable).toHaveBeenCalledWith('ed-1'));
    await waitFor(() => expect(screen.queryByText('tato@alazani.invalid')).toBeNull());
  });
});
