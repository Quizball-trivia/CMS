'use client';

import { use } from 'react';
import { notFound } from 'next/navigation';
import { AnalyticsShell } from '@/components/analytics/board/analytics-shell';
import { PersonDetailView } from '@/components/analytics/person/person-detail';

export default function AnalyticsPersonPage({ params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = use(params);
  if (kind !== 'registered' && kind !== 'guest') notFound();
  return (
    <AnalyticsShell>
      <PersonDetailView key={`${kind}:${id}`} kind={kind} id={id} />
    </AnalyticsShell>
  );
}
