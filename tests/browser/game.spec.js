import { test, expect } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import jsQR from 'jsqr';
const sessionKey = 'hunted2.session.v1';

test('custom settings, offline QR sharing, scheduled start and deadline work together', async ({
  page,
  context,
}) => {
  const now = Date.parse('2026-12-19T00:00:00Z');
  await page.clock.install({ time: now });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.locator('#game-options > summary').click();
  await page.locator('#interval-min').fill('100');
  await page.locator('#interval-max').fill('30');
  await page.locator('#apply-settings').click();
  await expect(page.locator('#config-error')).toBeVisible();
  await page.locator('#hide-seconds').fill('45');
  await page.locator('#interval-min').fill('20');
  await page.locator('#interval-max').fill('60');
  await page.locator('#panic-after').fill('1');
  await page.locator('#round-limit').fill('2');
  await page.locator('#apply-settings').click();
  await expect(page.locator('#mode-description')).toHaveText('20–60s cue intervals · Custom');
  await page.locator('#host').click();
  await page.locator('#choose-hunter').click();
  await page.locator('#host-continue').click();
  await page.locator('#start-delay').selectOption('120');
  await page.locator('#set-shared-start').click();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.locator('#share').click();
  const pixels = await page.locator('#setup-qr').evaluate((canvas) => ({
    width: canvas.width,
    height: canvas.height,
    data: Array.from(canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data),
  }));
  const decoded = jsQR(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height);
  expect(decoded).toBeTruthy();
  const link = await page.locator('#share-url').inputValue();
  expect(decoded.data).toBe(link);
  const url = new URL(link);
  expect(url.searchParams.get('hide')).toBe('45');
  expect(url.searchParams.get('min')).toBe('20');
  expect(url.searchParams.get('max')).toBe('60');
  expect(url.searchParams.get('panic')).toBe('60');
  expect(url.searchParams.get('limit')).toBe('120');
  const startAt = Number(url.searchParams.get('start'));
  expect(startAt).toBeGreaterThanOrEqual(now + 120000);
  expect(startAt).toBeLessThan(now + 130000);
  await page.clock.fastForward(30000);
  await page.goto(link);
  await expect(page.locator('#interval-range')).toHaveText('20–60 SEC');
  await expect(page.locator('#shared-start-notice')).toBeVisible();
  await page.locator('#quick').click();
  await page.locator('#start').click();
  await expect(page.locator('#game-phase')).toHaveText('SCHEDULED START');
  await page.reload();
  await expect(page.locator('#game-phase')).toHaveText('SCHEDULED START');
  await page.clock.fastForward(startAt - (await page.evaluate(() => Date.now())) + 100);
  await expect(page.locator('#game-phase')).toHaveText('HIDING PHASE');
  await page.clock.fastForward(45000);
  await expect(page.locator('#game-phase')).toHaveText('HUNTING');
  await expect(page.locator('#round-left')).toHaveText('02:00');
  await page.clock.fastForward(120000);
  await expect(page.locator('#results-title')).toHaveText('You won');
  await expect(page.locator('#result-reason')).toHaveText('Round time limit reached.');
  await expect(page.locator('#result-time')).toHaveText('02:00');
  expect(await page.evaluate((key) => localStorage.getItem(key), sessionKey)).toBe(null);
});

test('phase vibrations differ and do not repeat on every timer update', async ({ page }) => {
  await page.clock.install({ time: Date.parse('2026-12-19T00:00:00Z') });
  await page.addInitScript(() => {
    window.phaseVibrations = [];
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: (pattern) => {
        window.phaseVibrations.push(pattern);
        return true;
      },
    });
  });
  await page.goto('/?mode=classic&role=prey&hide=10&min=30&max=30&panic=60');
  await page.locator('#quick').click();
  await page.locator('#start').click();
  await page.clock.fastForward(10000);
  expect(await page.evaluate(() => window.phaseVibrations)).toEqual([[60, 80, 60]]);
  await page.clock.fastForward(60000);
  expect(await page.evaluate(() => window.phaseVibrations)).toEqual([
    [60, 80, 60],
    [140, 80, 140, 80, 240],
  ]);
  await page.clock.runFor(200);
  expect(await page.evaluate(() => window.phaseVibrations.length)).toBe(2);
});

test('expired starts and malformed setup links do not silently start a different game', async ({
  page,
}) => {
  const now = Date.parse('2026-12-19T00:00:00Z');
  await page.clock.install({ time: now });
  await page.goto(`/?mode=classic&role=prey&start=${now - 1000}`);
  await expect(page.locator('#shared-start-notice')).toContainText('has passed');
  await page.locator('#quick').click();
  await page.locator('#start').click();
  await expect(page.locator('#screen-prey')).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), sessionKey)).toBe(null);
  await page.goto('/?mode=classic&role=prey&min=90&max=3');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('#dialog-title')).toHaveText('Invalid setup link');
});

test('a deadline reached while closed restores directly to results at the exact limit', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(async (key) => {
    const { createSession } = await import('/engine.js');
    const now = Date.now();
    localStorage.setItem(
      key,
      JSON.stringify(
        createSession('classic', 30, now - 600000, {
          config: { hideSeconds: 10, roundSeconds: 60 },
        }),
      ),
    );
  }, sessionKey);
  await page.reload();
  await expect(page.locator('#results-title')).toHaveText('You won');
  await expect(page.locator('#result-time')).toHaveText('01:00');
  await expect(page.locator('#result-reason')).toBeVisible();
});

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
  await expect(page.getByRole('heading', { name: 'HUNTED 2', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Classic', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Blitz', exact: true }).click();
  await expect(page.locator('#mode-panic')).toHaveText('PANIC AT 03:00');
  await expect(page.locator('[data-mode=blitz]')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Rules', exact: true }).click();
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
  await expect(page.locator('#game-phase')).toHaveText('HUNTING');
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
  await expect(page.locator('#results-title')).toHaveText('You won');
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
