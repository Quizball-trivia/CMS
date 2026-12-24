'use client';

import { Suspense } from 'react';
import { AnalyticsShell } from '@/components/analytics/board/analytics-shell';
import { AppHealthView } from '@/components/analytics/app-health/app-health-view';

export default function AppHealthPage() {
  return <AnalyticsShell><Suspense><AppHealthView /></Suspense></AnalyticsShell>;
}
