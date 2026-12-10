import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { AirLightboxOptions } from '../src/lightbox';

async function openGallery(page: Page, options: AirLightboxOptions = {}, source = '/photographs/still-water.webp') {
  await page.evaluate(async ({ options, source }) => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    const trigger = document.createElement('button');
    trigger.textContent = 'Open panel settings gallery';
    trigger.onclick = () => AirLightbox.show([
      { src: source, caption: 'Still water' },
      { src: '/photographs/first-light.webp', caption: 'First light' },
    ], { transition: 'none', slideTransition: 'none', ...options });
    document.body.prepend(trigger);
  }, { options, source });
  await page.getByRole('button', { name: 'Open panel settings gallery' }).click();
  return page.getByRole('dialog');
}

async function idleAction(page: Page, action: 'clearIdle' | 'endIdle' | 'resetIdle' | 'toggleIdle' | 'setIdle', now = false) {
  await page.evaluate(async ({ action, now }) => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    const viewer = AirLightbox.getInstance()!;
    if (action === 'setIdle') viewer.setIdle(now);
    else viewer[action]();
  }, { action, now });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('regular idle waits for the image and keeps the caption and thumbnails visible', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/idle-image.svg', async route => {
    await pending;
    await route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="100%" height="100%" fill="slategray"/></svg>' });
  });
  await page.clock.install();
  const dialog = await openGallery(page, { idle: 260 }, '/idle-image.svg');
  try {
    await expect(dialog.getByRole('status')).toHaveText('Loading…');
    await page.clock.runFor(350);
    await expect(dialog).not.toHaveAttribute('data-idle');
  } finally { release(); }

  await dialog.locator('.air-slide[data-current] img').evaluate(image => image.decode());
  await expect(dialog.getByRole('status')).toHaveCount(0);
  await page.clock.runFor(300);
  await expect(dialog).toHaveAttribute('data-idle');
  await expect(dialog.locator('.air-top')).toHaveCSS('opacity', '0');
  await expect(dialog.locator('.air-next')).toHaveCSS('opacity', '0');
  await expect(dialog.locator('.air-next')).toHaveCSS('pointer-events', 'none');
  await expect(dialog.locator('.air-footer')).toHaveCSS('opacity', '1');
  await page.mouse.move(690, 440);
  await expect(dialog).not.toHaveAttribute('data-idle');
  await expect(dialog.locator('.air-top')).toHaveCSS('opacity', '1');
});

test('compact mode follows either viewport axis and accepts a custom query', async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 579 });
  const dialog = await openGallery(page, { idle: false });
  await expect(dialog).not.toHaveAttribute('data-compact');
  await page.setViewportSize({ width: 720, height: 578 });
  await expect(dialog).toHaveAttribute('data-compact');
  await expect(dialog.locator('.air-next')).toHaveCSS('transform', 'none');
  await idleAction(page, 'setIdle', true);
  await expect(dialog).toHaveAttribute('data-idle');
  await page.setViewportSize({ width: 579, height: 800 });
  await expect(dialog).not.toHaveAttribute('data-compact');
  await expect(dialog).not.toHaveAttribute('data-idle');
  await page.setViewportSize({ width: 578, height: 800 });
  await expect(dialog).toHaveAttribute('data-compact');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  await page.reload();
  await page.setViewportSize({ width: 640, height: 800 });
  const configured = await openGallery(page, { compact: '(max-width: 700px)', idle: false });
  await expect(configured).toHaveAttribute('data-compact');
  await page.setViewportSize({ width: 720, height: 800 });
  await expect(configured).not.toHaveAttribute('data-compact');
});

test('ending a slideshow restores the toolbar after regular idle', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.install();
  const dialog = await openGallery(page, { idle: 260, slideshow: { autoplay: true, interval: 600 }, loop: false });
  const slideshow = dialog.locator('button[aria-pressed][aria-label*="slideshow" i]');
  await expect(slideshow).toHaveAttribute('aria-pressed', 'true');
  await dialog.locator('.air-slide[data-current] img').evaluate(image => image.decode());
  await expect(dialog.getByRole('status')).toHaveCount(0);
  await page.clock.runFor(300);
  await expect(dialog).toHaveAttribute('data-idle');
  await expect(dialog.locator('.air-top')).toHaveCSS('opacity', '0');
  await page.clock.runFor(320);
  await expect(slideshow).toHaveAttribute('aria-pressed', 'false');
  await expect(dialog).not.toHaveAttribute('data-idle');
  await expect(dialog.locator('.air-top')).toHaveCSS('opacity', '1');
});

test('compact idle responds to a tap and Tab reveals the controls', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Touch profile');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  const dialog = await openGallery(page, { idle: false });
  const image = dialog.locator('.air-slide[data-current] img');
  await image.evaluate(image => image.decode());
  const before = await image.boundingBox();
  await image.tap();
  await page.clock.runFor(320);
  await expect(dialog).toHaveAttribute('data-idle');
  await expect(dialog.locator('.air-top')).toHaveCSS('opacity', '0');
  await expect(dialog.locator('.air-footer')).toHaveCSS('opacity', '0');
  expect(await image.boundingBox()).toEqual(before);
  await page.keyboard.press('Tab');
  await expect(dialog).not.toHaveAttribute('data-idle');
  await expect(dialog.locator('.air-top')).toHaveCSS('opacity', '1');
  await expect(dialog.locator('.air-footer')).toHaveCSS('opacity', '1');
});

test('manual idle timers can be cleared, reset, and forced in compact mode', async ({ page }) => {
  await page.clock.install();
  const dialog = await openGallery(page, { compact: true, idle: 180 });
  await dialog.locator('.air-slide[data-current] img').evaluate(image => image.decode());
  await page.clock.runFor(250);
  await expect(dialog).not.toHaveAttribute('data-idle');
  await idleAction(page, 'setIdle');
  await idleAction(page, 'clearIdle');
  await page.clock.runFor(240);
  await expect(dialog).not.toHaveAttribute('data-idle');
  await idleAction(page, 'toggleIdle');
  await expect(dialog).toHaveAttribute('data-idle');
  await idleAction(page, 'clearIdle');
  await expect(dialog).toHaveAttribute('data-idle');
  await idleAction(page, 'resetIdle');
  await expect(dialog).not.toHaveAttribute('data-idle');
  await page.clock.runFor(240);
  await expect(dialog).toHaveAttribute('data-idle');
  await idleAction(page, 'endIdle');
  await page.clock.runFor(240);
  await expect(dialog).not.toHaveAttribute('data-idle');
});

test('the compact transformation controls fit above the stage', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/v/0.1.0/demos/gestures/');
  await page.locator('a[data-air-lightbox]').first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveAttribute('data-compact');
  const header = (await dialog.locator('.air-top').boundingBox())!;
  const stage = (await dialog.locator('.air-stage').boundingBox())!;
  const reset = (await dialog.getByRole('button', { name: 'Reset view' }).boundingBox())!;
  expect(header.height).toBeLessThan(115);
  expect(header.y + header.height).toBeLessThanOrEqual(stage.y + 1);
  expect(reset.width).toBeGreaterThan(44);
  expect(reset.x + reset.width).toBeLessThanOrEqual(390);
});
