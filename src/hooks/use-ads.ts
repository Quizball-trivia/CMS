import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adsApi } from '@/lib/ads-api';
import type { AdsInviteBody, AdsLeadStage, AdsProposalBody, AdsRateCardBody } from '@/types/ads';

// QuizBall Ads (HQ → Partners → Ads). Every list is read on opening its screen and once a minute after that;
// every action reads all of them again, because one action moves several (an approval changes the queue, the
// booked budgets and the inventory).

export const adsKeys = {
  all: ['ads'] as const,
  overview: () => [...adsKeys.all, 'overview'] as const,
  queue: () => [...adsKeys.all, 'queue'] as const,
  inventory: (placement: string) => [...adsKeys.all, 'inventory', placement] as const,
  advertisers: () => [...adsKeys.all, 'advertisers'] as const,
  invites: () => [...adsKeys.all, 'invites'] as const,
  leads: () => [...adsKeys.all, 'leads'] as const,
  pendingTopups: () => [...adsKeys.all, 'topups', 'pending'] as const,
  rateCard: () => [...adsKeys.all, 'rate-card'] as const,
};

const POLL_MS = 60_000;
const STALE_MS = 20_000;
// One retry: a screen whose endpoint is down says so within a few seconds, not after three back-offs.
const common = { staleTime: STALE_MS, refetchInterval: POLL_MS, retry: 1 } as const;

export function useAdsOverview() {
  return useQuery({ queryKey: adsKeys.overview(), queryFn: ({ signal }) => adsApi.overview(signal), ...common });
}

export function useAdsQueue() {
  return useQuery({ queryKey: adsKeys.queue(), queryFn: ({ signal }) => adsApi.queue(signal), ...common });
}

export function useAdsInventory(placement: string) {
  return useQuery({ queryKey: adsKeys.inventory(placement), queryFn: ({ signal }) => adsApi.inventory(placement, signal), ...common });
}

/**
 * The share of the forecast audience that orders may plan on (rate card, pacing), for a screen that only reads it.
 * Null when the server sent no pacing. Its own key, so it never stands in for the rate card the editor works on.
 */
export function useAdsSellableShare() {
  return useQuery({
    queryKey: [...adsKeys.all, 'sellable-share'] as const,
    queryFn: async ({ signal }) => (await adsApi.rateCard(signal)).settings.pacing?.sellableShare ?? null,
    ...common,
  });
}

export function useAdsAdvertisers() {
  return useQuery({ queryKey: adsKeys.advertisers(), queryFn: ({ signal }) => adsApi.advertisers(signal), ...common });
}

export function useAdsInvites() {
  return useQuery({ queryKey: adsKeys.invites(), queryFn: ({ signal }) => adsApi.invites(signal), ...common });
}

export function useAdsLeads() {
  return useQuery({ queryKey: adsKeys.leads(), queryFn: ({ signal }) => adsApi.leads(signal), ...common });
}

/** The transfers a person has to confirm. A card checkout nobody finished is pending too, but only Stripe confirms it. */
export function useAdsPendingTopups() {
  return useQuery({ queryKey: adsKeys.pendingTopups(), queryFn: async ({ signal }) => (await adsApi.topups('pending', signal)).filter((t) => t.method === 'bank'), ...common });
}

/**
 * The rate card is edited in place: read fresh every time the screen opens (nothing is kept from an earlier visit),
 * then not again behind the editor's back.
 */
export function useAdsRateCard() {
  return useQuery({ queryKey: adsKeys.rateCard(), queryFn: ({ signal }) => adsApi.rateCard(signal), staleTime: Infinity, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false, retry: 1 });
}

function useAdsMutation<V, R>(fn: (v: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    // Returned, so the button stays busy until the fresh lists are on screen: no second click on a stale row.
    onSettled: () => queryClient.invalidateQueries({ queryKey: adsKeys.all }),
  });
}

export function useApproveAdsCampaign() {
  return useAdsMutation((id: string) => adsApi.approve(id));
}

export function useRejectAdsCampaign() {
  return useAdsMutation((v: { id: string; reason: string }) => adsApi.reject(v.id, v.reason));
}

export function useVerifyAdvertiser() {
  return useAdsMutation((id: string) => adsApi.verifyAdvertiser(id));
}

export function useCreditAdvertiser() {
  return useAdsMutation((v: { id: string; amountCents: number; note: string; key: string }) => adsApi.creditAdvertiser(v.id, { amountCents: v.amountCents, note: v.note, key: v.key }));
}

export function useBlockAdvertiser() {
  return useAdsMutation((id: string) => adsApi.blockAdvertiser(id));
}

export function useUnblockAdvertiser() {
  return useAdsMutation((id: string) => adsApi.unblockAdvertiser(id));
}

export function useCreateAdsInvite() {
  return useAdsMutation((body: AdsInviteBody) => adsApi.createInvite(body));
}

export function useSetAdsLeadStage() {
  return useAdsMutation((v: { id: string; stage: AdsLeadStage }) => adsApi.setLeadStage(v.id, v.stage));
}

export function useSendAdsProposal() {
  return useAdsMutation((body: AdsProposalBody) => adsApi.sendProposal(body));
}

export function useMarkAdsTopupPaid() {
  return useAdsMutation((id: string) => adsApi.markTopupPaid(id));
}

/**
 * Saving the rate card. Not `useAdsMutation`: a failed save must leave everything on the screen as it is (the typed
 * edits included), so nothing is read again unless the save went through. Then the stored rate card the server
 * answered with becomes what the screen shows; if the answer held none, it is read again.
 */
export function useSaveAdsRateCard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: AdsRateCardBody) => {
      const stored = await adsApi.saveRateCard(body);
      return stored.placements.length > 0 || stored.markets.length > 0 ? stored : adsApi.rateCard();
    },
    onSuccess: (stored) => {
      queryClient.setQueryData(adsKeys.rateCard(), stored);
      // CPMs and limits feed the inventory and what is on sale; the rate card itself is already the stored one.
      return queryClient.invalidateQueries({ queryKey: adsKeys.all, predicate: (q) => q.queryKey[1] !== 'rate-card' });
    },
  });
}
