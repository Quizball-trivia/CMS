import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HarnessAgent, HarnessAgentsWork, HarnessFlow, HarnessGameLine, HarnessMaker, HarnessOverview } from '@/types';

const h = vi.hoisted(() => ({ contentFlow: vi.fn(), makers: vi.fn(), agentsWork: vi.fn(), agentLatest: vi.fn(), switchAgent: vi.fn() }));
vi.mock('@/lib/harness-api', () => ({ harnessApi: h }));
vi.mock('@/services', () => ({ apiClient: {}, ApiClientError: class extends Error {} }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const { AgentsList, groupsOf, isWho, teamSays } = await import('../content/agents-list');
const { gamesToday, noneSays } = await import('../content/now');
const { hiddenGames, isShown, listed, shownGames } = await import('../content/play');
const { faultText, lineOf, stepStands } = await import('../content/way');
const { firstStep, forPlayers, inOrder, lightOf, refusedLately, stepOf, wayOf, whoSay } = await import('../content/way-plan');
const { jobImpact, lateFacts, needHand, oldSources, jobsOf, settled } = await import('../content/trouble');
const { stopsWhat } = await import('../content/switches');
const { DaysTop, shortLine } = await import('../content/all-games');
const { boardOf } = await import('../content/each-game');
const { AGENT_PLAN } = await import('../content/agents-plan');
const { worksFor } = await import('../content/agents-team');
const { standLine, standOf } = await import('../content/stand');
const { badDoes, marksDo, markTeaches, whoMade, whoOf } = await import('../content/mark-does');
const { limitSays, limitTime, weekOf, whenSays, without } = await import('../content/limit');
const { gameTop } = await import('../content/one-game');
const { sayMatch } = await import('../content/say-match');
const { dayBefore, lastNight, newsOf, plainWords, previousCount, sortFaults, titleOf } = await import('../content/faults');
type Worker = import('../content/agents-team').Worker;
type Input = Parameters<typeof wayOf>[0];

// The way of a question in six steps, and the list of agents under them. Invented games and programs; the keys are HQ's own.
const NOW = Date.now();
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const worker = (id: string, group: string, over: Partial<Worker> = {}): Worker => ({ id, group, name: id, does: '', state: 'waiting', detail: '', now: [], made: [], failing: null, lastAt: ago(30), games: new Set(['moon']), ...over }) as Worker;
const game = (over: Partial<HarnessGameLine> = {}): HarnessGameLine => ({ key: 'moon', name: 'Moon Quiz', unit: ['question', 'questions'], made: [{ day: 'a', n: 4 }, { day: 'b', n: 0 }], stock: 900, daysLeft: null, makers: [{ key: 'line', state: 'today', run: 'agents', reads: ['Web pages'] }], sameAs: null, ...over }) as unknown as HarnessGameLine;
const way = (workers: Worker[], over: Partial<Input> = {}) => {
  const steps = wayOf({ team: { agents: [{ key: 'all', title: '', note: '', workers }], programs: [], copies: 0 } as unknown as Input['team'], game: null, made: null, football: null, refused: null, checker: null, ago: () => '30m ago', ...over });
  return { steps, at: (key: string) => steps.find((s) => s.key === key)! };
};
const counts = (over: object = {}) => ({ counts: { all: 12, moving: 3, live: 7, out: 2, person: 0, ...over } });

describe('the six steps', () => {
  it('has a place for everybody, also for somebody nobody described yet', () => {
    expect([['x', 'writes'], ['x', 'checks'], ['x', 'translates'], ['x', 'reads'], ['x', 'facts'], ['transfer-scout', 'reads'], ['x', 'new-group']].map(([id, group]) => stepOf({ id: id!, group: group! }))).toEqual(['make', 'check', 'translate', 'again', 'source', 'source', 'make']);
  });
  it('is red only for what stopped, and grey for what is off', () => {
    expect((['working', 'waiting', 'look', 'failed', 'off', 'hand', 'unknown'] as const).map((state) => lightOf({ state, failing: null }))).toEqual(['working', 'fine', 'fine', 'needs', 'off', 'off', 'off']);
    expect(lightOf({ state: 'failed', agent: {} as never, failing: 'The AI account had reached its limit' })).toBe('fine');
    expect(inOrder([worker('off', 'writes', { state: 'off' }), worker('fine', 'writes'), worker('busy', 'writes', { state: 'working' }), worker('broken', 'writes', { state: 'failed' })]).map((w) => w.id)).toEqual(['broken', 'busy', 'fine', 'off']);
  });
  it('counts the day', () => {
    const { at } = way([worker('w', 'writes')], { made: counts() });
    expect([at('make'), at('check'), at('game')].map((s) => [s.number, s.says])).toEqual([['12', 'Worked 30m ago'], ['9', 'Runs with each new one'], [null, 'Open to players']]);
    expect(at('check').more).toBe('7 passed, 2 removed');
    const lines = [game(), game({ key: 'krill', made: [{ day: 'b', n: 2 }] }), game({ key: 'copy', sameAs: 'krill', made: [{ day: 'b', n: 2 }] })];
    expect(way([], { made: counts(), lines }).at('game')).toMatchObject({ number: null, words: '1 of our 2 games got something new today' });
  });
  it('says why a question that passed is not one more in the game', () => {
    const days = game({ daysLeft: 20, unit: ['day', 'days'], made: [{ day: 'b', n: 2 }] });
    expect(way([], { game: days, made: counts() }).at('game').note).toBe('7 questions passed today. One day of this game is made of many questions, so here HQ counts days: 2 new days today.');
    expect(way([], { game: game({ made: [{ day: 'b', n: 7 }] }), made: counts() }).at('game').note).toBeUndefined();
  });
  it('does not call somebody at work on a game while they work on another one', () => {
    const busy = worker('c', 'checks', { state: 'working', games: new Set(['moon', 'krill']), now: [{ id: 'j', doing: 'Checking', game: 'krill', since: '' }] });
    expect(way([busy]).at('check').light).toBe('working');
    expect(way([busy], { game: game() }).at('check').light).toBe('fine');
    expect(way([busy], { game: game({ key: 'krill' }) }).at('check').light).toBe('working');
  });
  it('turns red for a job that broke off, and does not turn one game red for it', () => {
    const football = { totals: { people: 1000 }, check: { at: ago(5), watch: [{ id: 'source-old', title: 'Old', detail: '', ok: false }] } } as unknown as Input['football'];
    const broken = worker('f', 'facts', { state: 'failed' });
    expect(way([broken], { football }).at('source')).toMatchObject({ number: null, light: 'needs', says: '1 broken', note: '1 of our 1 sources is out of date. The games go on, but a right answer about a new match can be refused.' });
    const one = game({ makers: [{ key: 'l', state: 'today', run: 'code', reads: ['Shared football database'] }] as never });
    expect(way([broken], { football, game: one }).at('source')).toMatchObject({ light: 'fine', says: 'Uses the facts we saved before' });
  });
  it('turns red when a game runs out, and says when a step is not needed', () => {
    expect(way([], { game: game({ daysLeft: 3 }) }).at('game')).toMatchObject({ number: '3', words: 'days ready', light: 'needs', says: 'Runs out: nobody adds more' });
    expect(way([], { game: game({ key: 'football-grid' }) }).at('translate')).toMatchObject({ skipped: true, light: 'off' });
    expect(way([], { game: game({ makers: [{ key: 'a', state: 'quiet', run: 'outside', onlyAnswers: true, reads: [] }] as never }) }).at('make')).toMatchObject({ number: null, words: 'No new questions, only new right answers' });
  });
  it('opens a step by itself only when it needs a person', () => {
    const key = (...list: Worker[]) => firstStep(way(list).steps);
    expect([key(worker('a', 'writes'), worker('b', 'reads', { state: 'failed' }), worker('c', 'checks', { state: 'working' })), key(worker('c', 'checks', { state: 'working' })), key()]).toEqual(['again', null, null]);
  });
  it('reads the last day of refused answers of a game', () => {
    const days = [{ day: '1', game: 'tic-tac-toe', judged: 5, right: 1 }, { day: '2', game: 'tic-tac-toe', judged: 8, right: 2 }, { day: '2', game: 'krill', judged: 4, right: 0 }] as never;
    expect([refusedLately(days, 'football-grid'), refusedLately(days, null), refusedLately(days, 'zorb')]).toEqual([{ day: '2', judged: 8, right: 2 }, { day: '2', judged: 12, right: 2 }, null]);
  });
  it('says a fault in plain words', () => {
    expect(['Stopped: exit-code, code 1', 'No page answered'].map(faultText)).toEqual(['it ended with an error (code 1)', 'No page answered']);
  });
});

it('leaves out the games that are not on the Play page', () => {
  const games = [{ key: 'zone-match', name: 'Zone match' }, { key: 'ultimo', name: 'Krill' }, { key: 'moon', name: 'Moon Quiz' }];
  expect(shownGames(games).map((g) => g.name)).toEqual(['Kick Off', 'Moon Quiz']);
  expect(hiddenGames(games).map((g) => g.key)).toEqual(['ultimo']);
  expect([isShown('free-kicks'), forPlayers({ games: new Set(['ultimo']) }), forPlayers({ games: new Set() }), listed(['a', 'b', 'c'])]).toEqual([false, false, true, 'a, b and c']);
});

  it('says in one line whether there is anything to do about the days, and never shows a green tick while a daily game is short', () => {
  const day = (name: string, left: number, keeps: number | null, filling = true) => ({ key: name, name, days: { left, to: null, wants: Math.max(30, keeps ?? 0), keeps, short: left < Math.max(30, keeps ?? 0), urgent: left < 7, filling } });
  expect(shortLine([day('Pebble', 13, 13), day('Krill', 23, 30)])).toBe('');
  expect(shortLine([day('Zorb', 9, 30, false), day('Krill', 23, 30)])).toBe('Nobody adds days to Zorb (9 of 30).');
  expect([shortLine([day('Moss', 40, null)]), shortLine([day('Moss', 3, null, false)])]).toEqual(['', 'Nobody adds days to Moss (3 of 30).']);
  render(<DaysTop id="d" list={[day('Krill', 23, 30)]} known about="Daily games" all={23} />);
  expect(screen.queryByRole('img', { name: 'Good' })).toBeNull();
  expect(screen.queryByRole('img', { name: 'Good to know' })).toBeNull();
  cleanup();
  render(<DaysTop id="d" list={[day('Moss', 40, 30)]} known about="Daily games" all={23} />);
  expect(screen.getByRole('img', { name: 'Good' })).toBeTruthy();
});
it('reads a 3×3 board out of its text, and nothing else', () => {
  const lines = (...text: string[]) => text.map((t) => ({ text: t, mark: 'right' as const }));
  const rows = lines('Moon Rovers: Krill 1,204, Zorb 7, Pebble Cup winner 12', 'Moss: Krill 3, Zorb 4, Pebble Cup winner 5', 'Sand: Krill 6, Zorb 8, Pebble Cup winner 9');
  expect(boardOf({ title: 'Moon Rovers, Moss, Sand × Krill, Zorb, Pebble Cup winner', lines: rows })).toEqual({ across: ['Krill', 'Zorb', 'Pebble Cup winner'], down: [{ name: 'Moon Rovers', answers: [1204, 7, 12] }, { name: 'Moss', answers: [3, 4, 5] }, { name: 'Sand', answers: [6, 8, 9] }] });
  expect([boardOf({ title: 'Who won the Pebble Cup?', lines: rows }), boardOf({ title: 'Moss, Sand × Krill, Zorb', lines: rows }), boardOf({ title: 'Moon Rovers, Moss, Sand × Krill, Zorb, Cup', lines: rows })]).toEqual([null, null, null]);
});

it('shows only games that need something, and puts the rest behind Show all games', () => {
  const lines = [game(), game({ key: 'krill', name: 'Krill Days', daysLeft: 20, made: [{ day: 'b', n: 1 }], unit: ['day', 'days'] }), game({ key: 'zorb', name: 'Zorb', daysLeft: 4 }), game({ key: 'full', name: 'Full One', made: [{ day: 'b', n: 3 }] }), game({ key: 'guess-the-goal', name: 'Goal Game' }), game({ key: 'ultimo', name: 'Hidden' }), game({ key: 'copy', sameAs: 'moon' })];
  const { needs, rest } = gamesToday(lines, { games: [{ key: 'moon', name: '', n: 12, live: 7, moving: 3, out: 2 }] } as never, { games: { krill: { keeps: 30 }, zorb: { keeps: 30 } } } as never, 2);
  // Waiting goals are already in Today's top inbox, so Guess the Goal is not duplicated in needs.
  expect(needs.map((r) => [r.name, r.fresh.says, r.days?.left ?? r.live])).toEqual([['Zorb', 'nothing new', 4], ['Krill Days', '1 new day', 20]]);
  // Games that do not need anything sit in rest, with new today first.
  expect(rest.map((r) => [r.name, r.written])).toEqual([['Full One', null], ['Goal Game', null], ['Moon Quiz', { all: 12, passed: 7, moving: 3, out: 2 }]]);
  expect([noneSays(rest.slice(2)), noneSays(rest.slice(1))]).toEqual(['1 other game has enough or never runs out.', '2 other games have enough or never run out.']);
  // An older server does not say what is on its way.
  expect(gamesToday(lines, { games: [{ key: 'moon', name: '', n: 12, live: 7 }] } as never, undefined).rest.find((r) => r.key === 'moon')!.written).toEqual({ all: 12, passed: 7, moving: null, out: null });
});

it('keeps games with unknown stock in the open list with a plain notice instead of counting them as having enough', () => {
  const lines = [game({ key: 'football-grid', name: 'Grid', stock: 5000, playable: undefined }), game({ key: 'moon', name: 'Moon Quiz', stock: 900 })];
  const { needs, rest } = gamesToday(lines, null, undefined);
  expect(needs.map((r) => [r.key, r.live])).toEqual([['football-grid', null]]);
  expect(rest.map((r) => r.key)).toEqual(['moon']);
  expect(noneSays(rest)).toBe('1 other game has enough or never runs out.');
});

it('never says Nothing to do when a squad list or Wikidata failure is new or asks for a person', () => {
  const newWiki = jobImpact({ id: 'wikidata', title: 'The nightly read of Wikidata', state: 'new', detail: 'Disk full while writing file' });
  const newSquads = jobImpact({ id: 'quizball-tm-crawl', title: 'The nightly squad list crawl', state: 'new', detail: 'Parser crashed after layout change' });
  const asksPerson = jobImpact({ id: 'wikidata', title: 'The nightly read of Wikidata', state: 'known', detail: 'Wikidata refuses us and a person needs to look at the login' });
  const knownBlock = jobImpact({ id: 'wikidata', title: 'The nightly read of Wikidata', state: 'known', detail: 'Wikidata refuses us: 10 nights in a row nothing new came' });
  const knownSquads = jobImpact({ id: 'quizball-tm-crawl', title: 'The nightly squad list crawl', state: 'known', detail: 'The site refuses us, and the crawl waits until 28 Dec 12:58.' });
  for (const impact of [newWiki, newSquads, asksPerson]) {
    expect(impact.needsAction).toBe(true);
    expect(impact.action).not.toMatch(/nothing to do/i);
  }
  expect(knownBlock).toMatchObject({ needsAction: false, action: expect.stringMatching(/Nothing to do/) });
  expect(knownSquads).toMatchObject({ needsAction: false, action: expect.stringMatching(/Nothing to do/) });
});

describe('what is broken', () => {
  const program = (id: string, over: Partial<Worker> = {}) => worker(id, 'facts', { program: { id, isOn: true, state: 'ok' } as never, ...over });
  const team = (...workers: Worker[]) => ({ agents: [], programs: [{ key: 'facts', title: '', note: '', workers }], copies: 0 }) as unknown as Input['team'];
  const job = (id: string, over: object = {}) => ({ id, title: `Job ${id}`, ok: false, detail: 'It brought nothing', ...over });
  const now = team(program('pebbles', { state: 'failed', lastAt: ago(90) }), program('moss', { state: 'off' }), program('sand'));
  it('tells new trouble from what is solved, known or off', () => {
    const watch = [job('pebbles', { detail: 'A person looked and mended it' }), job('moss'), job('sand'), job('source-old'), job('lost'), job('good', { ok: true }), job('told', { state: 'known' })];
    expect(jobsOf(watch, now).map((j) => [j.id, j.state])).toEqual([['pebbles', 'solved'], ['moss', 'off'], ['sand', 'new'], ['source-old', 'known'], ['lost', 'new'], ['good', 'fine'], ['told', 'known']]);
    const after = settled(now, { at: ago(5), watch } as never).programs[0]!.workers;
    expect(after.map((w) => [w.id, lightOf(w)])).toEqual([['job:lost', 'needs'], ['pebbles', 'fine'], ['moss', 'off'], ['sand', 'needs']]);
  });
  it('says what of the football is late, and since when, and nothing it has no day for', () => {
    const old = (id: string, detail: string, state = 'known') => ({ id, detail, state }) as never;
    expect(lateFacts([old('source-last_match', 'Played on 4 Mar, 90 days ago'), old('source-match_records', 'The newest was read on 1 Mar, 93 days ago'), old('source-krill_seasons', 'No day here'), old('source-moss', 'The newest was read on 2 Mar')]))
      .toEqual([{ name: 'Line-ups and goals', since: 'Missing since 4 Mar' }, { name: 'Results', since: 'Missing since 1 Mar' }]);
    expect(lateFacts([old('source-last_match', 'Played on 4 Mar', 'fine')])).toEqual([]);
  });
  it('shows a job once, under the name HQ has for it, and calls nothing broken that ran and has something left over', () => {
    const makers = team(program('football-copy', { state: 'failed', lastAt: ago(90), failing: 'Stopped: exit-code, code 3' }), program('kickoff-numbers', { state: 'waiting', lastAt: ago(90) }));
    const watch = [
      job('quizball-football-copy', { detail: 'It failed at 1 Jan 12:05 (exit-code, code 3).' }),
      job('kickoff-facts-nightly', { detail: 'It runs, but has brought nothing new since 24 Dec' }),
      job('two-records', { detail: 'Looked for every morning, last on 1 Jan 10:24, Georgian time. 2 pairs need a person: Moss Pebble, Sand Krill.' }),
      job('sand-pairs', { detail: 'Timed out: 2 pairs need a person' }),
      job('moss-facts', { detail: 'It runs, but has brought nothing new since 24 Dec. It failed at 1 Jan 11:16 (exit-code, code 1).' }),
    ];
    const after = settled(makers, { at: ago(5), watch } as never).programs[0]!.workers;
    expect(after.map((w) => [w.id, lightOf(w)])).toEqual([['job:two-records', 'fine'], ['job:sand-pairs', 'needs'], ['job:moss-facts', 'needs'], ['football-copy', 'needs'], ['kickoff-numbers', 'fine']]);
    const says = (id: string) => lineOf(after.find((w) => w.id === id)!, [], () => '1h ago');
    expect([says('job:two-records'), says('kickoff-numbers'), says('football-copy')]).toEqual(['It runs. A person has to decide', 'It runs, but brings nothing new', 'Broken: its last try failed 1h ago']);
  });
  it('is red again when it breaks after the watchman looked', () => {
    const watch = [job('pebbles', { detail: 'A person looked and mended it' })];
    expect(lightOf(settled(now, { at: ago(120), watch } as never).programs[0]!.workers[0]!)).toBe('needs');
  });
  it('ignores watch results older than the program latest completed run', () => {
    const recovered = team(
      program('sand', { state: 'waiting', lastAt: ago(10), detail: 'Ran cleanly' }),
      program('pebbles', { state: 'failed', lastAt: ago(10), failing: 'Timed out', detail: 'Timed out' }),
    );
    const oldWatch = [
      job('sand', { state: 'new', detail: 'Earlier failure' }),
      job('pebbles', { state: 'known', detail: 'Old known source' }),
    ];
    const [sand, pebbles] = settled(recovered, { at: ago(60), watch: oldWatch } as never).programs[0]!.workers;
    expect(sand!.state).toBe('waiting');
    expect(sand!.detail).toBe('Ran cleanly');
    expect(pebbles!.state).toBe('failed');
    expect(pebbles!.detail).toBe('Timed out');
  });
  it('treats a known failure that asks for a person as broken work and never says nothing to do now', () => {
    const watch = [
      job('sand', { state: 'known', detail: 'The site refuses us and a person needs to look at the login' }),
      job('wikidata', { state: 'known', detail: 'Schema changed; a person must fix the parser' }),
    ];
    expect(jobsOf(watch, now).map((j) => [j.id, j.state])).toEqual([['sand', 'new'], ['wikidata', 'new']]);
    const workers = settled(now, { at: ago(5), watch } as never).programs[0]!.workers;
    expect(needHand(workers).map((w) => w.id).sort()).toEqual(['job:wikidata', 'pebbles', 'sand']);
    const sandAfter = workers.find((w) => w.id === 'sand')!;
    expect(sandAfter.state).toBe('failed');
    expect(sandAfter.detail).not.toMatch(/nothing to do/i);
  });
});

it('says what stops, what goes on and in which games', () => {
  const games = [{ key: 'moon', name: 'Moon Quiz' }, { key: 'krill', name: 'Krill Days' }, { key: 'zone-match', name: 'Kick Off' }, { key: 'friendly', name: 'Friendly' }];
  const of = (keys: string[], over: Partial<Worker> = {}) => stopsWhat(worker('a', 'facts', { does: 'Reads the tides.', games: new Set(keys), ...over }), games);
  expect(of(['moon', 'krill', 'ultimo'])).toMatchObject({ names: ['Krill Days', 'Moon Quiz'], where: 'Krill Days and Moon Quiz', stops: 'This work: reads the tides.', now: null });
  // A game that asks the questions of another one stands under it, and is not counted.
  expect(of(['zone-match', 'friendly'])).toMatchObject({ names: ['Kick Off'], where: 'Kick Off (with Friendly)' });
  expect([of(['moon', 'krill', 'zone-match', 'friendly']).where, of([]).where, of(['ultimo']).where]).toEqual(['All 3 games', 'No game by itself: it works for HQ as a whole', 'Only games that players cannot open']);
  // Somebody nobody described: it says so, and invents nothing.
  expect(of(['moon'], { agent: {} as never }).stops).toMatch(/HQ does not know yet what else waits for it/);
  for (const [slug, plan] of Object.entries(AGENT_PLAN)) expect([slug, Boolean(plan.off.stops && plan.off.goesOn)]).toEqual([slug, true]);
});
it('says who somebody works for, two names at most when there are many', () => {
  const games = ['Aa', 'Bb', 'Cc', 'Dd', 'Ee'].map((name) => ({ key: name, name }));
  expect([['Aa'], ['Aa', 'Bb', 'Cc'], ['Aa', 'Bb', 'Cc', 'Dd'], ['Aa', 'Bb', 'Cc', 'Dd', 'Ee'], [], ['ultimo']].map((keys) => worksFor({ games: new Set(keys) }, games))).toEqual(['Aa', 'Aa, Bb and Cc', 'Aa, Bb and 2 more games', 'all 5 games', 'HQ as a whole', 'only games that players cannot open']);
  expect([whoSay([]), whoSay(['Aa', 'Bb'].map((n) => worker(n, 'writes'))), whoSay(['Aa', 'Bb', 'Cc', 'Dd'].map((n) => worker(n, 'writes')))]).toEqual(['', '2 programs', '4 programs']);
});

describe('the headline', () => {
  const input = { lines: [game(), game({ key: 'krill', name: 'Krill Days', daysLeft: 20 }), game({ key: 'ultimo', daysLeft: -1 }), game({ key: 'copy', sameAs: 'moon' })], broken: 0, decide: 0, known: true, paused: false, silent: null, jobs: [], failed: 0, limited: 0 };
  const said = (of: Parameters<typeof standOf>[0]) => standOf(of).title.map((p) => p.text).join(' ');
  it('is green only when nothing waits for the owner and nothing important is missing', () => {
    expect([standOf(input).tone, said(input)]).toEqual(['good', 'All 2 games are live. Nothing waits for you.']);
    expect(standOf({ ...input, staff: 60 }).rows.map((r) => [r.tone, r.text])).toEqual([['good', 'All 2 games have questions for today.'], ['good', 'None of our 60 agents and programs.']]);
    const empty = { ...input, lines: [game(), game({ key: 'krill', name: 'Krill Days', daysLeft: -1 })] };
    expect([standOf(empty).tone, said(empty), standOf(empty).rows[0]!.tone]).toEqual(['bad', 'Krill Days has nothing for players today.', 'bad']);
    // Only what a person has to do is for them; a fault is told beside it, red while nobody is on it.
    const top = (over: object) => { const s = standOf({ ...input, ...over }); return [s.tone, s.title.map((p) => p.text).join(' '), s.subline]; };
    expect(top({ broken: 1, decide: 2 })).toEqual(['bad', '2 things wait for you.', '1 fault: see who is on it. All 2 games are live.']);
    expect(top({ broken: 3, decide: 2, fixing: 3 })).toEqual(['soon', '2 things wait for you.', '3 faults are being fixed. All 2 games are live.']);
    expect(top({ broken: 4, decide: 0, fixing: 2, yours: 1 })).toEqual(['bad', '1 thing waits for you.', '3 faults, 2 of them being fixed. All 2 games are live.']);
    expect(top({ broken: 1 })).toEqual(['bad', '1 fault: see who is on it.', 'All 2 games are live.']);
    expect(top({ broken: 2, fixing: 2 })).toEqual(['soon', '2 faults are being fixed.', 'All 2 games are live.']);
    const needsYou = standOf({ ...input, decide: 3, jobs: [{ state: 'known', id: 'source-last_match', detail: 'Played on 6 Jul, 174 days ago; the matches since then are missing.' }] });
    expect([needsYou.tone, said({ ...input, decide: 3, jobs: [{ state: 'known', id: 'source-last_match', detail: 'Played on 6 Jul, 174 days ago; the matches since then are missing.' }] }), needsYou.subline]).toEqual([
      'soon', '3 things wait for you.', 'All 2 games are live. Line-ups and goals since 6 July are missing.',
    ]);
    expect([standOf({ ...input, paused: true }).tone, said({ ...input, paused: true }), standOf({ ...input, known: false }).tone, said({ ...input, known: false }), said({ ...input, silent: 'No news since noon' })]).toEqual(['off', 'All agents are paused.', 'off', 'Not everything could be loaded.', 'No news since noon.']);
    expect(standOf({ ...input, lines: null, known: false }).rows[0]).toMatchObject({ key: 'players', tone: 'off', text: 'The games could not be loaded.' });
  });
  it('does not say all games run when a game has unknown stock or no games were returned', () => {
    const withUnknown = standOf({ ...input, lines: [game(), game({ key: 'football-grid', name: 'Tic Tac Toe', stock: 5000, playable: undefined })] });
    expect(withUnknown.tone).toBe('soon');
    expect(said({ ...input, lines: [game(), game({ key: 'football-grid', name: 'Tic Tac Toe', stock: 5000, playable: undefined })] })).toBe('1 of 2 games are live. We do not know about Tic Tac Toe.');
    expect(withUnknown.rows[0]).toMatchObject({ key: 'players', tone: 'soon', text: '1 of 2 games have questions for today. We do not know about Tic Tac Toe.' });
    const none = standOf({ ...input, lines: [] });
    expect(none.tone).toBe('off');
    expect(none.rows[0]).toMatchObject({ key: 'players', tone: 'off', text: 'No games were returned.' });
    expect(said({ ...input, lines: [] })).not.toMatch(/All 0 games/);
  });
  it('is never green when important football facts are missing, even when nothing waits for the owner', () => {
    const { tone, title, subline, rows } = standOf({ ...input, jobs: [{ state: 'known', id: 'source-last_match', detail: 'Played on 4 Mar, 90 days ago; the matches since then are missing.' }, { state: 'known' }, { state: 'fine' }], failed: 1, failedNames: ['Fact Checker'] });
    expect(rows[2]!.head).toBe('2 of our 3 sources are out of date.');
    expect(title.map((p) => p.text).join(' ')).toBe('Line-ups and goals since 4 March are missing.');
    expect(subline).toBe('All 2 games are live. Nothing waits for you.');
    expect([tone, rows.slice(2).map((r) => [r.tone, r.text, r.then])]).toEqual(['soon', [
      ['soon', '2 of our 3 sources are out of date. The games go on, but a right answer about a new match can be refused.', undefined], ['good', '1 time in the last 24 hours the work of Fact Checker failed. It is tried again by itself.', undefined],
    ]]);
  });
});
describe('the week of an AI', () => {
  const AT = Date.parse('2031-03-03T08:00:00Z');
  const seat = (over: object, week: object | null) => ({ provider: 'codex', status: 'active', reservedForPeople: false, softPct: 90, windows: week ? { seven_day: { status: 'allowed', utilization: 0.5, seen_at: '2031-03-03T08:00:00Z', resets_at: '2031-03-09T08:00:00Z', ...week } } : {}, ...over }) as never;
  const agents = [{ slug: 'fact-checker', name: 'Fact Checker', provider: 'codex', altProvider: 'claude', status: 'active' }, { slug: 'goal-looker', name: 'Goal Looker', provider: 'codex', status: 'active' }, { slug: 'goal-reader', name: 'Goal Reader', provider: 'codex', status: 'active' }, { slug: 'krill', name: 'Krill Reader (Codex)', provider: 'codex', status: 'active' }, { slug: 'x', name: 'X', provider: 'codex', status: 'paused' }] as never;
  it('says when it is used up at this speed, and what waits then', () => {
    const w = weekOf([seat({}, {}), seat({ provider: 'claude' }, { utilization: 0.1 })], 'codex', AT)!;
    // Half in one day of seven: 40 points of room last 0.8 days more.
    expect(w).toMatchObject({ accounts: 1, used: 50, gone: 14, empty: new Date(AT + 0.8 * 86_400_000).toISOString() });
    expect(without(agents, 'codex')).toEqual({ all: 4, goOn: 1, waits: ['new goals', 'Krill Reader GPT'] });
    const said = limitSays(w, agents, AT);
    expect([said.brief, said.after]).toEqual(['50% of this week’s limit is used, and only 14% of the week is gone.', '4 agents use it. After that, 1 goes on with Claude and 3 wait until Sun 9 Mar. The games go on.']);
    expect(said).toMatchObject({ tone: 'soon', text: 'Only 14% of its week is gone, so at this speed it is used up on Tue 4 Mar, 07:12.' });
    expect([whenSays('2031-03-03T18:00:00Z', AT), whenSays('2031-03-05T18:00:00Z', AT)]).toEqual(['today at 22:00', 'on Wed 5 Mar']);
    // An evening in London is the next day in Tbilisi.
    expect(limitTime('2031-01-02T22:24:00Z')).toBe('Fri 3 Jan, 02:24');
    expect(said.then).toBe('4 agents use GPT. 1 of them goes on with Claude. The other 3 wait for the new week, Sun 9 Mar, 12:00: new goals and Krill Reader GPT. The games go on with what is in them.');
    const stand = standOf({ lines: [game()], broken: 0, decide: 1, known: true, paused: false, silent: null, jobs: [], failed: 0, limited: 0, limits: [said] });
    expect(stand).toMatchObject({ tone: 'none', title: [{ text: '1 thing waits for you.' }], subline: 'The game is live.' });
    // Not a thing to do, and as easy to see as one.
    expect(standLine(stand.rows)).toMatchObject({ tone: 'soon', lines: [{ head: 'GPT, one of our two AIs, runs out tomorrow at 07:12.', text: expect.stringMatching(/The games go on\./) }] });
  });
  it('is good when it lasts, says nothing it does not know, and leaves out accounts of people', () => {
    expect(limitSays(weekOf([seat({}, { utilization: 0.1 })], 'codex', AT)!, agents, AT)).toMatchObject({ tone: 'good', then: '' });
    expect([weekOf([seat({}, null)], 'codex', AT), weekOf([seat({ reservedForPeople: true }, {})], 'codex', AT), weekOf([seat({}, { resets_at: '2031-03-01T00:00:00Z' })], 'codex', AT)]).toEqual([null, null, null]);
    expect(weekOf([seat({}, { status: 'rejected', utilization: null })], 'codex', AT)).toMatchObject({ used: 100, empty: 'now' });
    // A minute after a new week began nobody can tell its speed.
    expect(weekOf([seat({}, { utilization: 0.02, resets_at: '2031-03-10T07:59:00Z' })], 'codex', AT)!.empty).toBeNull();
  });
});
it('says over one game whether it is all right, and what to do', () => {
  const days = (left: number, over: object = {}) => ({ left, to: '9 Jan', wants: 30, keeps: 30, short: left < 30, urgent: left < 7, filling: true, ...over });
  const of = (over: Partial<Parameters<typeof gameTop>[0]>) => { const t = gameTop({ name: 'Krill', unit: ['question', 'questions'], live: 900, today: 9, days: null, broken: null, ...over }); return [t.tone, t.title.map((p) => p.text).join(' '), t.todo ?? t.note]; };
  expect(of({})).toEqual(['good', 'Krill · 900 live questions (9 added today)', null]);
  expect(of({ days: days(20) })).toEqual(['none', 'Krill · 20 days ready, to 9 Jan', 'Refills by itself.']);
  expect(of({ days: days(3, { filling: false }) })).toEqual(['bad', 'Krill needs you: 3 days ready, to 9 Jan', 'press “Ask for content”: nobody adds days by itself.']);
  expect(of({ broken: '3. Checked' })).toEqual(['bad', 'Krill needs you: 900 live questions (9 added today) “3. Checked” is broken.', 'open the red step and read why.']);
});
it('says of a step what happens there, whether it is all right and what to do', () => {
  const step = (...workers: Worker[]) => stepStands({ key: 'make', light: workers.some((w) => w.state === 'failed') ? 'needs' : 'fine', says: '', number: null, words: '', workers }).map(([, text]) => text);
  expect(step(worker('a', 'writes'), worker('b', 'writes', { state: 'off' }))).toEqual(['No problems found in 2 agents. 1 switched off.']);
  expect(step(worker('a', 'writes'), worker('b', 'writes', { state: 'failed' }))).toEqual(['1 of 2 agents is broken.', 'Press the red name and read why.']);
  expect(step(worker('a', 'writes', { program: { waits: 'yes', connected: false, state: 'silent' } as never }))[1]).toBe('Review 1 new agent: a.');
  expect(stepStands({ key: 'source', light: 'fine', says: '', number: null, words: '', workers: [worker('a', 'facts')], behind: true })[0]![1]).toBe('Mostly.');
});
it('says who wrote a question, and what each button does', () => {
  expect(whoMade({ writer: 'Krill Writer', checkers: ['Fact Checker', 'Quality Judge'], madeBy: 'Question bank' })).toEqual({ wrote: 'Krill Writer, an AI agent', checked: 'Fact Checker, Quality Judge' });
  expect(whoMade({ madeBy: 'Question bank' })).toEqual({ wrote: 'HQ does not know. It came from our own stock of questions.', checked: 'Not written down' });
  expect(whoMade({ madeBy: 'Code, from our records' }).wrote).toBe('A program, from our football records');
  expect(marksDo({ game: 'moon', shelf: 'all', word: 'question', madeBy: 'Krill Writer' })).toEqual({ good: 'A note to the team and the agents: more like this.', bad: 'A note to the team and the agents. It does not stop this question: it stays in the game.' });
  expect(marksDo({ game: 'guess-the-goal', shelf: 'all', word: 'goal', madeBy: 'Krill' }).bad).toMatch(/^It takes a goal out of the game by itself/);
  expect(whoOf([{ key: 'write', who: 'Krill' }, { key: 'facts', who: 'Fact Checker' }, { key: 'languages', who: 'Localizer' }] as never)).toEqual({ writer: 'Krill', checkers: ['Fact Checker'] });
});
it('says where the questions are that passed, when the server tells it', () => {
  const made = { ...counts({ all: 12, moving: 0, live: 10, out: 2 }), games: [{ key: 'moon', name: 'Moon Quiz', n: 12, live: 10, moving: 0, out: 2, taken: { in: 4, waits: 5, not: 1 } }] } as unknown as Input['made'];
  const { at } = way([], { game: game({ made: [{ day: 'b', n: 9 }] }), made });
  const step = at('game');
  expect([at('make').number, at('make').words, at('check').more, step.more]).toEqual(['9', 'new questions today', '2 removed today', undefined]);
  expect(step.note).toBe('10 questions passed today. 4 of them came into the game today, 5 wait until two AIs have answered them without seeing our answer, and 1 does not go into this game. 9 came in today: these 4, and 5 written on earlier days.');
  // Kick Off keeps one number (in the game), while showing passed questions that still wait.
  const kickOffWaiting = { ...counts({ all: 10, moving: 0, live: 10, out: 0 }), games: [{ key: 'zone-match', name: 'Kick Off', n: 10, live: 10, moving: 0, out: 0, taken: { in: 0, waits: 10, not: 0 } }] } as unknown as Input['made'];
  expect(way([], { game: game({ key: 'zone-match', made: [{ day: 'b', n: 0 }] }), made: kickOffWaiting }).at('game').note).toBe('10 of them still wait for the final check.');
  const kickOffDone = { ...counts({ all: 9, moving: 0, live: 9, out: 0 }), games: [{ key: 'zone-match', name: 'Kick Off', n: 9, live: 9, moving: 0, out: 0, taken: { in: 9, waits: 0, not: 0 } }] } as unknown as Input['made'];
  expect(way([], { game: game({ key: 'zone-match', made: [{ day: 'b', n: 9 }] }), made: kickOffDone }).at('game').note).toBeUndefined();
});
it('says what a bad mark does, game by game', () => {
  const does = (over: Partial<Parameters<typeof badDoes>[0]>) => badDoes({ game: 'moon', shelf: 'all', word: 'question', madeBy: 'Day Builder', ...over });
  expect([does({}), does({ game: 'football-grid', word: 'board' }), does({ game: 'tenable', shelf: 'days', word: 'puzzle' })]).toEqual(['Bad does not take this question out of the game.', 'Bad does not take this board out of the game.', 'Bad does not take this puzzle out of its day. The program does not use it again in a new day.']);
  for (const x of [does({ game: 'guess-the-goal' }), does({ game: 'daily-challenges', shelf: 'types' }), does({ shelf: 'duel', word: 'round' }), does({ game: 'aproximado' })]) expect(x).toMatch(/^Bad takes a \w+ out of .* by itself when/);
  expect([markTeaches({ word: 'board', madeBy: 'Code, from our records' }), markTeaches({ word: 'question', madeBy: 'Day Builder' })]).toEqual(['A program made this board: your reasons tell the team which rule to change.', 'The agents learn from it.']);
});

describe('the list of agents', () => {
  afterEach(cleanup);
  const agent = (slug: string, name: string, status = 'active') => ({ slug, name, description: '', model: 'gpt-9-sol', status, lastRunAt: ago(5) }) as unknown as HarnessAgent;
  const maker = (id: string, over: Partial<HarnessMaker>) => ({ id, name: `Program ${id}`, host: 'facts', on: 'facts', when: 'Every night', what: '', writes: '', ai: null, control: 'switch', isOn: true, connected: true, state: 'ok', says: '', runs: [], finishedAt: ago(60), ...over }) as unknown as HarnessMaker;
  const open = async (who: 'all' | 'needs' | 'off' = 'all', panel: string | null = null) => {
    h.contentFlow.mockResolvedValue({ games: [{ key: 'moon', name: 'Moon Quiz', daysLeft: null, routes: [] }, { key: 'ultimo', name: 'Hidden', daysLeft: null, routes: [] }], makers: [] } as unknown as HarnessFlow);
    h.makers.mockResolvedValue({ makers: [maker('pebbles', { state: 'failed', says: 'Stopped: exit-code, code 1' }), maker('gate', { state: 'silent', connected: false, waits: true } as never)] });
    h.agentsWork.mockResolvedValue({ at: ago(0), ageMs: 0, hours: 24, made: {}, failed: 0, agents: [{ agent: 'fact-checker', model: 'gpt-9-sol', standIn: false, now: [{ id: 'j', doing: 'Checking a puzzle', game: 'moon', since: ago(1) }], queued: 0, made: [], failed: 0, lastAt: ago(1), failing: null }] } as unknown as HarnessAgentsWork);
    h.switchAgent.mockResolvedValue({});
    const [onWho, onOpen] = [vi.fn(), vi.fn()];
    const data = { agents: [agent('fact-checker', 'Fact Checker'), agent('localizer', 'Localizer', 'paused')], settings: { paused: false }, runway: [] } as unknown as HarnessOverview;
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AgentsList data={data} who={who} onWho={onWho} game={null} onGame={vi.fn()} open={panel} onOpen={onOpen} /></QueryClientProvider>);
    await screen.findByRole('searchbox', { hidden: true });
    return { onWho, onOpen };
  };
  it('says in one line what somebody does now, and has the switch in the window', async () => {
    const { onOpen } = await open();
    const busy = within(screen.getByRole('region', { name: /^At work now/ }));
    expect(busy.getByText('Checking a puzzle, for Moon Quiz')).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
    fireEvent.click(busy.getByRole('button', { name: 'Fact Checker' }));
    expect(onOpen).toHaveBeenCalledWith('fact-checker');
    cleanup();
    await open('all', 'fact-checker');
    fireEvent.click(screen.getByRole('switch', { name: 'Fact Checker: on' }));
    expect(h.switchAgent).not.toHaveBeenCalled();
    const asks = within(screen.getByRole('dialog', { name: 'Switch off Fact Checker?' }));
    expect(asks.getByText('What is in the games now stays there. What it works on now is finished first.')).toBeTruthy();
    expect(asks.getByText(AGENT_PLAN['fact-checker']!.off.stops)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Switch it off' }));
    await waitFor(() => expect(h.switchAgent).toHaveBeenCalledWith('fact-checker', false));
  });
  it('shows only who is broken, without the code of the machine', async () => {
    await open('needs');
    expect(screen.getByText('Broken: its last try failed 1h ago')).toBeTruthy();
    expect(screen.queryByText(/code 1/)).toBeNull();
    expect(screen.queryByText('Fact Checker')).toBeNull();
    expect(screen.queryByText('Ready to turn on. Needs approval')).toBeNull();
  });
  it('puts everybody in one place, so the numbers add up', async () => {
    await open();
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('1 of 4 agents is broken.');
    expect(screen.getByText(/look at the 1 that is broken/)).toBeTruthy();
    const heads = screen.getAllByRole('heading', { level: 3 }).map((x) => x.textContent);
    expect(heads).toEqual(['Needs you2', 'At work now1']);
    expect(within(screen.getByRole('region', { name: /^Needs you/ })).getByText('Ready to turn on. Needs approval')).toBeTruthy();
    // No warning sign on a good headline when nothing is broken and a tool only awaits approval, and single headline without "agents and programs".
    const calm = teamSays([worker('a', 'writes', { program: { waits: 'yes', connected: false, state: 'silent' } as never })]);
    expect([calm.tone, calm.title[0]?.text]).toEqual(['none', '1 agent waits for your approval.']);
    fireEvent.click(screen.getByRole('button', { name: /^Other agents: 1/ }));
    expect(screen.getByText('Translator')).toBeTruthy();
    const all = [worker('a', 'writes', { state: 'failed' }), worker('b', 'writes', { state: 'working' }), worker('c', 'writes', { state: 'hand' }), worker('d', 'writes')];
    const { needs, busy, rest } = groupsOf(all);
    expect([needs, busy, rest].map((x) => x.map((w) => w.id).sort())).toEqual([['a'], ['b'], ['c', 'd']]);
  });
  it('finds somebody by name, and keeps who is off apart', async () => {
    const { onWho } = await open('off');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'translator' } });
    expect(screen.queryByText('Fact Checker')).toBeNull();
    expect(screen.getByText('Translator')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Show all/ }));
    expect(onWho).toHaveBeenCalledWith('all');
    expect(isWho(worker('x', 'writes', { state: 'hand' }), 'off')).toBe(false);
  });
});
it('puts the old source that can refuse a right answer first, and says what each one means', () => {
  const job = (id: string, state: string, detail = `Log of ${id}`) => ({ id, title: `Raw ${id}`, detail, ok: false, state, worker: null }) as never;
  const list = oldSources([job('wikidata', 'known', 'Wikidata refuses us: 10 nights in a row'), job('krill', 'known'), job('source-word_list', 'known'), job('source-last_match', 'fine')]);
  expect(list.map((s) => [s.id, s.log])).toEqual([['source-word_list', true], ['wikidata', true], ['krill', false]]);
  expect([list[0]!.means, list[2]!.name, list[2]!.means]).toEqual(['Some footballers are not in it yet, so a game can refuse a right answer.', 'Raw krill', '']);
});

it('writes a match as a person says it, and leaves other words alone', () => {
  expect(sayMatch('CL 2031 semi, 2031-04-08: Moss Rovers 2–1 Krill Town')).toBe('Champions League 2031, semi-final, 8 Apr 2031: Moss Rovers 2–1 Krill Town');
  expect(['PSG 2031 of Moss', 'Born 2031-19-40', 'KLUB 2031 r16'].map(sayMatch)).toEqual(['PSG 2031 of Moss', 'Born 2031-19-40', 'Club World Cup 2031, round of 16']);
});
it('sorts the faults of the football data by who settles them, and tells an unchecked one apart', () => {
  const fault = (id: string, over: object = {}) => ({ id, title: `Only Wikidata knows ${id}`, status: 'open', count: 3, checkedAt: '2031-01-03T02:00:00Z', history: [{ day: '2031-01-02', count: 9 }, { day: '2031-01-03', count: 3 }], ...over }) as never;
  const at = '2031-01-03T02:00:00Z';
  const all = [fault('same_man_twice'), fault('moss'), fault('sand', { status: 'fixed', count: 0 }), fault('krill', { checkedAt: '2031-01-01T02:00:00Z' }), fault('zorb', { history: [{ day: '2031-01-01', count: 9 }, { day: '2031-01-03', count: 3 }] }), fault('up', { history: [{ day: '2031-01-02', count: 1 }, { day: '2031-01-03', count: 3 }] })];
  const got = sortFaults(all, at);
  expect(Object.fromEntries(Object.entries(got).map(([k, v]) => [k, (v as Array<{ id: string }>).map((f) => f.id)]))).toEqual({ person: ['same_man_twice'], program: ['moss', 'zorb', 'up'], repaired: ['sand'], stale: ['krill'] });
  const night = lastNight(all, at);
  expect([night.better.map((c) => c.id), night.worse.map((c) => c.id)]).toEqual([['same_man_twice', 'moss', 'sand'], ['up']]);
  expect([titleOf({ id: 'moss', title: 'Links only Wikidata knows' }), plainWords('Wikidata mixes years')]).toEqual(['Links only one site knows', 'The public fact list mixes years']);
  expect(dayBefore({ count: 3, history: [{ day: '2031-01-02', count: 5 }, { day: '2031-01-03', count: 3 }] })).toBe(5);
  expect(dayBefore({ count: 3, history: [{ day: '2031-01-02', count: 3 }, { day: '2031-01-03', count: 3 }] })).toBeNull();
  expect(dayBefore({ count: 3, history: [{ day: '2031-01-01', count: 5 }, { day: '2031-01-03', count: 3 }] })).toBeNull();
  expect(previousCount({ count: 3, history: [{ day: '2031-01-01', count: 5 }, { day: '2031-01-03', count: 3 }] })).toEqual({ count: 5, day: '2031-01-01', isDayBefore: false });
  const lines = newsOf({ better: [{ id: 'seasons_missing', title: '', before: 100, now: 80 }], worse: [{ id: 'current_season_thin', title: '', before: 10, now: 12 }] }, 2);
  expect(lines.map((l) => [l.good, l.text])).toEqual([[true, '2 new transfers confirmed'], [true, '20 more league seasons have a list of footballers now'], [false, '2 more clubs have too few footballers this season']]);
  const withManyBetter = newsOf({
    better: [
      { id: 'seasons_missing', title: '', before: 100, now: 80 },
      { id: 'nationality_missing', title: '', before: 50, now: 40 },
      { id: 'current_season_thin', title: '', before: 20, now: 10 },
    ],
    worse: [{ id: 'clue_players_missing_from_tic_tac_toe', title: '', before: 10, now: 15 }],
  }, 5);
  expect(withManyBetter.some((l) => !l.good && l.text.includes('5 more right answers'))).toBe(true);
  expect(lineOf(worker('question-maker', 'writes', { made: [{ sort: 'write', n: 12, word: 'questions' }], failed: 2, lastAt: '2031-01-03T01:00:00Z' }), [], () => '1h ago')).toBe('Last worked 1h ago. 2 failed and are tried again');
  expect(jobImpact({ id: 'source-word_list', title: 'Word list', state: 'known', detail: '' })).toMatchObject({ forPlayers: expect.stringMatching(/refuse a right answer/), action: expect.stringMatching(/rebuild the list/), needsAction: true });
  expect(jobImpact({ id: 'wikidata', title: 'Wikidata', state: 'known', detail: 'Wikidata refuses us' })).toMatchObject({ action: expect.stringMatching(/Nothing to do/), needsAction: false });
});
