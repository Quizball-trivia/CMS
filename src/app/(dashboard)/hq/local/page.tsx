'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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

  const queryKey = useMemo(() => ['hq', 'local-desk', selectedCountry ?? 'default'] as const, [selectedCountry]);

  // Rule 1: NO cache on the desk query (staleTime 0, gcTime 0, always refetch on country change).
  const { data, error, isFetching, refetch } = useQuery({
    queryKey,
    queryFn: () => harnessApi.localDesk(selectedCountry),
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    retry: (count, err) => statusOf(err) !== 404 && statusOf(err) !== 403 && count < 1,
  });

  if (data && data !== lastData) {
    setLastData(data);
  }

  const effectiveData = data ?? lastData;

  // Track the LIVE open country and query key in refs so delayed mutation responses
  // never overwrite a different country's view.
  const openCountryRef = useRef<string | undefined>(selectedCountry ?? effectiveData?.selectedCountry);
  const activeKeyRef = useRef<readonly [string, string, string]>(queryKey);
  useEffect(() => {
    openCountryRef.current = selectedCountry ?? effectiveData?.selectedCountry;
    activeKeyRef.current = queryKey;
  }, [selectedCountry, effectiveData?.selectedCountry, queryKey]);

  const handleSelectCountry = useCallback((country: string) => {
    openCountryRef.current = country;
    activeKeyRef.current = ['hq', 'local-desk', country];
    setSelectedCountry(country);
  }, []);

  // Rule 2: Every mutation returns the complete fresh server desk view for its country.
  // If that country is still the open one, show it directly; otherwise discard it and re-read the open country.
  const applyMutationDesk = useCallback(
    (desk: LocalDeskData | undefined) => {
      if (!desk) {
        void refetch();
        return;
      }
      if (desk.selectedCountry === openCountryRef.current) {
        queryClient.setQueryData(activeKeyRef.current, desk);
        setLastData(desk);
      } else {
        void queryClient.refetchQueries({ queryKey: activeKeyRef.current, exact: true });
      }
    },
    [queryClient, refetch],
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
      isFetchingCountry={isFetching && !data}
      onSelectCountry={handleSelectCountry}
      onReview={async (itemId, body) => {
        await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
        const res = await harnessApi.localDeskReview(itemId, body);
        applyMutationDesk(res.desk);
        return res;
      }}
      onUndoDecision={async (decisionId) => {
        await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
        const res = await harnessApi.localDeskUndoDecision(decisionId);
        applyMutationDesk(res.desk);
        return res;
      }}
      onCreateOrder={async (body) => {
        await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
        const res = await harnessApi.localDeskCreateOrder(body);
        applyMutationDesk(res.desk);
        return res;
      }}
      onCancelOrder={async (orderId) => {
        await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
        const res = await harnessApi.localDeskCancelOrder(orderId);
        applyMutationDesk(res.desk);
        return res;
      }}
      onCreateIdea={(body) => harnessApi.localDeskCreateIdea(body)}
      onConfirmIdea={async (ideaId) => {
        await queryClient.cancelQueries({ queryKey: ['hq', 'local-desk'] });
        const res = await harnessApi.localDeskConfirmIdea(ideaId);
        applyMutationDesk(res.desk);
        return res;
      }}
      onCancelIdea={(ideaId) => harnessApi.localDeskCancelIdea(ideaId)}
    />
  );
}
