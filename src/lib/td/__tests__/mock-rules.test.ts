import { describe, expect, it } from 'vitest';
import { memoryBlobStore } from '../mock/blob-store';
import { seedDb, type MockDb, type MockPlayer } from '../mock/db';
import { replayRating } from '../mock/ops';
import { createMockTdApi, MOCK_PASSWORD, MOCK_STAFF } from '../mock-api';
import { MemoryStorage } from './helpers';

const BASE = 'https://td-api.mock';

function mock() {
  const storage = new MemoryStorage();
  let clock = Date.parse('2026-09-30T08:00:00Z');
  const server = createMockTdApi({ storage: () => storage, latencyMs: 0, now: () => clock, blobs: memoryBlobStore(), lock: undefined });
  const tokens = new Map<string, string>();
  const call = async (role: string, method: string, path: string, body?: unknown, raw?: { data: Uint8Array<ArrayBuffer>; type: string }) => {
    if (!tokens.has(role)) {
      const email = MOCK_STAFF.find((s) => s.role === role && s.status === 'active')!.email;
      const res = await server(`${BASE}/admin/auth/login`, { method: 'POST', body: JSON.stringify({ email, password: MOCK_PASSWORD }) });
      tokens.set(role, ((await res.json()) as { accessToken: string }).accessToken);
    }
    const res = await server(`${BASE}${path}`, {
      method,
      headers: { Authorization: `Bearer ${tokens.get(role)}`, ...(raw ? { 'Content-Type': raw.type } : {}) },
      body: raw ? new Blob([raw.data]) : body === undefined ? undefined : JSON.stringify(body),
    });
    const type = res.headers.get('Content-Type') ?? '';
    return { status: res.status, body: type.includes('json') ? await res.json() : null };
  };
  return { call, advance: (ms: number) => void (clock += ms) };
}

describe('mock releases', () => {
  it('check a roll back again as it runs: a release that stops serving today fails', async () => {
    const storage = new MemoryStorage();
    // Just before Georgian midnight (sessions last 15 mock minutes, so this is where it signs in).
    let clock = Date.parse('2026-09-30T19:59:59.600Z');
    const server = createMockTdApi({ storage: () => storage, latencyMs: 0, now: () => clock, blobs: memoryBlobStore(), lock: undefined });
    const login = await server(`${BASE}/admin/auth/login`, { method: 'POST', body: JSON.stringify({ email: 'admin@demo.tablederby.test', password: MOCK_PASSWORD }) });
    const token = ((await login.json()) as { accessToken: string }).accessToken;
    const as = (method: string, path: string, body?: unknown) =>
      server(`${BASE}${path}`, { method, headers: { Authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) }).then((r) => r.json());
    // Make the old release current-able for today only, then let the day turn before it runs.
    const db = JSON.parse(storage.getItem('td_mock_db') ?? 'null') ?? (await as('GET', '/admin/releases'), JSON.parse(storage.getItem('td_mock_db')!));
    const old = db.releases.find((r: { id: string }) => r.id === 'r-00000000000000a1');
    old.dailies = Object.fromEntries(['footballLogic', 'putInOrder', 'careerPath'].map((g) => [g, { dates: { '2026-09-30': 'x' }, cycle: null, known: ['x'] }]));
    storage.setItem('td_mock_db', JSON.stringify(db));
    const started = await as('POST', '/admin/releases/r-00000000000000a1/rollback', { idemKey: 'rollback:day-turns' });
    expect(started.status).toBe('running');
    clock += 1_000;
    expect(await as('GET', `/admin/publications/${started.id}`)).toMatchObject({ status: 'failed', error: { code: 'release_unavailable' } });
  });
});

describe('mock corrections', () => {
  it('record the result’s rule as the rating delta; the floor only shapes the rating', async () => {
    const { call } = mock();
    const found = (await call('ops', 'GET', '/admin/players?q=Nika')).body.items[0];
    const match = (await call('ops', 'GET', `/admin/players/${found.id}/matches`)).body.items.find((m: { status: string }) => m.status === 'settled');
    const record = (await call('ops', 'GET', `/admin/matches/${match.matchId}`)).body;
    const loser = record.players.find((p: { outcome: string }) => p.outcome === 'loss');
    const out = await call('ops', 'POST', `/admin/matches/${match.matchId}/corrections`, { version: record.resultVersion, outcome: { kind: 'win', winner: loser.playerId }, reason: 'Wrong answer accepted' });
    expect(out.status).toBe(201);
    expect(out.body.players.map((p: { outcome: string; ratingDelta: number }) => [p.outcome, p.ratingDelta]).sort()).toEqual([
      ['loss', -10],
      ['win', 25],
    ]);
  });
});

describe('mock ratings', () => {
  it('replays the history with the zero floor instead of subtracting', () => {
    const db: MockDb = seedDb(Date.parse('2026-09-30T08:00:00Z'));
    const player: MockPlayer = { ...db.players[0], id: 'p-test', startRating: 0, rating: 0 };
    const opponent = db.players[1];
    const outcomes: Array<'win' | 'loss' | 'noContest'> = ['win', 'loss', 'loss', 'loss', 'win'];
    db.matches = outcomes.map((outcome, i) => ({
      ...db.matches[0],
      id: `m${i}`,
      status: 'settled' as const,
      settledAt: `2026-09-30T0${i}:00:00.000Z`,
      players: [
        { ...db.matches[0].players[0], playerId: player.id, outcome },
        { ...db.matches[0].players[1], playerId: opponent.id },
      ],
    }));
    expect(replayRating(db, player).rating).toBe(25);
    db.matches[0].players[0].outcome = 'noContest';
    // Voiding the first win: 0 → 0 → 0 → 0 → 25, still 25 (subtracting would give 0).
    expect(replayRating(db, player).rating).toBe(25);
  });
});
