import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import type { TdAdminApi, TdWriterMode } from '@/lib/td/admin-api';
import type { TdApiClient } from '@/lib/td/api-client';
import type { TdTokenStore } from '@/lib/td/token-store';
import type { TdRole, TdStaff } from '@/types/td';

// Every question here is invented (the repository is public): the mock's stand-in agent writes them.

const h = vi.hoisted(() => ({
  admin: null as unknown as TdAdminApi,
  api: null as unknown as TdApiClient,
  tokens: null as unknown as TdTokenStore,
  user: null as TdStaff | null,
}));

vi.mock('@/lib/td/client', () => ({
  get tdAdmin() {
    return h.admin;
  },
  get tdApi() {
    return h.api;
  },
  get tdTokens() {
    return h.tokens;
  },
  TD_CONFIG: { deployEnv: 'local', apiUrl: 'https://td-api.mock', apiOrigin: null, mock: true },
}));
vi.mock('@/providers/td-auth-provider', () => ({ useTdAuth: () => ({ user: h.user, status: 'authenticated' }) }));

const { createTdAdminApi } = await import('@/lib/td/admin-api');
const { createTdApiClient, createTransport, requestTokenRefresh } = await import('@/lib/td/api-client');
const { createRefreshCoordinator } = await import('@/lib/td/refresh-coordinator');
const { memoryBlobStore } = await import('@/lib/td/mock/blob-store');
const { createMockTdApi, MOCK_PASSWORD, MOCK_STAFF } = await import('@/lib/td/mock-api');
const { createOrigin, put } = await import('@/lib/td/__tests__/helpers');
const { MemoryStorage } = await import('@/lib/td/__tests__/helpers');
const { TdWriterTab } = await import('../tabs/writer-tab');

const BASE = 'https://td-api.mock';
let server: typeof fetch;
let generation = 0;
/** Moves the mock's clock on, so its stand-in agent writes a job's questions at once. */
let skipped = 0;

async function clientFor(role: TdRole, email?: string) {
  const origin = createOrigin();
  const transport = createTransport(BASE, (input, init) => server(input, init));
  const tokens = origin.store();
  const refreshLock = origin.lock('td-refresh');
  const coordinator = createRefreshCoordinator({ tokens, refreshLock: () => refreshLock, requestRefresh: (token, id) => requestTokenRefresh(transport, token, id) });
  const api = createTdApiClient({ transport, tokens, coordinator });
  const staff = MOCK_STAFF.find((s) => s.role === role && s.status === 'active' && (email === undefined || s.email === email))!;
  const session = await api.login(staff.email, MOCK_PASSWORD);
  await put(tokens, { ...session, generation: `gen-${++generation}`, staffId: staff.id, refreshPendingSince: null });
  return { api, tokens, admin: createTdAdminApi(api), user: { id: staff.id, email: staff.email, name: staff.name, role: staff.role } };
}

async function signIn(role: TdRole) {
  const client = await clientFor(role);
  Object.assign(h, { admin: client.admin, api: client.api, tokens: client.tokens, user: client.user });
  return client;
}

function renderTd(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 }, mutations: { retry: false } } });
  return { ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>), client };
}

/** A finished job of the mode: the stand-in agent starts it, then writes every question. */
async function aiJob(admin: TdAdminApi, mode: TdWriterMode, requested: number, categoryKey?: string, autoPublish = false) {
  const job = await admin.writer.generate({ requestId: crypto.randomUUID(), mode, requested, ...(categoryKey ? { categoryKey } : {}), ...(autoPublish ? { autoPublish } : {}) });
  skipped += 10_000;
  await admin.writer.overview();
  skipped += 20_000;
  const detail = await admin.writer.job(job.id);
  expect(detail.job.status).toBe('done');
  return detail;
}

beforeAll(() => {
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
});

beforeEach(() => {
  const storage = new MemoryStorage();
  const start = Date.now();
  skipped = 0;
  // 40× faster, so a release's phases pass in milliseconds.
  server = createMockTdApi({ storage: () => storage, latencyMs: 0, now: () => start + skipped + (Date.now() - start) * 40, blobs: memoryBlobStore(), lock: undefined });
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', window.location.pathname);
});

const review = () => screen.findByRole('tablist', { name: 'Game mode' }).then((tabs) => tabs.closest('section')!);

describe('AI drafts to review', () => {
  it('a draft publishes through the Questions page’s path: approved, then the release goes out on its own', async () => {
    const { admin } = await signIn('betsson_admin');
    const { questions } = await aiJob(admin, 'penalty-questions', 2);
    const before = (await admin.releases.list({ limit: 1 })).items[0]!.id;
    renderTd(<TdWriterTab />);
    const section = await review();
    fireEvent.click(await within(section).findByRole('checkbox', { name: /plays in Riverton/ }));
    fireEvent.click(within(section).getByRole('checkbox', { name: /plays in Northgate/ }));
    fireEvent.click(within(section).getByRole('button', { name: 'Publish 2' }));
    const asked = await screen.findByRole('dialog', { name: 'Publish' });
    expect(within(asked).getByText(/Publish 2 questions\? Players get them in a minute, with anything else waiting/)).toBeTruthy();
    fireEvent.click(within(asked).getByRole('button', { name: 'Publish' }));

    await waitFor(async () => {
      for (const q of questions) expect((await admin.content('penalty-questions').get(q.id!)).status).toBe('approved');
    });
    expect(await screen.findByText(/is current now\./, undefined, { timeout: 5000 })).toBeTruthy();
    // Said published only once the current release holds both.
    expect(await within(section).findByText('Published: players have all 2 now.', undefined, { timeout: 5000 })).toBeTruthy();
    const current = (await admin.releases.list({ limit: 1 })).items[0]!;
    expect(current.id).not.toBe(before);
    // Live now: nothing of the mode waits any more.
    expect((await admin.writer.review({ mode: 'penalty-questions' })).items).toEqual([]);
  });

  it('a question whose category cannot go live is not published, and no release goes out for it', async () => {
    const { admin } = await signIn('betsson_admin');
    // A new category, held back by a question of it nobody has published: the AI's question cannot reach players alone.
    await admin.content('box-categories').create({ data: { key: 'invented-new-box', title: 'Invented new box' } });
    await admin.content('box-questions').create({ data: { categoryKey: 'invented-new-box', key: 'invented-sibling', q: 'Invented sibling question?', display: 'Sibling', aliases: ['sibling'] } });
    const { questions } = await aiJob(admin, 'box-questions', 1, 'invented-new-box');
    const before = (await admin.releases.list({ limit: 1 })).items[0]!.id;
    renderTd(<TdWriterTab />);
    const section = await review();
    fireEvent.click(within(section).getByRole('tab', { name: /^Round III/ }));
    const item = (await within(section).findByText(/plays in Riverton/)).closest('li')!;
    fireEvent.click(within(item).getByRole('button', { name: 'Publish' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Publish' })).getByRole('button', { name: 'Publish' }));

    const alert = await within(section).findByRole('alert');
    expect(within(alert).getByText('Invented new box').closest('li')!.textContent).toMatch(/The category goes live once all its questions are published: 1 more still to publish/);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(within(section).queryByRole('status')).toBeNull();
    expect(screen.queryByText(/Published: players have/)).toBeNull();
    expect((await admin.releases.list({ limit: 1 })).items[0]!.id).toBe(before);
    expect((await admin.content('box-questions').get(questions[0]!.id!)).status).toBe('approved');
  });

  it('select many: a draft someone changed, or published meanwhile, is refused by name, in plain words; the rest go', async () => {
    const { admin } = await signIn('betsson_admin');
    const { questions } = await aiJob(admin, 'penalty-questions', 3);
    renderTd(<TdWriterTab />);
    const section = await review();
    await within(section).findByText(/plays in Riverton/);
    const colleague = await clientFor('ops');
    const [changed, published] = await Promise.all(questions.slice(0, 2).map((q) => colleague.admin.content('penalty-questions').get(q.id!)));
    await colleague.admin.content('penalty-questions').edit(changed!.id, { version: changed!.version, data: { ...changed!.data, q: 'Invented: reworded by a colleague?' } });
    const ready = await colleague.admin.content('penalty-questions').ready(published!.id, published!.version);
    await colleague.admin.content('penalty-questions').approve(ready.id, ready.version);

    fireEvent.click(within(section).getByRole('checkbox', { name: 'Select all shown' }));
    fireEvent.click(within(section).getByRole('button', { name: 'Reject 3' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reject' });
    expect(within(dialog).getByText(/Reject 3 drafts\?/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Wrong' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reject' }));

    const alert = await within(section).findByRole('alert');
    expect(within(alert).getByText('2 refused')).toBeTruthy();
    expect(within(alert).getByText(/plays in Riverton/).closest('li')!.textContent).toMatch(/Someone changed it: refresh$/);
    expect(within(alert).getByText(/plays in Northgate/).closest('li')!.textContent).toMatch(/Already published: archive it from the Questions page$/);
    expect((await admin.content('penalty-questions').get(changed!.id)).status).toBe('draft');
    expect((await admin.content('penalty-questions').get(published!.id)).status).toBe('approved');
    expect((await admin.content('penalty-questions').get(questions[2]!.id!)).status).toBe('archived');
    // The published one waits for its release; it cannot be rejected from here any more.
    const waiting = (await within(section).findByText('Waiting to publish')).closest('li')!;
    expect((within(waiting).getByRole('button', { name: 'Reject' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

// Releases run in the mock's clock: under a loaded full run they take longer than a test's default 5 s.
describe('publishing automatically', { timeout: 30_000 }, async () => {
  const { mockSampled } = await import('@/lib/td/mock/writer');
  /** A release of everything approved now, gone out: the current release then records its rows. */
  async function releaseNow(admin: TdAdminApi) {
    await admin.releases.publish(`publish:${crypto.randomUUID()}`);
    await waitFor(async () => expect((await admin.releases.list({ limit: 1 })).active).toBeNull(), { timeout: 15_000 });
  }

  it('Generate now and each daily schedule take it (off by default); a schedule sends only what changed, at the version read', async () => {
    const { admin } = await signIn('betsson_admin');
    const { container } = renderTd(<TdWriterTab />);
    expect(await within(await review()).findByText('Nothing waits')).toBeTruthy();
    const now = screen.getByRole('heading', { name: 'Generate now' }).closest('section')!;
    const box = within(now).getByRole('checkbox', { name: 'Publish automatically' });
    expect(box.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(box);
    fireEvent.click(within(now).getByRole('button', { name: 'Generate' }));
    await waitFor(async () => expect((await admin.writer.overview()).jobs[0]?.autoPublish).toBe(true));

    const row = container.querySelector<HTMLElement>('#writer-schedule-penalty-questions-auto')!.closest('div.grid') as HTMLElement;
    expect(within(row).queryByLabelText('At most a day')).toBeNull();
    fireEvent.click(within(row).getByRole('checkbox', { name: 'Publish automatically' }));
    fireEvent.change(within(row).getByLabelText('At most a day'), { target: { value: '40' } });
    expect(within(row).getByText('Published on their own today: 0 of 100')).toBeTruthy();
    const sent: unknown[] = [];
    const inner = server;
    server = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('/admin/writer/schedules/') && init?.method === 'PATCH') sent.push(JSON.parse(String(init.body)));
      return inner(input, init);
    }) as typeof fetch;
    fireEvent.click(within(row).getByRole('button', { name: 'Save' }));
    await waitFor(async () =>
      expect((await admin.writer.overview()).schedules.find((s) => s.mode === 'penalty-questions')).toMatchObject({ autoPublish: true, autoDailyCap: 40 }),
    );
    expect(sent).toEqual([{ revision: 1, autoPublish: true, autoDailyCap: 40 }]);
    // A member who saw an older version is refused, never silently overwrites the change.
    await expect(admin.writer.schedule('penalty-questions', { revision: 1, hour: 5 })).rejects.toMatchObject({ status: 409 });
  });

  it('a release that would carry other changes too is left to a member, and says so', async () => {
    const { admin } = await signIn('betsson_admin');
    await releaseNow(admin);
    // A colleague's approval waits to be published.
    const other = await admin.content('penalty-questions').create({ data: { key: 'invented-waiting', q: 'Invented waiting question?', display: 'Waiting FC', aliases: ['waiting fc'] } });
    const ready = await admin.content('penalty-questions').ready(other.id, other.version);
    await admin.content('penalty-questions').approve(ready.id, ready.version);
    const { job } = await aiJob(admin, 'penalty-questions', 3, undefined, true);
    await waitFor(async () => expect((await admin.writer.job(job.id)).job.releaseState).toBe('held'));
    renderTd(<TdWriterTab />);
    fireEvent.click(await screen.findByRole('button', { name: 'See the questions' }));
    const auto = await within(await screen.findByRole('dialog')).findByRole('region', { name: 'Published automatically' });
    expect(within(auto).getByText('Not released automatically: other changes wait to be published too. Publish them from the Releases page.')).toBeTruthy();
    expect(within(auto).getByText('Other changes wait to be published with them: a member publishes from the Releases page.')).toBeTruthy();
  });

  it('the review page lists them apart, marked, and takes one out of the game in one click: archived, then a release of that removal alone', async () => {
    const { admin } = await signIn('betsson_admin');
    await releaseNow(admin);
    const { job, questions } = await aiJob(admin, 'penalty-questions', 3, undefined, true);
    await waitFor(async () => expect((await admin.writer.job(job.id)).job.releaseState).toBe('published'), { timeout: 15_000 });
    const live = questions.find((q) => !mockSampled(q.id!))!;
    renderTd(<TdWriterTab />);
    const section = await review();
    fireEvent.click(within(section).getByRole('tab', { name: /^Published automatically/ }));
    const item = (await within(section).findByText(live.q)).closest('li')!;
    expect(within(item).getByText('AI · automatic')).toBeTruthy();
    expect(within(item).getByText('In the game')).toBeTruthy();
    expect(within(item).queryByRole('checkbox')).toBeNull();
    fireEvent.click(within(item).getByRole('button', { name: 'Remove from the game' }));
    const asked = await screen.findByRole('dialog', { name: 'Archive Question' });
    expect(within(asked).getByText('Archive this question? It leaves the game at the next publish and can be restored.')).toBeTruthy();
    fireEvent.click(within(asked).getByRole('button', { name: 'Archive' }));
    await waitFor(async () => expect((await admin.content('penalty-questions').get(live.id!)).status).toBe('archived'));
    await waitFor(async () => expect((await admin.writer.review({ mode: 'penalty-questions', filter: 'auto' })).items.map((i) => i.id)).not.toContain(live.id), {
      timeout: 15_000,
    });
    // The current release (a withdrawal may make an earlier, identical release current again).
    const current = (await admin.releases.list({ limit: 1 })).pointer.releaseId!;
    expect((await admin.releases.get(current)).members.map((m: { id: string }) => m.id)).not.toContain(live.id);
  });

  it('a removal whose release would carry other waiting changes is not published blindly: the member gets every change to confirm', async () => {
    const { admin } = await signIn('betsson_admin');
    await releaseNow(admin);
    const { job, questions } = await aiJob(admin, 'penalty-questions', 3, undefined, true);
    await waitFor(async () => expect((await admin.writer.job(job.id)).job.releaseState).toBe('published'), { timeout: 15_000 });
    const live = questions.find((q) => !mockSampled(q.id!))!;
    // A colleague's approval waits to be published.
    const other = await admin.content('penalty-questions').create({ data: { key: 'invented-other', q: 'Invented other question?', display: 'Other FC', aliases: ['other fc'] } });
    const ready = await admin.content('penalty-questions').ready(other.id, other.version);
    await admin.content('penalty-questions').approve(ready.id, ready.version);
    const before = (await admin.releases.list({ limit: 1 })).items[0]!.id;
    renderTd(<TdWriterTab />);
    const section = await review();
    fireEvent.click(within(section).getByRole('tab', { name: /^Published automatically/ }));
    const item = (await within(section).findByText(live.q)).closest('li')!;
    fireEvent.click(within(item).getByRole('button', { name: 'Remove from the game' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Archive Question' })).getByRole('button', { name: 'Archive' }));
    expect(await screen.findByText(/Other changes wait to be published too, so the question was not taken out on its own/, undefined, { timeout: 15_000 })).toBeTruthy();
    // Nothing went out on its own; the removal waits, listed as such.
    expect((await admin.releases.list({ limit: 1 })).items[0]!.id).toBe(before);
    expect((await admin.writer.review({ mode: 'penalty-questions', filter: 'auto' })).items.find((i) => i.id === live.id)).toMatchObject({ removalPending: true });
  });

  it('a removal is said done only when the release players get no longer holds the question', async () => {
    const { admin } = await signIn('betsson_admin');
    await releaseNow(admin);
    const { job, questions } = await aiJob(admin, 'penalty-questions', 3, undefined, true);
    await waitFor(async () => expect((await admin.writer.job(job.id)).job.releaseState).toBe('published'), { timeout: 15_000 });
    const live = questions.find((q) => !mockSampled(q.id!))!;
    // The release the removal made still lists it (as when it was restored meanwhile).
    const inner = server;
    server = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await inner(input, init);
      if (!/\/admin\/releases\/r-[0-9a-f]+$/.test(String(input)) || (init?.method ?? 'GET') !== 'GET') return response;
      const body = await response.json();
      return new Response(JSON.stringify({ ...body, members: [...body.members, { type: 'penalty-questions', id: live.id, label: 'x', contentVersion: 1 }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }) as typeof fetch;
    renderTd(<TdWriterTab />);
    const section = await review();
    fireEvent.click(within(section).getByRole('tab', { name: /^Published automatically/ }));
    const item = (await within(section).findByText(live.q)).closest('li')!;
    fireEvent.click(within(item).getByRole('button', { name: 'Remove from the game' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Archive Question' })).getByRole('button', { name: 'Archive' }));
    const alert = await within(section).findByRole('alert', undefined, { timeout: 15_000 });
    expect(within(alert).getByText(/Still in the game: the release still holds it\. Try again\./)).toBeTruthy();
  });

  it('a removal is not said done when the release moved while it was checked (re-read last)', async () => {
    const { admin } = await signIn('betsson_admin');
    await releaseNow(admin);
    const { job, questions } = await aiJob(admin, 'penalty-questions', 3, undefined, true);
    await waitFor(async () => expect((await admin.writer.job(job.id)).job.releaseState).toBe('published'), { timeout: 15_000 });
    const live = questions.find((q) => !mockSampled(q.id!))!;
    // After the current release's rows were read, the pointer moves (a rollback): the last read sees another release.
    let detailRead = false;
    const inner = server;
    server = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await inner(input, init);
      const url = String(input);
      if ((init?.method ?? 'GET') !== 'GET') return response;
      if (/\/admin\/releases\/r-[0-9a-f]+$/.test(url)) detailRead = true;
      else if (/\/admin\/releases\?/.test(url) && detailRead) {
        const body = await response.json();
        return new Response(JSON.stringify({ ...body, pointer: { ...body.pointer, releaseId: 'r-0000000000000000', version: body.pointer.version + 1 } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return response;
    }) as typeof fetch;
    renderTd(<TdWriterTab />);
    const section = await review();
    fireEvent.click(within(section).getByRole('tab', { name: /^Published automatically/ }));
    const item = (await within(section).findByText(live.q)).closest('li')!;
    fireEvent.click(within(item).getByRole('button', { name: 'Remove from the game' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Archive Question' })).getByRole('button', { name: 'Archive' }));
    const alert = await within(section).findByRole('alert', undefined, { timeout: 15_000 });
    expect(within(alert).getByText(/Still in the game: the release still holds it\. Try again\./)).toBeTruthy();
  });
});
