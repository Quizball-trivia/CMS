import { apiClient } from './api-client';
import type {
  AuctionManager,
  AuctionManagersResponse,
  AuctionPackDeal,
  AuctionPackDetail,
  CreateAuctionManagerRequest,
  UpdateAuctionManagerRequest,
  AuctionPackPlayer,
  AuctionPackPlayersResponse,
  AuctionPacksResponse,
  CreateAuctionPackRequest,
  ListAuctionPackPlayersParams,
  UpdateAuctionPackCardRequest,
  UpdateAuctionPackPlayerRequest,
  UpdateAuctionPackRequest,
} from '@/types';

const PATH = '/admin/auction/v2';

export const auctionPacksService = {
  listPacks(signal?: AbortSignal): Promise<AuctionPacksResponse> {
    return apiClient.get<AuctionPacksResponse>(`${PATH}/packs`, undefined, signal);
  },
  getPack(id: string, signal?: AbortSignal): Promise<AuctionPackDetail> {
    return apiClient.get<AuctionPackDetail>(`${PATH}/packs/${id}`, undefined, signal);
  },
  createPack(data: CreateAuctionPackRequest): Promise<AuctionPackDetail> {
    return apiClient.post<AuctionPackDetail>(`${PATH}/packs`, data);
  },
  updatePack(id: string, data: UpdateAuctionPackRequest): Promise<AuctionPackDetail> {
    return apiClient.patch<AuctionPackDetail>(`${PATH}/packs/${id}`, data);
  },
  addCards(id: string, playerIds: string[]): Promise<AuctionPackDetail> {
    return apiClient.post<AuctionPackDetail>(`${PATH}/packs/${id}/cards`, { player_ids: playerIds });
  },
  updateCard(id: string, playerId: string, data: UpdateAuctionPackCardRequest): Promise<AuctionPackDetail> {
    return apiClient.patch<AuctionPackDetail>(`${PATH}/packs/${id}/cards/${playerId}`, data);
  },
  removeCard(id: string, playerId: string): Promise<AuctionPackDetail> {
    return apiClient.delete<AuctionPackDetail>(`${PATH}/packs/${id}/cards/${playerId}`);
  },
  listPlayers(params: ListAuctionPackPlayersParams, signal?: AbortSignal): Promise<AuctionPackPlayersResponse> {
    return apiClient.get<AuctionPackPlayersResponse>(
      `${PATH}/pack-players`,
      params as Record<string, string | number | boolean | undefined>,
      signal
    );
  },
  updatePlayer(id: string, data: UpdateAuctionPackPlayerRequest): Promise<AuctionPackPlayer> {
    return apiClient.patch<AuctionPackPlayer>(`${PATH}/pack-players/${id}`, data);
  },
  /** Deals the pack as a match would. Changes nothing. */
  simulatePack(id: string, seed?: string): Promise<AuctionPackDeal> {
    return apiClient.post<AuctionPackDeal>(`${PATH}/packs/${id}/simulate`, seed ? { seed } : {});
  },
  listManagers(signal?: AbortSignal): Promise<AuctionManagersResponse> {
    return apiClient.get<AuctionManagersResponse>(`${PATH}/managers`, undefined, signal);
  },
  createManager(data: CreateAuctionManagerRequest): Promise<AuctionManager> {
    return apiClient.post<AuctionManager>(`${PATH}/managers`, data);
  },
  updateManager(id: string, data: UpdateAuctionManagerRequest): Promise<AuctionManager> {
    return apiClient.patch<AuctionManager>(`${PATH}/managers/${id}`, data);
  },
};
