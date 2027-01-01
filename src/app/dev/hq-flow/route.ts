import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

// Local only, for /dev/hq/content?tab=map: saved API responses from the gitignored .local/hq-<name>.json. A file is read
// on every request, so a script that keeps it fresh makes the page live.
const NAMES = new Set(['flow', 'makers', 'football', 'checks', 'refused', 'agents-work', 'agent-latest', 'transfers', 'transfer-scout', 'made', 'made-texts', 'question-checker', 'doubt-checker', 'countries', 'goal-boards', 'desk', 'local-desk', 'editor-goals', 'editor-answers', 'kick-off-copies', 'agents-review']);
export const dynamic = 'force-dynamic';

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const local = async (file: string) => JSON.parse(await readFile(join(process.cwd(), '.local', file), 'utf8'));
/** The search of the backend, over the saved clubs. The saved copy has no key per man: one name and nationality is one man. */
async function people(q: string) {
  const text = fold(q);
  if (text.length < 3) return { people: [], more: false };
  const names = (await local('hq-football-names.json')) as Array<[string, string, string, number]>;
  const men = new Map<string, Array<[string, number]>>();
  for (const [key, name, club, place] of names) if (name.includes(text)) men.set(key, [...(men.get(key) ?? []), [club, place]]);
  const rank = (key: string) => (fold(key.split('|')[0]) === text ? 2 : fold(key).startsWith(text) ? 1 : 0);
  const best = [...men].sort((a, b) => rank(b[0]) - rank(a[0]) || b[1].length - a[1].length);
  const found = await Promise.all(best.slice(0, 30).map(async ([, at]) => {
    const clubs = await Promise.all(at.map(async ([id, place]) => {
      const c = await local(join('hq-football-clubs', `${id}.json`));
      return { ...c.squad[place], id, club: c.name, country: c.country, asked: c.answers > 0 };
    }));
    clubs.sort((a, b) => (a.from ?? 9999) - (b.from ?? 9999));
    return { name: clubs[0].name, nationality: clubs.find((c) => c.nationality)?.nationality ?? null, position: clubs.find((c) => c.position)?.position ?? null, clubs };
  }));
  return { people: found, more: best.length > 30 };
}

export async function GET(request: Request) {
  if (process.env.NODE_ENV !== 'development') return new Response(null, { status: 404 });
  const params = new URL(request.url).searchParams;
  const name = params.get('name') ?? 'flow';
  const club = params.get('club');
  // The backend's own reader, on this computer: ops script try-server.mts of the private content store.
  if (name === 'try') return fetch('http://127.0.0.1:3118', { method: 'POST', body: params.get('body') ?? '{}' }).catch(() => new Response(null, { status: 503 }));
  // The games as they are now, from a small server on this computer (ops script games-server.mts of the private content store).
  if (name === 'games') {
    // A saved answer first: the same numbers in every picture, and no read of the live game.
    const asked = (params.get('path') ?? '').replace(/^\/+/, '');
    if (/^[\w-]*$/.test(asked)) try { return Response.json(await local(asked ? `hq-game-${asked}.json` : 'hq-games.json')); } catch { /* not saved */ }
  }
  if (name === 'games') return fetch(`http://127.0.0.1:3119/${(params.get('path') ?? '').replace(/^\/+/, '')}`, { cache: 'no-store' }).catch(() => new Response(null, { status: 503 }));
  if (name === 'football-people') return Response.json(await people(params.get('q') ?? ''));
  if (!NAMES.has(name) || (club && !/^\w{1,40}$/.test(club))) return new Response(null, { status: 404 });
  const file = club ? join('hq-football-clubs', `${club}.json`) : `hq-${name}.json`;
  try {
    return new Response(await readFile(join(process.cwd(), '.local', file), 'utf8'), { headers: { 'content-type': 'application/json' } });
  } catch {
    return new Response(null, { status: 404 });
  }
}
