import { describe, expect, it } from 'vitest';
import type { TdStaffMember } from '@/types/td';
import { canManageMember } from '@/components/td/td-team';
import { followAnswer } from '@/components/td/content/editors/library';
import { mergeDrafts, resolveConflicts } from '../merge';
import { editorialIssues, TD_MERGE_UNITS } from '../content-rules';
import { withShownAnswer } from '../answers';

describe('what the editor asks of a Football Logic question', () => {
  const question = { key: 'fl-x', puzzle: 'fl-1', category: 'Clubs', prompt: '', imageA: null, imageB: null, imageAKey: null, imageBKey: null, displayAnswer: 'Napoli', acceptedAnswers: ['napoli'] };
  it('needs its text or a picture: an answer alone shows the player nothing', () => {
    expect(editorialIssues('football-logic', question).map((issue) => issue.path)).toEqual(['data.prompt']);
    expect(editorialIssues('football-logic', { ...question, prompt: '  ' })).toHaveLength(1);
    for (const shown of [{ prompt: 'Who?' }, { imageA: '/assets/a.webp' }, { imageB: 'https://x.test/b.png' }, { imageAKey: 'crest-a' }, { imageBKey: 'crest-b' }])
      expect(editorialIssues('football-logic', { ...question, ...shown }), JSON.stringify(shown)).toEqual([]);
  });
});

describe('workflow actions offered', () => {
  it('keeps a publication key through refusals that say nothing about the request', async () => {
    const { refusedOutright } = await import('@/components/td/tabs/releases-tab');
    const { TdApiError } = await import('../api-client');
    expect(refusedOutright(new TdApiError(409, 'not_rollback_target', 'x'))).toBe(true);
    expect(refusedOutright(new TdApiError(400, 'invalid_request', 'x'))).toBe(true);
    for (const kept of [new TdApiError(401, 'session_expired', 'x'), new TdApiError(429, 'rate_limited', 'x'), new TdApiError(502, 'http_502', 'x'), new TdApiError(0, 'session_changed', 'x'), new TdApiError(409, 'conflict_retry', 'x'), new TypeError('offline')])
      expect(refusedOutright(kept)).toBe(false);
  });
});

describe('three-way merge of a stale edit', () => {
  const base = { data: { display: 'A', aliases: ['a'], lines: ['x'] }, position: 0, note: '' };
  it('keeps their changes to fields I left, mine to fields they left', () => {
    const mine = { ...base, data: { ...base.data, display: 'Mine' } };
    const theirs = { ...base, data: { ...base.data, lines: ['x', 'y'] }, note: 'checked' };
    expect(mergeDrafts(base, mine, theirs)).toEqual({ merged: { data: { display: 'Mine', aliases: ['a'], lines: ['x', 'y'] }, position: 0, note: 'checked' }, conflicts: [] });
  });

  it('asks where we both changed a field differently, lists taken whole', () => {
    const mine = { ...base, data: { ...base.data, aliases: ['a', 'b'] }, position: 3 };
    const theirs = { ...base, data: { ...base.data, aliases: ['a', 'c'] }, position: 3 };
    const { merged, conflicts } = mergeDrafts(base, mine, theirs);
    expect(conflicts).toEqual([{ field: 'data.aliases', base: ['a'], mine: ['a', 'b'], theirs: ['a', 'c'] }]);
    expect(merged.position).toBe(3);
    expect(resolveConflicts(merged, conflicts, { 'data.aliases': 'theirs' }).data.aliases).toEqual(['a', 'c']);
    expect(resolveConflicts(merged, conflicts, {}).data.aliases).toEqual(['a', 'b']);
  });
});

describe('who may change a member', () => {
  const member = (role: TdStaffMember['role'], status: TdStaffMember['status'] = 'active', id = `m-${role}`): TdStaffMember => ({ id, email: `${role}@x.test`, name: role, role, status, lastSignInAt: null });
  it('team managers, for anyone but themselves and ops, whatever their status', () => {
    const admin = { id: 'me', role: 'betsson_admin' as const };
    for (const status of ['active', 'invited', 'disabled'] as const) expect(canManageMember(admin, member('betsson_admin', status))).toBe(true);
    expect(canManageMember({ id: 'me', role: 'ops' }, member('betsson_admin'))).toBe(true);
    expect(canManageMember(admin, member('betsson_admin', 'active', 'me'))).toBe(false);
    expect(canManageMember(admin, member('ops'))).toBe(false);
    expect(canManageMember({ id: 'me', role: 'ops' }, member('ops'))).toBe(false);
    expect(canManageMember(null, member('betsson_admin'))).toBe(false);
  });
});

describe('merge units: fields that only make sense together merge as one', () => {
  it('a reorder on one side and a new right answer on the other is a conflict, never a silently wrong answer', () => {
    const units = TD_MERGE_UNITS['practice-questions'];
    const q = (options: string[], answer: number) => ({ data: { key: 'q', prompt: 'Which?', options, answer, explanation: null, imageKey: null, category: 'C', difficulty: 'easy' }, position: 0, note: '' });
    const base = q(['A', 'B', 'C'], 0);
    const mine = q(['A', 'C', 'B'], 0);
    const theirs = q(['A', 'B', 'C'], 1);
    // Field by field this "merges cleanly" into [A, C, B] with answer 1 = C, an answer nobody chose.
    expect(mergeDrafts(base, mine, theirs).conflicts).toEqual([]);
    const { merged, conflicts } = mergeDrafts(base, mine, theirs, units);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({ field: 'data.difficulty+prompt+options+answer+explanation+imageKey', unit: ['difficulty', 'prompt', 'options', 'answer', 'explanation', 'imageKey'] });
    expect(merged.data).toMatchObject({ options: ['A', 'C', 'B'], answer: 0 });
    expect(resolveConflicts(merged, conflicts, { [conflicts[0].field]: 'theirs' }).data).toMatchObject({ options: ['A', 'B', 'C'], answer: 1 });
    // A change to a field outside the unit still merges.
    const other = { ...theirs, data: { ...base.data, category: 'Clubs' } };
    expect(mergeDrafts(base, mine, other, units)).toMatchObject({ conflicts: [], merged: { data: { options: ['A', 'C', 'B'], answer: 0, category: 'Clubs' } } });
  });
});

describe('practice: the right option follows its option', () => {
  it('moves with it, and shifts when an earlier option goes', () => {
    expect(followAnswer(1, { kind: 'move', from: 1, to: 0 })).toBe(0);
    expect(followAnswer(0, { kind: 'move', from: 1, to: 0 })).toBe(1);
    expect(followAnswer(2, { kind: 'move', from: 0, to: 1 })).toBe(2);
    expect(followAnswer(2, { kind: 'remove', index: 0 })).toBe(1);
    expect(followAnswer(1, { kind: 'remove', index: 3 })).toBe(1);
    expect(followAnswer(1, { kind: 'edit' })).toBe(1);
  });
});

describe('withShownAnswer', () => {
  it('puts the shown answer first among the spellings of the types whose rounds count only those', () => {
    expect(withShownAnswer('cards', { display: 'Lionel Messi', aliases: ['Messi'] })).toEqual({ display: 'Lionel Messi', aliases: ['Lionel Messi', 'Messi'] });
    expect(withShownAnswer('box-questions', { display: ' Mbappé ', aliases: [] }).aliases).toEqual(['Mbappé']);
  });
});
