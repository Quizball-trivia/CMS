import { apiClient } from '@/services';
import type { HqShorts, ShortAnswer, ShortState } from '@/types';

const BASE = '/admin/harness/shorts';
const at = (...parts: string[]) => `${BASE}/${parts.map(encodeURIComponent).join('/')}`;

export const shortsApi = {
  list(): Promise<HqShorts> {
    return apiClient.get<HqShorts>(BASE);
  },
  addVideo(body: { url: string; note?: string; force?: boolean }) {
    return apiClient.post<ShortAnswer>(at('videos'), body);
  },
  setNames(videoId: string, names: Record<string, string>) {
    return apiClient.post<ShortAnswer>(at('videos', videoId, 'names'), { names });
  },
  settings(body: { auto?: boolean; perDay?: number }) {
    return apiClient.post<ShortAnswer>(at('settings'), body);
  },
  setCreator(channel: string, blocked: boolean) {
    return apiClient.post<ShortAnswer>(at('creators'), { channel, blocked });
  },
  comment(id: string, version: number, text: string) {
    return apiClient.post<ShortAnswer>(at(id, 'comment'), { version, text });
  },
  takeBack(id: string) {
    return apiClient.post<ShortAnswer>(at(id, 'take-back'), {});
  },
  decide(id: string, version: number, state: ShortState) {
    return apiClient.post<ShortAnswer>(at(id, 'decide'), { version, state });
  },
  posted(id: string, url: string) {
    return apiClient.post<ShortAnswer>(at(id, 'posted'), { url });
  },
  /** Where one version plays from, and where it downloads from with a good file name. */
  async file(id: string, version: number, download = false): Promise<string> {
    const { url } = await apiClient.get<{ url: string }>(`${at(id, 'file', String(version))}${download ? '?download=1' : ''}`);
    return url;
  },
  async face(videoId: string, personId: string): Promise<string> {
    const { url } = await apiClient.get<{ url: string }>(at('videos', videoId, 'face', personId));
    return url;
  },
};
