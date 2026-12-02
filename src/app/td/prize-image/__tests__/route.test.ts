// @vitest-environment node
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { prizeImageSrc, prizeImageUrl, rememberMockPicture } from '@/lib/td/prize-images';

vi.mock('@/lib/workspace', () => ({ WORKSPACE: 'table-derby' }));
vi.stubEnv('NEXT_PUBLIC_CMS_ENV', 'PROD');
const { GET } = await import('../route');

const KEY = `prize-${'ab'.repeat(32)}.webp`;
const PRIZE = `https://wogitkbgtwkjslolvhxw.supabase.co/storage/v1/object/public/media/${KEY}`;
const ask = (url: string) => GET(new NextRequest(`https://cms.test/td/prize-image?u=${encodeURIComponent(url)}`));
const image = () => new Response(new Uint8Array([82, 73]), { headers: { 'content-type': 'image/webp' } });

afterEach(() => vi.unstubAllGlobals());

describe('the prize image route', () => {
  it('fetches a prize picture of the game’s public bucket and serves it from the CMS', async () => {
    const fetched = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => image());
    vi.stubGlobal('fetch', fetched);
    const res = await ask(PRIZE);
    expect(fetched.mock.calls[0]![0]).toBe(PRIZE);
    expect(fetched.mock.calls[0]![1]).toMatchObject({ cache: 'no-store', redirect: 'error' });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/webp');
  });

  it('fetches nothing else: another host, bucket or name, a release rendition, a local URL outside development', async () => {
    const fetched = vi.fn(async () => image());
    vi.stubGlobal('fetch', fetched);
    for (const url of [
      `https://evil.test/storage/v1/object/public/media/${KEY}`,
      `https://wogitkbgtwkjslolvhxw.supabase.co/storage/v1/object/public/packs/${KEY}`,
      `https://wogitkbgtwkjslolvhxw.supabase.co/storage/v1/object/public/media/${'a'.repeat(32)}-480.webp`,
      `https://wogitkbgtwkjslolvhxw.supabase.co/storage/v1/object/public/media/${KEY}?x=1`,
      `http://127.0.0.1:18600/local-media/${KEY}`,
      'https://wogitkbgtwkjslolvhxw.supabase.co.evil.test/x.webp',
      // Another Supabase project, even with our bucket and a prize name; staging's from the production CMS.
      `https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/public/media/${KEY}`,
      `https://adcestjljbteacwklrgr.supabase.co/storage/v1/object/public/media/${KEY}`,
    ])
      expect((await ask(url)).status, url).toBe(400);
    expect(fetched).not.toHaveBeenCalled();
  });

  it('a local API’s picture only in development, from the API this CMS talks to; the mock’s picture as it is', () => {
    const local = { development: true, apiUrl: 'http://127.0.0.1:18600' };
    expect(prizeImageUrl(`http://127.0.0.1:18600/local-media/${KEY}`, local)).not.toBeNull();
    expect(prizeImageUrl(`http://127.0.0.1:9999/local-media/${KEY}`, local)).toBeNull();
    expect(prizeImageUrl(`http://127.0.0.1:18600/local-media/${KEY}`, { ...local, development: false })).toBeNull();
    expect(prizeImageUrl(`http://127.0.0.1:18600/local-media/${KEY}`, { ...local, cmsEnv: 'STAGING' })).toBeNull();
    expect(prizeImageUrl(PRIZE.replace('wogitkbgtwkjslolvhxw', 'adcestjljbteacwklrgr'), { cmsEnv: 'STAGING' })).not.toBeNull();
    rememberMockPicture('https://td-media.mock/prize-1.webp', 'blob:https://cms.test/1234');
    expect(prizeImageSrc('https://td-media.mock/prize-1.webp')).toBe('blob:https://cms.test/1234');
    expect(prizeImageSrc(PRIZE)).toBe(`/td/prize-image?u=${encodeURIComponent(PRIZE)}`);
  });
});
