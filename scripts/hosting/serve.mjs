// Starts Next behind the CDN. The CDN reaches this server by the host's own name, so its certificate can be verified,
// and passes on what the visitor sent. Without the shared key a request did not come through the CDN and is refused:
// otherwise anyone could go around it and invent an address or an IP.
import { createServer } from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { isIP, Server as NetServer } from 'node:net';

// Together shorter than the time the host leaves an old server before it kills it (30 s).
const DRAIN_MS = 20_000;
const CLEANUP_MS = 5_000;

const digest = (value) => createHash('sha256').update(value).digest();

/** Rewrites the request in place; false when it did not come through the CDN. */
export function acceptFromCdn(headers, key, hosts) {
  const given = headers['x-qb-origin-key'];
  if (typeof given !== 'string' || !timingSafeEqual(digest(given), digest(key))) return false;
  const host = headers['x-qb-host'];
  if (typeof host !== 'string' || !hosts.has(host.toLowerCase())) return false;
  const ip = headers['x-qb-ip'];
  for (const name of ['x-qb-origin-key', 'x-qb-host', 'x-qb-ip', 'x-forwarded-for', 'x-real-ip']) delete headers[name];
  headers.host = host.toLowerCase();
  headers['x-forwarded-host'] = headers.host;
  headers['x-forwarded-proto'] = 'https';
  if (isIP(ip ?? '')) headers['x-forwarded-for'] = headers['x-real-ip'] = ip;
  return true;
}

/**
 * Returns a function that stops the server and resolves once every running answer has left. Node's own
 * closeIdleConnections() counts an answer as done while part of it still waits for a slow reader, and cuts it off.
 */
export function drainable(server) {
  const running = new Map();
  let draining = false;
  server.on('connection', (socket) => {
    running.set(socket, 0);
    socket.once('close', () => running.delete(socket));
  });
  server.prependListener('request', ({ socket }, res) => {
    running.set(socket, (running.get(socket) ?? 0) + 1);
    res.once('close', () => {
      if (!running.has(socket)) return;
      const left = running.get(socket) - 1;
      running.set(socket, left);
      if (draining && left === 0) socket.end();
    });
  });
  return () =>
    new Promise((resolve) => {
      draining = true;
      NetServer.prototype.close.call(server, resolve);
      for (const [socket, count] of running) if (count === 0) socket.end();
    });
}

/** Players would get pages without code if the upload step was skipped, so such a release must not start. */
async function requireUploadedCode() {
  const { STATIC_STORAGE_HOST: host, STATIC_STORAGE_ZONE: zone, STATIC_STORAGE_PASSWORD: password } = process.env;
  const buildId = (await readFile('.next/BUILD_ID', 'utf8')).trim();
  let status;
  try {
    const response = await fetch(`https://${host}/${zone}/_next/static/${buildId}/_buildManifest.js`, {
      headers: { AccessKey: password },
      signal: AbortSignal.timeout(10_000),
    });
    status = response.status;
  } catch (error) {
    // A restart while the storage is unreachable: this release was already checked when it went live.
    console.warn('could not check the code files', error);
    return;
  }
  if (status === 404) throw new Error(`the code files of ${buildId} are not in the storage`);
}

async function main() {
  // Started from the repo's root, so the host's stop signal reaches this process and not a shell.
  process.chdir(fileURLToPath(new URL('../..', import.meta.url)));
  const key = process.env.CDN_ORIGIN_KEY;
  if (!key || key.length < 32) throw new Error('CDN_ORIGIN_KEY is missing or too short');
  const hosts = new Set(
    (process.env.SITE_HOSTS ?? '')
      .split(',')
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean),
  );
  if (hosts.size === 0) throw new Error('SITE_HOSTS is missing: the addresses this site answers to');
  await requireUploadedCode();
  const port = Number(process.env.PORT ?? 3000);
  const { default: next } = await import('next');
  // Next listens for upgrade requests on the server it is given. This one never opens, so on the real server they are
  // ordinary requests and pass the check below like all others.
  const app = next({ dev: false, port, httpServer: createServer() });
  await app.prepare();
  const handle = app.getRequestHandler();
  const server = createServer((req, res) => {
    // Arrived while this server was closing the connection: nobody could read the answer, so nothing may run for it.
    if (!req.socket.writable) return void req.socket.destroy();
    if (req.url === '/healthz') {
      res.writeHead(200, { 'Cache-Control': 'no-store' }).end('ok');
      return;
    }
    if (!acceptFromCdn(req.headers, key, hosts)) {
      res.writeHead(403, { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }).end();
      return;
    }
    // Vercel sent this one by itself.
    res.setHeader('Strict-Transport-Security', 'max-age=63072000');
    handle(req, res).catch((error) => {
      console.error('request failed', error);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });
  const drain = drainable(server);
  // The CDN keeps connections open; closing them first would turn a reused one into a 502.
  server.keepAliveTimeout = 75_000;
  server.headersTimeout = 80_000;
  server.listen(port, () => console.log(`ready on ${port}`));
  let stopping = false;
  // Stays registered: without a listener a second signal would end the process at once.
  process.on('SIGTERM', async () => {
    if (stopping) return;
    stopping = true;
    const atMost = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    await Promise.race([drain(), atMost(DRAIN_MS)]);
    await Promise.race([app.close(), atMost(CLEANUP_MS)]);
    process.exit(0);
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
