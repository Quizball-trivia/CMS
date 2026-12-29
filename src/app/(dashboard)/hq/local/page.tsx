'use client';

import { useCallback, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { harnessApi } from '@/lib/harness-api';
import { EmptyState, LoadErrorState } from '../hq-ui';
import { LocalDesk } from './local-desk';
import type { LocalDeskData } from './local-desk.types';

const statusOf = (error: unknown) => (error as { status?: number } | null)?.status;

export default function HqLocalDeskPage() {
  const queryClient = useQueryClient();
  const [selectedCountry, setSelectedCountry] = useState<string | undefined>(undefined);
  const [lastData, setLastData] = useState<LocalDeskData | null>(null);

  const queryKey = ['hq', 'local-desk', selectedCountry ?? 'default'] as const;

  const { data, error, isFetching, refetch } = useQuery({
    queryKey,
    queryFn: () => harnessApi.localDesk(selectedCountry),
    retry: (count, err) => statusOf(err) !== 404 && statusOf(err) !== 403 && count < 1,
  });

  if (data && data !== lastData) {
    setLastData(data);
  }

  // Decision 6A: throw away saved queries for every affected country (and default) so returning
  // to a country inside staleTime can NEVER resurrect reviewed or undone cards.
  const dropCountryQueries = useCallback(
    (markets: ReadonlyArray<string | undefined>) => {
      const keys = new Set<string>(['default']);
      for (const m of markets) {
        if (m) keys.add(m);
      }
      for (const k of keys) {
        queryClient.removeQueries({ queryKey: ['hq', 'local-desk', k], exact: true });
      }
    },
    [queryClient],
  );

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

  const effectiveData = data ?? lastData;

  if (!effectiveData) {
    return (
      <p className="flex items-center gap-2 py-8 text-sm text-slate-600">
        <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />
        Loading local content…
      </p>
    );
  }

  return (
    <LocalDesk
      data={effectiveData}
      isFetchingCountry={isFetching && Boolean(selectedCountry && effectiveData.selectedCountry !== selectedCountry)}
      onSelectCountry={(country) => setSelectedCountry(country)}
      onFetchNextPage={() => refetch()}
      onReview={async (itemId, body) => {
        const res = await harnessApi.localDeskReview(itemId, body);
        dropCountryQueries([body.market, res.market, ...res.removedMarkets]);
        return res;
      }}
      onUndoDecision={async (decisionId) => {
        const res = await harnessApi.localDeskUndoDecision(decisionId);
        dropCountryQueries([res.market, ...res.restoredMarkets]);
        return res;
      }}
      onCreateOrder={async (body) => {
        const res = await harnessApi.localDeskCreateOrder(body);
        dropCountryQueries([body.market, res.market]);
        return res;
      }}
      onCancelOrder={async (orderId) => {
        const res = await harnessApi.localDeskCancelOrder(orderId);
        dropCountryQueries([effectiveData.selectedCountry]);
        return res;
      }}
      onCreateIdea={(body) => harnessApi.localDeskCreateIdea(body)}
      onConfirmIdea={async (ideaId) => {
        const res = await harnessApi.localDeskConfirmIdea(ideaId);
        dropCountryQueries([res.order.market, effectiveData.selectedCountry]);
        return res;
      }}
      onCancelIdea={(ideaId) => harnessApi.localDeskCancelIdea(ideaId)}
    />
  );
}
