// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudioEvent, StudioState } from '@/lib/studio-api';

const client = vi.hoisted(() => ({
  messages: vi.fn(), send: vi.fn(), stop: vi.fn(), undo: vi.fn(), newGame: vi.fn(), update: vi.fn(), share: vi.fn(), approve: vi.fn(), build: vi.fn(), continueBuild: vi.fn(), stopBuild: vi.fn(), listen: vi.fn(), games: vi.fn(), connectBegin: vi.fn(), connectFinish: vi.fn(), disconnect: vi.fn(),
}));
vi.mock('@/lib/studio-api', () => ({ STUDIO_URL: 'http://studio', studioPeople: [], studioClient: () => client }));
import GameStudioPage from '../studio/page';
import { Picture } from '../studio/stage';

const PREVIEW = 'http://games.test';
const state = (over: Partial<StudioState> = {}): StudioState => ({
  person: 'Lead', preview: PREVIEW, share: 'vercel', build: true, claude: 'own', busy: null, made: [], touched: [], behind: null, games: 'r1', pictures: 'http://pictures.test/p', shares: [], builds: [], you: { email: 'lead@example.com', canChange: true, canApprove: false }, ...over,
});
const flow = (id: string, kind: 'play' | 'screen', name: string) => ({ id, kind, name, group: '1v1', path: `/dev/studio/play?game=chess&flow=${id}` });
const GAMES = [{ key: 'chess', name: 'Chess', version: '1.0', flows: [flow('win', 'screen', 'You win'), flow('match', 'play', 'Play a match')] }, { key: 'darts', name: 'Darts', version: '1.0', flows: [flow('solo', 'play', 'Play')] }];
let emit: (e: StudioEvent) => void;
let refuse: (why: string) => void;
const post = (data: object, origin = PREVIEW) => act(() => { window.dispatchEvent(new MessageEvent('message', { data: { source: 'qb-studio', ...data }, origin })); });
const share = { id: 's1', game: 'chess', gameName: 'Chess', note: 'Faster', by: 'lead@example.com', at: '2026-12-22T10:00:00Z', state: 'ready' as const, url: 'https://c.vercel.app', error: null, files: ['src/a.tsx'], approved: null, buildId: null };

async function open(over?: Partial<StudioState>) {
  render(<GameStudioPage />);
  act(() => emit({ type: 'state', state: state(over) }));
  await screen.findByRole('heading', { name: /^As players have them/ });
  fireEvent.click(screen.getAllByRole('button', { name: /^Chess/ })[0]);
  await waitFor(() => expect(client.messages).toHaveBeenCalledWith('chess'));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('ResizeObserver', class { constructor(private readonly f: (e: unknown[]) => void) {} observe() { this.f([{ contentRect: { width: 900, height: 800 } }]); } disconnect() {} });
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
  for (const f of Object.values(client)) f.mockResolvedValue({});
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  client.messages.mockResolvedValue([]);
  client.games.mockResolvedValue({ revision: 'r1', games: GAMES });
  client.listen.mockImplementation((on: typeof emit, _lost: unknown, refused: typeof refuse) => { emit = on; refuse = refused; return () => undefined; });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Game Studio', () => {
  it('opens a game to play, and tells Claude which screen is open', async () => {
    await open();
    expect((await screen.findByTitle('Play a match')).getAttribute('src')).toBe(`${PREVIEW}/dev/studio/play?game=chess&flow=match&locale=en`);
    fireEvent.change(screen.getByLabelText('Message to Claude'), { target: { value: ' Five points ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(client.send).toHaveBeenCalledWith({ game: 'chess', flow: 'match', screen: 'Play a match', text: 'Five points' });
  });

  it('shows a game as on a computer, keeps that for the next game, and tells Claude', async () => {
    await open();
    fireEvent.click(await screen.findByRole('button', { name: 'Web' }));
    fireEvent.click(screen.getAllByRole('button', { name: /^Darts/ })[0]);
    expect((await screen.findByRole('button', { name: 'Web' })).getAttribute('aria-pressed')).toBe('true');
    fireEvent.change(screen.getByLabelText('Message to Claude'), { target: { value: 'Bigger' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(client.send).toHaveBeenCalledWith({ game: 'darts', flow: 'solo', screen: 'Play (web)', text: 'Bigger' });
  });

  it('connects the lead’s own Claude account before the chat opens', async () => {
    client.connectBegin.mockResolvedValue({ url: 'https://claude.com/signin' });
    client.connectFinish.mockRejectedValueOnce(new Error('Claude did not accept this code.'));
    await open({ share: 'hosted', claude: 'none' });
    fireEvent.change(screen.getByLabelText('Message to Claude'), { target: { value: 'Hello' } });
    expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(true);
    for (const code of ['wrong', ' right#1 ']) {
      fireEvent.click(await screen.findByRole('button', { name: 'Connect' }));
      expect((await screen.findByRole('link', { name: 'Open Claude' })).getAttribute('href')).toBe('https://claude.com/signin');
      fireEvent.change(screen.getByLabelText('2. Paste the code here.'), { target: { value: code } });
      fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
      await waitFor(() => expect(client.connectFinish).toHaveBeenLastCalledWith(code.trim()));
    }
    act(() => emit({ type: 'state', state: state({ share: 'hosted' }) }));
    expect(screen.queryByText('Connect your Claude account')).toBeNull();
    expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    expect(client.disconnect).toHaveBeenCalled();
  });

  it('shows everybody that Claude is not connected and who connects it, without a way to connect their own', async () => {
    await open({ share: 'hosted', claude: 'none', you: { email: 'owner@example.com', canChange: false, canApprove: true } });
    expect(screen.getByText('Not connected yet')).toBeTruthy();
    expect(screen.getByText('Claude is not connected yet')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Connect' })).toBeNull();
  });

  it('opens on pictures, and runs no game before one is opened', async () => {
    render(<GameStudioPage />);
    act(() => emit({ type: 'state', state: state() }));
    await screen.findByRole('heading', { name: /^As players have them/ });
    expect(document.querySelector('iframe')).toBeNull();
    const pictures = [...document.querySelectorAll('img')].map((i) => i.getAttribute('src'));
    expect(pictures).toEqual(['chess', 'darts'].map((g) => `http://pictures.test/p?game=${g}&locale=en&v=1.0`));
  });

  it('shows everybody the lead’s games first, with the ones they changed', async () => {
    render(<GameStudioPage />);
    act(() => emit({ type: 'state', state: state({ you: { email: 'owner@example.com', canChange: false, canApprove: true } }) }));
    expect(await screen.findByText(/Nothing made or changed yet/)).toBeTruthy();
    act(() => emit({ type: 'state', state: state({ touched: ['darts'], you: { email: 'owner@example.com', canChange: false, canApprove: true } }) }));
    const theirs = within(screen.getByRole('heading', { name: 'Lead’s games 1' }).closest('section')!);
    expect(theirs.getByText('Darts')).toBeTruthy();
    expect(theirs.getByText('Changed')).toBeTruthy();
  });

  it('keeps the chat of a changed game that players no longer have, and says why the games are not the latest', async () => {
    render(<GameStudioPage />);
    act(() => emit({ type: 'state', state: state({ touched: ['road-to-goal'], behind: 'They changed the same places.' }) }));
    expect(await screen.findByText(/Not the newest games yet\. They changed/)).toBeTruthy();
    fireEvent.click((await screen.findAllByRole('button', { name: /Road to goal/ }))[0]);
    expect(await screen.findByText(/Players no longer have Road to goal/)).toBeTruthy();
  });

  it('keeps the last picture under the next one, also when somebody went back to it', () => {
    const { container, rerender } = render(<Picture src="a" />);
    const pictures = () => [...container.querySelectorAll('img')];
    const show = (src: string) => { rerender(<Picture src={src} />); return pictures().map((i) => i.getAttribute('src')); };
    fireEvent.load(pictures().at(-1)!);
    show('b');
    fireEvent.load(pictures().at(-1)!);
    show('a');
    expect(show('c')).toEqual(['b', 'a', 'c']);
  });

  it('keeps the picture on the game until the game is there', async () => {
    await open();
    const frame = await screen.findByTitle('Play a match') as HTMLIFrameElement;
    const cover = () => document.querySelector('[aria-hidden].pointer-events-none.z-10')!;
    // The game's own picture from the list, and this screen's over it.
    expect([...cover().querySelectorAll('img')].map((i) => i.getAttribute('src'))).toEqual(['', '&flow=match'].map((f) => `http://pictures.test/p?game=chess${f}&locale=en&v=1.0`));
    expect(await screen.findByText('Loading the live game…')).toBeTruthy();
    const ready = (source: Window | null) => act(() => { window.dispatchEvent(new MessageEvent('message', { data: { source: 'qb-studio', type: 'ready', game: 'chess', flow: 'match', locale: 'en' }, origin: PREVIEW, source })); });
    ready(window);
    await new Promise((r) => setTimeout(r, 60));
    expect(cover().className).not.toContain('opacity-0');
    ready(frame.contentWindow);
    await waitFor(() => expect(cover().className).toContain('opacity-0'));
  });

  it('reads the list again when the games changed, and shows the old one until then', async () => {
    await open();
    client.games.mockResolvedValue({ revision: 'r2', games: [...GAMES, { key: 'golf', name: 'Golf', version: '1.0', flows: [] }] });
    act(() => emit({ type: 'state', state: state({ games: 'r2' }) }));
    expect(screen.getAllByText('Chess').length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Golf')).length).toBeGreaterThan(0);
  });

  it('leaves nothing on the page for somebody who may no longer come in', async () => {
    await open();
    act(() => refuse('This account cannot open Game Studio.'));
    expect(screen.getByText('This account cannot open Game Studio.')).toBeTruthy();
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('keeps a new game in the list after its making was undone', async () => {
    await open({ made: [{ key: 'penalty-kings', name: 'Penalty Kings' }] });
    fireEvent.click(screen.getAllByRole('button', { name: 'Penalty Kings' })[0]);
    expect(await screen.findByText(/Penalty Kings is not in this copy/)).toBeTruthy();
    expect(client.messages).toHaveBeenLastCalledWith('penalty-kings');
  });

  it('listens to the games’ own address only', async () => {
    await open();
    const frame = await screen.findByTitle('Play a match') as HTMLIFrameElement;
    const says = (message: string, origin: string) => act(() => { window.dispatchEvent(new MessageEvent('message', { data: { source: 'qb-studio', type: 'error', message }, origin, source: frame.contentWindow })); });
    says('Evil', 'https://evil.example');
    expect(screen.queryByText(/Evil/)).toBeNull();
    says('Broken', PREVIEW);
    expect(await screen.findByText(/Broken/)).toBeTruthy();
  });

  it('opens a game that was changed before only once', async () => {
    let read: (m: unknown[]) => void = () => undefined;
    client.messages.mockReturnValueOnce(Promise.resolve([])).mockReturnValueOnce(new Promise((r) => { read = r as typeof read; }));
    await open();
    const frame = await screen.findByTitle('Play a match');
    await act(async () => read([{ id: 'old', role: 'claude', text: 'Done.', at: '', state: 'done', change: { files: [] } }]));
    expect(await screen.findByText('Game changed')).toBeTruthy();
    await new Promise((r) => setTimeout(r, 250));
    expect(screen.getByTitle('Play a match')).toBe(frame);
  });

  it('shows Claude at work, then the change with an undo, and starts the game over', async () => {
    await open();
    const frame = await screen.findByTitle('Play a match');
    act(() => {
      emit({ type: 'state', state: state({ busy: { what: 'chat', game: 'chess', id: 'm' } }) });
      emit({ type: 'message', game: 'chess', message: { id: 'm', role: 'claude', text: '', at: '', state: 'working', steps: [{ kind: 'change', label: 'Changed Board' }] } });
    });
    expect(screen.getByText('Changed Board')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(client.stop).toHaveBeenCalledWith('m');
    act(() => {
      emit({ type: 'state', state: state() });
      emit({ type: 'message', game: 'chess', message: { id: 'm', role: 'claude', text: 'An exact answer is **5** now.', at: '', state: 'done', change: { files: [{ path: 'a', status: 'changed', added: 1, removed: 1 }] } } });
    });
    expect(await screen.findByTitle('Play a match')).not.toBe(frame);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(client.undo).toHaveBeenCalledWith('chess', 'm');
  });

  it('opens the changed game once, as soon as it can be tried, and keeps the one before it until then', async () => {
    await open();
    const old = await screen.findByTitle('Play a match') as HTMLIFrameElement;
    const ready = (frame: HTMLIFrameElement) => act(() => { window.dispatchEvent(new MessageEvent('message', { data: { source: 'qb-studio', type: 'ready' }, origin: PREVIEW, source: frame.contentWindow })); });
    const frames = () => screen.queryAllByTitle('Play a match') as HTMLIFrameElement[];
    ready(old);
    await new Promise((r) => setTimeout(r, 60));
    const says = (message: object) => act(() => emit({ type: 'message', game: 'chess', message: { id: 'm', role: 'claude', text: '', at: new Date(Date.now() - 65_000).toISOString(), state: 'working', steps: [{ kind: 'change', label: 'Changed Board', at: 12 }], ...message } }));
    says({ doing: 'Writing the change' });
    expect(screen.getByText('Writing the change…')).toBeTruthy();
    expect(screen.getByText(/^1:0\d$/)).toBeTruthy();
    says({ shown: 1 });
    expect(screen.getByText(/In the game now/)).toBeTruthy();
    await waitFor(() => expect(frames()).toHaveLength(2));
    const fresh = frames().find((f) => f !== old)!;
    expect([old.parentElement!.className, fresh.parentElement!.className].map((c) => c.includes('opacity-0'))).toEqual([false, true]);
    // More of it before the first one is there: the game that can be played stays.
    for (const shown of [2, 3, 4]) { says({ shown }); await new Promise((r) => setTimeout(r, 200)); }
    expect(frames()).toHaveLength(2);
    expect(frames()[0]).toBe(old);
    expect(fresh.isConnected).toBe(false);
    const last = frames()[1];
    ready(last);
    await waitFor(() => expect(frames()).toEqual([last]));
    says({ shown: 4, state: 'done', text: 'Done.', took: 83, change: { files: [] } });
    expect(screen.getByText('1 step in 1 min 23 s')).toBeTruthy();
    await new Promise((r) => setTimeout(r, 250));
    expect(frames()).toEqual([last]);
  });

  it('keeps what was typed when it could not be sent', async () => {
    client.send.mockRejectedValue(new Error('Claude is still working.'));
    await open();
    const box = screen.getByLabelText('Message to Claude') as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'Hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(box.value).toBe('Hello'));
  });

  it('keeps an unsent message while another game is open, and newer words over older ones', async () => {
    let answer: (m: unknown[]) => void = () => undefined;
    await open();
    fireEvent.change(screen.getByLabelText('Message to Claude'), { target: { value: 'Half a tho' } });
    client.messages.mockImplementation(() => new Promise((r) => { answer = r; }));
    fireEvent.click(screen.getAllByRole('button', { name: /^Darts/ })[0]);
    act(() => emit({ type: 'message', game: 'darts', message: { id: 'd', role: 'claude', text: 'new words', at: '', state: 'done' } }));
    await act(async () => answer([{ id: 'd', role: 'claude', text: 'old words', at: '', state: 'working' }]));
    expect(screen.getByText('new words')).toBeTruthy();
    expect((screen.getByLabelText('Message to Claude') as HTMLTextAreaElement).value).toBe('');
    fireEvent.click(screen.getAllByRole('button', { name: /^Chess/ })[0]);
    expect(((await screen.findByLabelText('Message to Claude')) as HTMLTextAreaElement).value).toBe('Half a tho');
  });

  it('builds only after an owner approved', async () => {
    await open({ shares: [share] });
    fireEvent.click(screen.getByRole('tab', { name: 'Shared 1' }));
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    expect((screen.getByRole('button', { name: 'Build it for real' }) as HTMLButtonElement).disabled).toBe(true);
    act(() => emit({ type: 'state', state: state({ shares: [{ ...share, approved: { by: 'owner@example.com', at: '' } }] }) }));
    fireEvent.click(screen.getByRole('button', { name: 'Build it for real' }));
    expect(client.build).toHaveBeenCalledWith('s1');
  });

  it('lets an owner read, play and approve, and change nothing', async () => {
    await open({ shares: [share], you: { email: 'owner@example.com', canChange: false, canApprove: true } });
    expect(screen.queryByLabelText('Message to Claude')).toBeNull();
    expect(screen.queryByRole('button', { name: 'New game' })).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Shared 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(client.approve).toHaveBeenCalledWith('s1');
  });

  it('opens a new game as soon as it is made', async () => {
    client.newGame.mockResolvedValue({ key: 'penalty-kings' });
    await open();
    fireEvent.click(screen.getAllByRole('button', { name: 'New game' })[0]);
    const form = within(await screen.findByRole('dialog'));
    fireEvent.change(form.getByLabelText('Name'), { target: { value: 'Penalty Kings' } });
    fireEvent.change(form.getByLabelText('The idea'), { target: { value: 'Shoot-out' } });
    fireEvent.click(form.getByRole('button', { name: 'Make it' }));
    await waitFor(() => expect(client.newGame).toHaveBeenCalledWith('Penalty Kings', 'Shoot-out'));
    expect(await screen.findByText('Claude is setting up the new game…')).toBeTruthy();
  });
});
