'use client';

import { useHqClock } from '@/hooks/use-hq';
import { snapshotAge } from '@/lib/analytics/freshness';

export function Freshness({ asOf, label }: { asOf: string; label: string }) {
  const now = useHqClock(10_000);
  const age = snapshotAge(asOf, now.getTime());
  return (
    <span className={age.delayed ? 'text-xs text-amber-800' : 'text-xs text-slate-600'}>
      {age.delayed ? 'Delayed · ' : ''}{label} · <time dateTime={asOf} title={asOf}>{age.text}</time>
    </span>
  );
}
