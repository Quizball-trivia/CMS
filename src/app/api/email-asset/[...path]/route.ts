/**
 * Same-origin copy of quizball.io email images for the HQ email preview: quizball.io sends
 * `Cross-Origin-Resource-Policy: same-origin`, so the browser refuses them inside the CMS.
 * Only images under quizball.io/assets/ are served.
 */
import { NextResponse } from 'next/server';

const SEGMENT = /^[A-Za-z0-9._-]+$/;

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  if (!path.length || path.some((p) => !SEGMENT.test(p) || p === '.' || p === '..')) {
    return new NextResponse(null, { status: 404 });
  }
  const res = await fetch(`https://quizball.io/assets/${path.join('/')}`, { next: { revalidate: 3600 } }).catch(() => null);
  const type = res?.headers.get('content-type') ?? '';
  if (!res?.ok || !type.startsWith('image/')) return new NextResponse(null, { status: 404 });
  return new NextResponse(await res.arrayBuffer(), {
    headers: { 'content-type': type, 'cache-control': 'public, max-age=3600' },
  });
}
