import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EditorAccess } from '@/lib/editor-pages';
import { canAccessPath, guardRedirect, homeForRole } from '@/lib/freecroco/access';
import type { ReactNode } from 'react';

const api = vi.hoisted(() => ({ editorGoals: vi.fn(), editorDecideGoal: vi.fn(), editorAnswers: vi.fn(), editorDecideAnswer: vi.fn(), editorUndo: vi.fn(), localDeskEditors: vi.fn(), localDeskEditorsRight: vi.fn(), localDesk: vi.fn() }));
const h = vi.hoisted(() => ({ refresh: vi.fn(async () => undefined), error: vi.fn(), message: vi.fn() }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: api }));
vi.mock('@/providers', () => ({ useAuth: () => ({ user: { role: 'local_editor' }, refreshEditor: h.refresh }) }));
vi.mock('sonner', () => ({ toast: { error: h.error, message: h.message, success: vi.fn(), warning: vi.fn() } }));
vi.mock('../content/goal-replay', () => ({ GoalReplay: ({ onSeen }: { onSeen: (s: boolean) => void }) => <button type="button" onClick={() => onSeen(true)}>clip</button> }));
const { default: GoalsPage } = await import('../goals/page');
const { default: AnswersPage } = await import('../answers/page');
const { default: LocalPage } = await import('../local/page');
const { AuthContext } = await import('@/providers/auth-provider');
const { LocalDeskEditorsBox } = await import('../local/local-desk-editors-box');

const show = (page: ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>{page}</QueryClientProvider>);
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const access = (desk: boolean, goals: boolean, answers: boolean, waiting: Partial<EditorAccess['waiting']> = {}): EditorAccess => ({ rights: { desk, goals, answers }, waiting: { desk: 0, goals: 0, answers: 0, ...waiting } });
const goal = (n: number) => ({
  id: `g${n}`, goalId: `x${n}`, state: 'waiting', busy: false, title: `Vexo Lunardi ${n}`, scorer: `Lunardi ${n}`, match: 'Dust United vs Crater City', year: 2041, difficulty: 'easy', clip: 'https://clips.example/a.mp4', board: { players: [], steps: [], start: 0, goal: 1 },
  close: { drawn: 8, checked: 9 }, notes: [], options: [], funFact: '', bonus: '', leftOut: [], sources: [], rounds: 1, reason: '', at: '2026-12-31T05:00:00.000Z',
});
const doubt = (over = {}) => ({ id: 'd1', state: 'person', round: 2, doubt: 'The shield went to Mossford.', note: 'The two do not agree.', opinions: [], by: null, canOut: true, canUndo: false, at: '2026-12-31T05:00:00Z', game: 'zone-match', name: 'Kick Off', shelf: 'kickoff', item: 'k1', title: 'Who won the Tarnwick Shield?', ...over });
const refused = { id: 'a'.repeat(16), game: 'zone-match', question: 'Mossford × Fernland', answer: 'Ollo Brindle', verdict: 'right', reason: 'Two readers say so.', action: '', state: 'held' };

describe('the pages of an editor who is no admin', () => {
  beforeEach(() => { for (const m of [...Object.values(api), h.refresh, h.error, h.message]) m.mockReset(); h.refresh.mockResolvedValue(undefined); });
  afterEach(cleanup);

  it('opens only the pages they have, however the address is typed, of everything the CMS has', () => {
    const routes: string[] = [];
    const walk = (dir: string, at: string) => { for (const e of readdirSync(dir, { withFileTypes: true })) { if (e.isDirectory()) walk(join(dir, e.name), e.name.startsWith('(') ? at : `${at}/${e.name.replace(/^\[+(?:\.\.\.)?(\w+)\]+$/, 'x')}`); else if (e.name === 'page.tsx') routes.push(at); } };
    walk(join(process.cwd(), 'src/app/(dashboard)'), '');
    expect(routes.length).toBeGreaterThan(40);
    const open = (a?: EditorAccess) => routes.filter((r) => canAccessPath('local_editor', r, a)).sort();
    expect(open(access(true, true, true))).toEqual(['/hq/answers', '/hq/goals', '/hq/local']);
    expect(open(access(false, true, false))).toEqual(['/hq/goals']);
    expect(open(access(false, false, false))).toEqual([]);
    expect(open()).toEqual(['/hq/local']);
    for (const r of routes) if (!open(access(false, false, true)).includes(r)) expect(guardRedirect('local_editor', r, access(false, false, true)), r).toBe('/hq/answers');
    // Admins have the whole pages, and everybody else none.
    for (const role of ['admin', 'partner_staff', 'user', undefined]) for (const r of ['/hq/goals', '/hq/answers']) expect(canAccessPath(role, r), `${role} ${r}`).toBe(false);
    expect(homeForRole('local_editor', access(true, true, true, { answers: 2 }))).toBe('/hq/answers');
    expect(homeForRole('local_editor', access(true, true, true))).toBe('/hq/local');
    expect(homeForRole('local_editor', access(false, false, false))).toBe('/no-access');
  });

  it('puts a goal in the game only with its clip seen, asks for a note to send it back or refuse it, and undoes the last word', async () => {
    api.editorGoals.mockResolvedValue({ goals: [goal(1), goal(2)], last: null });
    api.editorDecideGoal.mockResolvedValue({ state: 'live' }); api.editorUndo.mockResolvedValue({ undone: true, note: 'It is out of the game again.' });
    show(<GoalsPage />);
    expect((await screen.findByText(/A yes puts the goal in Guess the Goal/))).toBeTruthy();
    await screen.findByRole('button', { name: 'Put in the game' });
    expect(button('Put in the game').disabled).toBe(true);
    fireEvent.click(button('clip'));
    api.editorGoals.mockResolvedValue({ goals: [goal(2)], last: { id: 'l1', title: 'Lunardi 1', word: 'yes', at: '', changed: false } });
    fireEvent.click(button('Put in the game'));
    await screen.findByText(/is in the game now/);
    expect(api.editorDecideGoal.mock.calls[0]![0]).toEqual({ id: 'g1', at: '2026-12-31T05:00:00.000Z', word: 'yes' });
    expect(h.refresh).toHaveBeenCalled();
    fireEvent.click(button('Not right'));
    expect([button(/^Send back/).disabled, button(/^Turn it down/).disabled]).toEqual([true, true]);
    fireEvent.change(screen.getByLabelText('What is not right'), { target: { value: 'The cross came from the left.' } });
    await waitFor(() => expect(button(/^Turn it down/).disabled).toBe(false));
    fireEvent.click(button(/^Turn it down/));
    await waitFor(() => expect(api.editorDecideGoal.mock.calls[1]![0]).toMatchObject({ id: 'g2', word: 'no', note: 'The cross came from the left.' }));
    await waitFor(() => expect(button('Undo').disabled).toBe(false));
    fireEvent.click(button('Undo'));
    await waitFor(() => expect(api.editorUndo).toHaveBeenCalledWith('goals', 'l1'));
    await waitFor(() => expect(h.message).toHaveBeenCalledWith('It is out of the game again.'));
    // Nothing of the Goal maker around it.
    expect(document.body.textContent).not.toMatch(/switch|Take out of the game|Extra question back/i);
  });

  it('says yes, no or not sure of a question and of a typed answer, and tells when the team has to correct it', async () => {
    api.editorAnswers.mockResolvedValue({ doubts: [doubt(), doubt({ id: 'd2', title: 'Another', canOut: false })], refused: [refused], total: 3, last: null });
    api.editorDecideAnswer.mockResolvedValue({ note: '' });
    show(<AnswersPage />);
    expect(await screen.findByText(/^A yes says that it is right/)).toBeTruthy();
    const questions = await screen.findByRole('region', { name: 'Is this question right?' });
    expect(within(questions).getAllByText(/the team does it by hand/)).toHaveLength(1);
    // The games go by the names players know.
    expect(document.body.textContent).not.toMatch(/zone.match/i);
    for (const [name, sent] of [['Yes, it is right: Ollo Brindle', { kind: 'refused', id: refused.id, word: 'yes' }], ['No, it is wrong: Another', { kind: 'doubts', id: 'd2', word: 'no' }], [/^Not sure: Who won/, { kind: 'doubts', id: 'd1', word: 'unsure' }]] as const) {
      await waitFor(() => expect(button(name).disabled).toBe(false));
      fireEvent.click(button(name));
      await waitFor(() => expect(api.editorDecideAnswer.mock.calls.at(-1)![0]).toEqual(sent));
    }
  });

  it('says when somebody else was first and reads the list again, and when the page is not theirs any more', async () => {
    api.editorAnswers.mockResolvedValueOnce({ doubts: [], refused: [refused], total: 1, last: null });
    api.editorDecideAnswer.mockRejectedValue(Object.assign(new Error('Somebody decided it meanwhile. Load the page again.'), { status: 409 }));
    show(<AnswersPage />);
    await screen.findByText('Ollo Brindle');
    api.editorAnswers.mockResolvedValue({ doubts: [], refused: [], total: 0, last: null });
    fireEvent.click(button(/^Yes, it is right/));
    expect(await screen.findByText(/^Nothing waits for you/)).toBeTruthy();
    expect(h.error.mock.calls[0]![0]).toContain('Somebody decided it meanwhile');
    cleanup(); h.refresh.mockClear();
    api.editorGoals.mockRejectedValue(Object.assign(new Error('Insufficient permissions'), { status: 403 }));
    show(<GoalsPage />);
    expect(await screen.findByText(/You cannot open this page any more/)).toBeTruthy();
    expect(h.refresh).toHaveBeenCalled();
  });

  it('offers no way back when somebody worked on it since', async () => {
    api.editorAnswers.mockResolvedValue({ doubts: [], refused: [], total: 0, last: { id: 'l1', title: 'Ollo Brindle', word: 'yes', at: '', changed: true } });
    show(<AnswersPage />);
    expect(await screen.findByText('Somebody worked on this since. Ask the team.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('closes at the first refused click, with its cards still on the screen and the rights not to be had', async () => {
    api.editorAnswers.mockResolvedValue({ doubts: [], refused: [refused], total: 1, last: null });
    api.editorDecideAnswer.mockRejectedValue(Object.assign(new Error('Insufficient permissions'), { status: 403 }));
    h.refresh.mockImplementation(() => new Promise(() => undefined));
    show(<AnswersPage />);
    await screen.findByText('Ollo Brindle');
    api.editorAnswers.mockImplementation(() => new Promise(() => undefined));
    fireEvent.click(button(/^Yes, it is right/));
    expect(await screen.findByText(/You cannot open this page any more/)).toBeTruthy();
    expect(screen.queryByText('Ollo Brindle')).toBeNull();
  });

  it('keeps the box of rights for admins when local questions are switched off, and for nobody else', async () => {
    api.localDesk.mockRejectedValue(Object.assign(new Error('Not found'), { status: 404 }));
    api.localDeskEditors.mockResolvedValue({ items: [] });
    const as = (role: string) => show(<AuthContext.Provider value={{ user: { role } as never, isLoading: false, isAuthenticated: true, login: vi.fn(), logout: vi.fn() }}><LocalPage /></AuthContext.Provider>);
    as('admin');
    expect(await screen.findByText('People who can work here')).toBeTruthy();
    cleanup(); as('local_editor');
    await waitFor(() => expect(document.body.textContent).toMatch(/\S/));
    await waitFor(() => expect(screen.queryByText('Loading…')).toBeNull());
    expect(screen.queryByText('People who can work here')).toBeNull();
  });

  it('lets an admin see and change the three rights of a person', async () => {
    const person = { userId: 'u1', email: 'tato@alazani.invalid', name: 'Tato Alazani', addedAt: '', lastSignInAt: null, rights: { desk: true, goals: false, answers: false } };
    api.localDeskEditors.mockResolvedValue({ items: [person, { ...person, userId: 'u2', name: 'Older server', rights: undefined }] });
    api.localDeskEditorsRight.mockResolvedValue({});
    show(<LocalDeskEditorsBox />);
    const boxes = async () => (await screen.findAllByRole('checkbox')) as HTMLInputElement[];
    expect((await boxes()).map((b) => [b.closest('label')!.textContent, b.checked])).toEqual([['Local questions', true], ['Goals', false], ['Doubtful answers', false]]);
    api.localDeskEditors.mockResolvedValue({ items: [{ ...person, rights: { desk: true, goals: true, answers: false } }] });
    fireEvent.click(screen.getByLabelText('Goals'));
    await waitFor(() => expect((screen.getByLabelText('Goals') as HTMLInputElement).checked).toBe(true));
    // That one alone: another admin may have changed the rest since this page was read.
    expect(api.localDeskEditorsRight.mock.calls).toEqual([['u1', 'goals', true]]);
  });
});
