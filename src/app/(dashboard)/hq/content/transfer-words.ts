import type { HarnessTransferState } from '@/types';

// The words both lists of HQ → Content → Transfers use.

export const dayLabel = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** What a move can be, the worst first, as the bars and the filter show them. */
export const MOVE_STATES: ReadonlyArray<{ key: HarnessTransferState; label: string; what: string; bar: string; ink: string }> = [
  { key: 'missing', label: 'Still refused', what: 'He has played there, and a game still refuses him', bar: 'bg-red-600', ink: 'text-red-700' },
  { key: 'unsure', label: 'Not clear yet', what: 'We cannot see yet whether he has played there', bar: 'bg-amber-500', ink: 'text-amber-800' },
  { key: 'unknown', label: 'Not in our database', what: 'He is not in our football database yet', bar: 'bg-slate-500', ink: 'text-slate-700' },
  { key: 'waits', label: 'Has not played yet', what: 'No match for the club yet, so he does not count there', bar: 'bg-slate-300', ink: 'text-slate-600' },
  { key: 'counted', label: 'Counted', what: 'The games accept him for the club and its league', bar: 'bg-emerald-600', ink: 'text-emerald-700' },
];
