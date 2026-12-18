import { test, expect } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
const sessionKey = 'hunted2.session.v1';

test('offline updates fetch fresh app files despite a long-lived HTTP cache', async ({ page }) => {
  const worker = await readFile(new URL('../../service-worker.js', import.meta.url), 'utf8');
  let release = 1;
  const server = createServer((req, res) => {
    if (req.url === '/service-worker.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-cache' });
      res.end(worker.replace(/v\d+\.\d+\.\d+/, `test-release-${release}`));
    } else {
      res.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'public, max-age=3600' });
      res.end(
        `<h1>Release ${release}</h1><script>navigator.serviceWorker.register('./service-worker.js')</script>`,
      );
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    release = 2;
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await expect
      .poll(() =>
        page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()).waiting),
      )
      .toBe(true);
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      const changed = new Promise((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }),
      );
      registration.waiting.postMessage({ type: 'ACTIVATE_UPDATE' });
      await changed;
    });
    await page.reload();
    await expect(page.getByRole('heading')).toHaveText('Release 2');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
test('home, modes, manual and settings work without layout overflow', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'STAY QUIET. STAY HIDDEN.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Classic THE ORIGINAL' })).toBeVisible();
  await page.getByRole('button', { name: 'Blitz FAST & RELENTLESS' }).click();
  await expect(page.locator('#mode-panic')).toHaveText('PANIC AT 03:00');
  await expect(page.locator('[data-mode=blitz]')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Field manual' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Visual effects').uncheck();
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
test('named hunter selection uses the full roster, locks the result and shares mode', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.locator('#host').click();
  await page.getByLabel('Add a player').click();
  await page.getByLabel('Player 5 name').fill('<Sam>');
  await page.evaluate(() => {
    crypto.getRandomValues = (array) => {
      array[0] = 4294967295;
      return array;
    };
  });
  await page.locator('#choose-hunter').click();
  await expect(page.locator('#hunter-result')).toHaveText('<Sam> is the hunter.');
  await expect(page.locator('#hunter-number')).toHaveText('5');
  await expect(page.locator('#choose-hunter')).not.toBeVisible();
  await page.locator('#host-continue').click();
  await expect(page.locator('#briefing-hunter')).toHaveText('<Sam>');
  await page.locator('#briefing-prey').click();
  await expect(page.locator('#screen-prey')).toBeVisible();
});
test('prey gets one interval, hiding time, recurring cues, recovery and results', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-12-19T00:00:00Z') });
  await page.goto('/?mode=blitz&role=prey');
  await expect(page.locator('#interval-range')).toHaveText('10–45 SEC');
  await expect(page.locator('#start')).toBeDisabled();
  await page.locator('#quick').click();
  await expect(page.locator('#roll')).toBeDisabled();
  await page.locator('#start').click();
  await expect(page.locator('#game-phase')).toHaveText('HIDING PHASE');
  await page.clock.fastForward(30000);
  await expect(page.locator('#game-phase')).toHaveText('BLITZ / LIVE');
  await page.clock.fastForward(30000);
  await expect(page.locator('#cue-count')).toHaveText('01');
  await page.reload();
  await expect(page.locator('#screen-game')).toBeVisible();
  await expect(page.locator('#recovery')).toBeVisible();
  await page.locator('#eliminate').click();
  await page.locator('[data-dismiss]').click();
  await expect(page.locator('#screen-game')).toBeVisible();
  await page.locator('#eliminate').click();
  await page.locator('[data-confirm]').click();
  await expect(page.locator('#screen-results')).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), sessionKey)).toBe(null);
});
test('random roll stays in mode range and cannot be rerolled', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?mode=endurance&role=prey');
  await page.locator('#roll').click();
  await expect(page.locator('#roll')).toBeDisabled();
  await expect(page.locator('#quick')).toBeDisabled();
  const value = await page.locator('#roll-display').textContent();
  const [m, s] = value.split(':').map(Number);
  expect(m * 60 + s).toBeGreaterThanOrEqual(30);
  expect(m * 60 + s).toBeLessThanOrEqual(120);
  await expect(page.locator('#start')).toBeEnabled();
});
test('panic and winner state recover from a persisted hunt', async ({ page }) => {
  await page.goto('/');
  await page.evaluate((key) => {
    const now = Date.now();
    localStorage.setItem(
      key,
      JSON.stringify({
        version: 1,
        mode: 'classic',
        baseSeconds: 30,
        createdAt: now - 400000,
        huntAt: now - 370000,
        cycleAt: now - 30000,
        nextCueAt: now - 1000,
        cues: 3,
        panicAnnounced: false,
      }),
    );
  }, sessionKey);
  await page.reload();
  await expect(page.locator('#game-phase')).toHaveText('PANIC ACTIVE');
  await expect(page.locator('#cue-count')).toHaveText('04');
  await page.locator('#finish').click();
  await page.locator('[data-confirm]').click();
  await expect(page.locator('#result-eyebrow')).toHaveText('LAST PREY STANDING');
  await expect(page.locator('#personal-best')).toContainText('NEW PERSONAL BEST');
});
test('offline kit reloads setup and a running timer with a query string', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.goto('/?mode=classic&role=prey');
  await expect(page.locator('#screen-prey')).toBeVisible();
  await page.locator('#quick').click();
  await page.locator('#start').click();
  await page.reload();
  await expect(page.locator('#screen-game')).toBeVisible();
});
test('corrupt storage falls back to setup and other app storage survives', async ({ page }) => {
  await page.goto('/');
  await page.evaluate((key) => {
    localStorage.setItem(key, '{"mode":"__proto__"}');
    localStorage.setItem('other-app', 'keep me');
  }, sessionKey);
  await page.reload();
  await expect(page.locator('#screen-home')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('other-app'))).toBe('keep me');
});
