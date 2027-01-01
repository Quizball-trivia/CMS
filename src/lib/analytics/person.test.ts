import { describe, expect, it } from 'vitest';
import {
  activitySummary, buildFeed, formatMoney, georgiaDay, georgiaTime, groupByDay, trustedAvatar,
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

  it('shows Kick Off instead of raw zone_match in room and guest journey summaries', () => {
    expect(activitySummary('room', { game: 'zone_match', points: 4 })).toBe('Kick Off · 4 pts');
    expect(activitySummary('guest_journey_started', { first_mode: 'room:zone_match' })).toBe('Kick Off');
  });
});
