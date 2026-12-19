import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('screen demonstrations keep their controls inside the phone frames', async ({ page }) => {
  await page.goto('/upgrade/');
  await page.getByRole('button', { name: 'Chapters' }).click();
  await page.locator('[data-chapter="3"]').click();
  for (const [index, screen, control] of [
    [3, '.rules-screen', '.mock-apply'],
    [4, '.qr-screen', '.mock-apply'],
    [5, '.timer-screen', '.mock-caught'],
    [7, '.finish-screen', '.mock-apply'],
  ]) {
    await page.locator('#chapters').click();
    await page.locator(`[data-chapter="${index}"]`).click();
    const fits = await page.locator(screen).evaluate((el, selector) => {
      const element = el.querySelector(selector);
      return element.offsetTop + element.offsetHeight <= el.clientHeight - 8;
    }, control);
    expect(fits, screen).toBe(true);
  }
});

test('upgrade film is a direct-only page and loads all media locally', async ({ page }) => {
  const errors = [],
    external = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (!request.url().startsWith('http://127.0.0.1:4173/')) external.push(request.url());
  });
  await page.goto('/upgrade/');
  await expect(page.getByRole('button', { name: 'Watch the upgrade 01:20' })).toBeVisible();
  await expect(page.locator('meta[name=robots]')).toHaveAttribute(
    'content',
    'noindex, nofollow, noarchive',
  );
  expect(
    await page.evaluate(() =>
      [...document.images].every((image) => image.complete && image.naturalWidth > 0),
    ),
  ).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const game = await readFile(new URL('../../index.html', import.meta.url), 'utf8');
  expect(game).not.toMatch(/href=["'][^"']*upgrade/);
  const worker = await readFile(new URL('../../service-worker.js', import.meta.url), 'utf8');
  expect(worker).not.toContain('upgrade/');
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});

test('film plays through the old UI, reveal and new interface; pause and seek stay in sync', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('/upgrade/');
  await page.locator('#watch').click();
  await page.clock.fastForward(6000);
  await expect(page.locator('#stage')).toHaveAttribute('data-scene', 'original');
  await page.clock.fastForward(5000);
  await expect(page.locator('#stage')).toHaveAttribute('data-scene', 'reveal');
  await page.clock.fastForward(5000);
  await expect(page.locator('#stage')).toHaveAttribute('data-scene', 'interface');
  await page.locator('#play').click();
  await expect(page.locator('#play')).toHaveAttribute('aria-label', 'Play film');
  const paused = Number(await page.locator('#seek').inputValue());
  await page.clock.fastForward(10000);
  expect(Number(await page.locator('#seek').inputValue())).toBe(paused);
  await page.locator('#seek').fill('60');
  await expect(page.locator('#stage')).toHaveAttribute('data-scene', 'panic');
  await expect(page.locator('#explanation')).toContainText(
    'instead of dropping straight to one second',
  );
  await page.locator('#play').click();
  await page.clock.fastForward(21000);
  await expect(page.locator('#stage')).toHaveAttribute('data-scene', 'finale');
  await expect(page.locator('#play')).toHaveAttribute('aria-label', 'Replay film');
  await expect(page.getByRole('link', { name: 'Play Hunted 2' })).toBeVisible();
  await page.locator('#replay-final').click();
  await expect(page.locator('#stage')).toHaveAttribute('data-scene', 'original');
});

test('chapters, reduced effects and transcript work without running or changing a hunt', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/upgrade/');
  const saved = { version: 2, mode: 'classic', marker: 'preserve this active hunt' };
  await page.evaluate((value) => {
    localStorage.setItem('hunted2.session.v1', JSON.stringify(value));
    localStorage.setItem('hunted2.settings.v1', '{"volume":0.3}');
  }, saved);
  await expect(page.locator('#effects')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#chapters').click();
  await page.locator('[data-chapter="4"]').click();
  await expect(page.locator('#stage')).toHaveAttribute('data-scene', 'group');
  await expect(page.locator('#chapter-list')).not.toBeVisible();
  await page.locator('#next').click();
  await expect(page.locator('#stage')).toHaveAttribute('data-scene', 'timer');
  await page.locator('#previous').click();
  await expect(page.locator('#stage')).toHaveAttribute('data-scene', 'group');
  await page.locator('#notes > summary').click();
  await expect(page.locator('#transcript')).toContainText('The original');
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
