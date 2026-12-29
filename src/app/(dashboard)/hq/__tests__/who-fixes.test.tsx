import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { FixBadge } from '../content/top';
import { isStaleFix, PRESENT_TRUTH, whoFixes } from '../content/who-fixes';

afterEach(cleanup);

const FRESH_NOW = Date.parse('2026-12-29T18:00:00Z');
const STALE_NOW = Date.parse('2027-01-06T12:00:00Z');

describe('who fixes it', () => {
  it('returns the present truth for every known item when fresh', () => {
    expect(whoFixes('repeats 16.2%', FRESH_NOW)).toMatchObject({ owner: 'fixing', label: 'Being fixed', note: 'Goes live 30 Dec 00:10' });
    expect(whoFixes('card-detective no round', FRESH_NOW)).toMatchObject({ owner: 'fixing', label: 'Being fixed', note: 'False alarm, repaired; goes live 30 Dec 00:10' });
    expect(whoFixes('Horserace', FRESH_NOW)).toMatchObject({ owner: 'fixing', label: 'Being fixed', note: 'Being filled, 30 Dec' });
    expect(whoFixes('Connections', FRESH_NOW)).toMatchObject({ owner: 'fixing', label: 'Being fixed', note: 'Being filled, 30 Dec' });
    expect(whoFixes('darts-days', FRESH_NOW)).toMatchObject({ owner: 'fixing', label: 'Being fixed', note: 'Being filled, 30 Dec' });
    expect(whoFixes('wikidata', FRESH_NOW)).toMatchObject({ owner: 'fixing', label: 'Being fixed', note: '30 Dec morning' });
    expect(whoFixes('quizball-tm-crawl', FRESH_NOW)).toMatchObject({ owner: 'fixing', label: 'Being fixed', note: 'Replaced by Wikipedia pages, 30 Dec' });
    expect(whoFixes('source-transfermarkt_seasons', FRESH_NOW)).toMatchObject({ owner: 'fixing', label: 'Being fixed', note: '30 Dec with Wikipedia squad pages' });
    expect(whoFixes('Games and goals per season', FRESH_NOW)).toMatchObject({ owner: 'fixing', label: 'Being fixed', note: '30 Dec with Wikipedia squad pages' });
    expect(whoFixes('source-last_match', FRESH_NOW)).toMatchObject({ owner: 'you', label: 'You', note: 'Needs a source; permission letter waits for the owner' });
    expect(whoFixes('source-match_records', FRESH_NOW)).toMatchObject({ owner: 'you', label: 'You', note: 'Needs a source; permission letter waits for the owner' });
    expect(whoFixes('source-word_list', FRESH_NOW)).toMatchObject({ owner: 'fixing', label: 'Being fixed', note: 'Test 30 Dec, load 31 Dec' });
    expect(whoFixes('same_man_twice', FRESH_NOW)).toMatchObject({ owner: 'nobody', label: 'Nobody yet', note: '' });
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
    expect(whoFixes('wikidata', STALE_NOW)).toMatchObject({ owner: 'ask-again', label: 'Ask again', note: 'Last checked 29 Dec' });
  });

  it('renders FixBadge with label and note without relying on colour alone', () => {
    render(<FixBadge mark={whoFixes('wikidata', FRESH_NOW)} />);
    expect(screen.getByText('Being fixed')).toBeTruthy();
    expect(screen.getByText('30 Dec morning')).toBeTruthy();
  });
});
