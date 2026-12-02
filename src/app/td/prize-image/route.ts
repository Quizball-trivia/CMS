import type { NextRequest } from 'next/server';
import { proxiedImage } from '@/lib/td/image-proxy';
import { prizeImageUrl } from '@/lib/td/prize-images';
import { WORKSPACE } from '@/lib/workspace';

/**
 * A leaderboard prize picture, served from the CMS's own origin (its CSP loads
 * images from itself only). It fetches a URL of the game's public bucket named
 * as the API names prize pictures (lib/td/prize-images.ts), never another.
 */
export const runtime = 'nodejs';

const MAX_BYTES = 2 * 1024 * 1024;

export async function GET(request: NextRequest) {
  if (WORKSPACE !== 'table-derby') return new Response('not found', { status: 404 });
  const url = prizeImageUrl(request.nextUrl.searchParams.get('u') ?? '');
  if (!url) return new Response('bad request', { status: 400, headers: { 'Cache-Control': 'no-store' } });
  return proxiedImage(url, MAX_BYTES);
}
