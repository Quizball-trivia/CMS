/** Leaderboard prize pictures live in the game's public bucket (Supabase
 *  `media`, named prize-<sha256>.webp by the API). The CMS loads images from
 *  its own origin only (its CSP), so they are shown through /td/prize-image,
 *  which fetches exactly such a URL and nothing else. */

const SUPABASE = /^https:\/\/[a-z0-9]{20}\.supabase\.co\/storage\/v1\/object\/public\/media\/prize-[0-9a-f]{64}\.webp$/;
/** A local API (TD_STORAGE_DIR) on a developer's machine. */
const LOCAL = /^http:\/\/(?:127\.0\.0\.1|localhost):\d{2,5}\/local-media\/prize-[0-9a-f]{64}\.webp$/;

/** The prize picture URL the route may fetch, or null. */
export function prizeImageUrl(raw: string, development = process.env.NODE_ENV === 'development'): string | null {
  return SUPABASE.test(raw) || (development && LOCAL.test(raw)) ? raw : null;
}

/** Where the CMS shows a prize picture: a picture held in this browser (the mock) as it is, the game's through the route. */
export function prizeImageSrc(url: string): string {
  return url.startsWith('blob:') ? url : `/td/prize-image?u=${encodeURIComponent(url)}`;
}
