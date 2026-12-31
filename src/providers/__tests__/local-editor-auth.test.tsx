import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '../auth-provider';
import { homeForRole } from '@/lib/freecroco/access';
import { AUTH_TOKEN_KEY } from '@/lib/constants';

const mocks = vi.hoisted(() => ({
  getMe: vi.fn(),
  login: vi.fn(),
  localDeskMe: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('@/services', () => ({
  authService: {
    getMe: mocks.getMe,
    login: mocks.login,
    logout: vi.fn(),
    refresh: vi.fn(),
  },
}));
vi.mock('@/lib/harness-api', () => ({
  harnessApi: {
    localDeskMe: mocks.localDeskMe,
  },
}));

function Probe() {
  const { user, isLoading, login, refreshEditor } = useAuth();
  if (isLoading) return <div>loading</div>;
  return (
    <div>
      <span data-testid="role">{user?.role ?? 'none'}</span>
      <span data-testid="home">{homeForRole(user?.role, user?.editor)}</span>
      <button type="button" onClick={() => void refreshEditor?.()}>again</button>
      <button type="button" onClick={() => void login({ email: 'tato@example.invalid', password: 'pw' })}>
        sign-in
      </button>
    </div>
  );
}

function renderWithAuth() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('AuthProvider local-editor probe (Decisions 1-3)', () => {
  let store: Map<string, string>;

  beforeEach(() => {
    vi.clearAllMocks();
    store = new Map<string, string>([[AUTH_TOKEN_KEY, 'tok']]);
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('promotes an ordinary user to local_editor -> /hq/local when /local-desk/me returns 200', async () => {
    mocks.getMe.mockResolvedValue({ id: 'u1', email: 'tato@example.invalid', role: 'user' });
    mocks.localDeskMe.mockResolvedValue({ localEditor: true, role: 'local_editor' });

    renderWithAuth();
    await waitFor(() => expect(screen.getByTestId('role').textContent).toBe('local_editor'));
    expect(screen.getByTestId('home').textContent).toBe('/hq/local');
    expect(mocks.localDeskMe).toHaveBeenCalledTimes(1);
  });

  it('promotes an ordinary user via login() too', async () => {
    store.clear();
    mocks.login.mockResolvedValue({ access_token: 'tok-fresh', refresh_token: 'ref', expires_in: 3600 });
    mocks.getMe.mockResolvedValue({ id: 'u1', email: 'tato@example.invalid', role: 'user' });
    mocks.localDeskMe.mockResolvedValue({ localEditor: true, role: 'local_editor' });

    renderWithAuth();
    await waitFor(() => expect(screen.getByTestId('role').textContent).toBe('none'));
    fireEvent.click(screen.getByText('sign-in'));
    await waitFor(() => expect(screen.getByTestId('role').textContent).toBe('local_editor'));
    expect(screen.getByTestId('home').textContent).toBe('/hq/local');
    expect(mocks.localDeskMe).toHaveBeenCalledTimes(1);
  });

  it('keeps ordinary user as /no-access when /local-desk/me returns 403', async () => {
    mocks.getMe.mockResolvedValue({ id: 'u2', email: 'plain@example.invalid', role: 'user' });
    mocks.localDeskMe.mockRejectedValue(Object.assign(new Error('Forbidden'), { status: 403 }));

    renderWithAuth();
    await waitFor(() => expect(screen.getByTestId('role').textContent).toBe('user'));
    expect(screen.getByTestId('home').textContent).toBe('/no-access');
    expect(mocks.localDeskMe).toHaveBeenCalledTimes(1);
  });

  it('lands on the first page with something to do, follows every right that is given or taken, and ends without any', async () => {
    const me = (rights: [boolean, boolean, boolean], waiting: [number | null, number | null, number | null]) => ({ localEditor: true, role: 'local_editor', rights: { desk: rights[0], goals: rights[1], answers: rights[2] }, waiting: { desk: waiting[0], goals: waiting[1], answers: waiting[2] } });
    mocks.getMe.mockResolvedValue({ id: 'u1', email: 'tato@example.invalid', role: 'user' });
    mocks.localDeskMe.mockResolvedValue(me([true, true, true], [0, 0, 4]));
    renderWithAuth();
    const home = (path: string) => waitFor(() => expect(screen.getByTestId('home').textContent).toBe(path));
    await home('/hq/answers');
    mocks.localDeskMe.mockResolvedValue(me([true, true, false], [0, 0, null]));
    fireEvent.click(screen.getByText('again')); await home('/hq/local');
    mocks.localDeskMe.mockResolvedValue(me([false, true, false], [null, null, null]));
    fireEvent.click(screen.getByText('again')); await home('/hq/goals');
    // The server does not answer: that takes nothing away.
    mocks.localDeskMe.mockRejectedValue(Object.assign(new Error('down'), { status: 503 }));
    fireEvent.click(screen.getByText('again')); await waitFor(() => expect(mocks.localDeskMe).toHaveBeenCalledTimes(4)); await home('/hq/goals');
    mocks.localDeskMe.mockRejectedValue(Object.assign(new Error('Forbidden'), { status: 403 }));
    fireEvent.click(screen.getByText('again')); await home('/no-access');
    expect(screen.getByTestId('role').textContent).toBe('user');
  });

  it('never calls /local-desk/me for admin accounts', async () => {
    mocks.getMe.mockResolvedValue({ id: 'a1', email: 'admin@example.invalid', role: 'admin' });

    renderWithAuth();
    await waitFor(() => expect(screen.getByTestId('role').textContent).toBe('admin'));
    expect(screen.getByTestId('home').textContent).toBe('/hq');
    expect(mocks.localDeskMe).not.toHaveBeenCalled();
  });
});
