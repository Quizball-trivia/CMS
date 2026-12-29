'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { harnessApi } from '@/lib/harness-api';
import { EmptyState, LoadErrorState } from '../hq-ui';
import { LocalDesk } from './local-desk';

const statusOf = (error: unknown) => (error as { status?: number } | null)?.status;

export default function HqLocalDeskPage() {
  const [selectedCountry, setSelectedCountry] = useState<string | undefined>(undefined);

  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['hq', 'local-desk', selectedCountry ?? 'default'],
    queryFn: () => harnessApi.localDesk(selectedCountry),
    placeholderData: (prev) => prev,
    retry: (count, err) => statusOf(err) !== 404 && statusOf(err) !== 403 && count < 1,
  });

  if (error) {
    if (statusOf(error) === 404) {
      return (
        <div className="mx-auto max-w-2xl py-8">
          <EmptyState>Local content desk is switched off in HQ (local_desk.on = false).</EmptyState>
        </div>
      );
    }
    if (statusOf(error) === 403) {
      return (
        <div className="mx-auto max-w-2xl py-8">
          <EmptyState>Your Local Desk access is not active. Ask an admin if you think this is a mistake.</EmptyState>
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
      data={data}
      isFetchingCountry={isFetching && Boolean(selectedCountry && data.selectedCountry !== selectedCountry)}
      onSelectCountry={(country) => setSelectedCountry(country)}
      onFetchNextPage={() => refetch()}
      onReview={(itemId, body) => harnessApi.localDeskReview(itemId, body)}
      onUndoDecision={(decisionId) => harnessApi.localDeskUndoDecision(decisionId)}
      onCreateOrder={(body) => harnessApi.localDeskCreateOrder(body)}
      onCancelOrder={(orderId) => harnessApi.localDeskCancelOrder(orderId)}
      onCreateIdea={(body) => harnessApi.localDeskCreateIdea(body)}
      onConfirmIdea={(ideaId) => harnessApi.localDeskConfirmIdea(ideaId)}
      onCancelIdea={(ideaId) => harnessApi.localDeskCancelIdea(ideaId)}
    />
  );
}
