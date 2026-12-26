import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HarnessGameLine, HarnessGameLineDetail, HarnessLineMaker, HarnessLineStep, HarnessShelfItem } from '@/types';

const items = vi.fn((..._args: unknown[]) => ({ data: { pages: [{ total: 1, items: [thing()] }] }, isPending: false, isError: false, hasNextPage: false }));
vi.mock('@/hooks', () => ({ useHarnessGameItems: (...a: unknown[]) => items(...a), useHarnessGameLine: vi.fn(), useHarnessGameLines: vi.fn(), useHqClock: () => Date.now(), useWarmHarnessGames: () => vi.fn(), useHarnessMarks: () => ({}), useSetHarnessMark: () => ({}), useSettleHarnessMark: () => ({}) }));

const { gameGroups, GameLineView, GameListView, HowMade, ItemCard, modelVersion, stepState } = await import('../content/each-game');
const { shareText } = await import('../content/quality');

// Invented games.
const AT = '2026-12-24T08:00:00.000Z';
const thing = (over: Partial<HarnessShelfItem> = {}): HarnessShelfItem => ({ id: 'x1', title: 'Which club wears green moons?', lines: [{ text: 'Moon Rovers', mark: 'right' }, { text: 'Sun City', mark: 'wrong' }], tags: ['easy'], missing: [], madeBy: 'HQ agents', madeAt: AT, live: true, sources: [], note: '', ...over });
const step = (over: Partial<HarnessLineStep> = {}): HarnessLineStep => ({ name: 'Write', agent: 'writer', agentName: 'Writer', model: 'claude-opus-5-6', standIn: false, off: false, running: 0, queued: 0, done24h: 0, failed24h: 0, lastAt: null, stuck: '', does: '', ...over });
const maker = (over: Partial<HarnessLineMaker> = {}): HarnessLineMaker => ({ key: 'line', name: 'Line', what: 'Makes it.', run: 'agents', state: 'quiet', steps: [step()], running: 0, done24h: 0, failed24h: 0, lastAt: null, doing: null, reads: ['Web pages'], ...over });
const game = (key: string, tone: HarnessGameLine['status']['tone'], over: Partial<HarnessGameLine> = {}): HarnessGameLine => ({
  key, name: `Game ${key}`, group: 'daily', state: 'on', content: 'A list', how: '', status: { tone, label: tone, says: `Says ${key}` }, makers: [maker()], unit: ['day', 'days'],
  made: Array.from({ length: 14 }, (_, i) => ({ day: `2026-12-${String(11 + i)}`, n: i === 13 ? 2 : 0 })), byAgents: null, stock: 5, groups: 1, groupWord: ['day', 'days'], lastMadeAt: AT, daysLeft: null, storedThrough: null, sameAs: null, ...over,
});
const detail = (over: Partial<HarnessGameLineDetail> = {}): HarnessGameLineDetail => ({
  ...game('a', 'ok'), at: AT, problems: [], recipe: null, first: null,
  shelves: [{ key: 'kickoff', title: 'Questions', group: ['category', 'categories'], item: ['question', 'questions'], href: null, search: true, groups: [{ key: 'moon', name: 'moon clubs', live: 3, off: 1, fresh: 0, lastAt: null, split: [], note: '' }, { key: 'sun', name: 'sun clubs', live: 2, off: 0, fresh: 0, lastAt: null, split: [], note: '' }] }],
  ...over,
});

afterEach(() => { cleanup(); items.mockClear(); });

describe('the list of games', () => {
  it('puts what needs a look first, the worst on top, and names a game that plays the same questions under it', () => {
    const groups = gameGroups([game('a', 'ok'), game('b', 'off'), game('c', 'stuck'), game('d', 'hand'), game('e', 'ok', { sameAs: 'a' })]);
    expect(groups.map((g) => [g.key, g.games.map((x) => x.key)])).toEqual([['look', ['c', 'b']], ['runs', ['a']], ['hand', ['d']]]);
    expect(groups[1].games[0].also.map((x) => x.key)).toEqual(['e']);
  });

  it('opens a game named under another one by itself', () => {
    const open = vi.fn();
    render(<GameListView data={{ at: AT, paused: false, games: [game('a', 'ok'), game('e', 'quiet', { sameAs: 'a' })] }} onOpen={open} />);
    fireEvent.click(screen.getByRole('button', { name: 'Game e' }));
    expect(open.mock.calls).toEqual([['e']]);
  });

  it('says how many were made today, warms a game up when it is pointed at, and opens it', () => {
    const [open, point] = [vi.fn(), vi.fn()];
    render(<GameListView data={{ at: AT, paused: false, games: [game('a', 'ok')] }} onOpen={open} onPoint={point} />);
    expect(screen.getByText(/2 today/)).toBeTruthy();
    expect(screen.getAllByText(/Opus 5\.6/).length).toBeGreaterThan(0);
    fireEvent.pointerEnter(screen.getByRole('button', { name: 'Game a' }).closest('li')!);
    expect(point).toHaveBeenCalledWith('a');
    fireEvent.click(screen.getByRole('button', { name: 'Game a' }));
    expect(open).toHaveBeenCalledWith('a');
  });
});

describe('one game', () => {
  it('reads the worst thing about a step first', () => {
    expect(stepState(step({ stuck: 'no seat', running: 1 }))).toBe('stuck');
    expect(stepState(step({ running: 1, off: true }))).toBe('running');
    expect(stepState(step({ off: true, queued: 1 }))).toBe('off');
    expect(stepState(step({ failed24h: 2, done24h: 1 }))).toBe('failing');
    expect(stepState(step({ queued: 1 }))).toBe('waits');
    expect(stepState(step({ done24h: 1 }))).toBe('done');
    expect(stepState(step())).toBe('idle');
  });

  it('names a model as people do', () => {
    expect(['claude-opus-5-6', 'claude-haiku-5-5-20260101', 'claude-fable-6', 'gpt-6.1-sol', 'other'].map(modelVersion)).toEqual(['Opus 5.6', 'Haiku 5.5', 'Fable 6', 'GPT 6.1', 'other']);
  });

  it('shows why it is stuck and what failed', () => {
    render(<GameLineView now={Date.parse(AT)} onBack={() => undefined} game={detail({ makers: [maker({ steps: [step({ stuck: 'Two wait for a seat.' })] })], problems: [{ step: 'Write', agentName: 'Writer', n: 2, why: 'It ran out of memory' }] })} />);
    expect(screen.getByText('Two wait for a seat.')).toBeTruthy();
    expect(screen.getByText('It ran out of memory')).toBeTruthy();
  });

  it('opens on the page that came with it, and asks for the group that is chosen', () => {
    render(<GameLineView now={Date.parse(AT)} onBack={() => undefined} game={detail({ first: { shelf: 'kickoff', group: '', page: { total: 6, items: [thing()] } } })} />);
    expect(screen.getByText('Which club wears green moons?')).toBeTruthy();
    fireEvent.click(within(screen.getByRole('list', { name: 'Categories' })).getByText('Moon clubs'));
    expect(items.mock.calls.at(-1)!.slice(0, 3)).toEqual(['a', 'kickoff', expect.anything()]);
    expect(JSON.stringify(items.mock.calls.at(-1))).toContain('moon');
  });

  it('marks the right answer, and says why something is not in the game', () => {
    render(<ul><ItemCard item={thing({ live: false, note: 'Switched off by the editor', missing: ['ka'] })} /></ul>);
    expect(screen.getByText('Switched off by the editor')).toBeTruthy();
    expect(screen.getByLabelText(/right/i)).toBeTruthy();
  });
});

describe('how good the questions are', () => {
  const quality = { read: 10, good: 6, medium: 1, bad: 3, doubts: 1, lastAt: AT, why: [{ reason: 'boring fact', n: 2 }] };
  const shelf = (key: string, groups: string[]) => ({ key, title: key, group: ['answer', 'answers'] as [string, string], item: ['question', 'questions'] as [string, string], href: null, search: true, groups: groups.map((g) => ({ key: g, name: g, live: 3, off: 0, fresh: 0, lastAt: null, split: [], note: '' })) });

  it('says so when nobody has read the game, and nothing with a server that does not know', () => {
    const { rerender } = render(<GameLineView now={Date.parse(AT)} onBack={() => undefined} game={detail({ quality: null, qualityRead: true })} />);
    expect(screen.getByText(/has not read any of these yet/)).toBeTruthy();
    rerender(<GameLineView now={Date.parse(AT)} onBack={() => undefined} game={detail()} />);
    expect(screen.queryByText('How good they are')).toBeNull();
  });

  it('opens the weak ones and the ones to check, and counts nobody twice', () => {
    Element.prototype.scrollIntoView = vi.fn();
    render(<GameLineView now={Date.parse(AT)} onBack={() => undefined} game={detail({ quality, shelves: [shelf('room', ['moon']), shelf('judged', ['doubt', 'bad', 'good'])] })} />);
    expect(screen.getByText('boring fact')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^judged/ }).textContent).toBe('judged 6');
    fireEvent.click(screen.getByRole('button', { name: 'See 3' }));
    expect(items.mock.calls.at(-1)!.slice(0, 3)).toEqual(['a', 'judged', { group: 'bad', q: undefined }]);
    // Another group picked by hand, and the same button again.
    fireEvent.click(screen.getByRole('button', { name: /^Good/ }));
    expect(items.mock.calls.at(-1)![2]).toEqual({ group: 'good', q: undefined });
    fireEvent.click(screen.getByRole('button', { name: 'See 3' }));
    expect(items.mock.calls.at(-1)![2]).toEqual({ group: 'bad', q: undefined });
    fireEvent.click(screen.getByRole('button', { name: 'Check it' }));
    expect(items.mock.calls.at(-1)![2]).toEqual({ group: 'doubt', q: undefined });
    fireEvent.click(screen.getByRole('button', { name: /^room/ }));
    expect(items.mock.calls.at(-1)!.slice(0, 3)).toEqual(['a', 'room', { group: undefined, q: undefined }]);
  });

  it('has no such panel for a game nobody reads', () => {
    render(<GameLineView now={Date.parse(AT)} onBack={() => undefined} game={detail({ quality: null, qualityRead: false })} />);
    expect(screen.queryByText('How good they are')).toBeNull();
  });

  it('says at a question what the editor said of it', () => {
    render(<ul><ItemCard item={thing({ quality: { verdict: 'bad', reasons: ['too obvious'], right: 95, doubt: 'Moon Rovers wear blue', why: 'Everybody knows it.', at: AT } })} /></ul>);
    expect(screen.getByText('AI editor: weak, too obvious.')).toBeTruthy();
    expect(screen.getByText(/About 95 of 100 fans/)).toBeTruthy();
    expect(screen.getByText(/Moon Rovers wear blue/)).toBeTruthy();
  });

  it('never rounds a few down to none', () => {
    expect([shareText(0, 10), shareText(1, 1000), shareText(1, 3), shareText(0, 0)]).toEqual(['0%', 'under 1%', '33%', '0%']);
  });
});

describe('how it is made', () => {
  const rules = { good: ['A fan enjoys it'], never: ['What everyone knows'] };
  it('tells what each step does, the rules, and what to make more of', () => {
    render(<HowMade makers={[maker({ steps: [step({ does: 'Writes ten a day.' })] })]} recipe={{ rules, rulesOn: false, mix: { title: 'Kinds', rows: [{ name: 'Four options', n: 40, wish: null }, { name: 'Moon height', n: 4, wish: 'more' }, { name: 'Moon minute', n: 6, wish: 'never' }] } }} />);
    expect(screen.getByText('Writes ten a day.')).toBeTruthy();
    expect(screen.getByText('40 four options, 10 number questions')).toBeTruthy();
    expect(screen.getByText('Make more')).toBeTruthy();
    expect(screen.getByText(/not switched on/)).toBeTruthy();
  });

  it('is silent about rules in force, and shows nothing where there is nothing to tell', () => {
    const { container, rerender } = render(<HowMade makers={[]} recipe={{ rules, rulesOn: true, mix: null }} />);
    expect(screen.queryByText(/not switched on/)).toBeNull();
    rerender(<HowMade makers={[maker()]} recipe={null} />);
    expect(container.innerHTML).toBe('');
  });
});
