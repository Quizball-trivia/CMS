import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { FixBadge } from '../content/top';
import { ownedBy, type Need } from '../content/needs';
import { isStaleFix, PRESENT_TRUTH, whoFixes } from '../content/who-fixes';

afterEach(cleanup);

const FRESH_NOW = Date.parse('2026-12-29T18:00:00Z');
const STALE_NOW = Date.parse('2027-01-08T12:00:00Z');

describe('who fixes it', () => {
  it('returns the present truth for every known item when fresh', () => {
    const by = (text: string) => whoFixes(text, FRESH_NOW);
    for (const text of ['repeats 16.2%', 'low-connections Connections runs out in 5 days', 'wikidata', 'quizball-tm-crawl', 'source-transfermarkt_seasons', 'Games and goals per season', 'source-last_match', 'source-match_records', 'source-word_list']) {
      expect([text, by(text).owner, by(text).label]).toEqual([text, 'fixing', 'Being fixed']);
      expect(by(text).note).not.toBe('');
    }
    // The name of a game alone says nothing about a new fault in it.
    for (const text of ['horserace Horserace has nothing after today', 'card-detective has nothing after today', 'Connections cannot be opened', 'wikidata_only_links Only Wikidata knows this club']) expect(by(text).owner).toBe('nobody');
    expect(by('same_man_twice')).toMatchObject({ owner: 'fixing', label: 'Being fixed' });
  });

  it('falls back honestly to Nobody yet or You when no entry matches', () => {
    expect(whoFixes('brand-new-pebble-fault', FRESH_NOW)).toEqual({ owner: 'nobody', label: 'Nobody yet', note: '' });
    expect(whoFixes('brand-new-pebble-fault', FRESH_NOW, 'you')).toEqual({ owner: 'you', label: 'You', note: '' });
  });

  it('turns any entry older than 7 days into Ask again', () => {
    expect(isStaleFix('2026-12-29', FRESH_NOW)).toBe(false);
    expect(isStaleFix('2026-12-29', STALE_NOW)).toBe(true);
    for (const entry of PRESENT_TRUTH) {
      expect(entry.dated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    expect(whoFixes('wikidata', STALE_NOW)).toMatchObject({ owner: 'ask-again', label: 'Ask again', note: 'Last checked 31 Dec' });
  });

  it('counts each of several faults by itself, and gives no old note to a new fault', () => {
    const line = (over: Partial<Need>): Need => ({ key: 'broken', kind: 'broken', n: 1, text: '', detail: '', to: 'agents', act: '', ...over });
    const three = line({ n: 3, text: '3 agents failed', detail: 'wikidata', each: ['source-wikidata', 'pebble-gate Pebble', 'moon-job Moon'] });
    expect([ownedBy([three], 'fixing', FRESH_NOW), ownedBy([three, line({ text: 'pebble' })], 'fixing', FRESH_NOW), ownedBy([line({ key: 'login' })], 'you', FRESH_NOW)]).toEqual([1, 1, 1]);
    const build = (why: string) => whoFixes(`gate The safety check stopped the new football database ${why}. The games keep the old copy`, FRESH_NOW).owner;
    expect([build('No club loses its footballers'), build('Known facts are still true'), whoFixes('career-store builder exit-code', FRESH_NOW).owner]).toEqual(['fixing', 'nobody', 'nobody']);
  });

  it('does not promise a day that is over', () => {
    expect(whoFixes('wikidata', Date.parse('2027-01-02T19:00:00Z'))).toMatchObject({ owner: 'fixing' });
    expect(whoFixes('wikidata', Date.parse('2027-01-02T20:00:00Z'))).toMatchObject({ owner: 'ask-again', note: 'Last checked 31 Dec' });
    for (const e of PRESENT_TRUTH) expect([e.id, /\d+ (Dec|Jan)/.test(e.note), Boolean(e.until)]).toEqual([e.id, Boolean(e.until), Boolean(e.until)]);
  });

  it('renders FixBadge with label and note without relying on colour alone', () => {
    render(<FixBadge mark={whoFixes('wikidata', FRESH_NOW)} />);
    expect(screen.getByText('Being fixed')).toBeTruthy();
    expect(screen.getByText(`${whoFixes('wikidata', FRESH_NOW).note}, checked 31 Dec`)).toBeTruthy();
  });
});
