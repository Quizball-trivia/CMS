'use client';

import { use } from 'react';
import { AnalyticsShell } from '@/components/analytics/board/analytics-shell';
import { SessionView } from '@/components/analytics/app-health/session-view';

export default function AppSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <AnalyticsShell><SessionView key={id} id={id} /></AnalyticsShell>;
}
