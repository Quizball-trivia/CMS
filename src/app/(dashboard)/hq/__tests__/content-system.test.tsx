import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { HarnessRefused, HarnessAgent, HarnessAnswerCheck, HarnessFootball, HarnessFootballClub, HarnessFootballClubDetail, HarnessMaker, HarnessTriedAnswer } from '@/types';
import { AnswerChecksView, changeOf, foundOf, totalsOf } from '../content/answer-checks';
import { TrialResult, TryInGame, trialWords } from '../content/try-in-game';
import { TryAnswerResult, whyOf } from '../content/try-answer';
import { ClubList, ClubView, filterClubs, FaultRow, Fixer, FootballView, PeopleList, SafetyCheck, Watch, yearsOf } from '../content/football';
import { Jobs } from '../content/jobs';
import { kickOffWaiting } from '../content/numbers';
import { playName } from '../content/play';
import { byDay, byGame, checkFaults, liveCheckProblem, needsPersonAnswers, notCollected, OlderFixes, range, refusedBreakdown, RefusedView, refusedTruth, refusedWaitCounts, loadLine, splitPersonAnswers, sumOf, topRefusedGames, unread, weeksOf, whyItWaits } from '../content/refused';
import { MakersView, needLook, OffDialog, stateOf } from '../content/makers';

// The search asks through react-query; these tests render without a client.
const trial = vi.hoisted(() => ({ current: { mutate: vi.fn(), isPending: false, error: null, data: undefined, variables: undefined } as Record<string, unknown> }));
vi.mock('@/hooks', async (original) => ({ ...(await original<object>()), useHarnessFootballPeople: () => ({ data: undefined, error: null }), useTryAnswer: () => ({ mutate: vi.fn(), isPending: false, error: null, data: undefined }),
  useTrialGames: () => ({ data: { games: [{ id: 'pebble-toss', name: 'Pebble Toss', about: 'Name a pebble.' }] }, error: null }),
  useTrialQuestions: (game: string) => ({ data: game ? { questions: [{ id: 'a', day: '2030-01-02', title: 'Mossford' }, { id: 'b', day: null, title: 'Brindle' }] } : undefined, error: null, isPending: !game }),
  useTryInGame: () => trial.current }));

beforeEach(() => { Element.prototype.scrollIntoView = vi.fn(); });
afterEach(cleanup);

const NOW = Date.parse('2030-01-02T12:00:00Z');
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const maker = (over: Partial<HarnessMaker> = {}): HarnessMaker => ({
  id: 'pebble-loader', name: 'Pebble loader', host: 'facts', on: 'store', games: 'Pebble Toss', when: 'Every night', what: 'Loads pebbles', why: 'Days need them', writes: 'Coming days', live: false, ai: null,
  control: 'switch', every: 1440, offFor: 'A week.', canRun: true, isOn: true, connected: true, state: 'ok', switchedBy: null, switchedAt: null, seenAt: ago(60), startedAt: null, finishedAt: ago(60), lastOkAt: ago(60), says: '', runs: [], ...over,
});

describe('makers', () => {
  it('puts what fails first, the ones that change the live game before the rest', () => {
    const list = [maker({ id: 'a', state: 'nothing' }), maker({ id: 'b', state: 'failed' }), maker({ id: 'c' }), maker({ id: 'd', state: 'late', live: true }), maker({ id: 'e', state: 'off' })];
    expect(needLook(list).map((m) => m.id)).toEqual(['d', 'b', 'a']);
  });

  it('says the state in words', () => {
    expect(stateOf(maker({ state: 'nothing' }), NOW).text).toMatch(/brought nothing/);
    expect(stateOf(maker({ state: 'off' }), NOW)).toEqual({ text: 'Switched off', tone: 'quiet' });
    expect(stateOf(maker({ state: 'failed', startedAt: ago(500), finishedAt: ago(1_900) }), NOW).text).toMatch(/never finished/);
    expect(stateOf(maker({ state: 'off', startedAt: ago(500), finishedAt: ago(1_900) }), NOW).text).toMatch(/may still be running/);
    expect([maker({ state: 'silent' }), maker({ state: 'silent', connected: false }), maker({ state: 'silent', connected: false, host: 'game' })].map((m) => stateOf(m, NOW).text)).toEqual(['Has not run yet', 'Not connected to HQ yet', 'Switched off by a programmer']);
  });

  it('shows a built job that nobody has started without a switch', () => {
    const waiting = maker({ state: 'silent', connected: false, waits: true });
    expect(stateOf(waiting, NOW)).toEqual({ text: 'Built, not started yet', tone: 'quiet' });
    render(<MakersView makers={[waiting]} agents={[]} allPaused={false} now={NOW} actions={{ busy: new Set(), onSwitch: vi.fn(), onRun: vi.fn() }} agentBusy={new Set()} onAgent={vi.fn()} />);
    expect(screen.queryByRole('switch', { name: /Pebble loader/ })).toBeNull();
    expect(screen.getAllByText('Built, not started yet').length).toBeGreaterThan(0);
  });

  it('switches a maker and an agent, and starts a maker', () => {
    const onSwitch = vi.fn(); const onRun = vi.fn(); const onAgent = vi.fn();
    const agent = { slug: 'pebble-writer', name: 'Pebble writer', description: 'Writes', model: 'claude-x', status: 'active', runsToday: 1, lastRunAt: null } as unknown as HarnessAgent;
    render(<MakersView makers={[maker()]} agents={[agent]} allPaused={false} now={NOW} actions={{ busy: new Set(), onSwitch, onRun }} agentBusy={new Set()} onAgent={onAgent} />);
    fireEvent.click(screen.getByRole('switch', { name: 'Pebble loader: on' }));
    expect(onSwitch).toHaveBeenCalledWith(expect.objectContaining({ id: 'pebble-loader' }), false);
    fireEvent.click(screen.getByRole('switch', { name: 'Pebble writer: on' }));
    expect(onAgent).toHaveBeenCalledWith(agent, false);
    fireEvent.click(screen.getByRole('button', { name: /Pebble loader/ }));
    fireEvent.click(screen.getByRole('button', { name: /Run now/ }));
    expect(onRun).toHaveBeenCalled();
  });

  it('has no working switch for a maker its machine does not ask about', () => {
    const onSwitch = vi.fn();
    render(<MakersView makers={[maker({ state: 'silent', connected: false })]} agents={[]} allPaused={false} now={NOW} actions={{ busy: new Set(), onSwitch, onRun: vi.fn() }} agentBusy={new Set()} onAgent={vi.fn()} />);
    fireEvent.click(screen.getByRole('switch', { name: 'Pebble loader: on' }));
    expect(onSwitch).not.toHaveBeenCalled();
  });

  it('asks again before switching off something in the live game', () => {
    const onOff = vi.fn(); const onClose = vi.fn();
    render(<OffDialog m={maker({ live: true })} onClose={onClose} onOff={onOff} />);
    expect(onOff).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Switch off' }));
    expect(onOff).toHaveBeenCalledTimes(1);
  });
});

const club = (over: Partial<HarnessFootballClub> = {}): HarnessFootballClub => ({
  id: '1', name: 'FC Brindle', country: 'Fernland', players: 40, from: 1901, to: 2029, current: 20, health: 'green', issues: [], missing: [], answers: 5, games: ['ttt'], sources: { wikipedia: 40 }, decades: { 1990: 10, 2010: 30 }, ...over,
});

describe('football database', () => {
  const clubs = [club(), club({ id: '2', name: 'Ðrim Óster', country: 'Mossland', players: 30, health: 'red', issues: [{ code: 'stored_twice', n: 4 }] }), club({ id: '3', name: 'Tarn United', players: 20, health: 'red', issues: [{ code: 'stored_twice', n: 9 }] })];

  it('finds clubs without accents, by country, health and gap', () => {
    const f = { text: '', country: '', show: '', sort: 'players' as const };
    expect(filterClubs(clubs, { ...f, text: 'oster' }).map((c) => c.id)).toEqual(['2']);
    expect(filterClubs(clubs, { ...f, country: 'Fernland', show: 'red' }).map((c) => c.id)).toEqual(['3']);
    expect(filterClubs(clubs, { ...f, show: 'stored_twice' }).map((c) => c.id)).toEqual(['3', '2']);
    // A squad nobody counted is not the thinnest one.
    const now = [club({ id: 'a', current: null }), club({ id: 'b', current: 30 }), club({ id: 'c', current: 4 })];
    expect(filterClubs(now, { ...f, sort: 'now' }).map((c) => c.id)).toEqual(['c', 'b', 'a']);
  });

  it('opens a club, and a fault leads to its clubs', () => {
    const onOpen = vi.fn();
    const data: HarnessFootball = { takenAt: ago(60), totals: { people: 90, known: 50, clubs: 3, links: 100, proven: 60, provenKnown: 48 }, clubs, faults: [{ id: 'clubs_stored_twice', title: 'Clubs stored twice', priority: 1, count: 2, countBefore: 6, history: [{ day: '2031-01-01', count: 6 }, { day: '2031-01-02', count: 2 }], cause: 'Two lists', hurts: 'Men hide', fix: 'Join them', examples: [], status: 'open', checkedAt: ago(60) }, { id: 'moss', title: 'An old line', priority: 1, count: 1, countBefore: null, cause: '', hurts: '', fix: '', examples: [], status: 'open', checkedAt: ago(9000) }] };
    render(<FootballView data={data} onOpen={onOpen} />);
    // What was not counted again since the newest copy came is never told as a fact.
    expect(screen.queryByText('An old line')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^For the programmer/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Not looked at again/ }));
    expect(screen.getByText('An old line')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^To compare by hand/ }));
    // Shows one number (the newest copy) with "was X" from the day before right on the row.
    expect(screen.getByText('was 6')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Clubs stored twice/ }));
    expect(screen.getByText('2 now, was 6')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show the 2 clubs' }));
    expect(screen.queryByText('FC Brindle')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Tarn United/ }));
    expect(onOpen).toHaveBeenCalledWith('3');
  });

  it('shows was X only for consecutive days, otherwise shows the date or nothing', () => {
    const faults = [
      { id: 'clubs_stored_twice', title: 'Clubs stored twice', priority: 1, count: 9, countBefore: 12, history: [{ day: '2026-12-26', count: 12 }, { day: '2026-12-27', count: 9 }], cause: '', hurts: '', fix: '', examples: [], status: 'open' as const, checkedAt: ago(60) },
      { id: 'same_man_twice', title: 'Same man twice', priority: 1, count: 10, countBefore: 15, history: [{ day: '2026-12-25', count: 15 }, { day: '2026-12-27', count: 10 }], cause: '', hurts: '', fix: '', examples: [], status: 'open' as const, checkedAt: ago(60) },
      { id: 'stars_split_in_two', title: 'Stars split in two', priority: 1, count: 4, countBefore: 8, cause: '', hurts: '', fix: '', examples: [], status: 'open' as const, checkedAt: ago(60) },
    ];
    render(<FootballView data={{ takenAt: ago(60), totals: {}, clubs, faults }} onOpen={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /^For the programmer/ }));
    fireEvent.click(screen.getByRole('button', { name: /^To compare by hand/ }));
    expect(screen.getByText('was 12')).toBeTruthy();
    expect(screen.getByText('was 15 on 25 Dec')).toBeTruthy();
    expect(screen.queryByText(/was 8/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Footballers who may be stored twice/ }));
    expect(screen.getByText('Earlier')).toBeTruthy();
    expect(screen.getByText('10 now, was 15 on 25 Dec')).toBeTruthy();
    expect(screen.queryByText('Day before')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Famous footballers who may be stored twice/ }));
    expect(screen.queryByText('Day before')).toBeNull();
  });

  it('says when the next copy of the football data is worse, and only then', () => {
    const f = { id: 'clubs_stored_twice', title: 'Clubs stored twice', priority: 1, count: 9, countBefore: null, cause: '', hurts: '', fix: '', examples: [], status: 'open' as const, checkedAt: ago(60) } as unknown as Parameters<typeof FaultRow>[0]['f'];
    const { rerender } = render(<FaultRow f={f} counted clubs={0} next={90} onClubs={null} />);
    expect(screen.getByText('90 in the next copy')).toBeTruthy();
    rerender(<FaultRow f={f} counted clubs={0} next={5} onClubs={null} />);
    expect(screen.queryByText(/in the next copy/)).toBeNull();
  });

  it('never works out how many Kick Off questions wait when the server does not say', () => {
    expect(kickOffWaiting(10, null)).toEqual({ waits: null, says: '10 passed today, HQ does not know how many of them wait' });
    expect(kickOffWaiting(0, null)).toEqual({ waits: 0, says: '' });
    expect(kickOffWaiting(10, { waits: 4 } as unknown as Parameters<typeof kickOffWaiting>[1])).toEqual({ waits: 4, says: '4 waiting for final check' });
  });

  it('shows the reported failure reason for every broken job, behind Details when it is long', () => {
    const longReason = 'The nightly importer stopped after 42 minutes because the upstream mirror returned HTTP 503 on three consecutive batches and exhausted every retry window for this run.';
    render(
      <Jobs
        at={ago(5)}
        jobs={[
          { id: 'short-job', title: 'Short pebble job', ok: false, state: 'new', worker: null, detail: 'Exit code 137: ran out of memory' },
          { id: 'long-job', title: 'Long moss job', ok: false, state: 'new', worker: null, detail: longReason },
        ]}
      />
    );
    expect(screen.getByText('Exit code 137: ran out of memory')).toBeTruthy();
    const details = screen.getByText('Details').closest('details')!;
    expect(details).toBeTruthy();
    expect(within(details).getByText(longReason)).toBeTruthy();
  });

  it('says which test stopped a new copy, and shows one number per fault line without a second copy count', () => {
    const test = (id: string, ok: boolean) => ({ id, title: `Test ${id}`, ok, detail: `Detail ${id}` });
    const check = { at: ago(60), passed: false, tests: [test('one', true), test('two', false)], watch: [], counts: { clubs_stored_twice: 2 } };
    const { container } = render(<SafetyCheck check={check} days={[{ at: ago(60), passed: false }, { at: ago(1500), passed: true }]} />);
    expect(screen.getByText(/1 of 2 checks failed/)).toBeTruthy();
    expect([...container.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Test twoDetail twoNobody yet', 'Show the 1 that passed']);
    fireEvent.click(screen.getByRole('button', { name: 'Show the 1 that passed' }));
    expect(screen.getByText('Detail one')).toBeTruthy();
    cleanup();
    const fault = { id: 'clubs_stored_twice', title: 'Clubs stored twice', priority: 1, count: 9, countBefore: 12, history: [{ day: '2031-01-01', count: 12 }, { day: '2031-01-02', count: 9 }], cause: '', hurts: '', fix: '', examples: [], status: 'fixing' as const, checkedAt: ago(60) };
    render(<FootballView data={{ takenAt: ago(60), totals: {}, clubs, faults: [fault, { ...fault, id: 'clue_players_missing_from_tic_tac_toe', count: 3197 }], check }} late={[{ name: 'Results', since: 'Missing since 10 Nov' }]} missingWho="Updated every morning automatically" onOpen={vi.fn()} />);
    expect(screen.getByText('Missing since 10 Nov')).toBeTruthy();
    expect(screen.getByText('3,197 missing answers')).toBeTruthy();
    expect(screen.getByText('Updated every morning automatically')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^For the programmer/ }));
    fireEvent.click(screen.getByRole('button', { name: /^To compare by hand/ }));
    expect(screen.getByText('was 12')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Clubs stored twice/ }));
    expect(screen.getByText('9 now, was 12')).toBeTruthy();
    expect(screen.queryByText(/in the new copy of the data/)).toBeNull();
  });

  it('says what the gap fixer proved, what it left alone and what it spent', () => {
    const night = (day: string, fixed: number) => ({
      day, at: ago(60), spentCents: 120, limitCents: 500,
      byFault: [{ fault: 'twice', tried: 10, fixed, held: 10 - fixed }, { fault: 'thin_squad', tried: 5, fixed: 0, held: 5 }],
      samples: [{ id: 'a', fault: 'twice', say: 'Red Town and Red Town FC share 11 men', result: 'fixed' as const, why: 'They are one club' }, { id: 'b', fault: 'twice', say: 'Blue Town may be stored twice', result: 'held' as const, why: 'Only one source says so' }],
    });
    render(<Fixer nights={[night('2026-12-24', 4), night('2026-12-23', 3)]} titles={new Map([['twice', 'Clubs stored twice']])} />);
    expect(screen.getByText('4 proven, 11 left alone')).toBeTruthy();
    expect(screen.getByText('$1.20 of $5.00 spent')).toBeTruthy();
    expect(screen.getByText('4 of 10')).toBeTruthy();
    expect(screen.getByText(/thin squad \(5\)/)).toBeTruthy();
    expect(screen.getByText('They are one club')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Left alone' }));
    expect(screen.queryByText('They are one club')).toBeNull();
    expect(screen.getByText('Only one source says so')).toBeTruthy();
  });
  it('shows per job what it means for players and whether somebody has to do something', () => {
    render(<Watch at={ago(5)} jobs={[{ id: 'a', title: 'Pebble reader', ok: true, detail: '' }, { id: 'b', title: 'Moss reader', ok: false, detail: 'It ended, but brought nothing' }]} />);
    expect(screen.getByText('1 of 2 jobs need attention')).toBeTruthy();
    expect(screen.getByText(/Games keep using the last saved copy/)).toBeTruthy();
    expect(screen.getByText(/Somebody needs to check why it stopped/)).toBeTruthy();
    expect(screen.queryByText('Pebble reader')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show the 1 that work' }));
    expect(screen.getByText('Pebble reader')).toBeTruthy();
  });

  it('warns when the nightly copy stopped coming', () => {
    const data: HarnessFootball = { takenAt: ago(60), totals: {}, clubs, faults: [] };
    const at = (takenAt: string) => <ClubList data={{ ...data, takenAt }} error={null} now={NOW} onRetry={vi.fn()} onClub={vi.fn()} />;
    const { rerender } = render(at(ago(60)));
    expect(screen.queryByRole('alert')).toBeNull();
    rerender(at(ago(4_000)));
    expect(screen.getByRole('alert').textContent).toMatch(/old/);
  });

  it('shows the footballers of a club and what is unsure about them', () => {
    const man = { name: 'Ollo Brindle', nationality: 'Fernland', position: 'Defender', from: 1999, to: 2004, games: 88, sources: ['wikipedia', 'tm_match', 'tm_lineup'], usedIn: ['ttt'], flags: [] as string[] };
    const detail: HarnessFootballClubDetail = { ...club(), squad: [man, { ...man, name: 'Teo Marsh', nationality: null, from: 2020, flags: ['current', 'no_game_id'] }] };
    render(<ClubView club={detail} onBack={vi.fn()} />);
    const rows = screen.getAllByRole('row');
    expect(within(rows[1]).getByText('2 sources')).toBeTruthy();
    expect(within(rows[2]).getByText('2020 to now')).toBeTruthy();
    expect(within(rows[2]).getByText('The games do not know this player')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Show'), { target: { value: 'nation' } });
    expect(screen.queryByText('Ollo Brindle')).toBeNull();
  });

  it('writes years as a person does', () => {
    expect([yearsOf(1999, 2004, false), yearsOf(1999, 1999, false), yearsOf(null, 2004, false), yearsOf(2020, 2026, true), yearsOf(null, null, false)]).toEqual(['1999 to 2004', '1999', '2004', '2020 to now', '']);
  });
});

const check = (over: Partial<HarnessAnswerCheck> = {}): HarnessAnswerCheck => ({
  id: 'pebble-toss', name: 'Pebble Toss', boxes: [], kind: 'typed', health: 'bad', how: ['The text is cleaned.'], numbers: { refused: { judged: 10, wrong: 2 }, accepted: null, unclear: 1 }, keys: null, note: '',
  causes: [{ what: 'A slip is refused', fix: 'Read slips', state: 'fixing' }], examples: [{ typed: 'brindel', question: 'Who?', verdict: 'refused', why: 'A slip' }], checkedAt: ago(60), ...over,
});

describe('answer checks', () => {
  it('sums what was read by hand, without the games that could not be checked', () => {
    const blind = check({ id: 'moss-run', name: 'Moss Run', health: 'blind', numbers: null });
    expect(totalsOf([check(), blind])).toEqual({ refused: { judged: 10, wrong: 2 }, accepted: { judged: 0, wrong: 0 }, keys: { judged: 0, wrong: 0 } });
    expect(foundOf(check())).toBe('2 of 10 refused answers were right');
    expect(foundOf(blind)).toMatch(/not kept/);
  });

  it('opens the game it was asked for, with its steps, faults and examples', () => {
    render(<AnswerChecksView data={{ checkedAt: ago(60), causes: [], games: [check(), check({ id: 'moss-run', name: 'Moss Run', how: ['Taps only.'] })] }} game="pebble-toss" />);
    expect(screen.getByText('The text is cleaned.')).toBeTruthy();
    expect(screen.getByText('Being fixed')).toBeTruthy();
    expect(screen.getByText('brindel')).toBeTruthy();
    expect(screen.queryByText('Taps only.')).toBeNull();
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1);
  });
});

describe('answers by alphabet', () => {
  it('shows what is accepted now and with the next rules, and nothing for a game never tested so', () => {
    expect(changeOf(94.5, 97.4)).toEqual({ text: '97.4% soon', worse: false });
    expect(changeOf(97.4, 94.5)?.worse).toBe(true);
    expect(changeOf(97.41, 97.42)).toBeNull();
    expect(changeOf(97.4, null)).toBeNull();
    const tested = check({ alphabets: [{ alphabet: 'latin', judged: 900, live: 99.97, next: 99.97 }, { alphabet: 'georgian', judged: 300, live: 94.5, next: 97.4 }] });
    render(<AnswerChecksView data={{ checkedAt: ago(60), causes: [], games: [tested, check({ id: 'moss-run', name: 'Moss Run' })] }} />);
    const table = within(screen.getAllByRole('table')[0]);
    expect(table.getAllByRole('row').map((r) => r.textContent)).toEqual(['GameLatinGeorgian', 'Pebble Toss99.9%94.5%97.4% soon']);
  });
});

describe('trying an answer', () => {
  const tried = (over: Partial<HarnessTriedAnswer>): HarnessTriedAnswer => ({ ready: true, alphabet: 'latin', result: { accepted: true, why: 'typo', answer: 'Zorb Pellin', known: true }, men: [], ...over });
  it('says in words why a text counts or not', () => {
    expect(whyOf(tried({}))).toBe('It is close enough to Zorb Pellin: a small slip is forgiven.');
    const other = tried({ result: { accepted: false, why: 'unknown', answer: 'Zorb Pellin', known: true }, men: [{ name: 'Olo Pellin', fame: 26, why: 'name', slips: 0 }] });
    expect(whyOf(other)).toBe('It is Olo Pellin, not Zorb Pellin.');
    render(<TryAnswerResult data={other} />);
    expect(screen.getByText('Refused.')).toBeTruthy();
    expect(screen.getByText('Olo Pellin')).toBeTruthy();
  });
  it('without a right answer it only says whom the text may mean', () => {
    render(<TryAnswerResult data={tried({ result: null, ready: false })} />);
    expect(screen.queryByText('Accepted.')).toBeNull();
    expect(screen.getByText('No footballer we know fits this text')).toBeTruthy();
    expect(screen.getByText(/still loading/)).toBeTruthy();
  });
});

describe('trying an answer in a game', () => {
  const question = { id: 'b', day: null, title: 'Brindle', kind: 'many' as const, total: 2, answers: ['Ollo Brindle', 'Zorb Pellin'] };
  it('says what the game says', () => {
    expect(trialWords({ verdict: 'accepted', means: 'Zorb Pellin', note: '' })).toEqual({ say: 'Accepted.', more: 'Taken as Zorb Pellin.', good: true });
    expect(trialWords({ verdict: 'refused', means: null, note: '' }).more).toBe('It is not one of the answers.');
    expect(trialWords({ verdict: 'no_data', means: 'Zorb Pellin', note: 'No numbers.' })).toEqual({ say: 'No data.', more: 'The game reads it as Zorb Pellin. No numbers.', good: null });
    render(<TrialResult data={{ verdict: 'refused', means: null, note: '', question }} />);
    expect(screen.getByText('All 2 answers we have')).toBeTruthy();
  });
  it('asks the game about the question picked, and drops the verdict when the words change', () => {
    const mutate = vi.fn();
    trial.current = { ...trial.current, mutate, data: { verdict: 'accepted', means: null, note: '', question }, variables: { game: 'pebble-toss', question: 'b', typed: 'Pellin' } };
    render(<TryInGame />);
    fireEvent.change(screen.getByLabelText('Game'), { target: { value: 'pebble-toss' } });
    fireEvent.change(screen.getByLabelText('Question'), { target: { value: 'b' } });
    fireEvent.change(screen.getByLabelText('A player types'), { target: { value: ' Pellin ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Try' }));
    expect(mutate).toHaveBeenCalledWith({ game: 'pebble-toss', question: 'b', typed: 'Pellin' });
    expect(screen.getByText('Accepted.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('A player types'), { target: { value: 'Pell' } });
    expect(screen.queryByText('Accepted.')).toBeNull();
  });
});

describe('finding a footballer', () => {
  it('shows every club with what Tic Tac Toe would say, and opens a club', () => {
    const at = { name: 'Zorb Pellin', nationality: 'Fernland', position: 'Defender', from: 2030, to: 2032, games: 1, sources: ['wikipedia'], flags: [] as string[], country: null };
    const onOpen = vi.fn();
    render(<PeopleList error={null} onOpen={onOpen} data={{ more: false, people: [{ name: 'Zorb Pellin', nationality: 'Fernland', position: 'Defender', clubs: [
      { ...at, id: '1', club: 'Pebble FC', usedIn: ['ttt'], asked: true }, { ...at, id: '2', club: 'Gravel United', usedIn: [], asked: true }, { ...at, id: '3', club: 'Sand Rovers', usedIn: [], asked: false },
    ] }] }} />);
    expect(screen.getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[4].textContent)).toEqual(['Accepted', 'Not in the list', 'Club not asked']);
    fireEvent.click(screen.getByRole('button', { name: 'Gravel United' }));
    expect(onOpen).toHaveBeenCalledWith('2');
  });
});

describe('refused answers', () => {
  const day = (d: string, game: string, refused: number, judged: number, right: number) => ({ day: d, game, refused, judged, right, unsure: 0, spentCents: 10 });
  const answer = { id: 'a'.repeat(16), day: '2030-01-08', game: 'pebble-toss', question: 'Who threw the pebble?', answer: 'Zorb Pellin', players: 3, reason: 'Two sources', cause: 'Not in the list', action: 'Add him', stateAt: ago(5), stateBy: null };
  const data = { days: [day('2030-01-08', 'pebble-toss', 100, 50, 5), day('2030-01-08', 'gravel-run', 1000, 100, 2)],
    answers: [{ ...answer, verdict: 'unsure', state: 'held' }, { ...answer, id: 'b'.repeat(16), answer: 'Ollo Brindle', game: 'gravel-run', verdict: 'right', state: 'ready' }, { ...answer, id: 'c'.repeat(16), answer: 'Teo Marsh', verdict: 'wrong', state: 'rejected' }],
    totals: { refused: 0, judged: 0, right: 0, unsure: 0, spentCents: 0, states: { ready: 1 } } } as unknown as HarnessRefused;

  it('puts the game that wrongs most players first, whatever share of it was read', () => {
    expect(byGame(data.days).map((g) => [g.game, g.likely])).toEqual([['gravel-run', 20], ['pebble-toss', 10]]);
  });

  it('compares with the week before only when that week is whole', () => {
    const many = Array.from({ length: 13 }, (_, i) => day(`2030-02-${String(i + 1).padStart(2, '0')}`, 'pebble-toss', 10, 10, 1));
    expect(weeksOf(many)).toMatchObject({ days: 7, before: [] });
    expect(weeksOf([...many, day('2030-02-14', 'pebble-toss', 10, 10, 1)]).before).toHaveLength(7);
  });

  it('marks a day when a game was not read, or only in part', () => {
    const read = (d: string, game: string, more: object = {}) => ({ ...day(d, game, 100, 100, 4), fixed: 3, open: 1, ...more });
    const days = byDay([read('2030-03-01', 'pebble-toss'), read('2030-03-02', 'pebble-toss'), read('2030-03-02', 'gravel-run', { judged: 60 }), day('2030-02-28', 'pebble-toss', 100, 100, 4), read('2030-03-03', 'moss-run', { judged: 0, right: 0, notRead: 'It keeps no text.' })]);
    expect(days.map((d) => [d.day, d.missing])).toEqual([['2030-02-28', ['pebble-toss']], ['2030-03-01', []], ['2030-03-02', ['gravel-run']], ['2030-03-03', ['moss-run']]]);
    expect(unread([])).toEqual([]);
  });

  it('keeps unknown numbers unknown in a sum', () => {
    const full = { ...day('2030-03-01', 'pebble-toss', 100, 100, 4), fixed: 3, open: 1, readOnce: 20, readTwice: 10 };
    expect(sumOf([full, full])).toMatchObject({ refused: 200, fixed: 6, open: 2, readTwice: 20, sampled: null });
    expect(sumOf([full, day('2030-02-28', 'pebble-toss', 100, 100, 4)])).toMatchObject({ right: 8, fixed: null, open: null, readOnce: null });
    expect(sumOf([full, day('2030-02-28', 'moss-run', 100, 0, 0), day('2030-02-28', 'fern-show', 0, 0, 0)])).toMatchObject({ fixed: 3, open: 1, readOnce: null });
  });

  it('names a game nobody collects once, and does not call the day partial for it', () => {
    const line = { ...day('2030-03-01', 'fern-show', 0, 0, 0), notRead: 'Judged live.' };
    const days = [{ ...day('2030-03-01', 'pebble-toss', 100, 100, 0), fixed: 0, open: 0 }, line, { ...line, day: '2030-02-28' }];
    expect(byDay(days).map((d) => d.missing)).toEqual([[], []]);
    expect(notCollected({ days })).toEqual([{ game: 'fern-show', why: 'Judged live.' }]);
    expect(notCollected({ days, checks: [{ notCollected: [{ game: 'moss-show', why: 'Only on Mondays.' }] }] as never })).toEqual([{ game: 'moss-show', why: 'Only on Mondays.' }]);
    render(<RefusedView game="" onGame={vi.fn()} data={{ ...data, days }} nameOf={(g) => g} busy={null} onDecide={vi.fn()} onUndo={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /^Details/ }));
    expect(screen.getByText('Not collected yet: fern-show (Judged live).')).toBeTruthy();
    expect(screen.getByText('1 of 1')).toBeTruthy();
    expect(screen.getByText('Not known yet')).toBeTruthy();
  });

  it('sorts strictly by server verdict, keeps full caveats, says Yes accept it, flags unsure items, and surfaces live checker failure in headline', () => {
    const onDecide = vi.fn();
    const onUndo = vi.fn();
    const rightOne = { ...answer, id: 'p'.repeat(16), verdict: 'right' as const, state: 'held' as const, owner: '', question: 'Which river club?', answer: 'Zorb', reason: '1 letter away from Zorb Pellin, who is right. Two AI readers of different makers must agree before it counts.', action: 'Check and approve.' };
    const rightTwo = { ...answer, id: 'r'.repeat(16), verdict: 'right' as const, state: 'found' as const, owner: '', question: 'Which wing?', answer: 'Brind', reason: 'Two sources confirm Ollo Brindle.', action: '' };
    const rightThree = { ...answer, id: 's'.repeat(16), verdict: 'right' as const, state: 'held' as const, owner: '', question: 'Which keeper?', answer: 'Kaim', reason: 'Kai Marsh is on the list.', action: '' };
    const rightFour = { ...answer, id: 't'.repeat(16), verdict: 'right' as const, state: 'held' as const, owner: '', question: 'Fourth check?', answer: 'Vorn', reason: 'Confirmed by match sheet.', action: '' };
    const unsureSeemsRight = { ...answer, id: 'u'.repeat(16), verdict: 'unsure' as const, state: 'held' as const, owner: '', question: 'Old league?', answer: 'Pim', reason: 'Pim Dovarel seems right, but one source is all we have.', action: '' };
    const autoItem = { ...answer, id: 'q'.repeat(16), verdict: 'right' as const, state: 'found' as const, owner: 'reader rule', question: 'Auto question?', answer: 'Auto Ans', reason: 'Rule handles it.', action: '' };
    const rich = {
      ...data,
      answers: [rightOne, rightTwo, rightThree, rightFour, unsureSeemsRight, autoItem],
      totals: { ...data.totals, open: 200, openByGame: { 'pebble-toss': 115, 'gravel-run': 80, 'moss-run': 40, 'sand-cup': 5 } },
    } as HarnessRefused;
    render(<RefusedView game="" onGame={vi.fn()} data={rich} nameOf={(g) => g} busy={null} onDecide={onDecide} onUndo={onUndo} />);
    expect(screen.getByText('5 answers need your decision.')).toBeTruthy();
    expect(screen.queryByText(/being fixed automatically/)).toBeNull();
    expect(screen.getAllByText(/^Right approves it for the next update\. Wrong keeps it refused\./).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/probably wrong/i)).toBeNull();
    // The server's reason stays whole; only the sentence about two men of one name is said shorter.
    expect(screen.getByText(`${rightOne.reason} ${rightOne.action}`)).toBeTruthy();
    expect(whyItWaits({ reason: 'Pim Dovarel is on the list of this question, and the name is his. But Olo Dovarel is better known under this name and does not fit.', action: 'Accept it for him.' })).toBe('Could be Pim Dovarel (right) or Olo Dovarel (better known, but not on this list). Accept it for him.');
    expect(whyItWaits({ reason: ' ', action: '' })).toBe('The server did not say why.');
    expect(screen.getByRole('heading', { name: /^Looks right/ })).toBeTruthy();
    expect(screen.queryByText('Vorn')).toBeNull();
    expect(screen.getByRole('button', { name: 'Show more (1)' })).toBeTruthy();
    // Unsure item is strictly separated by verdict (even when its reason says "seems right") and never called "probably wrong".
    expect(screen.getByRole('heading', { name: /^You decide/ })).toBeTruthy();
    expect(screen.getByText('Pim')).toBeTruthy();
    expect(screen.queryByText('Auto Ans')).toBeNull();
    expect(screen.queryByText(/Works on it:/)).toBeNull();
    expect(screen.queryByText('Wrongly refused')).toBeNull();
    // The page says what was decided, and offers Undo, only when the server has it.
    fireEvent.click(screen.getAllByRole('button', { name: /^Right:/ })[0]!);
    expect(onDecide).toHaveBeenCalledWith(expect.objectContaining({ id: 'p'.repeat(16) }), 'ready', expect.any(Function));
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    const saved = { ...rightOne, state: 'ready' as const, stateBy: 'Milo' };
    act(() => onDecide.mock.calls.at(-1)![2](saved));
    expect(screen.getByText(/approved for the next update/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onUndo).toHaveBeenCalledWith(saved, expect.any(Function));
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
    act(() => onUndo.mock.calls.at(-1)![1]());
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: /^Wrong:/ })[0]!);
    expect(onDecide).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'p'.repeat(16) }), 'held', expect.any(Function));
    // One canonical name per game across all of HQ.
    expect([
      playName({ key: 'tenable', name: 'Football Tenable' }),
      playName({ key: 'ultimo', name: 'Último' }),
      playName({ key: 'zone-match', name: 'Zone Match' }),
      playName({ key: 'pistas', name: 'Football Clues' }),
    ]).toEqual(['Top 10', 'Last Answer Standing', 'Kick Off', 'Who Am I?']);
    expect(topRefusedGames(rich, (g) => g).map((x) => [x.game, x.open])).toEqual([['pebble-toss', 115], ['gravel-run', 80], ['moss-run', 40]]);
    expect(screen.getByText('115 still refused')).toBeTruthy();
    expect(screen.queryByText('5 still refused')).toBeNull();
    expect(needsPersonAnswers(rich.answers)).toHaveLength(5);
    expect(splitPersonAnswers(rich.answers).looksRight.map((a) => a.id)).toEqual(['p'.repeat(16), 'r'.repeat(16), 's'.repeat(16), 't'.repeat(16)]);
    expect(splitPersonAnswers(rich.answers).unsure.map((a) => a.id)).toEqual(['u'.repeat(16)]);
    expect(whyItWaits(unsureSeemsRight)).toBe(unsureSeemsRight.reason);
    expect(refusedBreakdown(rich)).toBe('');
    // The server's own counts win over the list, which is cut off at 400.
    const counted = { ...rich, totals: { ...rich.totals, buckets: { needsPerson: 412, needsPersonRight: 402, needsPersonUnsure: 10, forMachine: 3, beingTried: 5, keptRefused: 0 } } } as HarnessRefused;
    expect(refusedBreakdown(counted)).toBe('3 approved, for the next update. 5 still being looked at by the agents.');
    expect(refusedWaitCounts(counted)).toEqual({ looksRight: 402, unsure: 10, total: 412, atLeast: false });
    // Truth tone is never green when open refusals remain, older fixes wait/fail, nothing was read, or live checker is down.
    expect(refusedTruth({ days: [day('2030-01-08', 'pebble-toss', 100, 0, 0)], answers: [], totals: { refused: 100, judged: 0, right: 0, unsure: 0, spentCents: 0, open: 0, states: {} } }, (g) => g).tone).toBe('off');
    expect(refusedTruth(rich, (g) => g).tone).toBe('none');
    const cleanDay = { ...day('2030-01-08', 'pebble-toss', 100, 100, 0), fixed: 0, open: 0 };
    expect(refusedTruth({ days: [cleanDay], answers: [], totals: { refused: 100, judged: 100, right: 0, unsure: 0, spentCents: 0, open: 0, states: {} } }, (g) => g, true).tone).toBe('none');
    expect(refusedTruth({ days: [cleanDay], answers: [], totals: { refused: 100, judged: 100, right: 0, unsure: 0, spentCents: 0, open: 0, states: {} } }, (g) => g, false).tone).toBe('good');
    // Live answer checker down surfaces in the headline with bad tone, even when open === 0.
    const downMsg = liveCheckProblem({ accounts: [{ liveChecks: { open: false, why: 'limit' } }] as never });
    expect(downMsg).toBe('The live answer checker is stopped at its limit');
    expect(liveCheckProblem({ accounts: [{ liveChecks: { open: false, why: 'login' } }] as never })).toBe('The live answer checker needs a new login');
    expect(liveCheckProblem({ accounts: [{ liveChecks: { open: true, why: null } }] as never })).toBeNull();
    const downTruth = refusedTruth({ days: [cleanDay], answers: [], totals: { refused: 100, judged: 100, right: 0, unsure: 0, spentCents: 0, open: 0, states: {} } }, (g) => g, false, downMsg);
    expect(downTruth.tone).toBe('bad');
    expect(downTruth.title[0]).toEqual({ text: 'The live answer checker is stopped at its limit.', bad: true });
    // Internal test faults stay under "For the programmer" instead of replacing the owner's headline.
    const clean = { days: [cleanDay], answers: [], totals: { refused: 100, judged: 100, right: 0, unsure: 0, spentCents: 0, open: 0, states: {} } };
    const fine = { day: '2030-01-08', wrongMen: 50, wrongMenIn: 0, tests: 90, testsBroken: 0, skipped: 400, skippedRight: 0, late: 0 };
    expect(checkFaults(fine)).toEqual([]);
    expect(checkFaults({ ...fine, wrongMenIn: 2 })[0]).toMatchObject({ bad: true, text: 'Games accepted 2 wrong footballers in the last test.' });
    expect(refusedTruth(clean, (g) => g, false, null).tone).toBe('good');
    // Without the server's counts nothing is said about where the others stand.
    const hold = { ...answer, id: 'h'.repeat(16), verdict: 'right' as const, state: 'held' as const, stateBy: 'Pim' };
    expect(refusedBreakdown({ answers: [hold], totals: { refused: 0, judged: 0, right: 0, unsure: 0, spentCents: 0, open: 3, states: {} } })).toBe('');
    // Never claims Getting better when either compared period has incomplete coverage.
    const partialDays = [
      ...Array.from({ length: 7 }, (_, i) => ({ ...day(`2030-02-${String(8 + i).padStart(2, '0')}`, 'pebble-toss', 100, 100, 2), fixed: 2, open: 0 })),
      ...Array.from({ length: 7 }, (_, i) => day(`2030-02-${String(1 + i).padStart(2, '0')}`, 'pebble-toss', 100, 100, 10)),
    ];
    const partialTruth = refusedTruth({ days: partialDays, answers: [], totals: { refused: 0, judged: 0, right: 0, unsure: 0, spentCents: 0, open: 0, states: {} } }, (g) => g);
    expect(partialTruth.title.map((p) => p.text).join(' ')).not.toMatch(/Getting better/);
    expect(partialTruth.notes.join(' ')).toMatch(/Earlier days did not read every game/);
    // Truncated 400-item held list caps cleanly without "+" on owner-facing text.
    const held400 = Array.from({ length: 400 }, (_, i) => ({ ...answer, id: String(i).padStart(16, '0'), verdict: 'unsure' as const, state: 'held' as const, owner: i < 5 ? '' : 'auto' }));
    expect(splitPersonAnswers(held400).unsure).toHaveLength(5);
    expect(splitPersonAnswers(held400).capped.unsure).toBe(true);
  });

  it('counts what is open in a game from the server, and shows that game\'s own answers inside For the programmer', () => {
    const mine = { ...data, answers: [{ ...answer, id: 'd'.repeat(16), answer: 'Kai Orlen', verdict: 'right', state: 'found' }] } as HarnessRefused;
    render(<RefusedView game="pebble-toss" onGame={vi.fn()} ofGame={mine} data={{ ...data, totals: { ...data.totals, open: 700, openByGame: { 'pebble-toss': 512 } } }} nameOf={(g) => g} busy={null} onDecide={vi.fn()} onUndo={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /^Details/ }));
    const answersSection = within(screen.getByRole('heading', { name: 'The answers' }).closest('section')!);
    expect(answersSection.getByRole('button', { name: /still open/ }).textContent).toBe('Wrongly refused, still open512');
    expect(answersSection.getByText('Kai Orlen')).toBeTruthy();
    expect(answersSection.queryByText('Zorb Pellin')).toBeNull();
  });

  it('never calls a game empty while its own answers are not here, and calls a cut-off list no count', () => {
    const view = (over: object) => {
      render(<RefusedView game="pebble-toss" onGame={vi.fn()} data={data} nameOf={(g) => g} busy={null} onDecide={vi.fn()} onUndo={vi.fn()} {...over} />);
      fireEvent.click(screen.getByRole('button', { name: /^Details/ }));
    };
    view({});
    expect(screen.getByText('Loading…')).toBeTruthy();
    expect(screen.queryByText('None here.')).toBeNull();
    cleanup();
    const retryGame = vi.fn();
    view({ failed: true, onRetryGame: retryGame });
    expect(screen.getByText(/could not be loaded/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retryGame).toHaveBeenCalledTimes(1);
    cleanup();
    // The newest 400 held ones are all unsure: older right ones may be behind them.
    const held = Array.from({ length: 400 }, (_, i) => ({ ...answer, id: String(i).padStart(16, '0'), game: 'pebble-toss', verdict: 'unsure', state: 'held' }));
    view({ ofGame: { ...data, answers: held } });
    expect(screen.getByRole('button', { name: /still open/ }).textContent).toBe('Wrongly refused, still open');
    expect(screen.getByRole('button', { name: /Not sure yet/ }).textContent).toBe('Not sure yet400+');
    fireEvent.click(screen.getByRole('button', { name: /still open/ }));
    expect(screen.getByText('None among the newest ones.')).toBeTruthy();
  });

  it('says how sure the random check is', () => {
    expect(range(0, 0)).toBeNull();
    expect(range(0, 100)!.map((v) => Number(v.toFixed(1)))).toEqual([0, 3.7]);
    expect(range(10, 100)!.map((v) => Number(v.toFixed(1)))).toEqual([5.5, 17.4]);
  });

  it('shows how many are open, five numbers a day and a game, why a game was not read, and what watches the checking', () => {
    render(<RefusedView game="" onGame={vi.fn()} data={{ ...data,
      days: [{ ...day('2030-01-08', 'pebble-toss', 100, 100, 5), fixed: 3, open: 2, sampled: 100, sampleRight: 10, readOnce: 30, readTwice: 20, notRead: '' }, { ...day('2030-01-08', 'moss-run', 40, 0, 0), notRead: 'It keeps no text.' }],
      checks: [{ day: '2030-01-08', wrongMen: 1200, wrongMenIn: 1, tests: 800, testsBroken: 0, skipped: 100, skippedRight: 0, late: 0, sample: { days: 14, read: 2100, wrong: { share: 3.66, low: 2.44, high: 4.89 }, open: { share: 2.32, low: 1.31, high: 3.33 } } }],
      totals: { ...data.totals, open: 17 } } as HarnessRefused} nameOf={(g) => g} busy={null} onDecide={vi.fn()} onUndo={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /^Details/ }));
    expect(screen.getByText('17', { selector: 'div' })).toBeTruthy();
    expect(screen.getByText('1 of 2')).toBeTruthy();
    const rows = screen.getAllByRole('row').map((r) => within(r).queryAllByRole('cell').map((c) => c.textContent));
    expect(rows).toContainEqual(['pebble-toss', '100', '100', '5 (5.0%)', '3', '2', '10.0% (5.5 to 17.4%)']);
    expect(rows).toContainEqual(['moss-runIt keeps no text.', '40', '0', 'Not read', '–', '–', '–']);
    expect(rows).toContainEqual(['8 Janmoss-run not fully read', '140', '100', '5 (5.0%)', '3', '2']);
    expect(screen.getByText('1 of 1,200 tried')).toBeTruthy();
    expect(screen.getByText('3.7%')).toBeTruthy();
    expect(screen.getByText('2.4 to 4.9% wrongly refused. Still refused: 2.3%')).toBeTruthy();
  });

  it('says what went into the games by itself last night, and what was taken back', () => {
    const loads = { on: true, spellings: 1, facts: 0, undone: 1, waiting: 4, note: '', items: [{ answer: 'Zerv Quill', means: 'Zerv Quillan', game: 'moss-run', state: 'in' as const, why: '' }, { answer: 'Olo Brindl', means: 'Ollo Brindle', game: 'pebble-toss', state: 'undone' as const, why: 'It let in Pim Dovarel.' }] };
    expect(loadLine(loads)).toBe('1 spelling went in. 1 was taken back automatically. 4 more wait for the next night.');
    expect(loadLine({ ...loads, on: false, waiting: 1 })).toBe('Switched off. 1 proven fix waits.');
    expect(loadLine({ ...loads, spellings: 0, facts: 0, undone: 0, waiting: 0 })).toBe('Nothing went in.');
    expect(loadLine({ ...loads, spellings: 0, facts: 0, undone: 2, waiting: 1 })).toBe('Nothing stayed in. 2 were taken back automatically. 1 more waits for the next night.');
    expect(loadLine({ ...loads, spellings: 2, facts: 1, undone: 0, waiting: 0 })).toBe('2 spellings and 1 Tic Tac Toe fact went in.');
    render(<RefusedView game="" onGame={vi.fn()} data={{ ...data, checks: [{ day: '2030-01-08', wrongMen: 1, wrongMenIn: 0, tests: 1, testsBroken: 0, skipped: 0, skippedRight: 0, late: 0, loads }] } as HarnessRefused} nameOf={(g) => g} busy={null} onDecide={vi.fn()} onUndo={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /^Details/ }));
    expect(screen.getByText('Taken back')).toBeTruthy();
    expect(screen.getByText('Show 2 fixes')).toBeTruthy();
    expect(screen.getByText('It let in Pim Dovarel.')).toBeTruthy();
  });

  it('opens on what is wrongly refused and says who works on it; a person decides about the unsure ones', () => {
    const onDecide = vi.fn();
    render(<RefusedView game="" onGame={vi.fn()} data={{ ...data, answers: data.answers.map((a) => ({ ...a, owner: 'Spelling list' })) }} nameOf={(g) => g} busy={null} onDecide={onDecide} onUndo={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /^Details/ }));
    expect(screen.getByText('Ollo Brindle')).toBeTruthy();
    expect(screen.getByText('Works on it: Spelling list')).toBeTruthy();
    expect(screen.queryByText('Zorb Pellin')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Hold' }));
    expect(onDecide).toHaveBeenCalledWith(expect.objectContaining({ id: 'b'.repeat(16) }), 'held');
    fireEvent.click(screen.getByRole('button', { name: /Not sure yet/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Accept it' }));
    expect(onDecide).toHaveBeenCalledWith(expect.objectContaining({ id: 'a'.repeat(16) }), 'ready');
    fireEvent.click(screen.getByRole('button', { name: /Really wrong/ }));
    expect(screen.queryByRole('button', { name: 'Accept it' })).toBeNull();
  });

  it('a reason leads to its answers, held or not', () => {
    render(<RefusedView game="" onGame={vi.fn()} data={{ ...data, causes: [{ cause: 'Not in the list', answers: 9, typed: 12, added: 4, ready: 2 }, { cause: 'Small typing mistake', answers: 1, typed: 1, added: 0, ready: 0 }] }} nameOf={(g) => g} busy={null} onDecide={vi.fn()} onUndo={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /^Details/ }));
    fireEvent.click(screen.getByRole('button', { name: /Small typing mistake/ }));
    expect(screen.getByText('None here.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Not in the list/ }));
    expect(screen.getAllByText('Zorb Pellin').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Ollo Brindle')).toBeTruthy();
  });

  it('shows a quiet line for older held fixes on Refused answers with a link to Content gaps', () => {
    render(<OlderFixes count={0} />);
    expect(screen.getByRole('link', { name: 'The older list of refused answers' }).getAttribute('href')).toBe('/hq/content-gaps');
    cleanup();
    render(<OlderFixes count={54} />);
    expect(screen.getByText('54 older fixes wait for a person.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open them' }).getAttribute('href')).toBe('/hq/content-gaps?tab=fixes');
  });

  it('shows an error with retry instead of zero when held fixes fail to load', () => {
    const retry = vi.fn();
    render(<OlderFixes count={undefined} error={new Error('down')} onRetry={retry} />);
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Could not check whether older fixes wait for a person.');
    expect(within(alert).getByRole('link', { name: 'Open them' }).getAttribute('href')).toBe('/hq/content-gaps?tab=fixes');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
