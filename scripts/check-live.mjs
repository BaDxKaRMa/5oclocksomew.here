import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeOfflineWorker, offlineWorkerFile } from './prepare-offline.mjs';

const site = 'https://5oclocksomew.here/';
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const entries = await readdir(dist, { recursive: true, withFileTypes: true });
const files = entries.filter(entry => entry.isFile())
  .map(entry => relative(dist, join(entry.parentPath, entry.name)).split('\\').join('/'))
  .filter(path => path !== offlineWorkerFile);
files.push(offlineWorkerFile);

async function checkFile(path) {
  const url = new URL(path === 'index.html' ? '' : path, site);
  const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15_000) });
  assert.equal(response.status, 200, `${url} returned HTTP ${response.status}`);
  if (/\.m?js$/.test(path)) {
    assert.match(response.headers.get('content-type') || '', /javascript/i, `Module MIME type for ${url}`);
  }
  const deployed = Buffer.from(await response.arrayBuffer());
  const expected = path === offlineWorkerFile
    ? Buffer.from(await makeOfflineWorker(dist)) : await readFile(join(dist, path));
  assert.ok(deployed.equals(expected), `Deployed content differs for ${url}`);
}

for (const address of ['http://5oclocksomew.here/', 'https://www.5oclocksomew.here/']) {
  const response = await fetch(address, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(15_000) });
  assert.ok([301, 308].includes(response.status), `${address} returned HTTP ${response.status}`);
  assert.equal(response.headers.get('location'), site, `Canonical redirect for ${address}`);
}
for (let i = 0; i < files.length; i += 4) {
  await Promise.all(files.slice(i, i + 4).map(checkFile));
}
console.log(`Verified HTTPS, canonical redirects, module types, and ${files.length} deployed files at ${site}`);
