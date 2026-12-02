import { test, expect } from '@playwright/test';
import { once } from 'node:events';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeOfflineWorker, offlineWorkerFile } from '../scripts/prepare-offline.mjs';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const beforeFive = new Date('2026-12-02T15:59:50Z');

test('the standalone manifest lists usable bottle-cap icons', async ({ page, request }) => {
  await page.goto('/');
  const manifestURL = await page.locator('link[rel="manifest"]').evaluate(link => link.href);
  const response = await request.get(manifestURL);
  expect(response.ok()).toBe(true);
  const manifest = await response.json();
  expect(manifest.display).toBe('standalone');
  expect(new URL(manifest.start_url, manifestURL).href).toBe(new URL('/', manifestURL).href);
  expect(manifest.icons).toEqual(expect.arrayContaining([
    expect.objectContaining({ sizes: '192x192' }),
    expect.objectContaining({ sizes: '512x512', purpose: 'maskable' }),
    expect.objectContaining({ sizes: '512x512', src: './assets/icon-512.png' }),
  ]));
  for (const icon of manifest.icons) {
    const iconURL = new URL(icon.src, manifestURL).href;
    const dimensions = await page.evaluate(async url => {
      const image = new Image();
      image.src = url;
      await image.decode();
      return `${image.naturalWidth}x${image.naturalHeight}`;
    }, iconURL);
    expect(dimensions).toBe(icon.sizes);
  }
});

test('the clock and lightweight pour launch offline before any preview has been played', async ({ context, page }) => {
  await page.clock.setFixedTime(beforeFive);
  await page.goto('/');
  await page.getByRole('button', { name: 'How it works' }).click();
  await expect(page.getByText('Ready to use offline.')).toBeVisible();
  await page.close();

  await context.setOffline(true);
  const offline = await context.newPage();
  await offline.setViewportSize({ width: 390, height: 844 });
  await offline.clock.setFixedTime(beforeFive);
  await offline.addInitScript(() => {
    window.heard = { pour: false, surf: false };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const result = start.apply(this, args);
      window.heard[this.loop ? 'surf' : 'pour'] = true;
      return result;
    };
  });
  await offline.goto('/');
  expect(await offline.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await expect(offline.locator('#place')).toHaveText('Paris, France');
  await expect(offline.locator('.countdown')).toHaveAccessibleName('0 minutes, 10 seconds until 5 PM in Paris');
  await expect(offline.locator('#upcoming button')).toHaveCount(3);
  await expect.poll(() => offline.locator('.postcard-art').evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  await offline.locator('#preview').click();
  await expect(offline.locator('.pour-scene')).toHaveAttribute('data-phase', 'pour');
  await offline.waitForFunction(() => window.heard.pour && window.heard.surf);
  await offline.keyboard.press('Escape');
  await expect(offline.locator('.pour-scene')).toHaveCount(0);
  await offline.clock.setFixedTime(new Date('2026-12-02T16:00:28Z'));
  await offline.getByRole('button', { name: 'Join the pour' }).click();
  await expect(offline.locator('#scene-mode')).toHaveText('Live now');
  await expect(offline.locator('.pour-scene')).toHaveAttribute('data-phase', 'hold');
});

test('updates reject mixed files, wait for open pages and drop only their old cache', async ({ context, page }) => {
  const directory = await mkdtemp(join(tmpdir(), '5oclock-upgrade-'));
  const mimeTypes = new Map([
    ['.css', 'text/css'], ['.mjs', 'text/javascript'], ['.js', 'text/javascript'],
    ['.html', 'text/html'], ['.webmanifest', 'application/manifest+json'], ['.svg', 'image/svg+xml'],
    ['.png', 'image/png'], ['.webp', 'image/webp'], ['.woff2', 'font/woff2'], ['.mp3', 'audio/mpeg'],
  ]);
  let workerScript = await makeOfflineWorker(dist);
  let activeDirectory = dist;
  const server = createServer(async (request, response) => {
    const path = new URL(request.url, 'http://localhost').pathname;
    response.setHeader('Cache-Control', 'no-store');
    if (path === '/probe') {
      response.setHeader('Content-Type', 'text/html');
      response.end('<!doctype html><title>Update probe</title>');
      return;
    }
    const filename = path.slice('/clock/'.length) || 'index.html';
    try {
      const contents = filename === offlineWorkerFile ? workerScript : await readFile(join(activeDirectory, filename));
      response.setHeader('Content-Type', mimeTypes.get(extname(filename)) ?? 'application/octet-stream');
      response.end(contents);
    } catch {
      response.writeHead(404).end();
    }
  });

  try {
    await cp(dist, directory, { recursive: true });
    const index = join(directory, 'index.html');
    const updatedIndex = (await readFile(index, 'utf8')).replace('<body>', '<body data-release="updated">');
    await writeFile(index, updatedIndex);
    const nextWorker = await makeOfflineWorker(directory);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;
    await page.goto(`${origin}/clock/`);
    await page.getByRole('button', { name: 'How it works' }).click();
    await expect(page.getByText('Ready to use offline.')).toBeVisible();
    await page.close();
    const current = await context.newPage();
    await current.goto(`${origin}/clock/`);
    expect(await current.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    const originalCache = await current.evaluate(async () => (await caches.keys())[0]);
    await current.evaluate(() => caches.open('unrelated-cache'));

    // Simulate a CDN serving the new manifest before it serves the new HTML.
    workerScript = nextWorker;
    const incomplete = await current.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      const outcome = new Promise(resolve => {
        registration.addEventListener('updatefound', () => {
          const worker = registration.installing;
          worker.addEventListener('statechange', () => {
            if (['installed', 'redundant'].includes(worker.state)) resolve(worker.state);
          });
        }, { once: true });
      });
      await registration.update();
      return outcome;
    });
    expect(incomplete).toBe('redundant');
    expect(await current.evaluate(() => caches.keys())).toEqual(expect.arrayContaining([originalCache, 'unrelated-cache']));

    activeDirectory = directory;
    await current.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update().then(() => undefined));
    await current.waitForFunction(async () => Boolean((await navigator.serviceWorker.getRegistration()).waiting));
    await expect(current.locator('body')).not.toHaveAttribute('data-release', 'updated');
    await current.getByRole('button', { name: 'How it works' }).click();
    await expect(current.getByText('An update is ready.', { exact: false })).toBeVisible();

    const probe = await context.newPage();
    await probe.goto(`${origin}/probe`);
    await current.close();
    await probe.waitForFunction(async original => !(await caches.keys()).includes(original), originalCache);
    expect(await probe.evaluate(() => caches.keys())).toContain('unrelated-cache');
    await context.setOffline(true);
    const updated = await context.newPage();
    await updated.goto(`${origin}/clock/`);
    await expect(updated.locator('body')).toHaveAttribute('data-release', 'updated');
  } finally {
    await context.close();
    if (server.listening) await new Promise(resolve => server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  }
});
