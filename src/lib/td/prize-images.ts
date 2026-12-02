/** Leaderboard prize pictures live in the game's public bucket (Supabase
 *  `media`, named prize-<sha256>.webp by the API). The CMS loads images from
 *  its own origin only (its CSP), so they are shown through /td/prize-image,
 *  which fetches exactly such a URL of this deployment's own project and
 *  nothing else. */

/** Table Derby's Supabase project per CMS environment (public: every player's pictures come from it). */
const PROJECTS: Record<string, string> = { PROD: 'wogitkbgtwkjslolvhxw', STAGING: 'adcestjljbteacwklrgr' };
const KEY = /^prize-[0-9a-f]{64}\.webp$/;

export interface PrizeImageEnv {
  cmsEnv?: string;
  apiUrl?: string;
  development?: boolean;
}

const fromProcess = (): PrizeImageEnv => ({
  cmsEnv: process.env.NEXT_PUBLIC_CMS_ENV,
  apiUrl: process.env.NEXT_PUBLIC_TD_API_URL,
  development: process.env.NODE_ENV === 'development',
});

/** The prize picture URL the route may fetch, or null. */
export function prizeImageUrl(raw: string, env: PrizeImageEnv = fromProcess()): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.search || url.hash || url.username || url.password) return null;
  const key = url.pathname.split('/').pop() ?? '';
  if (!KEY.test(key)) return null;
  const project = env.cmsEnv ? PROJECTS[env.cmsEnv] : undefined;
  if (project && url.origin === `https://${project}.supabase.co` && url.pathname === `/storage/v1/object/public/media/${key}`)
    return url.href;
  // A developer's machine: the local API it talks to serves its pictures itself.
  if (env.development && !env.cmsEnv && env.apiUrl) {
    let api: URL;
    try {
      api = new URL(env.apiUrl);
    } catch {
      return null;
    }
    const loopback = api.hostname === '127.0.0.1' || api.hostname === 'localhost';
    if (loopback && api.protocol === 'http:' && url.origin === api.origin && url.pathname === `/local-media/${key}`) return url.href;
  }
  return null;
}

/** The mock API's pictures, held in this browser for this session: its URL → a blob URL. */
const mockPictures = new Map<string, string>();

export function rememberMockPicture(url: string, blobUrl: string): void {
  mockPictures.set(url, blobUrl);
}

/** Where the CMS shows a prize picture: one the mock holds in this browser as that copy, the game's through the route. */
export function prizeImageSrc(url: string): string {
  return mockPictures.get(url) ?? `/td/prize-image?u=${encodeURIComponent(url)}`;
}
