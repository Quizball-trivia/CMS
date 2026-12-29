'use client';

import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { harnessApi } from '@/lib/harness-api';
import { EmptyState, LoadErrorState } from '../hq-ui';
import { LocalDesk } from './local-desk';

const isOff = (error: unknown) => (error as { status?: number } | null)?.status === 404;

export default function HqLocalDeskPage() {
  const pathname = usePathname();
  const isPreview = pathname.startsWith('/dev/hq');

  const { data, error, refetch } = useQuery({
    queryKey: ['hq', 'local-desk'],
    queryFn: () => harnessApi.localDesk(),
    retry: (count, err) => !isOff(err) && count < 1,
  });

  if (error) {
    if (isOff(error)) {
      return (
        <div className="mx-auto max-w-2xl py-8">
          <EmptyState>Local content desk is switched off in HQ (local_desk.on = false).</EmptyState>
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-2xl py-8">
        <LoadErrorState
          error={error}
          fallback="Could not load local content data."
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

  return (
    <LocalDesk
      initial={data}
      isPreview={isPreview}
      onReview={(itemId, body) => harnessApi.localDeskReview(itemId, body)}
      onUndoReview={(itemId, query) => harnessApi.localDeskUndoReview(itemId, query)}
    />
  );
}
