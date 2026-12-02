import { test, expect } from '@playwright/test';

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
    AudioBufferSourceNode.prototype.start = function (...args) {
      const result = start.apply(this, args);
      window.sceneAudioContext = this.context;
      playing.add(this);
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

test('five interrupts the details, drains at 5:01 and restores keyboard focus', async ({ page }) => {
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
  await page.clock.setFixedTime(fiveOhOne);
  await expect(scene).toHaveAttribute('data-phase', 'drain');
  await page.waitForFunction(() => window.playingAudio().cue);
  await expect(scene).toHaveCount(0);
  await expect(page.locator('.countdown')).toBeVisible();
  await expect(page.locator('#place')).toBeFocused();
  await page.waitForFunction(() => !window.playingAudio().surf && !window.playingAudio().cue);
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
