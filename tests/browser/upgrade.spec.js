import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

async function enter(page) {
  await page.getByRole('button', { name: 'Enter', exact: true }).click();
  await expect(page.locator('body')).toHaveAttribute('data-audio', 'on');
  await page.clock.fastForward(4500);
  await page.clock.runFor(1800);
  await page.clock.fastForward(4000);
  await expect(page.locator('body')).toHaveAttribute('data-phase', 'explore');
}

test('entry gesture starts the supplied music unmuted, runs the reveal and unlocks the page', async ({
  page,
}) => {
  await page.clock.install();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/upgrade/');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(
    page.locator('input[type=range],#chapters,#play,#sound,#effects,#fullscreen'),
  ).toHaveCount(0);
  expect(await page.locator('#music').evaluate((el) => el.paused)).toBe(true);
  await page.getByRole('button', { name: 'Enter', exact: true }).click();
  await expect(page.locator('body')).toHaveAttribute('data-audio', 'on');
  expect(
    await page.locator('#music').evaluate((el) => !el.paused && !el.muted && el.volume > 0),
  ).toBe(true);
  await page.clock.fastForward(4500);
  await expect(page.locator('#stage')).toHaveAttribute('data-scene', 'reveal');
  await page.clock.fastForward(5000);
  await expect(page.locator('body')).toHaveAttribute('data-phase', 'explore');
  await expect(page.locator('#stage')).toHaveAttribute('data-scene', 'interface');
  await expect(page.locator('#entry')).not.toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('native scrolling reveals complete interfaces without playback controls or saved-game changes', async ({
  page,
}) => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/upgrade/');
  const saved = { version: 2, mode: 'classic', marker: 'preserve this hunt' };
  await page.evaluate((value) => {
    localStorage.setItem('hunted2.session.v1', JSON.stringify(value));
    localStorage.setItem('hunted2.settings.v1', '{"volume":0.3}');
  }, saved);
  await enter(page);
  await expect(page.locator('body')).toHaveClass(/no-effects/);
  for (const [key, screen, control] of [
    ['rules', '.rules-screen', '.mock-apply'],
    ['group', '.qr-screen', '.mock-apply'],
    ['timer', '.timer-screen', '.mock-caught'],
    ['panic', null, null],
    ['finish', '.finish-screen', '.mock-apply'],
    ['finale', null, null],
  ]) {
    await page.locator(`[data-story="${key}"]`).scrollIntoViewIfNeeded();
    await page.clock.runFor(1200);
    await expect(page.locator('#stage')).toHaveAttribute('data-scene', key);
    expect(
      await page.locator('#stage').evaluate((el) => Math.abs(el.getBoundingClientRect().top)),
    ).toBeLessThan(2);
    if (screen)
      expect(
        await page.locator(screen).evaluate((el, selector) => {
          const child = el.querySelector(selector);
          return child.offsetTop + child.offsetHeight <= el.clientHeight - 8;
        }, control),
      ).toBe(true);
  }
  await expect(page.getByRole('link', { name: 'Play Hunted 2' })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hunted2.session.v1')))).toEqual(
    saved,
  );
  expect(await page.evaluate(() => localStorage.getItem('hunted2.settings.v1'))).toBe(
    '{"volume":0.3}',
  );
  expect(
    await page.evaluate(() =>
      navigator.serviceWorker.getRegistrations().then((items) => items.length),
    ),
  ).toBe(0);
});

test('reveal and section effects produce distinct haptics where supported', async ({ page }) => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    window.hapticCues = [];
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: (pattern) => {
        window.hapticCues.push(pattern);
        return true;
      },
    });
  });
  await page.goto('/upgrade/');
  await enter(page);
  let cues = await page.evaluate(() => window.hapticCues);
  expect(cues).toContainEqual([40, 40, 75]);
  expect(cues).toContainEqual([60, 35, 140]);
  await page.locator('[data-story="group"]').scrollIntoViewIfNeeded();
  await page.clock.runFor(3300);
  await page.locator('[data-story="timer"]').scrollIntoViewIfNeeded();
  await page.clock.runFor(5100);
  await page.locator('[data-story="panic"]').scrollIntoViewIfNeeded();
  await page.clock.runFor(2500);
  cues = await page.evaluate(() => window.hapticCues);
  expect(cues).toContainEqual([45, 65, 45]);
  expect(cues).toContainEqual([60, 80, 60]);
  expect(cues).toContainEqual([140, 80, 140, 80, 240]);
});

test('unlinked experience serves its music locally with byte-range support', async ({
  page,
  request,
}) => {
  const external = [];
  page.on('request', (req) => {
    if (!req.url().startsWith('http://127.0.0.1:4173/')) external.push(req.url());
  });
  await page.goto('/upgrade/');
  await expect(page.locator('meta[name=robots]')).toHaveAttribute(
    'content',
    'noindex, nofollow, noarchive',
  );
  const game = await readFile(new URL('../../index.html', import.meta.url), 'utf8');
  expect(game).not.toMatch(/href=["'][^"']*upgrade/);
  const worker = await readFile(new URL('../../service-worker.js', import.meta.url), 'utf8');
  expect(worker).not.toContain('upgrade/');
  const audio = await request.get('/upgrade/assets/ce-soir.m4a', {
    headers: { Range: 'bytes=0-127' },
  });
  expect(audio.status()).toBe(206);
  expect(audio.headers()['content-type']).toBe('audio/mp4');
  expect((await audio.body()).length).toBe(128);
  expect(external).toEqual([]);
});
