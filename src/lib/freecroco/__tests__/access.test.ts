import { describe, expect, it } from 'vitest';
import {
  canAccessPath,
  canEditRankedPoints,
  canSeeOpponentSplit,
  canManageStaff,
  canResendDeliveries,
  cmsRole,
  guardRedirect,
  homeForRole,
  navGroupsForRole,
  navItemsForRole,
} from '../access';

const groups = [
  { title: 'Content', routes: ['/categories', '/questions'] },
  { title: 'Freecroco', routes: ['/freecroco'] },
  { title: 'Users', routes: ['/users'] },
];

describe('role to navigation mapping', () => {
  it('shows partner staff only the Freecroco group', () => {
    expect(navGroupsForRole(groups, 'partner_staff').map((g) => g.title)).toEqual(['Freecroco']);
  });

  it('gives any other or missing role (e.g. a removed staff member) no CMS access at all', () => {
    for (const role of [undefined, null, '', 'user', 'moderator']) {
      expect(cmsRole(role)).toBe('none');
      expect(navGroupsForRole(groups, role)).toHaveLength(0);
      expect(homeForRole(role)).toBe('/no-access');
      for (const path of ['/categories', '/freecroco', '/freecroco/staff', '/users']) expect(guardRedirect(role, path)).toBe('/no-access');
    }
  });
});

describe('route access', () => {
  it.each(['/freecroco', '/freecroco/players/'])(
    'lets partner staff open %s',
    (path) => {
      expect(canAccessPath('partner_staff', path)).toBe(true);
      expect(guardRedirect('partner_staff', path)).toBeNull();
    },
  );

  it.each(['/freecroco/calendar', '/freecroco/deliveries/'])(
    'keeps %s from partner staff but not from Quizball admins',
    (path) => {
      expect(guardRedirect('partner_staff', path)).toBe('/freecroco');
      expect(guardRedirect('admin', path)).toBeNull();
    },
  );

  it.each(['/categories', '/freecroco-evil'])(
    'sends partner staff from %s to /freecroco',
    (path) => {
      expect(guardRedirect('partner_staff', path)).toBe('/freecroco');
    },
  );

  it('allows resend for Quizball admins only', () => {
    expect(canResendDeliveries('admin')).toBe(true);
    expect(canResendDeliveries(undefined)).toBe(false);
    expect(canResendDeliveries('partner_staff')).toBe(false);
  });
});

describe('ranked points editing', () => {
  it('is hidden from Freecroco staff', () => {
    expect(canEditRankedPoints('admin')).toBe(true);
    expect(canEditRankedPoints('partner_staff')).toBe(false);
  });
});

describe('staff accounts', () => {
  it('are managed by Quizball admins only, on screen and in the nav', () => {
    expect(canManageStaff('admin')).toBe(true);
    expect(canManageStaff('partner_staff')).toBe(false);
    for (const path of ['/freecroco/staff', '/freecroco/staff/', '/freecroco/staff/x']) {
      expect(guardRedirect('partner_staff', path)).toBe('/freecroco');
      expect(guardRedirect('admin', path)).toBeNull();
    }
    // A sibling that only shares the prefix is not the Staff page.
    expect(canAccessPath('partner_staff', '/freecroco/staffing')).toBe(true);
    const items = [{ href: '/freecroco' }, { href: '/freecroco/games' }, { href: '/freecroco/staff' }];
    expect(navItemsForRole(items, 'partner_staff').map((i) => i.href)).toEqual(['/freecroco', '/freecroco/games']);
    expect(navItemsForRole(items, 'admin')).toHaveLength(3);
  });
});

describe('ranked opponent split', () => {
  it('is for Quizball admins only', () => {
    expect(canSeeOpponentSplit('admin')).toBe(true);
    expect(canSeeOpponentSplit('partner_staff')).toBe(false);
  });
});
