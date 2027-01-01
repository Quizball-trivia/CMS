import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// Invented footballers only: the repository is public.
const h = vi.hoisted(() => ({ gaps: [] as unknown[], fixes: [] as unknown[], summary: [] as unknown[], mutate: vi.fn(), gapMutate: vi.fn(), query: '' }));
vi.mock('next/navigation', () => ({ usePathname: () => '/hq/content-gaps', useRouter: () => ({ replace: vi.fn() }), useSearchParams: () => new URLSearchParams(h.query) }));
vi.mock('@/hooks', () => ({
  // One state at a time, like the real endpoint.
  useContentGaps: (p?: { status?: string; game?: string }) => {
    const rows = (h.gaps as Array<{ status: string; game: string }>).filter((g) => (!p?.status || g.status === p.status) && (!p?.game || g.game === p.game));
    return { data: rows, isLoading: false, isPending: false, error: null, refetch: vi.fn() };
  },
  useContentGapsSummary: () => ({ data: h.summary, error: null, refetch: vi.fn() }),
  useContentFixes: () => ({ data: h.fixes, isLoading: false, error: null, refetch: vi.fn() }),
  useUpdateContentFix: () => ({ mutate: h.mutate, isPending: false, error: null }),
  useUpdateContentGap: () => ({ mutate: h.gapMutate, isPending: false, error: null }),
}));

const { default: ContentGapsPage } = await import('../content-gaps/page');

beforeEach(() => {
  h.query = '';
  h.mutate.mockReset();
  h.gapMutate.mockReset();
  h.summary = [{ game: 'darts501', verdict: 'uncovered', status: 'open', gaps: 3, typed: 9, lastSeen: '2026-11-10T08:00:00Z' }];
  h.gaps = [{
    id: 1, game: 'darts501', mode: 'daily', boardKey: 'cat-x', context: 'c', verdict: 'uncovered', norm: 'wim xell', resolvedId: 'p2', candidateIds: null,
    count: 9, firstSeen: '2026-11-09T08:00:00Z', lastSeen: '2026-11-10T08:00:00Z', status: 'open', revision: 0, fixId: null,
    samples: [{ locale: 'ka', typed: 'ვიმ ქსელი' }, { locale: 'en', typed: 'Wim Xell' }],
  }];
  h.fixes = [{
    id: 11, kind: 'stats', game: 'darts501', boardKey: 'cat-x', gapIds: [1], status: 'held', proposer: 'answer-gap-monitor:run-1', verifier: 'content-verifier:run-2',
    payload: { pid: 'p2', asOf: '2026-11-09', leagues: [{ league: 'Premier League', club: 'Club X', apps: 40, goals: 3 }] },
    evidence: [{ url: 'https://en.wikipedia.org/wiki/Invented', quote: 'Club X 40 (3)' }],
    context: { title: 'Invented League apps for Club X', asOf: '2026-11-09' },
    verification: { verdict: 'agree', extracted: { pid: 'p2', leagues: [] }, sources: [{ url: 'https://www.espn.com/x', quote: '40 apps', publisher: 'espn.com' }], checks: { publishers: 1, matches: true }, at: '2026-11-10T09:00:00Z' },
    revision: 3, audit: [], createdAt: '2026-11-10T08:30:00Z', verifiedAt: null,
    gaps: [{ id: 1, verdict: 'uncovered', norm: 'wim xell', count: 9, status: 'held' }],
  }];
});
afterEach(cleanup);

it('shows both sides of a fix and why it is held, and needs a reason to reject it', () => {
  render(<ContentGapsPage />);
  fireEvent.click(screen.getByRole('tab', { name: 'Fixes' }));
  expect(screen.getByText(/Invented League apps for Club X/)).toBeTruthy();
  expect(screen.getByText(/1 publisher$/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
  const confirm = screen.getByRole('button', { name: 'Confirm' }) as HTMLButtonElement;
  expect(confirm.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Wrong player' } });
  fireEvent.click(confirm);
  expect(h.mutate).toHaveBeenCalledWith({ id: 11, status: 'rejected', expectedRevision: 3, reason: 'Wrong player' }, expect.anything());
});

it.each([['used', 'Named before'], ['namesake', 'Tapped his namesake']])('says what the reason "%s" means', (verdict, label) => {
  h.gaps = [{ ...(h.gaps[0] as object), verdict }];
  render(<ContentGapsPage />);
  expect(screen.getByText(label)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Review' }));
  expect(screen.getByText(/Nothing to fix\.$/)).toBeTruthy();
});

it('a gap decision carries its revision and reason; a change while deciding blocks it', () => {
  const { rerender } = render(<ContentGapsPage />);
  fireEvent.click(screen.getByRole('button', { name: 'Review' }));
  fireEvent.click(screen.getByRole('button', { name: 'Not an answer' }));
  fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Just a club name' } });
  // Polling brings a newer revision while the form is open.
  h.gaps = [{ ...(h.gaps[0] as object), revision: 1 }];
  rerender(<ContentGapsPage />);
  expect((screen.getByRole('button', { name: 'Confirm' }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText(/changed while you were deciding/)).toBeTruthy();
  expect(h.gapMutate).not.toHaveBeenCalled();
});

it('submits a gap decision with the revision it was opened on', () => {
  render(<ContentGapsPage />);
  fireEvent.click(screen.getByRole('button', { name: 'Review' }));
  fireEvent.click(screen.getByRole('button', { name: 'Hold' }));
  fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Ask the owner' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
  expect(h.gapMutate).toHaveBeenCalledWith({ id: 1, status: 'held', expectedRevision: 0, reason: 'Ask the owner' }, expect.anything());
});

it('a malformed or non-web source stays plain text and the fix stays actionable', () => {
  h.fixes = [{ ...(h.fixes[0] as object), evidence: [{ url: 'not a url', quote: 'q1' }, { url: 'javascript:alert(1)', quote: 'q2' }], gaps: undefined, audit: undefined }];
  render(<ContentGapsPage />);
  fireEvent.click(screen.getByRole('tab', { name: 'Fixes' }));
  expect(screen.getByText('not a url')).toBeTruthy();
  expect(screen.getByText('javascript:alert(1)').closest('a')).toBeNull();
  expect(screen.getByRole('button', { name: 'Reject' })).toBeTruthy();
});

it('opens straight on the held Fixes tab when the address asks for ?tab=fixes', () => {
  h.query = 'tab=fixes';
  render(<ContentGapsPage />);
  expect(screen.getByRole('tab', { name: 'Fixes' }).getAttribute('aria-selected')).toBe('true');
  expect(screen.getByText(/Invented League apps for Club X/)).toBeTruthy();
});
