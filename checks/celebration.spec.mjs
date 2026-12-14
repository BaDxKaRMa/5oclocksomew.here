import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

// Keep browser timers, gestures, downloads, decoding and playback real. Only
// the wall clock changes so a test can visit either side of the same 5 PM.
const beforeFive = new Date('2026-12-02T15:59:50Z');
const five = new Date('2026-12-02T16:00:00.250Z');
const fiveOhOne = new Date('2026-12-02T16:01:00.250Z');

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(beforeFive);
  await page.addInitScript(() => {
    const playing = new Set();
    const start = AudioBufferSourceNode.prototype.start;
    window.cueOffsets = [];
    AudioBufferSourceNode.prototype.start = function (...args) {
      const result = start.apply(this, args);
      window.sceneAudioContext = this.context;
      playing.add(this);
      if (!this.loop) window.cueOffsets.push(args[1]);
      this.addEventListener('ended', () => playing.delete(this), { once: true });
      return result;
    };
    window.playingAudio = () => ({
      surf: [...playing].some(source => source.loop),
      cue: [...playing].some(source => !source.loop),
    });
  });
});

test('preview plays sound, mute stops playback and survives a reload', async ({ page }) => {
  await page.goto('/');
  const sound = page.locator('#sound');
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Preview the pour' }).click();
  await expect(page.locator('.pour-scene')).toHaveAttribute('data-phase', 'pour');
  await page.waitForFunction(() => window.playingAudio().cue && window.playingAudio().surf);
  await page.locator('.scene-sound').click();
  await page.waitForFunction(() => !window.playingAudio().cue && !window.playingAudio().surf);
  await page.keyboard.press('Escape');
  await expect(page.locator('.pour-scene')).toHaveCount(0);
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
});

test('a missing last sip still allows the surf and pour to play', async ({ page }) => {
  let sipFailed = false;
  await page.route('**/assets/audio/sip.mp3', route => {
    sipFailed = true;
    return route.abort();
  });
  await page.goto('/');
  await page.locator('#preview').click();
  await page.waitForFunction(() => window.playingAudio().cue && window.playingAudio().surf);
  await expect(page.locator('.pour-scene')).toHaveAttribute('data-phase', 'drain');
  await expect.poll(() => sipFailed).toBe(true);
  expect(await page.evaluate(() => window.playingAudio().surf)).toBe(true);
  await expect(page.locator('.pour-scene')).toHaveCount(0);
});

test('resuming interrupted audio on a full glass plays only the waves', async ({ page }) => {
  await page.goto('/');
  await page.locator('#preview').click();
  await page.waitForFunction(() => window.playingAudio().cue);
  await page.evaluate(() => window.sceneAudioContext.suspend());
  await expect(page.locator('.pour-scene')).toHaveAttribute('data-phase', 'hold');
  await page.locator('.scene-city').click();
  await page.waitForFunction(() => window.playingAudio().surf && !window.playingAudio().cue);
});

test('the live round opens at five, drains at 5:01 and restores keyboard focus', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('5oclock.watch', 'off'));
  await page.goto('/');
  const arrival = page.locator('#upcoming button').first();
  await arrival.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#details')).toBeVisible();
  await page.clock.setFixedTime(five);
  const scene = page.locator('.pour-scene');
  await expect(scene).toBeVisible();
  await expect(scene.locator('#scene-mode')).toHaveText('Live now');
  await expect(page.locator('.countdown')).toBeHidden();
  await expect(scene).toHaveAttribute('data-phase', 'hold');
  // Unlock the surf on a full glass without replaying the opening cue.
  const cuesBeforeGesture = await page.evaluate(() => window.cueOffsets.length);
  await scene.locator('.scene-city').click();
  await page.waitForFunction(() => window.playingAudio().surf && !window.playingAudio().cue);
  expect(await page.evaluate(() => window.cueOffsets.length)).toBe(cuesBeforeGesture);
  await page.clock.setFixedTime(fiveOhOne);
  await expect(scene).toHaveAttribute('data-phase', 'drain');
  await page.waitForFunction(() => window.playingAudio().cue);
  await expect(scene).toHaveCount(0);
  await expect(page.locator('.countdown')).toBeVisible();
  await expect(page.locator('#place')).toBeFocused();
  await page.waitForFunction(() => !window.playingAudio().surf && !window.playingAudio().cue);
});

test('a fresh visitor gets the animated transition without clicking', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.locator('.pour-scene')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Watch mode' })).toHaveCount(0);
  const toggles = page.locator('button[aria-pressed]');
  await expect(toggles).toHaveCount(1);
  await expect(toggles).toHaveAccessibleName('Celebration sound');
  await page.clock.setFixedTime(five);
  await expect(page.locator('.travel-sheet')).toBeAttached();
  await expect(page.locator('#scene-mode')).toHaveText('Live now');
  await expect(page.locator('.pour-scene')).toHaveAttribute('data-phase', 'pour');
});

test('a saved mute setting keeps the automatic live pour silent', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('5oclock.sound', 'off'));
  await page.goto('/');
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'false');
  await page.clock.setFixedTime(five);
  const scene = page.locator('.pour-scene');
  await expect(scene).toHaveAttribute('data-phase', 'pour');
  await expect(scene.locator('.scene-sound')).toHaveAttribute('aria-pressed', 'false');
  await scene.locator('.scene-city').click();
  await expect(scene).toHaveAttribute('data-phase', 'hold');
  expect(await page.evaluate(() => window.playingAudio())).toEqual({ surf: false, cue: false });
  expect(await page.evaluate(() => window.cueOffsets)).toEqual([]);
});

test('a previously disabled Watch setting does not gate a live round', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('5oclock.watch', 'off'));
  await page.clock.setFixedTime(new Date('2026-12-02T16:00:28Z'));
  await page.goto('/');
  const scene = page.locator('.pour-scene');
  await expect(scene).toHaveAttribute('data-phase', 'hold');
  await page.keyboard.press('Escape');
  await expect(scene).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  await expect(page.getByRole('button', { name: 'Join the pour' })).toBeVisible();
  await expect(scene).toHaveCount(0);
  await page.getByRole('button', { name: 'Join the pour' }).click();
  await expect(scene.locator('#scene-mode')).toHaveText('Live now');
});

test('a hidden page catches up when it becomes visible during the live minute', async ({ page }) => {
  await page.addInitScript(() => {
    let hidden = false;
    Object.defineProperty(document, 'hidden', { get: () => hidden });
    window.setTestVisibility = value => {
      hidden = value;
      document.dispatchEvent(new Event('visibilitychange'));
    };
  });
  await page.goto('/');
  await page.evaluate(() => window.setTestVisibility(true));
  await page.clock.setFixedTime(new Date('2026-12-02T16:00:28Z'));
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  await expect(page.locator('.pour-scene')).toHaveCount(0);
  await page.evaluate(() => window.setTestVisibility(false));
  await expect(page.locator('#scene-mode')).toHaveText('Live now');
  await expect(page.locator('.pour-scene')).toHaveAttribute('data-phase', 'hold');
});

test('the clock retains keyboard focus when an arrival moves', async ({ page }) => {
  await page.goto('/');
  const moved = page.locator('#upcoming button').filter({ hasText: 'Praia' });
  await moved.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#details')).toBeVisible();
  await page.clock.setFixedTime(five);
  await expect(page.locator('.pour-scene')).toBeVisible();
  await expect(page.locator('#scene-mode')).toHaveText('Live now');
  await expect(page.locator('#details')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('.pour-scene')).toHaveCount(0);
  await expect(moved).toBeFocused();
  await expect(page.locator('#upcoming button').nth(1)).toContainText('Praia');
  await page.clock.setFixedTime(fiveOhOne);
  await expect(page.locator('#upcoming button').first()).toContainText('Praia');
  await expect(moved).toBeFocused();
  await page.clock.setFixedTime(new Date('2026-12-02T17:01:00.250Z'));
  await expect(page.locator('#place')).toHaveText('Praia, Cape Verde');
  await expect(page.locator('#place')).toBeFocused();
});

test('a slow first preview starts the opening cue from the beginning', async ({ page }) => {
  await page.route(/\/assets\/audio\/pour(-lite)?\.mp3$/, async route => {
    await new Promise(resolve => setTimeout(resolve, 2200));
    await route.continue();
  });
  await page.goto('/');
  await page.locator('#preview').click();
  await page.waitForFunction(() => window.cueOffsets.length === 1);
  expect(await page.evaluate(() => window.cueOffsets[0])).toBeLessThan(0.05);
  await expect(page.locator('.pour-scene')).toHaveAttribute('data-phase', 'pour');
});

test('the preview continues when both pour recordings fail', async ({ page }) => {
  await page.route(/\/assets\/audio\/pour(-lite)?\.mp3$/, route => route.abort());
  await page.goto('/');
  await page.locator('#preview').click();
  await expect(page.locator('.pour-scene')).toHaveAttribute('data-phase', 'pour');
  await page.waitForFunction(() => window.playingAudio().surf);
  expect(await page.evaluate(() => window.playingAudio().cue)).toBe(false);
});

test('a preview in progress joins the live round without a late opening cue', async ({ page }) => {
  await page.route(/\/assets\/audio\/pour(-lite)?\.mp3$/, async route => {
    await new Promise(resolve => setTimeout(resolve, 3200));
    await route.continue();
  });
  await page.goto('/');
  await page.locator('#preview').click();
  await expect(page.locator('.pour-scene')).toHaveAttribute('data-phase', 'arrival');
  await page.clock.setFixedTime(five);
  await expect(page.locator('#scene-mode')).toHaveText('Live now');
  await expect(page.locator('.pour-scene')).toHaveAttribute('data-phase', 'pour');
  await expect(page.locator('.pour-scene')).toHaveAttribute('data-phase', 'hold');
  expect(await page.evaluate(() => window.cueOffsets)).toEqual([]);
});

test('the clock fits a very narrow display and keeps the preview visible in landscape', async ({ page }) => {
  await page.setViewportSize({ width: 280, height: 500 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const layout = await page.evaluate(() => {
    const { clientWidth, scrollWidth } = document.documentElement;
    const overflow = [...document.querySelectorAll('body *')]
      .filter(element => element.getBoundingClientRect().right > clientWidth + 1)
      .slice(0, 8).map(element => element.id || element.getAttribute('class') || element.localName);
    return { clientWidth, scrollWidth, overflow };
  });
  expect(layout.scrollWidth, `Elements beyond the viewport: ${layout.overflow.join(', ')}`).toBe(layout.clientWidth);
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(page.locator('#preview')).toBeInViewport({ ratio: 1 });
});

test('a short landscape viewport fits the full scene and its long destination', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.clock.setFixedTime(new Date('2026-12-02T19:00:28Z'));
  await page.goto('/');
  await expect(page.locator('.pour-scene')).toHaveAttribute('data-phase', 'hold');
  await expect(page.locator('.scene-city')).toHaveText('Fernando de Noronha');
  await page.evaluate(() => document.fonts.ready);
  const layout = await page.evaluate(() => {
    const bounds = selector => document.querySelector(selector).getBoundingClientRect();
    return {
      headerBottom: bounds('.scene-bar').bottom,
      titleTop: bounds('.scene-copy').top,
      sceneBottom: Math.max(...['.scene-copy', '.pa-vessel', '.pa-can'].map(selector => bounds(selector).bottom)),
      height: innerHeight,
    };
  });
  expect(layout.titleTop).toBeGreaterThan(layout.headerBottom);
  expect(layout.sceneBottom).toBeLessThanOrEqual(layout.height);
});

test('Escape reverses the standard postcard transition and returns focus', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const postcard = page.locator('#postcard-play');
  await postcard.click();
  await expect(page.locator('.travel-sheet')).toBeAttached();
  await page.keyboard.press('Escape');
  await expect(page.locator('.pour-scene')).toHaveCount(0);
  await expect(postcard).toBeFocused();
});

test.describe('visitor time in New York', () => {
  test.use({ timezoneId: 'America/New_York' });
  test('the schedule distinguishes the repeated hour and identifies tomorrow', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-01T03:59:50Z'));
    await page.goto('/');
    const times = page.locator('#upcoming time');
    await expect(times.nth(0)).toHaveText('1:00 AMTomorrow · UTC−04:00');
    await expect(times.nth(1)).toHaveText('1:00 AMTomorrow · UTC−05:00');
    await page.clock.setFixedTime(new Date('2026-12-03T02:59:50Z'));
    await page.reload();
    await expect(times.last()).toHaveText('12:00 AMTomorrow');
  });
});

test.describe('visitor time in Havana', () => {
  test.use({ timezoneId: 'America/Havana' });
  test('the arrival row and details both use the updated local time', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-02T19:31:00Z'));
    await page.goto('/');
    const row = page.locator('#upcoming button').filter({ has: page.locator('time[datetime="2026-12-02T21:00:00.000Z"]') });
    await expect(row.locator('time')).toHaveText('5:00 PM');
    await row.click();
    await expect(page.locator('#dialog-arrival time')).toHaveText(/5:00\sPM.*UTC.04:00/);
  });
});

test('the sound hint clears the heading and glass on a short phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.clock.setFixedTime(new Date('2026-12-02T16:00:28Z'));
  await page.goto('/');
  await expect(page.locator('.pour-scene')).toHaveAttribute('data-phase', 'hold');
  const layout = await page.locator('.scene-audio-notice').evaluate(notice => {
    // Exercise the blocked-autoplay layout even if this browser permits audio.
    notice.hidden = false;
    const hint = notice.getBoundingClientRect();
    return {
      top: hint.top, bottom: hint.bottom,
      titleBottom: document.querySelector('.scene-copy').getBoundingClientRect().bottom,
      glassBottom: document.querySelector('.scene-artwork').getBoundingClientRect().bottom,
      viewport: window.innerHeight,
    };
  });
  expect(layout.top).toBeGreaterThanOrEqual(Math.max(layout.titleBottom, layout.glassBottom));
  expect(layout.bottom).toBeLessThanOrEqual(layout.viewport);
});
