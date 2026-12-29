import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { FixBadge } from '../content/top';
import { isStaleFix, PRESENT_TRUTH, whoFixes } from '../content/who-fixes';

afterEach(cleanup);

const FRESH_NOW = Date.parse('2026-12-29T18:00:00Z');
const STALE_NOW = Date.parse('2027-01-06T12:00:00Z');

describe('who fixes it', () => {
  it('returns the present truth for every known item when fresh', () => {
    const by = (text: string) => whoFixes(text, FRESH_NOW);
    for (const text of ['repeats 16.2%', 'card-detective no round', 'Horserace', 'Connections', 'darts-days', 'wikidata', 'quizball-tm-crawl', 'source-transfermarkt_seasons', 'Games and goals per season', 'source-last_match', 'source-match_records', 'source-word_list']) {
      expect([text, by(text).owner, by(text).label]).toEqual([text, 'fixing', 'Being fixed']);
      expect(by(text).note).not.toBe('');
    }
    expect(by('Horserace').note).toContain('False alarm');
    expect(by('same_man_twice')).toMatchObject({ owner: 'nobody', label: 'Nobody yet', note: '' });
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
    expect(screen.getByText(whoFixes('wikidata', FRESH_NOW).note)).toBeTruthy();
  });
});
