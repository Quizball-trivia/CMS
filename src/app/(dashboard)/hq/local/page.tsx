'use client';

import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { LoadErrorState } from '../hq-ui';
import { LocalDesk } from './local-desk';
import type { LocalDeskData } from './local-desk.types';

async function loadLocalDesk(): Promise<LocalDeskData> {
  const res = await fetch('/dev/hq-flow?name=local-desk', { cache: 'no-store' });
  if (!res.ok) throw new Error('Could not load local content data.');
  return res.json() as Promise<LocalDeskData>;
}

export default function HqLocalDeskPage() {
  const { data, error, refetch } = useQuery({
    queryKey: ['hq', 'local-desk'],
    queryFn: loadLocalDesk,
    retry: false,
  });

  if (error) {
    return (
      <div className="mx-auto max-w-2xl py-8">
        <LoadErrorState
          error={error}
          fallback="Could not load local content data. Save .local/hq-local-desk.json for the local preview."
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  if (!data) {
    return (
      <p className="flex items-center gap-2 py-8 text-sm text-slate-600">
        <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />
        Loading local content…
      </p>
    );
  }

  return <LocalDesk initial={data} isPreview />;
}
