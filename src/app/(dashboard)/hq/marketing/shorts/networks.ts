import type { HqShort, ShortNetwork, ShortPost, ShortsSocial } from '@/types';

export const NETWORKS: ShortNetwork[] = ['youtube', 'instagram', 'facebook', 'tiktok'];
export const NAME: Record<ShortNetwork, string> = { youtube: 'YouTube', instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok' };
export const names = (list: ShortNetwork[]) => new Intl.ListFormat('en').format(list.map((n) => NAME[n]));

const HOSTS: Record<ShortNetwork, string[]> = { youtube: ['youtube.com', 'youtu.be'], instagram: ['instagram.com'], facebook: ['facebook.com', 'fb.watch'], tiktok: ['tiktok.com'] };
/** The network an address belongs to. */
export function networkOf(url: string): ShortNetwork | null {
  try {
    const u = new URL(url.trim());
    return u.protocol === 'https:' ? (NETWORKS.find((n) => HOSTS[n].some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`))) ?? null) : null;
  } catch {
    return null;
  }
}

const HELD: ShortPost['state'][] = ['queued', 'posting', 'posted'];
/** Where a person can have this Short posted: connected, working, and not there or in the line already. */
export const ready = (social: ShortsSocial | undefined, s: HqShort): ShortNetwork[] =>
  (social?.accounts ?? []).filter((a) => a.byItself && a.connected && !a.problem && !HELD.includes(s.posts?.[a.network]?.state ?? 'failed') && !s.posts?.[a.network]?.settling).map((a) => a.network);

/** The same without the networks where it may be out already: there a person has to look first. */
export const sure = (social: ShortsSocial | undefined, s: HqShort) => ready(social, s).filter((n) => s.posts?.[n]?.state !== 'unsure');

export const count = (v: number | null | undefined) => (v == null ? '–' : v.toLocaleString('en-US'));
