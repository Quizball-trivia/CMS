import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { shortsApi } from '@/lib/shorts-api';
import type { ShortState } from '@/types';

const KEY = ['harness', 'shorts'] as const;

export function useShorts() {
  return useQuery({
    queryKey: KEY,
    queryFn: () => shortsApi.list(),
    // Quicker while something is being made, so the new version shows up by itself.
    refetchInterval: (q) => (q.state.data?.maker.waiting || q.state.data?.maker.asked || q.state.data?.videos.some((v) => v.state === 'working') || q.state.data?.shorts.some((s) => s.step) ? 4_000 : 30_000),
  });
}

function useShortsMutation<V>(fn: (v: V) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: fn, onSettled: () => client.invalidateQueries({ queryKey: KEY, exact: true }) });
}

export const useAddShortVideo = () => useShortsMutation((v: { url: string; note?: string; force?: boolean }) => shortsApi.addVideo(v));
export const useShortNames = () => useShortsMutation((v: { videoId: string; names: Record<string, string> }) => shortsApi.setNames(v.videoId, v.names));
export const useShortSettings = () => useShortsMutation((v: { auto?: boolean; perDay?: number }) => shortsApi.settings(v));
export const useShortCreator = () => useShortsMutation((v: { channel: string; blocked: boolean }) => shortsApi.setCreator(v.channel, v.blocked));
export const useCommentShort = () => useShortsMutation((v: { id: string; version: number; text: string }) => shortsApi.comment(v.id, v.version, v.text));
export const useTakeBackComment = () => useShortsMutation((id: string) => shortsApi.takeBack(id));
export const useDecideShort = () => useShortsMutation((v: { id: string; version: number; state: ShortState }) => shortsApi.decide(v.id, v.version, v.state));
export const usePostedShort = () => useShortsMutation((v: { id: string; url: string }) => shortsApi.posted(v.id, v.url));

/** A link to play a version. It runs out, so it is asked for again when the version changes or after a while. */
export function useShortFile(id: string, version: number, enabled = true) {
  return useQuery({ queryKey: ['shorts-file', id, version], queryFn: () => shortsApi.file(id, version), enabled, staleTime: 30 * 60_000, refetchOnWindowFocus: false });
}
export function useShortFace(videoId: string, personId: string) {
  return useQuery({ queryKey: ['shorts-face', videoId, personId], queryFn: () => shortsApi.face(videoId, personId), staleTime: 30 * 60_000, retry: false });
}
