import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StrictMode, type ReactNode } from 'react';
import type { TdAdminApi } from '@/lib/td/admin-api';
import type { TdApiClient } from '@/lib/td/api-client';
import type { TdTokenStore } from '@/lib/td/token-store';

/** The redemption pages with the real auth provider and client, against the mock API. */
const h = vi.hoisted(() => ({
  origin: null as unknown as { locks: LockManager },
  api: null as unknown as TdApiClient,
  admin: null as unknown as TdAdminApi,
  tokens: null as unknown as TdTokenStore,
  replace: vi.fn(),
}));

vi.mock('@/lib/td/client', () => ({
  get tdApi() {
    return h.api;
  },
  get tdAdmin() {
    return h.admin;
  },
  get tdTokens() {
    return h.tokens;
  },
  tdRefresh: { refresh: async () => 'ok' },
  TD_CONFIG: { deployEnv: 'local', apiUrl: 'https://td-api.mock', apiOrigin: null, mock: true },
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: h.replace, push: h.replace }),
}));

const { createTdAdminApi } = await import('@/lib/td/admin-api');
const { createTdApiClient, createTransport, requestTokenRefresh } = await import('@/lib/td/api-client');
const { createRefreshCoordinator } = await import('@/lib/td/refresh-coordinator');
const { memoryBlobStore } = await import('@/lib/td/mock/blob-store');
const { createMockTdApi, MOCK_PASSWORD, MOCK_STAFF } = await import('@/lib/td/mock-api');
const { createOrigin, MemoryStorage } = await import('@/lib/td/__tests__/helpers');
const { TdAuthProvider, useTdAuth } = await import('@/providers/td-auth-provider');
const { forgetLinkTokens, TdSetPasswordForm } = await import('../td-set-password-form');
const { LINK_FRAGMENT_SCRIPT } = await import('@/lib/td/link-fragment');
const { deferred, sleep } = await import('@/lib/td/__tests__/helpers');

const BASE = 'https://td-api.mock';
let server: typeof fetch;
let calls: string[];

/** A client of the mock in one browser `origin`; `tokens` keeps an existing session store (the same browser, another way to reach the API). */
function client(fetchImpl: typeof fetch, origin = createOrigin(), tokens: TdTokenStore = origin.store()) {
  const transport = createTransport(BASE, fetchImpl);
  const refreshLock = origin.lock('td-refresh');
  const coordinator = createRefreshCoordinator({ tokens, refreshLock: () => refreshLock, requestRefresh: (token, id) => requestTokenRefresh(transport, token, id) });
  const api = createTdApiClient({ transport, tokens, coordinator });
  return { api, tokens, origin, admin: createTdAdminApi(api) };
}

/** A team manager's invitation (or reset) link token, made over the mock like the Team tab does. */
async function managerLink(kind: 'invite' | 'reset', email = 'new.member@example.test') {
  const manager = client(server);
  const admin = MOCK_STAFF.find((s) => s.role === 'betsson_admin')!;
  const session = await manager.api.login(admin.email, MOCK_PASSWORD);
  await manager.tokens.transact((tx) => tx.replace({ ...session, generation: 'manager', staffId: admin.id, refreshPendingSince: null }));
  if (kind === 'invite') return (await manager.admin.staff.invite({ email, role: 'betsson_admin' })).token;
  const editor = MOCK_STAFF.find((s) => s.email === 'editor@demo.tablederby.test')!;
  const response = await manager.api.post<{ token: string }>(`/admin/staff/${editor.id}/reset-link`);
  return response.token;
}

function Who() {
  const { status, user } = useTdAuth();
  return <p data-testid="who">{status === 'authenticated' ? user?.name : status}</p>;
}

/** Under StrictMode, as `next dev` runs pages: effects run twice. */
function renderPage(ui: ReactNode) {
  return render(
    <StrictMode>
      <QueryClientProvider client={new QueryClient()}>
        <TdAuthProvider>
          {ui}
          <Who />
        </TdAuthProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
}

/** Signs a seeded member in on this page's token store, as an earlier sign-in would have. */
async function signedInAs(role: 'ops' | 'betsson_admin') {
  const member = MOCK_STAFF.find((s) => s.role === role)!;
  const session = await h.api.login(member.email, MOCK_PASSWORD);
  await h.tokens.transact((tx) => tx.replace({ ...session, generation: `before-${role}`, staffId: member.id, refreshPendingSince: null }));
  return member;
}

const fill = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  const storage = new MemoryStorage();
  const mock = createMockTdApi({ storage: () => storage, latencyMs: 0, blobs: memoryBlobStore(), lock: undefined });
  calls = [];
  server = ((input: RequestInfo | URL, init?: RequestInit) => {
    calls.push(`${init?.method ?? 'GET'} ${new URL(String(input)).pathname}`);
    return mock(input, init);
  }) as typeof fetch;
  Object.assign(h, client(server));
  h.replace.mockReset();
  forgetLinkTokens();
  delete window.__tdLinkToken;
  window.history.replaceState(null, '', '/td/accept-invite');
});

afterEach(() => cleanup());

describe('invitation and reset links', () => {
  it('takes the token from the fragment, then clears it from the address bar; a damaged link shows no form', async () => {
    window.history.replaceState(null, '', '/td/accept-invite?utm=x#token=tdi_abcdefghijklmnopqrstuvwxyz');
    renderPage(<TdSetPasswordForm kind="invite" />);
    expect(await screen.findByRole('heading', { name: 'Join the team' })).toBeTruthy();
    expect(window.location.hash).toBe('');
    expect(window.location.pathname + window.location.search).toBe('/td/accept-invite?utm=x');
    cleanup();

    window.history.replaceState(null, '', '/td/reset#token=short');
    renderPage(<TdSetPasswordForm kind="reset" />);
    expect(await screen.findByText(/This link is incomplete or damaged/)).toBeTruthy();
    expect(screen.queryByLabelText('New password')).toBeNull();
    expect(window.location.hash).toBe('');
  });

  it('an invitation: checks the password before sending, then joins and signs in; the link works once', async () => {
    const token = await managerLink('invite');
    window.history.replaceState(null, '', `/td/accept-invite#token=${token}`);
    renderPage(<TdSetPasswordForm kind="invite" />);
    fill('Your name', 'Nino Beridze');
    fill('New password', 'short');
    fill('Repeat the password', 'short');
    fireEvent.click(await screen.findByRole('button', { name: 'Join' }));
    expect(screen.getByRole('alert').textContent).toMatch(/at least 12 characters/);
    fill('New password', 'a long enough passphrase');
    fill('Repeat the password', 'a long enough passphrase!');
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(screen.getByRole('alert').textContent).toMatch(/not the same/);
    expect(calls.filter((c) => c === 'POST /admin/auth/accept-invite')).toHaveLength(0);

    fill('Repeat the password', 'a long enough passphrase');
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Join' })));
    await waitFor(() => expect(h.replace).toHaveBeenCalledWith('/td'));
    expect(screen.getByTestId('who').textContent).toBe('Nino Beridze');
    cleanup();

    // The same link again: spent.
    window.history.replaceState(null, '', `/td/accept-invite#token=${token}`);
    renderPage(<TdSetPasswordForm kind="invite" />);
    fill('Your name', 'Nino Beridze');
    fill('New password', 'another long passphrase');
    fill('Repeat the password', 'another long passphrase');
    await act(async () => fireEvent.click(await screen.findByRole('button', { name: 'Join' })));
    expect(await screen.findByText(/expired or was already used/)).toBeTruthy();
  });

  it('a reset: sets the new password and signs in; the old one no longer works', async () => {
    const token = await managerLink('reset');
    window.history.replaceState(null, '', `/td/reset#token=${token}`);
    renderPage(<TdSetPasswordForm kind="reset" />);
    fill('New password', 'a brand new passphrase');
    fill('Repeat the password', 'a brand new passphrase');
    await act(async () => fireEvent.click(await screen.findByRole('button', { name: 'Set password' })));
    await waitFor(() => expect(h.replace).toHaveBeenCalledWith('/td'));
    const editor = MOCK_STAFF.find((s) => s.email === 'editor@demo.tablederby.test')!;
    expect(screen.getByTestId('who').textContent).toBe(editor.name);
    await expect(h.api.login(editor.email, MOCK_PASSWORD)).rejects.toMatchObject({ status: 401 });
    await expect(h.api.login(editor.email, 'a brand new passphrase')).resolves.toMatchObject({ accessToken: expect.any(String) });
  });

  it('once the link is spent but the session cannot be taken up, goes to sign in with a note', async () => {
    const token = await managerLink('invite');
    const inner = server;
    // The answer to /admin/me is lost: the password is set all the same.
    Object.assign(h, client(((input: RequestInfo | URL, init?: RequestInit) => (new URL(String(input)).pathname === '/admin/me' ? Promise.reject(new TypeError('Failed to fetch')) : inner(input, init))) as typeof fetch));
    window.history.replaceState(null, '', `/td/accept-invite#token=${token}`);
    renderPage(<TdSetPasswordForm kind="invite" />);
    fill('Your name', 'Luka');
    fill('New password', 'a long enough passphrase');
    fill('Repeat the password', 'a long enough passphrase');
    await act(async () => fireEvent.click(await screen.findByRole('button', { name: 'Join' })));
    await waitFor(() => expect(h.replace).toHaveBeenCalledWith('/td/login?done=joined'));
  });

  it('a redemption whose session queues behind another sign-in under the session lock leaves that sign-in alone', async () => {
    const token = await managerLink('invite');
    const answer = deferred<void>();
    const inner = server;
    const logouts: string[] = [];
    Object.assign(h, client(((input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      if (path === '/admin/auth/logout') logouts.push((JSON.parse(String(init?.body)) as { refreshToken: string }).refreshToken);
      return path === '/admin/auth/accept-invite' ? answer.promise.then(() => inner(input, init)) : inner(input, init);
    }) as typeof fetch));
    window.history.replaceState(null, '', `/td/accept-invite#token=${token}`);
    renderPage(<TdSetPasswordForm kind="invite" />);
    fill('Your name', 'Queued Joiner');
    fill('New password', 'a long enough passphrase');
    fill('Repeat the password', 'a long enough passphrase');
    fireEvent.click(await screen.findByRole('button', { name: 'Join' }));

    // Another tab holds the session lock; Ops' sign-in is queued on it first.
    const ops = MOCK_STAFF.find((m) => m.role === 'ops')!;
    const opsSession = await h.api.login(ops.email, MOCK_PASSWORD);
    const release = deferred<void>();
    const holding = deferred<void>();
    void h.origin.locks.request('td-session', () => {
      holding.resolve();
      return release.promise;
    });
    await holding.promise;
    const queued = h.tokens.transact((tx) => tx.replace({ ...opsSession, generation: 'queued-ops', staffId: ops.id, refreshPendingSince: null }));
    // The invitation's answer arrives: the store still holds the earlier sign-in, and its replacement queues behind Ops'.
    await act(async () => {
      answer.resolve();
      await sleep(30);
    });
    release.resolve();
    await queued;
    expect(await screen.findByText(/still signed in as Demo Ops/)).toBeTruthy();
    expect(h.tokens.read()?.generation).toBe('queued-ops');
    expect(logouts).not.toContain(opsSession.refreshToken);
  });

  it('takes a token the pre-hydration script kept (the fragment already gone) and uses it', async () => {
    const token = await managerLink('invite');
    window.history.replaceState({ __NA: true }, '', `/td/accept-invite?x=1#token=${token}`);
    const replaceState = vi.spyOn(window.history, 'replaceState');
    new Function(LINK_FRAGMENT_SCRIPT)();
    expect(window.location.hash).toBe('');
    expect(window.location.pathname + window.location.search).toBe('/td/accept-invite?x=1');
    expect(replaceState.mock.calls.at(-1)?.[0]).toBeNull();
    expect(window.__tdLinkToken).toEqual({ path: '/td/accept-invite', token });
    renderPage(<TdSetPasswordForm kind="invite" />);
    fill('Your name', 'Early');
    fill('New password', 'a long enough passphrase');
    fill('Repeat the password', 'a long enough passphrase');
    await act(async () => fireEvent.click(await screen.findByRole('button', { name: 'Join' })));
    await waitFor(() => expect(h.replace).toHaveBeenCalledWith('/td'));
    expect(window.__tdLinkToken).toBeUndefined();
    // On any other page the script leaves the fragment alone.
    window.history.replaceState(null, '', '/td/login#token=abc');
    new Function(LINK_FRAGMENT_SCRIPT)();
    expect(window.location.hash).toBe('#token=abc');
  });

  it('a second link opened on the same page starts a fresh form with its own token, and its fragment is cleared too', async () => {
    const first = await managerLink('invite', 'first@example.test');
    const second = await managerLink('invite', 'second@example.test');
    const bodies: { token?: string }[] = [];
    const inner = server;
    Object.assign(h, client(((input: RequestInfo | URL, init?: RequestInit) => {
      if (new URL(String(input)).pathname === '/admin/auth/accept-invite') bodies.push(JSON.parse(String(init?.body)) as { token?: string });
      return inner(input, init);
    }) as typeof fetch));
    window.history.replaceState(null, '', `/td/accept-invite#token=${first}`);
    renderPage(<TdSetPasswordForm kind="invite" />);
    fill('Your name', 'Typed For The First');
    await act(async () => {
      window.history.replaceState(null, '', `/td/accept-invite#token=${second}`);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(window.location.hash).toBe('');
    expect((screen.getByLabelText('Your name') as HTMLInputElement).value).toBe('');
    fill('Your name', 'Second Member');
    fill('New password', 'a long enough passphrase');
    fill('Repeat the password', 'a long enough passphrase');
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Join' })));
    await waitFor(() => expect(h.replace).toHaveBeenCalledWith('/td'));
    expect(bodies.map((b) => b.token)).toEqual([second]);
    expect(screen.getByTestId('who').textContent).toBe('Second Member');
  });

  it('a link taken without a session while someone is signed in offers to switch or stay, and switching signs them out first', async () => {
    const admin = await signedInAs('betsson_admin');
    const token = await managerLink('invite', 'switch@example.test');
    const inner = server;
    Object.assign(h, client((async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await inner(input, init);
      return new URL(String(input)).pathname === '/admin/auth/accept-invite' ? new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }) : response;
    }) as typeof fetch, h.origin as ReturnType<typeof createOrigin>, h.tokens));
    window.history.replaceState(null, '', `/td/accept-invite#token=${token}`);
    renderPage(<TdSetPasswordForm kind="invite" />);
    await waitFor(() => expect(screen.getByTestId('who').textContent).toBe(admin.name));
    fill('Your name', 'Switcher');
    fill('New password', 'a long enough passphrase');
    fill('Repeat the password', 'a long enough passphrase');
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Join' })));
    expect(await screen.findByText(/still signed in as Demo Betsson Admin/)).toBeTruthy();
    expect(h.replace).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Sign out and sign in with the new password' })));
    await waitFor(() => expect(h.replace).toHaveBeenCalledWith('/td/login?done=joined'));
    expect(screen.getByTestId('who').textContent).toBe('anonymous');
    expect(h.tokens.read()).toBeNull();
  });

  it('a late answer for a link replaced meanwhile does not steer the page away from the new one', async () => {
    const first = await managerLink('invite', 'late-first@example.test');
    const second = await managerLink('invite', 'late-second@example.test');
    const answer = deferred<void>();
    const bodies: { token?: string }[] = [];
    const inner = server;
    Object.assign(h, client(((input: RequestInfo | URL, init?: RequestInit) => {
      if (new URL(String(input)).pathname === '/admin/auth/accept-invite') {
        const body = JSON.parse(String(init?.body)) as { token?: string };
        bodies.push(body);
        if (body.token === first) return answer.promise.then(() => inner(input, init));
      }
      return inner(input, init);
    }) as typeof fetch));
    window.history.replaceState(null, '', `/td/accept-invite#token=${first}`);
    renderPage(<TdSetPasswordForm kind="invite" />);
    fill('Your name', 'First Member');
    fill('New password', 'a long enough passphrase');
    fill('Repeat the password', 'a long enough passphrase');
    fireEvent.click(await screen.findByRole('button', { name: 'Join' }));
    await act(async () => {
      window.history.replaceState(null, '', `/td/accept-invite#token=${second}`);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    await act(async () => {
      answer.resolve();
      await sleep(30);
    });
    expect(h.replace).not.toHaveBeenCalled();
    fill('Your name', 'Second Member');
    fill('New password', 'another long passphrase');
    fill('Repeat the password', 'another long passphrase');
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Join' })));
    await waitFor(() => expect(h.replace).toHaveBeenCalledWith('/td'));
    expect(bodies.map((b) => b.token)).toEqual([first, second]);
    expect(screen.getByTestId('who').textContent).toBe('Second Member');
  });

  it('a late answer that lands before a router-navigated new link is taken does not redirect either', async () => {
    const first = await managerLink('invite', 'window-first@example.test');
    const second = await managerLink('invite', 'window-second@example.test');
    const answer = deferred<void>();
    const inner = server;
    Object.assign(h, client(((input: RequestInfo | URL, init?: RequestInit) => {
      const body = new URL(String(input)).pathname === '/admin/auth/accept-invite' ? (JSON.parse(String(init?.body)) as { token?: string }) : null;
      return body?.token === first ? answer.promise.then(() => inner(input, init)) : inner(input, init);
    }) as typeof fetch));
    window.history.replaceState(null, '', `/td/accept-invite#token=${first}`);
    renderPage(<TdSetPasswordForm kind="invite" />);
    fill('Your name', 'First Member');
    fill('New password', 'a long enough passphrase');
    fill('Repeat the password', 'a long enough passphrase');
    fireEvent.click(await screen.findByRole('button', { name: 'Join' }));
    // The new link arrives by pushState and the old answer lands at once, before the next check takes the fragment.
    window.history.pushState(null, '', `/td/accept-invite#token=${second}`);
    await act(async () => answer.resolve());
    expect(h.replace).not.toHaveBeenCalled();
    await waitFor(() => expect(window.location.hash).toBe(''));
    await waitFor(() => expect((screen.getByLabelText('Your name') as HTMLInputElement).value).toBe(''));
    expect(h.replace).not.toHaveBeenCalled();
  });

  it('the invite page leaves a reset link’s fragment for the reset page on a popstate across routes', async () => {
    const token = await managerLink('reset');
    window.history.replaceState(null, '', '/td/accept-invite#token=tdi_abcdefghijklmnopqrstuvwxyz');
    const invitePage = renderPage(<TdSetPasswordForm kind="invite" />);
    await screen.findByRole('heading', { name: 'Join the team' });
    // Back/forward lands on the reset link while the invite page is still mounted.
    await act(async () => {
      window.history.pushState(null, '', `/td/reset#token=${token}`);
      window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
      await sleep(300);
    });
    expect(window.location.hash).toBe(`#token=${token}`);
    invitePage.unmount();
    renderPage(<TdSetPasswordForm kind="reset" />);
    expect(await screen.findByRole('heading', { name: 'Set a new password' })).toBeTruthy();
    expect(screen.getByLabelText('New password')).toBeTruthy();
    expect(window.location.hash).toBe('');
  });
});
