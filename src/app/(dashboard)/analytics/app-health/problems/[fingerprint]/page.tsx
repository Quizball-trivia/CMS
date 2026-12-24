'use client';

import { Suspense, use } from 'react';
import { AnalyticsShell } from '@/components/analytics/board/analytics-shell';
import { ProblemView } from '@/components/analytics/app-health/problem-view';

export default function AppProblemPage({ params }: { params: Promise<{ fingerprint: string }> }) {
  const { fingerprint } = use(params);
  return <AnalyticsShell><Suspense><ProblemView key={fingerprint} fingerprint={fingerprint} /></Suspense></AnalyticsShell>;
}
