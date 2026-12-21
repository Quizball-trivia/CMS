import { describe, expect, it } from 'vitest';
import { safeNextPath, tabForSegment, tabsForRole } from '../navigation';

const CONTENT = ['dashboard', 'categories', 'questions', 'writer'];
const keys = (role: Parameters<typeof tabsForRole>[0]) => tabsForRole(role).map((tab) => tab.key);

describe('Table Derby navigation', () => {
  it('shows Betsson’s team the content, players, leaderboard, team and settings (the prizes) tabs', () => {
    expect(keys('betsson_admin')).toEqual([...CONTENT, 'players', 'leaderboard', 'team', 'settings']);
  });

  it.each([
    [null, 'dashboard'],
    ['questions', 'questions'],
    // The dailies ship with the game's code since contract 12: no Daily page.
    ['dailies', null],
    ['login', null],
  ])('maps the console segment %j to %j and fails closed on anything unknown', (segment, key) => {
    expect(tabForSegment(segment)?.key ?? null).toBe(key);
  });

  it.each([
    ['/td/team?tab=invites', '/td/team?tab=invites'],
    ['/td/login', '/td'],
    ['//evil.example', '/td'],
    ['/\\evil.example', '/td'],
    ['https://evil.example/td', '/td'],
  ])('accepts %s as a post-login destination only if it is a Table Derby page', (raw, expected) => {
    expect(safeNextPath(raw)).toBe(expected);
  });
});
