// Runs before a release goes live: copies its code files to the CDN's storage and never removes the older ones, so a tab
// opened before the release can still load its files. A failure here stops the release.
import { readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { STATIC_STORAGE_HOST: host, STATIC_STORAGE_ZONE: zone, STATIC_STORAGE_PASSWORD: password } = process.env;
if (!host || !zone || !password) throw new Error('STATIC_STORAGE_HOST, _ZONE and _PASSWORD are required');

process.chdir(fileURLToPath(new URL('../..', import.meta.url)));
const root = path.resolve('.next/static');
const files = (await readdir(root, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'));
if (files.length < 20) throw new Error(`only ${files.length} files in .next/static, is the build there?`);

const url = (file) => `https://${host}/${zone}/_next/static/${file.split('/').map(encodeURIComponent).join('/')}`;

async function send(target, init) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(target, {
        ...init,
        headers: { AccessKey: password, ...init?.headers },
        signal: AbortSignal.timeout(30_000),
      });
      if (response.ok || response.status === 404) return response;
      throw new Error(`storage answered ${response.status}`);
    } catch (error) {
      if (attempt === 4) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
    }
  }
}

async function inParallel(items, work) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: 24 }, async () => {
      for (let item = queue.pop(); item !== undefined; item = queue.pop()) await work(item);
    }),
  );
}

/** name -> SHA-256 of what the storage already holds in one folder */
async function stored(folder) {
  const response = await send(`${url(folder ? `${folder}/` : '')}`, { headers: { Accept: 'application/json' } });
  if (response.status === 404) return new Map();
  return new Map(
    (await response.json()).filter((item) => !item.IsDirectory).map((item) => [item.ObjectName, item.Checksum]),
  );
}

const folderOf = (file) => (file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '');
const folders = [...new Set(files.map(folderOf))];

async function missing() {
  const have = new Map();
  await inParallel(folders, async (folder) => have.set(folder, await stored(folder)));
  const list = [];
  await inParallel(files, async (file) => {
    const checksum = createHash('sha256')
      .update(await readFile(path.join(root, file)))
      .digest('hex')
      .toUpperCase();
    if (have.get(folderOf(file)).get(file.slice(file.lastIndexOf('/') + 1)) !== checksum) list.push({ file, checksum });
  });
  return list;
}

const buildId = (await readFile('.next/BUILD_ID', 'utf8')).trim();
const upload = (list) =>
  inParallel(list, async ({ file, checksum }) => {
    const response = await send(url(file), {
      method: 'PUT',
      body: await readFile(path.join(root, file)),
      headers: { 'Content-Type': 'application/octet-stream', Checksum: checksum },
    });
    if (response.status !== 201) throw new Error(`${file}: storage answered ${response.status}`);
  });
// The build's own folder goes last: serve.mjs takes it as proof that everything else is there.
const isProof = ({ file }) => file.startsWith(`${buildId}/`);
const todo = await missing();
await upload(todo.filter((item) => !isProof(item)));
await upload(todo.filter(isProof));
const left = await missing();
if (left.length > 0) throw new Error(`${left.length} files did not arrive, first: ${left[0].file}`);
console.log(`code files: ${files.length} in this release, ${todo.length} new`);
