import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HarnessAgent, HarnessAgentOutput, HarnessAgentsWork, HarnessAgentWork, HarnessFlow, HarnessMaker, HarnessOverview } from '@/types';

const h = vi.hoisted(() => ({ contentFlow: vi.fn(), makers: vi.fn(), agentsWork: vi.fn(), agentLatest: vi.fn(), switchAgent: vi.fn(), setMark: vi.fn() }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: h }));
vi.mock('@/services', () => ({ apiClient: {}, ApiClientError: class extends Error {} }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { AGENT_PLAN, AGENT_GROUPS, PROGRAM_GROUPS, PROGRAM_PLAN } = await import('../content/agents-plan');
const { aiName, everybody, forGame, gameName, gamesOf, teamOf } = await import('../content/agents-team');
const { AgentsView } = await import('../content/agents-view');
const { doingText } = await import('../content/agent-panel');

// Invented games, programs and questions only; the agents' keys are HQ's own.
const NOW = Date.now();
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const agent = (slug: string, over: Partial<HarnessAgent> = {}) => ({ slug, name: slug.replace(/-/g, ' '), description: `About ${slug}`, model: 'gpt-9-sol', status: 'active', lastRunAt: null, ...over }) as HarnessAgent;
const did = (slug: string, over: Partial<HarnessAgentWork> = {}): HarnessAgentWork => ({ agent: slug, model: 'gpt-9-sol', standIn: false, now: [], queued: 0, made: [], failed: 0, lastAt: ago(5), failing: null, ...over });
const workOf = (...agents: HarnessAgentWork[]): HarnessAgentsWork => ({ at: ago(0), ageMs: 0, hours: 24, made: { plan: 0, write: 12, check: 345, translate: 6 }, failed: 2, agents });
const game = (key: string, maker: string, over: object = {}) => ({ key, name: `Game ${key}`, daysLeft: null, routes: [{ maker, reads: ['pages'] }], ...over });
const line = (key: string, state = 'today', run = 'agents') => ({ key, name: `Line ${key}`, what: 'Does it', run, state, lastAt: ago(30), steps: [] });
const flow = (over: object = {}) => ({ games: [game('moon', 'questions'), game('krill', 'kickoff'), game('zorb', 'draw', { daysLeft: 9, routes: [{ maker: 'draw', reads: ['facts'] }] })], makers: [line('questions'), line('kickoff'), line('draw', 'today', 'code')], ...over }) as unknown as HarnessFlow;
const maker = (id: string, over: Partial<HarnessMaker> = {}): HarnessMaker => ({
  id, name: `Program ${id}`, host: 'facts', on: 'facts', games: 'Some', when: 'Every night', what: `Does ${id}`, why: 'Needed', writes: 'Facts', live: false, ai: null, control: 'switch', every: 1440, offFor: 'A week.', canRun: true,
  isOn: true, connected: true, state: 'ok', switchedBy: null, switchedAt: null, seenAt: ago(60), startedAt: null, finishedAt: ago(60), lastOkAt: ago(60), says: '7 facts', runs: [{ at: ago(60), result: 'ok', says: '7 facts' }], ...over,
});
const overview = (agents: HarnessAgent[], paused = false) => ({ agents, settings: { paused }, runway: [] }) as unknown as HarnessOverview;
const team = (over: Partial<Parameters<typeof teamOf>[0]> = {}) => teamOf({ overview: overview([agent('fact-checker')]), flow: flow(), makers: [], work: workOf(), fresh: true, now: NOW, ...over });
const one = (over: Parameters<typeof team>[0]) => everybody(team(over).agents)[0]!;

describe('the words', () => {
  it('has three to five steps for every agent, and a group that exists', () => {
    for (const [slug, p] of Object.entries(AGENT_PLAN)) {
      expect(p.steps.length, slug).toBeGreaterThanOrEqual(3);
      expect(p.steps.length, slug).toBeLessThanOrEqual(5);
      expect(AGENT_GROUPS.map((g) => g.key), slug).toContain(p.group);
    }
    for (const [id, p] of Object.entries(PROGRAM_PLAN)) expect(PROGRAM_GROUPS.map((g) => g.key), id).toContain(p.group);
  });
  it('uses no internal names', () => {
    expect(JSON.stringify([AGENT_PLAN, PROGRAM_PLAN, AGENT_GROUPS, PROGRAM_GROUPS])).not.toMatch(/harness|slug|staging|job kind|payload/i);
  });
  it('names an AI by its short name', () => {
    expect(['claude-opus-5-6', 'claude-sonnet-5-6', 'gpt-6.1-sol', 'gpt-6.1', 'other-1'].map(aiName)).toEqual(['Opus 5.6', 'Sonnet 5.6', 'GPT 6.1', 'GPT 6.1', 'other-1']);
  });
});

describe('what a job is called', () => {
  const games = flow().games;
  it('names the game once', () => {
    const job = (doing: string, game: string | null) => doingText({ id: 'j', doing, game, since: ago(1) }, games);
    expect(job('Checking the facts of a puzzle', 'zorb')).toBe('Checking the facts of a puzzle, for Game zorb');
    expect(job('Answering 20 questions from Kick Off, without seeing our answers', 'krill')).toBe('Answering 20 questions from Kick Off, without seeing our answers');
    expect(job('Reading 20 things players are asked in Game zorb', 'zorb')).toBe('Reading 20 things players are asked in Game zorb');
    expect(job('Looking for right answers we miss in 5 questions', null)).toBe('Looking for right answers we miss in 5 questions');
  });
});

describe('who works for a game', () => {
  it('goes by the live map', () => {
    const { games } = flow();
    expect([...gamesOf({ lines: ['kickoff'] }, games)]).toEqual(['krill']);
    expect([...gamesOf('daily', games)]).toEqual(['zorb']);
    expect([...gamesOf('facts', games)]).toEqual(['zorb']);
    expect([...gamesOf(['moon', 'gone'], games)]).toEqual(['moon']);
    expect(gamesOf('all', games).size).toBe(3);
  });
  it('keeps only them, and drops a group with nobody left', () => {
    const { agents } = team({ overview: overview([agent('kickoff-writer'), agent('question-maker'), agent('localizer')]) });
    expect(forGame(agents, 'krill').map((g) => [g.key, g.workers.map((w) => w.id)])).toEqual([['writes', ['kickoff-writer']]]);
  });
});

it('files the questions of the bank under Kick Off, whose key is not theirs', () => {
  const games = [{ key: 'ranked', name: 'Old quiz' }, { key: 'zone-match', name: 'Kick Off' }] as Parameters<typeof gameName>[1];
  expect([gameName('ranked', games), gameName('zone-match', games), gameName('gone', games), gameName(null, games)]).toEqual(['Kick Off', 'Kick Off', null, null]);
});

describe('the state of an agent', () => {
  const now = [{ id: 'j', doing: 'Checking the facts of a question', game: 'ranked', since: ago(1) }];
  it('says what it is, the job it is on first', () => {
    expect(one({ work: workOf(did('fact-checker', { now, failing: 'x' })) }).state).toBe('working');
    expect(one({ work: workOf(did('fact-checker', { failing: 'The AI did not answer' })) })).toMatchObject({ state: 'failed', detail: 'The AI did not answer' });
    expect(one({ work: workOf(did('fact-checker', { queued: 3 })) })).toMatchObject({ state: 'waiting', detail: '3 jobs wait for it' });
    expect(one({ overview: overview([agent('fact-checker', { status: 'paused' })]) })).toMatchObject({ state: 'off', detail: 'Switched off' });
    expect(one({ overview: overview([agent('fact-checker')], true) })).toMatchObject({ state: 'off', detail: 'All agents are paused' });
  });
  it('is off when the only thing it works for is off', () => {
    const off = flow({ makers: [line('kickoff', 'off'), line('questions')] });
    expect(one({ overview: overview([agent('kickoff-writer')]), flow: off })).toMatchObject({ state: 'off', detail: 'Line kickoff is switched off' });
    expect(one({ overview: overview([agent('answer-checker-codex')]), flow: off }).state).toBe('waiting');
  });
  it('never calls an old word "now", and keeps what was made', () => {
    expect(one({ fresh: false, work: workOf(did('fact-checker', { now, made: [{ sort: 'check', n: 5, word: 'questions checked' }] })) })).toMatchObject({ state: 'unknown', now: [], made: [{ n: 5 }] });
  });
  it('names the AI that stands in, and the one it should be', () => {
    expect(one({ work: workOf(did('fact-checker', { model: 'claude-opus-9', standIn: true })) })).toMatchObject({ ai: 'Opus 9', brand: 'claude', instead: 'GPT 9' });
  });
});

describe('the team', () => {
  it('leaves out who makes no content, and still shows an agent it has no words for', () => {
    const { agents } = team({ overview: overview([agent('investor-scout'), agent('feedback-reader'), agent('comedian', { status: 'archived' as never }), agent('moon-writer'), agent('localizer'), agent('question-maker')]) });
    expect(agents.map((g) => [g.key, g.workers.map((w) => w.does)])).toEqual([['writes', [AGENT_PLAN['question-maker']!.does]], ['translates', [AGENT_PLAN.localizer!.does]], ['others', ['About moon-writer']]]);
  });
  it('puts programs in their groups, what needs a look first, without the copies for tests', () => {
    const t = team({ makers: [maker('moon-reader'), maker('krill-reader', { state: 'failed', says: 'No answer' }), maker('moon-reader-staging'), maker('zorb-list', { on: 'answerer' }), maker('by-hand', { host: 'hand', on: 'hand', state: 'hand' })] });
    expect(t.programs.map((g) => [g.key, g.workers.map((w) => [w.id, w.state])])).toEqual([['facts', [['krill-reader', 'failed'], ['moon-reader', 'waiting']]], ['answers', [['zorb-list', 'waiting']]], ['days', [['draw', 'waiting']]], ['hand', [['by-hand', 'hand']]]]);
    expect(t.copies).toBe(1);
  });
  it('calls a program off that was never started or that a setting keeps off', () => {
    const states = team({ makers: [maker('a', { state: 'silent', connected: false, waits: true }), maker('b', { state: 'silent', connected: false, host: 'game' }), maker('c', { state: 'silent', connected: false })] }).programs[0]!.workers;
    expect(Object.fromEntries(states.map((w) => [w.id, [w.state, w.detail]]))).toEqual({ a: ['off', 'Built, not started yet'], b: ['off', 'Off in the server settings'], c: ['unknown', 'Not connected to HQ yet'] });
  });
});

describe('the page', () => {
  const output = (over: Partial<HarnessAgentOutput> = {}): HarnessAgentOutput => ({
    id: 'o1', at: ago(3), game: 'ranked', shelf: 'bank', verdict: 'Passed', tone: 'good', why: 'Two pages say so.',
    item: { id: 'q1', title: 'Which moon is green?', lines: [{ text: 'Zorb', mark: 'right' }, { text: 'Blip', mark: 'wrong' }], tags: ['hard'], missing: [], madeBy: '', madeAt: null, live: true, sources: [], note: '', marks: [] }, ...over,
  });
  const show = (over: Partial<React.ComponentProps<typeof AgentsView>> = {}) => {
    const props = { data: overview([agent('fact-checker', { name: 'Fact Checker' }), agent('kickoff-writer', { name: 'Kick Off Writer' })]), open: null, onOpen: vi.fn(), game: null, onGame: vi.fn(), ...over };
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 1 } } })}><AgentsView {...props} /></QueryClientProvider>);
    return props;
  };
  beforeEach(() => {
    h.contentFlow.mockReset().mockResolvedValue(flow());
    h.makers.mockReset().mockResolvedValue({ at: ago(0), makers: [maker('moon-reader')] });
    h.agentsWork.mockReset().mockResolvedValue(workOf(did('fact-checker', { now: [{ id: 'j', doing: 'Checking the facts of a puzzle', game: 'zorb', since: ago(1) }], made: [{ sort: 'check', n: 1234, word: 'questions checked' }], failed: 2 })));
    h.agentLatest.mockReset().mockResolvedValue({ agent: 'fact-checker', outputs: [output(), output({ id: 'o2', shelf: null, verdict: 'Thrown out', tone: 'bad', item: { ...output().item, title: 'Which moon is blue?' } })] });
    h.switchAgent.mockReset().mockResolvedValue({});
  });
  afterEach(cleanup);

  it('says who works, on which AI, on what, and what was made', async () => {
    const { onOpen } = show();
    const card = (await screen.findByRole('button', { name: 'Fact Checker' })).closest('article')!;
    for (const text of ['Working now', 'GPT 9', 'Checking the facts of a puzzle, for Game zorb', '1,234', 'questions checked']) expect(within(card).getByText(text)).toBeTruthy();
    expect(card.textContent).toContain('In 24 hours, 2 failed. Last worked 5m ago.');
    expect(screen.getByText('345')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Fact Checker' }));
    expect(onOpen).toHaveBeenCalledWith('fact-checker');
  });

  it('shows only who works for the chosen game, and the way back', async () => {
    const { onGame } = show({ game: 'krill' });
    await screen.findByRole('button', { name: 'Kick Off Writer' });
    expect(screen.queryByRole('button', { name: 'Fact Checker' })).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('1 of 2 agents, 0 of 2 programs');
    fireEvent.click(screen.getByRole('button', { name: 'Show everyone' }));
    expect(onGame).toHaveBeenCalledWith(null);
    fireEvent.change(screen.getByLabelText('Who works for'), { target: { value: 'moon' } });
    expect(onGame).toHaveBeenLastCalledWith('moon');
  });

  it('opens an agent: its steps, its latest work with Good and Bad where they are kept, and its switch', async () => {
    show({ open: 'fact-checker' });
    const panel = await screen.findByRole('dialog', { name: 'Fact Checker' });
    expect(within(panel).getByText(AGENT_PLAN['fact-checker']!.steps[0]!)).toBeTruthy();
    const kept = (await within(panel).findByText('Which moon is green?')).closest('li')!;
    expect(within(kept).getByText('Zorb')).toBeTruthy();
    expect(within(kept).queryByText('Blip')).toBeNull();
    expect(within(kept).getByRole('button', { name: 'Good' })).toBeTruthy();
    expect(within(within(panel).getByText('Which moon is blue?').closest('li')!).queryByRole('button', { name: 'Good' })).toBeNull();
    fireEvent.click(within(panel).getByRole('switch', { name: 'Fact Checker: on' }));
    await waitFor(() => expect(h.switchAgent).toHaveBeenCalledWith('fact-checker', false));
  });

  it('opens a program: when it runs, what it said, and the button to start it', async () => {
    const { onOpen } = show({ open: 'moon-reader' });
    const panel = await screen.findByRole('dialog', { name: 'Program moon-reader' });
    for (const text of ['No AI, a program', 'When: Every night.', '7 facts']) expect(within(panel).getByText(text)).toBeTruthy();
    expect(within(panel).getByRole('button', { name: /Run now/ })).toBeTruthy();
    expect(h.agentLatest).not.toHaveBeenCalled();
    fireEvent.click(within(panel).getByRole('button', { name: 'Close' }));
    expect(onOpen).toHaveBeenCalledWith(null);
  });

  it('still shows the team when the server cannot say what they do, and claims nothing', async () => {
    h.agentsWork.mockRejectedValue(new Error('Not found'));
    show();
    const card = (await screen.findByRole('button', { name: 'Fact Checker' })).closest('article')!;
    expect(within(card).getByText('No news yet')).toBeTruthy();
    expect(screen.getByText(/could not be loaded/)).toBeTruthy();
    expect(screen.queryByText('Working now', { selector: 'article *' })).toBeNull();
    expect(card.textContent).toContain('What it made is not known now');
    expect(document.body.textContent).not.toContain('Nothing in 24 hours');
    expect(document.body.textContent).toContain('The rest of the page is right.');
  });

  it('does not call programs fine that it could not load', async () => {
    h.makers.mockRejectedValue(new Error('Not found'));
    h.agentsWork.mockRejectedValue(new Error('Not found'));
    show();
    await screen.findByRole('button', { name: 'Fact Checker' });
    expect(screen.getByText('The programs are not known now')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/All programs are fine|The rest of the page is right/);
  });

  it('says that one switched off still finishes its job', async () => {
    show({ data: overview([agent('fact-checker', { name: 'Fact Checker', status: 'paused' })]) });
    const card = (await screen.findByRole('button', { name: 'Fact Checker' })).closest('article')!;
    expect(card.textContent).toContain('Switched off. It finishes this first.');
  });

  it('marks as made by an agent only what it wrote itself', async () => {
    show({ open: 'fact-checker' });
    const good = await screen.findByRole('button', { name: 'Good' });
    fireEvent.click(good);
    await waitFor(() => expect(h.setMark).toHaveBeenCalled());
    expect(h.setMark.mock.calls[0]![2]).toMatchObject({ madeBy: '' });
  });
});
