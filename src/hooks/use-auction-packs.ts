import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { auctionPacksService } from '@/services';
import type {
  AuctionPackDetail,
  CreateAuctionManagerRequest,
  CreateAuctionPackPlayerRequest,
  CreateAuctionPackRequest,
  UpdateAuctionManagerRequest,
  ListAuctionPackPlayersParams,
  UpdateAuctionPackCardRequest,
  UpdateAuctionPackPlayerRequest,
  UpdateAuctionPackRequest,
} from '@/types';

export const auctionPackKeys = {
  all: ['auction-packs'] as const,
  list: () => [...auctionPackKeys.all, 'list'] as const,
  detail: (id: string) => [...auctionPackKeys.all, 'detail', id] as const,
  players: (params: ListAuctionPackPlayersParams) => [...auctionPackKeys.all, 'players', params] as const,
  managers: () => [...auctionPackKeys.all, 'managers'] as const,
};

export function useAuctionPacks() {
  return useQuery({ queryKey: auctionPackKeys.list(), queryFn: ({ signal }) => auctionPacksService.listPacks(signal) });
}

export function useAuctionPack(id: string) {
  return useQuery({
    queryKey: auctionPackKeys.detail(id),
    queryFn: ({ signal }) => auctionPacksService.getPack(id, signal),
    enabled: Boolean(id),
  });
}

type PackResult = { data: AuctionPackDetail | undefined; isLoading: boolean; isError: boolean; error: unknown };
// Outside the hook so it is the same function on every render: the combined result is then only rebuilt when a pack changes.
const combinePackDetails = (results: PackResult[]) => ({
  packs: results.map((result) => result.data).filter((pack): pack is AuctionPackDetail => pack !== undefined),
  loading: results.some((result) => result.isLoading),
  // A pack that was loaded and then failed to refresh is still shown as it was: only one never loaded counts as failed.
  failed: results.filter((result) => result.isError && result.data === undefined).length,
  error: results.find((result) => result.isError && result.data === undefined)?.error ?? null,
  /** Packs shown as last loaded because their refresh failed: what is listed for them may be out of date. */
  stale: results.filter((result) => result.isError && result.data !== undefined).length,
});

/** Several packs with their cards at once (the list across packs). Each is the same cached pack its own page reads. */
export function useAuctionPackDetails(ids: readonly string[]) {
  return useQueries({
    queries: ids.map((id) => ({
      queryKey: auctionPackKeys.detail(id),
      queryFn: ({ signal }: { signal: AbortSignal }) => auctionPacksService.getPack(id, signal),
    })),
    combine: combinePackDetails,
  });
}

export function useAuctionPackPlayers(params: ListAuctionPackPlayersParams, enabled = true) {
  return useQuery({
    queryKey: auctionPackKeys.players(params),
    queryFn: ({ signal }) => auctionPacksService.listPlayers(params, signal),
    enabled,
    placeholderData: keepPreviousData,
  });
}

const packWriteKey = (id: string) => [...auctionPackKeys.all, 'write', id] as const;

/**
 * Every pack write answers with the pack as it now is, so that is shown at
 * once. Two writes on one pack can answer out of order, though, and the older
 * answer must not be the last word: when the last write still running settles,
 * the pack is read again.
 */
function usePackWrite<V>(id: string | null, write: (variables: V) => Promise<AuctionPackDetail>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: id ? packWriteKey(id) : undefined,
    mutationFn: write,
    onSuccess: (pack) => {
      queryClient.setQueryData(auctionPackKeys.detail(pack.id), pack);
    },
    onSettled: (pack) => {
      const packId = id ?? pack?.id;
      // This write still counts as running here: 1 means it is the last one.
      if (packId && queryClient.isMutating({ mutationKey: packWriteKey(packId) }) <= 1) {
        queryClient.invalidateQueries({ queryKey: auctionPackKeys.detail(packId) });
      }
      queryClient.invalidateQueries({ queryKey: auctionPackKeys.list() });
      queryClient.invalidateQueries({ queryKey: [...auctionPackKeys.all, 'players'] });
      queryClient.invalidateQueries({ queryKey: auctionPackKeys.managers() });
    },
  });
}

export function useCreateAuctionPack() {
  return usePackWrite(null, (data: CreateAuctionPackRequest) => auctionPacksService.createPack(data));
}

export function useUpdateAuctionPack(id: string) {
  return usePackWrite(id, (data: UpdateAuctionPackRequest) => auctionPacksService.updatePack(id, data));
}

export function useAddAuctionPackCards(id: string) {
  return usePackWrite(id, (playerIds: string[]) => auctionPacksService.addCards(id, playerIds));
}

export function useUpdateAuctionPackCard(id: string) {
  return usePackWrite(id, ({ playerId, data }: { playerId: string; data: UpdateAuctionPackCardRequest }) =>
    auctionPacksService.updateCard(id, playerId, data));
}

export function useSetAuctionPackManagers(id: string) {
  return usePackWrite(id, (managerIds: string[]) => auctionPacksService.setPackManagers(id, managerIds));
}

export function useRemoveAuctionPackCard(id: string) {
  return usePackWrite(id, (playerId: string) => auctionPacksService.removeCard(id, playerId));
}

/** A footballer's position, ratings and picture are his own: a change shows in every pack that holds him. */
export function useUpdateAuctionPackPlayer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateAuctionPackPlayerRequest }) =>
      auctionPacksService.updatePlayer(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: auctionPackKeys.all }),
  });
}

/** A footballer the database does not have yet. */
export function useCreateAuctionPackPlayer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateAuctionPackPlayerRequest) => auctionPacksService.createPlayer(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...auctionPackKeys.all, 'players'] }),
  });
}

/** Stores a picture for a footballer; it becomes his when the player is saved with its credit. */
export function useUploadAuctionPlayerPhoto() {
  return useMutation({
    mutationFn: ({ id, imageBase64 }: { id: string; imageBase64: string }) => auctionPacksService.uploadPlayerPhoto(id, imageBase64),
  });
}

/** A deal is asked for, not kept: every press deals a new match unless a seed replays one. */
export function useSimulateAuctionPack(id: string) {
  return useMutation({ mutationFn: (seed?: string) => auctionPacksService.simulatePack(id, seed) });
}

export function useAuctionManagers() {
  return useQuery({ queryKey: auctionPackKeys.managers(), queryFn: ({ signal }) => auctionPacksService.listManagers(signal) });
}

export function useCreateAuctionManager() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateAuctionManagerRequest) => auctionPacksService.createManager(data),
    // The packs show their managers too.
    onSettled: () => queryClient.invalidateQueries({ queryKey: auctionPackKeys.all }),
  });
}

export function useUpdateAuctionManager() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateAuctionManagerRequest }) => auctionPacksService.updateManager(id, data),
    onSettled: () => queryClient.invalidateQueries({ queryKey: auctionPackKeys.all }),
  });
}
