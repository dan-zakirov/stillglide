import { expect, test } from '@playwright/test';
import type { AirLightboxSlideEventDetail } from '../src/lightbox';

interface ObservedEvent { name: string; index?: number; current?: boolean; content?: string }

declare global {
  interface Window { lightboxEvents: ObservedEvent[] }
}

const photograph = '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="slategray"/></svg>';

test('preloaded slides reveal once while mounted and show a distinct error state', async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/event-slide-*.svg', async route => {
    const url = route.request().url();
    if (url.endsWith('1.svg')) await pending;
    await route.fulfill(url.endsWith('3.svg')
      ? { status: 404, contentType: 'text/plain', body: 'missing' }
      : { contentType: 'image/svg+xml', body: photograph });
  });
  await page.goto('/');
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    window.lightboxEvents = [];
    AirLightbox.show(Array.from({ length: 4 }, (_, index) => ({ src: `/event-slide-${index}.svg` })), {
      startIndex: 1, loop: false, transition: 'none', slideTransition: 'none',
      on: {
        '*': (event: CustomEvent) => {
          const { name, detail } = event.detail;
          const media = detail as AirLightboxSlideEventDetail | undefined;
          window.lightboxEvents.push({ name, index: media?.index, current: media?.current, content: media?.content?.className });
        },
        'ready Carousel.ready': (event: Event) => {
          const viewer = event.currentTarget as InstanceType<typeof AirLightbox>;
          document.body.toggleAttribute(`data-slide-at-${event.type === 'ready' ? 'ready' : 'carousel-ready'}`, !!viewer.getSlide());
        },
        reveal: (event: CustomEvent<AirLightboxSlideEventDetail>) => { event.detail.content.dataset.revealed = ''; },
      },
    });
  });
  const log = () => page.evaluate(() => window.lightboxEvents);
  const phases = ['loading', 'loaded', 'error', 'reveal', 'done'];
  const slideEvents = (index: number) => page.evaluate(({ index, phases }) => window.lightboxEvents.filter(
    event => event.index === index && phases.includes(event.name),
  ), { index, phases });
  const dialog = page.getByRole('dialog');
  try {
    await expect.poll(async () => (await slideEvents(0)).map(event => event.name)).toEqual(['loading', 'loaded', 'reveal', 'done']);
    await expect.poll(async () => (await slideEvents(2)).map(event => event.name)).toEqual(['loading', 'loaded', 'reveal', 'done']);
    expect(await slideEvents(1)).toEqual([{ name: 'loading', index: 1, current: true, content: 'air-image' }]);
    expect((await slideEvents(0)).at(-1)?.current).toBe(false);
    const names = (await log()).map(event => event.name);
    expect(names.slice(0, 5)).toEqual(['init', 'attachPlugins', 'initLayout', 'initCarousel', 'ready']);
    expect(names.indexOf('loading')).toBeLessThan(names.indexOf('Carousel.ready'));
    await expect(page.locator('body')).not.toHaveAttribute('data-slide-at-ready');
    await expect(page.locator('body')).toHaveAttribute('data-slide-at-carousel-ready');
  } finally { release(); }

  await expect.poll(async () => (await slideEvents(1)).map(event => event.name)).toEqual(['loading', 'loaded', 'reveal', 'done']);
  await expect(dialog.locator('.air-slide[data-current] img')).toHaveAttribute('data-revealed');
  await dialog.getByRole('button', { name: 'Next image' }).click();
  await expect.poll(async () => (await slideEvents(3)).map(event => event.name)).toEqual(['loading', 'error', 'loaded', 'reveal', 'done']);
  expect((await slideEvents(3)).at(-1)).toMatchObject({ current: false, content: 'air-notice' });
  await dialog.getByRole('button', { name: 'Previous image' }).click();
  expect((await slideEvents(1)).map(event => event.name)).toEqual(['loading', 'loaded', 'reveal', 'done']);
  await expect.poll(async () => (await slideEvents(0)).filter(event => event.name === 'done').length).toBe(2);
});

test('close can be canceled and accepted close aborts a pending neighboring request', async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  let requested = false;
  await page.route('**/pending-lightbox-fragment', async route => {
    requested = true;
    await pending;
    await route.fulfill({ contentType: 'text/html', body: '<h2>A late fragment</h2>' }).catch(() => undefined);
  });
  await page.goto('/');
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    window.lightboxEvents = [];
    let cancel = true;
    AirLightbox.show([
      { type: 'html', src: '<h2>A local journal</h2>' },
      { type: 'ajax', src: '/pending-lightbox-fragment' },
      { type: 'video', src: '/media/lake-study.mp4' },
    ], {
      transition: 'fade',
      on: {
        '*': (event: CustomEvent) => {
          const { name, detail } = event.detail;
          window.lightboxEvents.push({ name, index: detail?.index });
        },
        shouldClose: (event: Event) => {
          if (cancel) event.preventDefault();
          cancel = false;
        },
        close: () => { document.body.toggleAttribute('data-dialog-on-close', !!document.querySelector('.air-lightbox[open]')); },
        destroy: () => { document.body.toggleAttribute('data-dialog-on-destroy', !!document.querySelector('.air-lightbox')); },
      },
    });
  });
  const dialog = page.getByRole('dialog');
  try {
    await expect(dialog.getByRole('heading', { name: 'A local journal' })).toBeVisible();
    const readLifecycle = () => page.evaluate(() => window.lightboxEvents.filter(event => ['shouldClose', 'close', 'destroy'].includes(event.name)).map(event => event.name));
    await expect.poll(() => requested).toBe(true);
    expect(await page.evaluate(() => window.lightboxEvents.filter(event => event.index === 0 && ['loading', 'loaded', 'reveal'].includes(event.name)).map(event => event.name))).toEqual(['reveal']);
    const opening = await page.evaluate(() => window.lightboxEvents);
    const videoReveal = opening.findIndex(event => event.name === 'reveal' && event.index === 2);
    expect(videoReveal).toBeGreaterThan(-1);
    expect(videoReveal).toBeLessThan(opening.findIndex(event => event.name === 'Carousel.createSlide' && event.index === 2));
    expect(videoReveal).toBeLessThan(opening.findIndex(event => event.name === 'Carousel.ready'));
    await dialog.getByRole('button', { name: 'Close viewer' }).click();
    await expect.poll(readLifecycle).toEqual(['shouldClose']);
    await expect(dialog).toBeVisible();
    const canceled = page.waitForEvent('requestfailed', { predicate: request => request.url().endsWith('/pending-lightbox-fragment') });
    await dialog.getByRole('button', { name: 'Close viewer' }).click();
    await canceled;
    await expect(dialog).toHaveCount(0);
    await expect.poll(readLifecycle).toEqual(['shouldClose', 'shouldClose', 'close', 'destroy']);
    await expect(page.locator('body')).toHaveAttribute('data-dialog-on-close');
    await expect(page.locator('body')).not.toHaveAttribute('data-dialog-on-destroy');
    expect(await page.evaluate(() => window.lightboxEvents.filter(event => event.index === 1 && ['loading', 'loaded', 'error', 'reveal', 'done'].includes(event.name)).map(event => event.name))).toEqual(['loading', 'loading']);
    const closing = await page.evaluate(() => window.lightboxEvents.map(event => event.name));
    expect(closing.slice(closing.indexOf('close'))).not.toContain('Carousel.settle');
  } finally { release(); }
});
