import { describe, expect, it } from 'vitest';
import {
  buildFeed, dayLabel, eventLabel, eventSummary, formatMoney, georgiaDay, georgiaTime, groupByDay, sortedProperties, trustedAvatar,
  winRate,
} from '@/lib/analytics/person';
import type { PersonEvent } from '@/lib/analytics/types';

function ev(over: Partial<PersonEvent>): PersonEvent {
  return {
    id: 'e1', at: '2026-11-30T10:00:00Z', event: '$pageview', source: 'web', path: '/play', host: 'example.test',
    country: 'GE', browser: 'Chrome', os: 'Mac OS X', deviceType: 'Desktop', props: {}, ...over,
  };
}

describe('person feed', () => {
  const activity = [
    { at: '2026-11-30T21:30:00Z', type: 'match', meta: { mode: 'zorblax_cup', points: 12 } },
    { at: '2026-11-29T08:00:00Z', type: 'account_created', meta: {} },
  ];
  const events = [
    ev({ id: 'a', at: '2026-11-30T19:59:00Z' }),
    ev({ id: 'b', at: '2026-11-30T20:01:00Z', event: 'game_started', source: 'server', path: null, props: { game: 'moonball', $lib: 'x' } }),
  ];

  it('merges database and tracked rows newest first', () => {
    const feed = buildFeed(activity, events);
    expect(feed.map((f) => f.key)).toEqual(['db:0:2026-11-30T21:30:00Z:match', 'ev:server:b', 'ev:web:a', 'db:1:2026-11-29T08:00:00Z:account_created']);
    expect(feed[0]).toMatchObject({ source: 'db', label: 'Match', summary: 'zorblax_cup · 12 pts' });
    expect(feed[1]).toMatchObject({ source: 'server', label: 'Game started', summary: 'game: moonball' });
    expect(feed[2]).toMatchObject({ label: 'Page view', summary: '/play' });
  });

  it('hides page views on request', () => {
    expect(buildFeed(activity, events, { hidePageviews: true }).some((f) => f.type === '$pageview')).toBe(false);
  });

  it('groups by the Georgia day, not the UTC day', () => {
    // 20:01 UTC on 30 Nov is 00:01 on 1 Dec in Tbilisi (UTC+4).
    const days = groupByDay(buildFeed(activity, events));
    expect(days.map((d) => [d.day, d.items.length])).toEqual([['2026-12-01', 2], ['2026-11-30', 1], ['2026-11-29', 1]]);
    expect(days[0].label).toBe('Tue, 1 Dec 2026');
    expect(georgiaDay('2026-11-30T19:59:00Z')).toBe('2026-11-30');
    expect(georgiaTime('2026-11-30T19:59:00Z')).toBe('23:59');
  });
});

describe('person helpers', () => {
  it('labels events like PostHog', () => {
    expect(eventLabel('$pageview')).toBe('Page view');
    expect(eventLabel('$identify')).toBe('Signed in');
    expect(eventLabel('$web_vitals')).toBe('Web vitals');
    expect(eventLabel('daily_puzzle_done')).toBe('Daily puzzle done');
  });

  it('falls back to the path when an event has no own properties', () => {
    expect(eventSummary(ev({ event: 'clicked', props: { $x: 1 } }))).toBe('/play');
  });

  it('sorts own properties before $ ones and searches keys and values', () => {
    const props = { $browser: 'Firefox', nickname: 'Zorb', $os: null, age_band: '18-24' };
    expect(sortedProperties(props).map(([k]) => k)).toEqual(['age_band', 'nickname', '$browser', '$os']);
    expect(sortedProperties(props, 'fire').map(([k]) => k)).toEqual(['$browser']);
  });

  it('formats days and win rates', () => {
    expect(dayLabel('2026-11-30')).toBe('Mon, 30 Nov 2026');
    expect(dayLabel('2026-11-30', false)).toBe('30 Nov 2026');
    expect(winRate(2, 3)).toBe('67%');
    expect(winRate(0, 0)).toBe('—');
  });

  it('formats money in its own currency', () => {
    expect(formatMoney(998, 'usd')).toBe('$9.98');
    expect(formatMoney(1500, 'eur')).toBe('€15.00');
    expect(formatMoney(250, 'not-a-code')).toBe('2.50 NOT-A-CODE');
    // Zero-decimal currencies are stored in whole units (Stripe).
    expect(formatMoney(1500, 'jpy')).toBe('¥1,500');
    // Stripe keeps ISK and UGX amounts ×100 even though they show no decimals.
    expect(formatMoney(50000, 'isk')).toMatch(/^ISK\s500$/);
    expect(formatMoney(100045, 'huf')).toMatch(/^HUF\s1,000\.45$/);
  });

  it('loads avatars only over https from known hosts', () => {
    expect(trustedAvatar('https://api.dicebear.com/9.x/x.svg')).toBe('https://api.dicebear.com/9.x/x.svg');
    expect(trustedAvatar('https://lh3.googleusercontent.com/a/x')).not.toBeNull();
    expect(trustedAvatar('https://tracker.example/p.png')).toBeNull();
    expect(trustedAvatar('http://api.dicebear.com/x.svg')).toBeNull();
    expect(trustedAvatar('https://evil-googleusercontent.com/x')).toBeNull();
    expect(trustedAvatar('https://someone-else.supabase.co/storage/v1/object/public/a.png')).toBeNull();
    expect(trustedAvatar('not a url')).toBeNull();
  });

  it('keeps a web and a server event with the same id apart', () => {
    const keys = buildFeed([], [ev({ id: 'same' }), ev({ id: 'same', source: 'server', event: 'game_started' })]).map((i) => i.key);
    expect(new Set(keys).size).toBe(2);
  });
});
