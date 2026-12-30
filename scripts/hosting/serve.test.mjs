// @vitest-environment node
import { Agent, createServer, get } from 'node:http';
import { describe, expect, it } from 'vitest';
import { acceptFromCdn, drainable } from './serve.mjs';

const KEY = 'k'.repeat(64);
const HOSTS = new Set(['game.example']);
const fromCdn = () => ({
  host: 'web.up.railway.app',
  'x-qb-origin-key': KEY,
  'x-qb-host': 'Game.example',
  'x-qb-ip': '203.0.113.7',
});

describe('requests behind the CDN', () => {
  it('restores the address and IP of the visitor and drops the key', () => {
    const headers = { ...fromCdn(), 'x-forwarded-for': '198.51.100.1' };
    expect(acceptFromCdn(headers, KEY, HOSTS)).toBe(true);
    expect(headers).toEqual({
      host: 'game.example',
      'x-forwarded-host': 'game.example',
      'x-forwarded-proto': 'https',
      'x-forwarded-for': '203.0.113.7',
      'x-real-ip': '203.0.113.7',
    });
  });

  it('refuses a request without the key, with a wrong one, or for another address', () => {
    for (const change of [
      { 'x-qb-origin-key': undefined },
      { 'x-qb-origin-key': 'wrong' },
      { 'x-qb-host': undefined },
      { 'x-qb-host': 'elsewhere.example' },
    ])
      expect(acceptFromCdn({ ...fromCdn(), ...change }, KEY, HOSTS)).toBe(false);
  });

  it('never keeps an IP the CDN did not vouch for', () => {
    const headers = { ...fromCdn(), 'x-real-ip': '1.1.1.1', 'x-forwarded-for': '1.1.1.1' };
    delete headers['x-qb-ip'];
    expect(acceptFromCdn(headers, KEY, HOSTS)).toBe(true);
    expect(headers['x-real-ip']).toBeUndefined();
    expect(headers['x-forwarded-for']).toBeUndefined();
  });
});

describe('a server that is being replaced', () => {
  it('sends a slow reader the whole answer, then closes without waiting for idle connections', async () => {
    const size = 30_000_000;
    const server = createServer((req, res) => {
      res.end(req.url === '/big' ? Buffer.alloc(size) : 'ok');
    });
    server.keepAliveTimeout = 75_000;
    const drain = drainable(server);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const agent = new Agent({ keepAlive: true });
    const open = (path) =>
      new Promise((resolve, reject) => {
        get({ host: '127.0.0.1', port, path, agent }, resolve).on('error', reject);
      });
    const idle = await open('/small');
    await new Promise((resolve) => idle.resume().on('end', resolve));
    const slow = await open('/big');
    // Reads while the big answer runs, so it gets a connection of its own and leaves it idle.
    const small = await open('/small');
    await new Promise((resolve) => small.resume().on('end', resolve));

    let closed = false;
    const drained = drain().then(() => {
      closed = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(closed).toBe(false);

    let received = 0;
    await new Promise((resolve, reject) =>
      slow
        .on('data', (part) => {
          received += part.length;
        })
        .on('end', resolve)
        .on('error', reject),
    );
    const late = new Promise((_, reject) => setTimeout(() => reject(new Error('idle connections kept it open')), 3000));
    await Promise.race([drained, late]);
    expect(received).toBe(size);
    agent.destroy();
  });
});
