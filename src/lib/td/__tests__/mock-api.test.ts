import { describe, expect, it } from 'vitest';
import { createMockTdApi, MOCK_PASSWORD, type MockTdApiOptions } from '../mock-api';
import { createFakeLockManager, deferred, MemoryStorage, sleep } from './helpers';

type MockAuthLock = NonNullable<MockTdApiOptions['authLock']>;

const BASE = 'https://td-api.mock';

function mockApi(storage = new MemoryStorage(), start = Date.parse('2026-09-28T10:00:00Z')) {
  let clock = start;
  const fetchMock = createMockTdApi({ storage: () => storage, latencyMs: 0, now: () => clock });
  const call = async (method: string, path: string, { body, token }: { body?: unknown; token?: string } = {}) => {
    const response = await fetchMock(`${BASE}${path}`, {
      method,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: response.status === 204 ? null : await response.json() };
  };
  const login = async (email: string) => (await call('POST', '/admin/auth/login', { body: { email, password: MOCK_PASSWORD } })).body;
  const refresh = (refreshToken: string, requestId?: string) =>
    call('POST', '/admin/auth/refresh', { body: { refreshToken, ...(requestId ? { requestId } : {}) } });
  const advance = (ms: number) => {
    clock += ms;
  };
  return { call, login, refresh, advance };
}

describe('mock Table Derby API', () => {
  it('webhooks: 60 hand retries an hour per member, counted in a fixed hour from the first, across tabs', async () => {
    const storage = new MemoryStorage();
    const start = Date.parse('2026-09-28T10:00:00Z');
    const tab = mockApi(storage, start);
    let ops = (await tab.login('ops@demo.tablederby.test')).accessToken as string;
    const retry = (api: ReturnType<typeof mockApi>, token: string) => api.call('POST', '/admin/integration/webhooks/no-such-event/retry', { body: {}, token });
    expect((await retry(tab, ops)).status).toBe(404);
    tab.advance(59 * 60_000);
    ops = (await tab.login('ops@demo.tablederby.test')).accessToken;
    for (let i = 0; i < 59; i++) expect((await retry(tab, ops)).status).toBe(404);
    expect(await retry(tab, ops)).toMatchObject({ status: 429, body: { code: 'rate_limited' } });
    // Another tab of the same browser shares the count.
    const other = mockApi(storage, start + 59 * 60_000);
    const opsThere = (await other.login('ops@demo.tablederby.test')).accessToken as string;
    expect((await retry(other, opsThere)).status).toBe(429);
    // An hour after the first retry the count starts again (a rolling hour would still refuse here).
    tab.advance(60_000);
    expect((await retry(tab, (await tab.login('ops@demo.tablederby.test')).accessToken)).status).toBe(404);
  });

  it('two tabs redeeming one link wait on the lock the browser shares, and only one gets in', async () => {
    const storage = new MemoryStorage();
    const locks = createFakeLockManager();
    const authLock: MockAuthLock = (work) => locks.request('td-mock-auth', work) as ReturnType<typeof work>;
    const tab = () => createMockTdApi({ storage: () => storage, latencyMs: 0, authLock });
    const [first, second] = [tab(), tab()];
    const post = async (api: typeof fetch, path: string, body: unknown, token?: string) => {
      const response = await api(`${BASE}${path}`, { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: JSON.stringify(body) });
      return { status: response.status, body: await response.json() };
    };
    const admin = (await post(first, '/admin/auth/login', { email: 'admin@demo.tablederby.test', password: MOCK_PASSWORD })).body.accessToken as string;
    const invite = (await post(first, '/admin/staff/invite', { email: 'race@example.test', role: 'betsson_admin' }, admin)).body.token as string;
    // Another tab holds the lock: neither redemption may read the link until it is released.
    const release = deferred<void>();
    const holding = deferred<void>();
    void locks.request('td-mock-auth', () => {
      holding.resolve();
      return release.promise;
    });
    await holding.promise;
    let settled = 0;
    const redeem = (api: typeof fetch) => post(api, '/admin/auth/accept-invite', { token: invite, password: 'a long enough passphrase', name: 'Race' }).finally(() => settled++);
    const both = Promise.all([redeem(first), redeem(second)]);
    await sleep(20);
    expect(settled).toBe(0);
    release.resolve();
    const answers = (await both).map((a) => a.status).sort();
    expect(answers).toEqual([200, 400]);
  });

  it('answers a retry of the same refresh request within 60 s with the same pair', async () => {
    const { login, refresh, advance } = mockApi();
    const first = await login('ops@demo.tablederby.test');
    const lost = await refresh(first.refreshToken, 'req-1');
    expect(lost.status).toBe(200);
    advance(20_000);
    expect(await refresh(first.refreshToken, 'req-1')).toEqual(lost);
    expect((await refresh(lost.body.refreshToken, 'req-2')).status).toBe(200);
  });

  it('treats the token again under another request id, or without one, as reuse', async () => {
    const { call, login, refresh } = mockApi();
    const first = await login('ops@demo.tablederby.test');
    const second = await refresh(first.refreshToken, 'req-1');
    expect(await refresh(first.refreshToken)).toMatchObject({ status: 401, body: { code: 'refresh_token_reused' } });
    expect((await call('GET', '/admin/me', { token: second.body.accessToken })).status).toBe(401);
  });

  it('refuses the same request after the window, and the session stands', async () => {
    const { call, login, refresh, advance } = mockApi();
    const first = await login('ops@demo.tablederby.test');
    const second = await refresh(first.refreshToken, 'req-1');
    advance(61_000);
    expect(await refresh(first.refreshToken, 'req-1')).toMatchObject({ status: 401, body: { code: 'invalid_refresh_token' } });
    expect((await call('GET', '/admin/me', { token: second.body.accessToken })).status).not.toBe(401);
    expect((await refresh(second.body.refreshToken, 'req-2')).status).toBe(200);
  });

  it('refuses the same request after its successor was used, without ending the session', async () => {
    const { call, login, refresh } = mockApi();
    const first = await login('ops@demo.tablederby.test');
    const second = await refresh(first.refreshToken, 'req-1');
    const third = await refresh(second.body.refreshToken, 'req-2');
    expect(await refresh(first.refreshToken, 'req-1')).toMatchObject({ status: 401, body: { code: 'invalid_refresh_token' } });
    expect((await call('GET', '/admin/me', { token: third.body.accessToken })).status).not.toBe(401);
  });

  it('logout revokes the tokens issued after the one it was given', async () => {
    const { call, login, refresh } = mockApi();
    const first = await login('editor@demo.tablederby.test');
    const second = await refresh(first.refreshToken);

    expect((await call('POST', '/admin/auth/logout', { body: { refreshToken: first.refreshToken } })).status).toBe(204);
    expect((await call('GET', '/admin/me', { token: second.body.accessToken })).status).toBe(401);
    expect((await refresh(second.body.refreshToken)).status).toBe(401);
  });
});
