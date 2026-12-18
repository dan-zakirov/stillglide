import { expect, test, type Locator, type Page } from '@playwright/test';
import type { AirCarousel, AirCarouselOptions } from '../src/carousel';
import type { AirPanzoom } from '../src/panzoom';

declare global {
  interface Window {
    carousel: AirCarousel;
    pairedCarousel: AirCarousel;
    carouselPanzoom: AirPanzoom;
    carouselEvents: string[];
    carouselFrames: number[];
  }
}

const cards = Array.from({ length: 5 }, (_, index) =>
  `<article style="height:${80 + index * 24}px"><button>Card ${index + 1}</button></article>`).join('');

async function setup(page: Page, options: AirCarouselOptions = {}, html = cards, style = '') {
  await page.route('**/test-carousel.html', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/src/carousel.css">',
  }));
  await page.goto('/test-carousel.html');
  await page.evaluate(async ({ html, options, style }) => {
    const moduleUrl = '/src/carousel.ts';
    const { AirCarousel } = await import(moduleUrl);
    document.body.innerHTML = `<style>#test{width:min(100%, 560px);margin:12px auto;${style}}</style>
      <div id="test" aria-label="Test carousel">${html}</div>`;
    window.carouselEvents = [];
    window.carouselFrames = [];
    window.carousel = new AirCarousel(document.getElementById('test')!, {
      slidesPerPage: 1, infinite: false, transition: 'none',
      on: { '*': (event: CustomEvent) => window.carouselEvents.push(event.detail.name) },
      ...options,
    });
  }, { html, options, style });
}

async function swipe(page: Page, points: { x: number; y: number }[], touch: boolean, end: 'release' | 'cancel' | 'hold' = 'release') {
  const [start, ...path] = points;
  if (touch) {
    const client = await page.context().newCDPSession(page);
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...start, id: 1 }] });
    for (const point of path) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...point, id: 1 }] });
    }
    return async () => {
      await client.send('Input.dispatchTouchEvent', { type: end === 'cancel' ? 'touchCancel' : 'touchEnd', touchPoints: [] });
      await client.detach();
    };
  }
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (const point of path) await page.mouse.move(point.x, point.y);
  return async () => {
    if (end === 'cancel') {
      await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 })));
    }
    await page.mouse.up();
  };
}

test('demo navigation, thumbnails and long virtual set', async ({ page }) => {
  await page.goto('/examples/carousel.html');
  const photos = page.locator('#photo-carousel');
  await expect(page.locator('#photos-page')).toHaveText('1 of 4');
  await photos.getByRole('button', { name: 'Next page' }).click();
  await expect(page.locator('#photos-page')).toHaveText('2 of 4');
  await expect(photos.locator('.air-carousel__thumbnails [aria-current=true]')).toHaveAttribute('aria-label', 'Go to page 2');
  await page.locator('#thumbs').selectOption('classic');
  const thumbs = photos.locator('.air-carousel__thumbnails--classic');
  await thumbs.getByRole('button', { name: 'Go to page 3' }).click();
  await expect(page.locator('#photos-page')).toHaveText('3 of 4');
  await page.locator('#loop').uncheck();
  await photos.getByRole('button', { name: 'Next page' }).click();
  await expect(photos.getByRole('button', { name: 'Next page' })).toBeDisabled();
  await page.getByRole('button', { name: 'Go to slide' }).click();
  await expect(page.locator('#data-carousel [data-air-selected]').first()).toContainText('Observation');
  await expect(page.locator('#virtual-count')).toHaveText(/^[1-8] of 64 rendered$/);
  await page.getByRole('button', { name: 'Insert before current' }).click();
  await expect(page.locator('#virtual-count')).toHaveText(/of 65 rendered/);
});

test('axis example fits whole slides and only changes height when requested', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/v/0.1.1/demos/carousel-layout/?lang=ru#axis-and-sizing');
  const demo = page.locator('#axis-and-sizing');
  const axis = demo.locator('[name="axis"]');
  const group = demo.locator('[name="group"]');
  const adaptive = demo.locator('[name="adaptive"]');
  const viewport = demo.locator('.air-carousel__viewport');
  const sizes = () => viewport.evaluate(el => {
    const box = el.getBoundingClientRect();
    const [a, b] = Array.from(el.querySelectorAll('figure'), slide => slide.getBoundingClientRect());
    const edge = (v: number) => Math.round(v);
    return {
      first: edge(a.width - box.width), height: edge(a.height - b.height),
      ltr: [edge(a.left - box.left), edge(b.left - a.right), edge(box.right - b.right)],
      rtl: [edge(box.right - a.right), edge(a.left - b.right), edge(b.left - box.left)],
      vertical: [edge(a.top - box.top), edge(b.top - a.bottom), edge(box.bottom - b.bottom)],
    };
  });
  await expect(viewport).toBeVisible();
  await expect.poll(sizes).toMatchObject({ first: 0, height: 0 });
  await group.selectOption('2');
  await expect.poll(sizes).toMatchObject({ ltr: [0, 12, 0], height: 0 });
  await expect(demo.locator('[data-air-dot]')).toHaveCount(2);
  await axis.selectOption('rtl');
  await expect.poll(sizes).toMatchObject({ rtl: [0, 12, 0] });
  await axis.selectOption('y');
  await expect(adaptive).toBeDisabled();
  await expect.poll(sizes).toMatchObject({ vertical: [0, 12, 0] });
  await axis.selectOption('x');
  await group.selectOption('1');
  await adaptive.check();
  const height = () => viewport.evaluate(el => el.clientHeight);
  const initial = await height();
  await demo.locator('[data-air-next]').click();
  await expect.poll(height).toBeGreaterThan(initial);
  await adaptive.uncheck();
  await expect.poll(height).toBe(initial);
});

test('guide breakpoints change the page size at 560px in both directions', async ({ page }) => {
  await page.goto('/v/0.1.1/guide/carousel/#multiple');
  const track = page.locator('#multiple-track');
  for (const width of [561, 560, 561]) {
    await page.setViewportSize({ width, height: 800 });
    const count = width > 560 ? 4 : 2;
    await expect(track.locator('[data-air-dot]')).toHaveCount(12 / count);
    await expect.poll(() => track.evaluate(el => {
      const viewport = el.querySelector('.air-carousel__viewport')!.getBoundingClientRect();
      const slide = el.querySelector('.air-carousel__slide')!.getBoundingClientRect();
      return Math.round((viewport.width + 8) / (slide.width + 8));
    })).toBe(count);
  }
});

test('card examples are linked from the guide and expose independent controls and source', async ({ page }) => {
  await page.goto('/v/0.1.1/guide/carousel/#responsive');
  const guideCards = page.getByRole('region', { name: 'City photo journal' });
  await expect(guideCards.getByRole('heading', { name: 'A second city in a puddle' })).toBeVisible();
  await page.getByRole('link', { name: 'More card carousels' }).click();
  await expect(page.getByRole('heading', { name: 'Card carousels', exact: true })).toBeVisible();

  const posts = page.getByRole('region', { name: 'City photo journal' });
  const trails = page.getByRole('region', { name: 'Example trail routes' });
  const photos = page.getByRole('region', { name: 'Alpine photo series' });
  const active = '[data-air-dot][aria-current="true"]';
  const trailImage = trails.getByRole('img', { name: 'Evergreens reflected in a quiet mountain lake' });
  await expect(trailImage).toBeVisible();
  const aspectRatio = (image: Locator) => image.evaluate(node => {
    const { width, height } = node.getBoundingClientRect();
    return width / height;
  });
  expect(await aspectRatio(trailImage)).toBeCloseTo(16 / 9, 1);
  expect(await aspectRatio(photos.locator('[data-air-selected] img').first())).toBeCloseTo(3 / 2, 1);
  await expect(photos.locator(active)).toHaveAttribute('data-air-dot', '1');
  await expect(posts.getByRole('button', { name: 'Previous page' })).toBeDisabled();
  await posts.getByRole('button', { name: 'Next page' }).click();
  await expect(posts.locator(active)).toHaveAttribute('data-air-dot', '1');
  await expect(trails.locator(active)).toHaveAttribute('data-air-dot', '0');
  await expect(photos.locator(active)).toHaveAttribute('data-air-dot', '1');

  await page.getByText('View and download source', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'site/docs-card-carousels.ts' })).toBeVisible();
  await page.goto('/v/0.1.1/demos/carousel-cards/?lang=ru#posts');
  const journal = page.getByRole('region', { name: 'Городской фотодневник' });
  await expect(journal.getByRole('heading', { name: 'Второй город в луже' })).toBeVisible();
  await expect(journal.getByText('35 мм')).toBeVisible();
});

test('keyboard navigation keeps focus when a carousel reaches either end', async ({ page }) => {
  await page.goto('/v/0.1.1/demos/carousel-layout/');
  const carousel = page.locator('#preview .inline-carousel');
  const next = carousel.locator('[data-air-next]');
  const previous = carousel.locator('[data-air-previous]');
  await expect(next).toBeVisible();
  const dotCount = await carousel.locator('[data-air-dot]').count();
  await next.focus();
  await expect(next).toBeFocused();
  for (let index = 1; index < dotCount; index++) {
    await page.keyboard.press('Enter');
    await expect(carousel.locator('[data-air-dot][aria-current="true"]')).toHaveAttribute('data-air-dot', String(index));
  }
  await expect(next).toBeDisabled();
  await expect(carousel.locator('[data-air-dot][aria-current="true"]')).toBeFocused();

  await previous.focus();
  for (let index = dotCount - 2; index >= 0; index--) {
    await page.keyboard.press('Enter');
    await expect(carousel.locator('[data-air-dot][aria-current="true"]')).toHaveAttribute('data-air-dot', String(index));
  }
  await expect(previous).toBeDisabled();
  await expect(carousel.locator('[data-air-dot][aria-current="true"]')).toBeFocused();
});

test('holding Enter at the end of keyboard navigation without dots does not reverse the track', async ({ page }) => {
  await setup(page, { dots: false, input: false, initialPage: 3 });
  const carousel = page.locator('#test');
  const next = carousel.getByRole('button', { name: 'Next page' });
  await next.focus();
  try {
    await page.keyboard.down('Enter');
    await expect(next).toBeDisabled();
    await expect(carousel).toBeFocused();
    await page.keyboard.down('Enter');
    await page.keyboard.down('Enter');
    await expect.poll(() => page.evaluate(() => window.carousel.page)).toBe(4);
  } finally {
    await page.keyboard.up('Enter');
  }
});

test('modern thumbnails follow a held gesture while classic keeps fixed geometry', async ({ page }, testInfo) => {
  await page.goto('/examples/carousel.html');
  const photos = page.locator('#photo-carousel');
  for (const style of ['modern', 'classic']) {
    await page.locator('#thumbs').selectOption(style);
    const rail = photos.locator(`.air-carousel__thumbnails--${style}`);
    const geometry = () => rail.getByRole('button').evaluateAll(buttons => buttons.slice(0, 2).map(button => {
      const { x, width } = button.getBoundingClientRect();
      return { x, width };
    }));
    const initial = await geometry();
    const viewport = (await photos.locator('.air-carousel__viewport').first().boundingBox())!;
    const start = { x: viewport.x + viewport.width * .75, y: viewport.y + viewport.height / 2 };
    const end = await swipe(page, [start, { x: start.x - viewport.width * .35, y: start.y }], testInfo.project.name === 'touch', 'cancel');
    const held = await geometry();
    await expect(rail.getByRole('button').first()).toHaveAttribute('aria-current', 'true');
    if (style === 'modern') {
      expect(held[0].width).toBeLessThan(initial[0].width);
      expect(held[1].width).toBeGreaterThan(initial[1].width);
      expect(held[0].x).toBeLessThan(initial[0].x);
    } else expect(held).toEqual(initial);
    await end();
    await expect(page.locator('#photos-page')).toHaveText('1 of 4');
  }
});

test('modern thumbnails hold at the loop seam until the next page is selected', async ({ page }) => {
  await setup(page, {
    infinite: true, initialPage: 11, transition: 'slide', thumbnails: 'modern',
    slides: Array.from({ length: 12 }, (_, index) => ({
      html: `<p>Slide ${index + 1}</p>`, thumbnail: '/photographs/still-water-small.webp',
    })),
  }, '');
  const rail = page.locator('.air-carousel__thumbnails--modern');
  const initialScroll = await rail.evaluate(element => element.scrollLeft);
  expect(initialScroll).toBeGreaterThan(300);
  const heldScroll = await rail.evaluate(element => {
    window.carousel.dragTo(-window.carousel.viewport.clientWidth * .7);
    return element.scrollLeft;
  });
  expect(heldScroll).toBe(initialScroll);
  await expect(rail.locator('[aria-current=true]')).toHaveAttribute('aria-label', 'Go to page 12');

  const samples = await rail.evaluate(async element => {
    window.carousel.slideBy(1);
    const offsets = [element.scrollLeft];
    while (window.carousel.isMoving) {
      await new Promise(requestAnimationFrame);
      offsets.push(element.scrollLeft);
    }
    return offsets;
  });
  expect(samples[0]).toBe(initialScroll);
  expect(samples.some(offset => offset > 50 && offset < initialScroll - 50)).toBe(true);
  expect(samples.at(-1)).toBeLessThan(12);
  await expect(rail.locator('[aria-current=true]')).toHaveAttribute('aria-label', 'Go to page 1');
});

test('finite and infinite pages retain slide nodes through both seams', async ({ page }) => {
  await setup(page, { initialPage: 4 });
  const result = await page.evaluate(() => {
    const carousel = window.carousel;
    const end = carousel.activeSlide!.el;
    carousel.slideNext();
    const stays = carousel.activeSlide!.el === end;
    carousel.reInit({ infinite: true, initialSlide: 4 });
    carousel.slideNext();
    const acrossEnd = carousel.page;
    carousel.slidePrev();
    const acrossStart = carousel.page;
    carousel.reInit({ initialPage: 1, slidesPerPage: 2 });
    const group = carousel.pages[carousel.page].slides.map(slide => slide.index);
    return { stays, acrossEnd, acrossStart, group };
  });
  expect(result).toEqual({ stays: true, acrossEnd: 0, acrossStart: 4, group: [2, 3] });
});

test('pointer and touch track before release, settle after a hold, cancel and preserve a click', async ({ page, isMobile }) => {
  await setup(page, { initialSlide: 1 });
  const viewport = page.locator('#test .air-carousel__viewport').first();
  const box = (await viewport.boundingBox())!;
  const at = (fraction: number) => ({ x: box.x + box.width * fraction, y: box.y + 43 });
  const start = await page.evaluate(() => window.carousel.position);
  const finish = await swipe(page, [at(0.82), at(0.7), at(0.56), at(0.26)], isMobile);
  await expect.poll(() => page.evaluate(() => window.carousel.position - window.carousel.pages[1].position))
    .toBeGreaterThan(box.width * 0.4);
  const moving = await page.evaluate(() => ({
    page: window.carousel.page,
    position: window.carousel.position,
    visible: [...window.carousel.getVisibleSlides()].map(slide => slide.index),
  }));
  expect(moving.page).toBe(1);
  expect(moving.position - start).toBeGreaterThan(box.width * 0.4);
  expect(moving.visible).toEqual([1, 2]);
  await page.waitForTimeout(140);
  await finish();
  await expect.poll(() => page.evaluate(() => [window.carousel.page, window.carousel.isMoving])).toEqual([2, false]);

  await page.evaluate(() => { window.carouselEvents = []; });
  const cancel = await swipe(page, [at(0.62), at(0.53), at(0.41)], isMobile, 'cancel');
  await cancel();
  await expect.poll(() => page.evaluate(() => [window.carousel.page, window.carousel.getProgress()])).toEqual([2, 0]);
  expect(await page.evaluate(() => window.carouselEvents.filter(name => ['beforeChange', 'change', 'settle'].includes(name))))
    .toEqual(['settle']);

  const short = await swipe(page, [at(0.6), at(0.57)], isMobile);
  await page.waitForTimeout(140);
  await short();
  await expect.poll(() => page.evaluate(() => [window.carousel.page, window.carousel.getProgress()])).toEqual([2, 0]);
  await page.waitForTimeout(130);
  await page.getByRole('button', { name: 'Card 3' }).click();
  expect(await page.evaluate(() => window.carouselEvents.includes('click'))).toBeTruthy();
});

test('a flick advances from the sampled page across fast, longer and looping gestures', async ({ page, isMobile }) => {
  const slides = Array.from({ length: 9 }, () => '<div style="height:140px">Observation</div>');
  await setup(page, { slides, initialSlide: 4 }, '', 'width:min(52vw, 480px)');
  const viewport = page.locator('#test .air-carousel__viewport').first();
  const box = (await viewport.boundingBox())!;
  const point = { x: box.x + box.width * 0.9, y: box.y + 45 };
  const client = await page.context().newCDPSession(page);

  const flick = async (initialPage: number, fraction: number, steps: number, interval: number, target: number, infinite = false) => {
    const origin = await page.evaluate(({ initialPage, infinite }) => {
      const carousel = window.carousel;
      carousel.reInit({ initialPage, infinite });
      window.carouselEvents = [];
      return carousel.position;
    }, { initialPage, infinite });
    const start = await page.evaluate(() => (performance.timeOrigin + Math.max(30, performance.now() - 180)) / 1000);
    const send = async (type: 'start' | 'move' | 'end', x: number, offset: number) => {
      const timestamp = start + offset / 1000;
      if (isMobile) {
        await client.send('Input.dispatchTouchEvent', {
          timestamp, type: type === 'start' ? 'touchStart' : type === 'move' ? 'touchMove' : 'touchEnd',
          touchPoints: type === 'end' ? [] : [{ x, y: point.y, id: 1 }],
        });
      } else {
        await client.send('Input.dispatchMouseEvent', {
          timestamp, type: type === 'start' ? 'mousePressed' : type === 'move' ? 'mouseMoved' : 'mouseReleased',
          x, y: point.y, button: type === 'move' ? 'none' : 'left', buttons: type === 'end' ? 0 : 1, clickCount: 1,
        });
      }
    };
    const distance = box.width * fraction;
    await send('start', point.x, 0);
    for (let step = 1; step <= steps; step++) {
      await send('move', point.x - distance * step / steps, step * interval);
    }
    const edge = !infinite && initialPage === slides.length - 1;
    await expect.poll(() => page.evaluate(origin => window.carousel.position - origin, origin))
      .toBeGreaterThan(edge ? distance * 0.1 : distance - 2);
    expect(await page.evaluate(() => window.carouselEvents.includes('settle'))).toBe(false);
    await send('end', point.x - distance, steps * interval + 1);
    await expect.poll(() => page.evaluate(() => [window.carousel.page, window.carousel.isMoving])).toEqual([target, false]);
    expect(await page.evaluate(() => window.carouselEvents.filter(name => name === 'settle'))).toEqual(['settle']);
  };
  try {
    await flick(4, 310 / 480, 5, 6, 5);
    await flick(4, 310 / 480, 5, 30, 6);
    await flick(4, 620 / 480, 8, 6, 6);
    await flick(8, 310 / 480, 5, 6, 0, true);
    await flick(8, 310 / 480, 5, 6, 8);
  } finally {
    await client.detach();
  }
});

test('a stopped drag snaps from the leading edge when centering is disabled', async ({ page, isMobile }) => {
  await setup(page, { center: false, initialSlide: 2 });
  const viewport = page.locator('#test .air-carousel__viewport').first();
  const box = (await viewport.boundingBox())!;
  const at = (fraction: number) => ({ x: box.x + box.width * fraction, y: box.y + 43 });
  const release = async (positions: number[], target: number) => {
    const origin = await page.evaluate(() => window.carousel.position);
    const finish = await swipe(page, positions.map(at), isMobile);
    const distance = Math.abs(positions[0] - positions.at(-1)!) * box.width;
    await expect.poll(() => page.evaluate(origin => Math.abs(window.carousel.position - origin), origin))
      .toBeGreaterThan(distance * 0.9);
    await page.waitForTimeout(160);
    await finish();
    await expect.poll(() => page.evaluate(() => [window.carousel.page, window.carousel.isMoving, window.carousel.getProgress()]))
      .toEqual([target, false, 0]);
  };

  await release([0.87, 0.74, 0.52, 0.23], 2);
  await release([0.22, 0.27, 0.34, 0.40], 1);
  await page.evaluate(() => window.carousel.reInit({ center: true, initialPage: 2 }));
  await release([0.87, 0.74, 0.52, 0.23], 3);
});

test('RTL, vertical and nested tracks route input to the owning carousel', async ({ page, isMobile }) => {
  const nested = '<article><div id="inner"><div>Inner A</div><div>Inner B</div></div></article><article>Outer B</article>';
  await setup(page, { direction: 'rtl' }, nested);
  await page.evaluate(async () => {
    const path = '/src/carousel.ts';
    const { AirCarousel } = await import(path);
    for (const item of document.querySelectorAll<HTMLElement>('#inner > div')) item.style.minHeight = '78px';
    window.pairedCarousel = new AirCarousel(document.getElementById('inner')!, { slidesPerPage: 1, infinite: false, transition: 'none' });
  });
  const inner = (await page.locator('#inner .air-carousel__viewport').boundingBox())!;
  const start = { x: inner.x + inner.width * 0.82, y: inner.y + 36 };
  const end = { x: inner.x + inner.width * 0.2, y: inner.y + 36 };
  const finish = await swipe(page, [start, { x: (start.x + end.x) / 2, y: start.y }, end], isMobile);
  await finish();
  await expect.poll(() => page.evaluate(() => [window.carousel.page, window.pairedCarousel.page])).toEqual([0, 1]);
  await page.locator('#test').press('ArrowLeft');
  expect(await page.evaluate(() => window.carousel.page)).toBe(1);
  await page.evaluate(() => window.carousel.reInit({ axis: 'y', direction: 'ltr', initialPage: 0 }));
  const root = page.locator('#test');
  await root.press('ArrowDown');
  expect(await page.evaluate(() => window.carousel.page)).toBe(1);
  const outer = (await root.locator('.air-carousel__viewport').first().boundingBox())!;
  const x = outer.x + outer.width * 0.75;
  const vertical = await swipe(page, [{ x, y: outer.y + 91 }, { x, y: outer.y + 208 }, { x, y: outer.y + 315 }], isMobile);
  await vertical();
  await expect.poll(() => page.evaluate(() => window.carousel.page)).toBe(0);
});

test('resize, breakpoint, group end and late height preserve active slide', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 });
  await setup(page, {
    slidesPerPage: 'auto', adaptiveHeight: true, initialSlide: 3,
    breakpoints: { '(max-width: 640px)': { slidesPerPage: 1, center: false } },
  }, cards, '--air-carousel-slide-size: 33.333%');
  expect(await page.evaluate(() => [window.carousel.page, window.carousel.pages.map(group => group.slides.length)]))
    .toEqual([1, [3, 2]]);
  await page.setViewportSize({ width: 550, height: 750 });
  await expect.poll(() => page.evaluate(() => [window.carousel.page, window.carousel.activeSlide?.index])).toEqual([3, 3]);
  await page.evaluate(() => {
    window.carousel.container.style.setProperty('--air-carousel-slide-size', '100%');
    window.carousel.activeSlide!.el!.style.height = '262px';
  });
  await expect.poll(async () => (await page.locator('#test > .air-carousel__viewport').boundingBox())?.height).toBe(262);
  await page.evaluate(() => window.carousel.slideNext());
  expect(await page.evaluate(() => window.carousel.getVisibleSlides().size)).toBe(1);
});

test('lazy requests and virtual mounts follow preload and survive list changes', async ({ page }) => {
  const requested: string[] = [];
  await page.route('**/carousel-fixture/*', async route => {
    const filename = new URL(route.request().url()).pathname.split('/').at(-1)!;
    requested.push(filename);
    if (filename === '12.png') await route.abort();
    else await route.fulfill({ status: 200, contentType: 'image/png',
      body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAIAAAUAAen63NgAAAAASUVORK5CYII=', 'base64') });
  });
  const slides = Array.from({ length: 25 }, (_, index) => `<img width="80" height="66" data-lazy-src="/carousel-fixture/${index}.png">`);
  await setup(page, { slides, initialSlide: 4, preload: 1 }, '');
  await expect.poll(() => [...requested].sort()).toEqual(['3.png', '4.png', '5.png']);
  await page.evaluate(() => window.carousel.slideTo(12));
  await expect.poll(() => windowValues(page)).toEqual({ page: 12, mounted: [11, 12, 13], active: 12 });
  await expect.poll(() => page.evaluate(() => window.carouselEvents.includes('loadError'))).toBeTruthy();
  expect(await page.evaluate(() => {
    const carousel = window.carousel;
    const active = carousel.activeSlide!.el;
    carousel.prependSlide('Inserted');
    return carousel.page === 13 && carousel.activeSlide!.el === active;
  })).toBeTruthy();
  await page.evaluate(() => {
    const carousel = window.carousel;
    carousel.removeSlide(13);
    for (let index = carousel.slides.length - 1; index >= 0; index--) carousel.removeSlide(index);
  });
  await expect(page.locator('#test button')).toHaveCount(0);
  await page.evaluate(() => window.carousel.appendSlide('Fresh'));
  await expect(page.locator('#test [data-air-selected]')).toHaveText('Fresh');
  expect(await page.evaluate(() => window.carouselEvents.includes('destroySlide'))).toBeTruthy();
  await page.evaluate(() => window.carousel.destroy());
  await expect(page.locator('#test .air-carousel__viewport')).toHaveCount(0);
});

async function windowValues(page: Page) {
  return page.evaluate(() => ({
    page: window.carousel.page,
    mounted: window.carousel.slides.filter(slide => slide.el).map(slide => slide.index),
    active: window.carousel.activeSlide?.index,
  }));
}

test('appending from transform preserves held input and the active destination', async ({ page, isMobile }) => {
  const slide = '<div style="height:145px">Observation</div>';
  await setup(page, { slides: Array(5).fill(slide), initialSlide: 2, preload: 0 }, '');
  const viewport = page.locator('#test .air-carousel__viewport').first();
  const box = (await viewport.boundingBox())!;
  const at = (fraction: number) => ({ x: box.x + box.width * fraction, y: box.y + 44 });
  await page.evaluate(slide => {
    const carousel = window.carousel;
    const start = carousel.position;
    carousel.addEventListener('beforeTransform', () => {
      if (carousel.slides.length !== 5 || carousel.position - start < carousel.viewport.clientWidth * 0.19) return;
      window.carouselFrames.push(carousel.position);
      carousel.appendSlide([slide, slide, slide]);
      window.carouselFrames.push(carousel.position);
    });
  }, slide);

  const finish = await swipe(page, [at(0.86), at(0.72), at(0.56), at(0.23)], isMobile);
  await expect.poll(() => page.evaluate(() => {
    const carousel = window.carousel;
    return {
      count: carousel.slides.length, page: carousel.page,
      moved: carousel.position - carousel.pages[2].position > carousel.viewport.clientWidth * 0.5,
      moving: carousel.isMoving, settled: window.carouselEvents.includes('settle'),
    };
  })).toEqual({ count: 8, page: 2, moved: true, moving: true, settled: false });
  const dragFrames = await page.evaluate(() => window.carouselFrames);
  expect(dragFrames).toHaveLength(2);
  expect(dragFrames[0]).toBe(dragFrames[1]);
  await expect(page.getByRole('button', { name: 'Go to page 8', exact: true })).toBeVisible();
  await page.waitForTimeout(140);
  await finish();
  await expect.poll(() => page.evaluate(() => [window.carousel.page, window.carousel.isMoving])).toEqual([3, false]);
  expect(await page.evaluate(() => window.carouselEvents.filter(name => name === 'settle'))).toEqual(['settle']);

  await page.evaluate(slide => {
    const carousel = window.carousel;
    carousel.reInit({ initialPage: 7, infinite: true, transition: 'slide' });
    const previousSeam = carousel.position + carousel.viewport.clientWidth;
    window.carouselEvents = [];
    window.carouselFrames = [];
    carousel.addEventListener('afterTransform', () => {
      if (!carousel.isMoving) return;
      if (carousel.slides.length === 8) {
        window.carouselFrames.push(carousel.position);
        carousel.appendSlide(slide);
        window.carouselFrames.push(carousel.position);
      } else if (carousel.position > previousSeam + carousel.viewport.clientWidth * 0.25) {
        window.carouselFrames[2] = carousel.position;
      }
    });
    carousel.slideNext({ friction: 0.06 });
  }, slide);
  await expect.poll(() => page.evaluate(() => window.carouselEvents.filter(name => name === 'settle'))).toEqual(['settle']);
  const loop = await page.evaluate(() => {
    const { carousel, carouselFrames } = window;
    return {
      pages: carousel.pages.length, page: carousel.page, position: carousel.position,
      unchanged: carouselFrames[0] === carouselFrames[1], pastOldSeam: Boolean(carouselFrames[2]),
    };
  });
  expect(loop).toEqual({ pages: 9, page: 0, position: 0, unchanged: true, pastOldSeam: true });
});

test('transition interruption, custom frames and progress settle in order', async ({ page }) => {
  await setup(page);
  await page.evaluate(() => {
    const carousel = window.carousel;
    carouselEvents.length = 0;
    carousel.slideNext({
      transition: ({ progress, incoming }) => {
        carouselFrames.push(progress);
        for (const slide of incoming) slide.style.setProperty('--air-carousel-item-scale', '0.97');
      },
    });
  });
  await expect.poll(() => page.evaluate(() => carouselFrames.some(progress => progress > 0 && progress < 1))).toBeTruthy();
  await page.evaluate(() => {
    carousel.dragTo(-130);
    carousel.slideNext({ transition: 'slide' });
  });
  await expect.poll(() => page.evaluate(() => [carousel.page, carousel.isMoving])).toEqual([2, false]);
  expect(await page.evaluate(() => carouselEvents.filter(event => ['beforeChange', 'change', 'settle'].includes(event))))
    .toEqual(['beforeChange', 'change', 'beforeChange', 'change', 'settle']);
  expect(await page.locator('#test [data-air-index="1"]').evaluate(el => (el as HTMLElement).style.getPropertyValue('--air-carousel-item-scale')))
    .toBe('');
  await page.evaluate(() => {
    carousel.reInit({ dragFree: true });
    carousel.dragTo(-40);
    carousel.setPageFromPosition();
  });
  expect(await page.evaluate(() => Math.abs(carousel.getProgress()))).toBeGreaterThan(0.04);
  await page.evaluate(() => carousel.slideToClosest({ immediate: true }));
  expect(await page.evaluate(() => carousel.getProgress())).toBe(0);
});

test('named transition presets and reduced motion', async ({ page }) => {
  await setup(page);
  for (const transition of ['fade', 'crossfade', 'classic'] as const) {
    const intermediate = await page.evaluate(async transition => {
      window.carousel.slideTo(0, { immediate: true });
      window.carousel.slideTo(1, { transition, friction: 0.025 });
      let blended = false;
      while (window.carousel.isMoving) {
        await new Promise(requestAnimationFrame);
        const opacity = Number(window.carousel.activeSlide?.el?.style.getPropertyValue('--air-carousel-item-opacity'));
        if (opacity > 0 && opacity < 1) blended = true;
      }
      return blended;
    }, transition);
    expect(intermediate).toBeTruthy();
    expect(await page.evaluate(() => window.carousel.activeSlide?.el?.style.getPropertyValue('--air-carousel-item-opacity'))).toBe('');
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const standard = await page.evaluate(() => {
    window.carousel.slideTo(2, { transition: 'crossfade' });
    return [window.carousel.page, window.carousel.isMoving];
  });
  expect(standard).toEqual([2, false]);
});

test('dynamic controls use accessible templates and restore author markup on reattachment', async ({ page }) => {
  await setup(page, {}, cards.replace('<article style="height:80px">', '<article style="height:80px;--air-carousel-item-size: 80%">'));
  await page.evaluate(() => {
    window.carousel.appendSlide(Array.from({ length: 10 }, (_, index) => `Virtual ${index + 1}`));
    window.carousel.reInit({
      classes: { container: 'outlined-track', selected: 'selected-card' },
      navigation: {
        previousTemplate: '<span>Back</span>',
        nextTemplate: '<span>Forward</span>',
      },
      dots: { dynamicFrom: 6, template: index => `<span>${index + 1}</span>` },
      l10n: { previous: 'Back a page', next: 'Forward a page', page: 'Slide number {page}' },
    });
  });
  await expect(page.locator('#test')).toHaveClass(/outlined-track/);
  await expect(page.locator('#test .selected-card')).toContainText('Card 1');
  await expect(page.getByRole('button', { name: 'Back a page' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Forward a page' })).toHaveText('Forward');
  await expect(page.locator('#test [data-air-dot]:visible')).toHaveCount(7);
  const dot = page.getByRole('button', { name: 'Slide number 1', exact: true });
  await dot.press('ArrowRight');
  await expect(page.getByRole('button', { name: 'Slide number 2', exact: true })).toBeFocused();
  await page.evaluate(async () => {
    const root = window.carousel.container;
    window.carousel.destroy();
    const url = '/src/carousel.ts';
    const { AirCarousel } = await import(url);
    window.carousel = new AirCarousel(root, { input: false, controls: false });
  });
  await expect(page.locator('#test .air-carousel__navigation')).toHaveCount(0);
  await expect(page.locator('#test .air-carousel__slide')).toHaveCount(5);
  expect(await page.locator('#test .air-carousel__slide').first().evaluate(el => (el as HTMLElement).style.getPropertyValue('--air-carousel-item-size').trim())).toBe('80%');
});

test('free drag keeps a fractional position after release', async ({ page, isMobile }) => {
  await setup(page, { dragFree: true, initialSlide: 1 });
  const box = (await page.locator('#test .air-carousel__viewport').boundingBox())!;
  const y = box.y + 44;
  const point = (ratio: number) => ({ x: box.x + box.width * ratio, y });
  const finish = await swipe(page, [point(0.7), point(0.6), point(0.48)], isMobile);
  await expect.poll(() => page.evaluate(() => Math.abs(window.carousel.getProgress()))).toBeGreaterThan(0.12);
  await page.waitForTimeout(140);
  await finish();
  await expect.poll(() => page.evaluate(() => window.carousel.isMoving)).toBeFalsy();
  expect(await page.evaluate(() => [window.carousel.page, Math.round(Math.abs(window.carousel.getProgress()) * 100) / 100]))
    .toEqual([1, 0.22]);
});

test('vertical free drag measures movement from the axis lock', async ({ page, isMobile }) => {
  const slides = Array.from({ length: 5 }, () => '<div style="height:360px">Observation</div>');
  await setup(page, { axis: 'y', slides, dragFree: true, initialPage: 2 }, '', 'height:360px');
  const box = (await page.locator('#test .air-carousel__viewport').boundingBox())!;
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const position = () => page.evaluate(() => window.carousel.position);
  const initial = await position();

  const lockOnly = await swipe(page, [start, { ...start, y: start.y - 60 }], isMobile);
  await lockOnly();
  expect(await page.evaluate(() => [window.carousel.position, window.carousel.isMoving])).toEqual([initial, false]);

  await page.evaluate(() => window.carousel.reInit({ decelFriction: 1 }));
  const upward = await swipe(page, [start, ...[30, 60].map(distance => ({ ...start, y: start.y - distance }))], isMobile);
  await expect.poll(position).toBeCloseTo(initial + 30);
  await upward();
  expect(await position()).toBeCloseTo(initial + 30);

  const downward = await swipe(page, [start, ...[20, 40, 60].map(distance => ({ ...start, y: start.y + distance }))], isMobile);
  await expect.poll(position).toBeCloseTo(initial - 10);
  await downward();
  expect(await position()).toBeCloseTo(initial - 10);
});

test('vertical free drag projects inertia from the preceding animation frame', async ({ page }) => {
  const slides = Array.from({ length: 9 }, () => '<div style="height:480px">Observation</div>');
  await setup(page, { axis: 'y', slides, dragFree: true, initialPage: 4 }, '', '--air-carousel-height:480px');
  const box = (await page.locator('#test .air-carousel__viewport').boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + 400;
  const initial = await page.evaluate(() => window.carousel.position);
  const time = new Date();
  await page.clock.install({ time });
  await page.clock.pauseAt(new Date(time.getTime() + 1024));

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.clock.runFor(40);
  for (const distance of [50, 100, 150, 200, 250]) {
    await page.mouse.move(x, y - distance);
    await page.clock.runFor(distance === 250 ? 7 : 17);
  }
  expect(await page.evaluate(() => window.carousel.position)).toBeCloseTo(initial + 200);
  await page.mouse.up();
  await page.clock.runFor(1000);

  const result = await page.evaluate(() => {
    const carousel = window.carousel;
    return { position: carousel.position, page: carousel.page, lookup: carousel.getPageFromPosition().pageIndex };
  });
  expect(result.position - initial).toBeCloseTo(710.38, 1);
  expect([result.page, result.lookup]).toEqual([5, 5]);
});

test('free inertia moves past one viewport of travel, respects edges and wraps its destination', async ({ page, isMobile }) => {
  const slides = Array.from({ length: 14 }, () => '<div style="height:140px">Observation</div>');
  await setup(page, { slides, dragFree: true, initialSlide: 1 }, '', 'width:120px');
  const box = (await page.locator('#test .air-carousel__viewport').boundingBox())!;
  const start = { x: box.x + box.width - 6, y: box.y + 43 };
  const drag = () => swipe(page, [start, ...[60, 120, 180].map(distance => ({ ...start, x: start.x - distance }))], isMobile);
  const inspect = () => page.evaluate(() => {
    const carousel = window.carousel;
    return {
      page: carousel.page, position: carousel.position,
      pageAtPosition: carousel.getPageFromPosition().pageIndex, moving: carousel.isMoving,
    };
  });
  const coast = async (initialPage: number, infinite: boolean) => {
    const start = await page.evaluate(({ initialPage, infinite }) => {
      window.carousel.reInit({ initialPage, infinite });
      return window.carousel.position;
    }, { initialPage, infinite });
    const finish = await drag();
    await finish();
    await expect.poll(async () => (await inspect()).moving).toBe(false);
    return { start, ...await inspect() };
  };
  const finite = await coast(1, false);
  expect(finite.position - finite.start).toBeGreaterThan(180 + box.width);
  expect(finite.page).toBe(finite.pageAtPosition);
  const edge = await coast(slides.length - 1, false);
  expect(edge.position).toBe(edge.start);
  expect(edge.page).toBe(slides.length - 1);
  const loop = await coast(slides.length - 1, true);
  const period = slides.length * box.width;
  const travel = ((loop.position - loop.start) % period + period) % period;
  expect(travel).toBeGreaterThan(180 + box.width);
  expect(loop.page).toBe(loop.pageAtPosition);
  await page.evaluate(() => window.carousel.reInit({ decelFriction: () => 0.25 }));
  const damped = await coast(1, false);
  expect(damped.position - damped.start).toBeLessThanOrEqual(180 + 300);
  await page.evaluate(() => window.carousel.reInit({ decelFriction: 1 }));
  const stopped = await coast(1, false);
  expect(stopped.position - stopped.start).toBeCloseTo(180, 0);
  await page.evaluate(() => window.carousel.reInit({ decelFriction: 0 }));
  const fallback = await coast(1, false);
  expect(Number.isFinite(fallback.position)).toBe(true);
});

test('free drag resistance stretches at both edges and tracks input again inside', async ({ page, isMobile }) => {
  await setup(page, { dragFree: true }, cards, 'width:min(80vw, 480px)');
  const box = (await page.locator('#test .air-carousel__viewport').boundingBox())!;

  for (const side of [-1, 1]) {
    await page.evaluate(side => {
      const carousel = window.carousel;
      const initialPage = side === 1 ? carousel.pages.length - 1 : 0;
      carousel.reInit({ initialPage, decelFriction: side === 1 ? 0.25 : 0.12 });
      const boundary = carousel.position;
      const controller = new AbortController();
      window.carouselFrames = [];
      carousel.addEventListener('afterTransform', () => {
        window.carouselFrames.push((carousel.position - boundary) * side);
      }, { signal: controller.signal });
      window.addEventListener('pointerup', () => controller.abort(), { once: true });
    }, side);

    const start = { x: box.x + box.width * (side === 1 ? 0.75 : 0.25), y: box.y + 43 };
    const point = (ratio: number) => ({ ...start, x: start.x - side * box.width * ratio });
    const finish = await swipe(page, [start, point(0.375), point(-0.125)], isMobile);
    await expect.poll(() => page.evaluate(() => window.carouselFrames.at(-1)! / window.carousel.viewport.clientWidth))
      .toBeCloseTo(-0.125, 2);
    const frames = await page.evaluate(() => window.carouselFrames);
    await finish();

    expect(Math.max(...frames) / box.width).toBeCloseTo(0.157, 2);
    await expect.poll(() => page.evaluate(() => window.carousel.isMoving)).toBeFalsy();
  }
});

test('free drag rebounds at both finite edges and returns monotonically after a pause', async ({ page, isMobile }) => {
  const slides = Array.from({ length: 5 }, () => '<div style="height:140px">Observation</div>');
  await setup(page, { slides, dragFree: true }, '', 'width:min(80vw, 480px)');
  const box = (await page.locator('#test .air-carousel__viewport').boundingBox())!;

  const rebound = async (side: -1 | 1, pause: number) => {
    const initialPage = side === 1 ? slides.length - 1 : 0;
    await page.evaluate(initialPage => {
      const carousel = window.carousel;
      carousel.reInit({ initialPage });
      window.carouselFrames = [];
      window.carouselEvents = [];
      window.addEventListener('pointerup', () => {
        window.carouselFrames.push(carousel.position);
        const controller = new AbortController();
        carousel.addEventListener('afterTransform', () => window.carouselFrames.push(carousel.position), { signal: controller.signal });
        carousel.addEventListener('settle', () => controller.abort(), { once: true });
      }, { capture: true, once: true });
    }, initialPage);

    const start = { x: box.x + box.width * (side === 1 ? 0.88 : 0.12), y: box.y + 43 };
    const finish = await swipe(page, [start, ...[60, 120, 180].map(distance => ({ ...start, x: start.x - side * distance }))], isMobile);
    if (pause) await page.waitForTimeout(pause);
    await finish();
    await expect.poll(() => page.evaluate(() => [window.carousel.page, window.carousel.isMoving])).toEqual([initialPage, false]);
    const frames = await page.evaluate(() => {
      const position = window.carousel.position;
      return window.carouselFrames.map(frame => Math.abs(frame - position));
    });
    expect(await page.evaluate(() => window.carouselEvents.filter(name => ['change', 'settle'].includes(name)))).toEqual(['settle']);
    expect(frames[0]).toBeGreaterThan(10);
    expect(frames.at(-1)).toBe(0);
    return { release: frames[0], peak: Math.max(...frames) };
  };

  for (const side of [-1, 1] as const) {
    const flick = await rebound(side, 0);
    expect(flick.peak).toBeGreaterThan(flick.release + 18);
    const paused = await rebound(side, 150);
    expect(paused.peak).toBeLessThanOrEqual(paused.release + 0.1);
  }
  await page.evaluate(() => window.carousel.reInit({ decelFriction: 1 - Number.EPSILON }));
  const almostStopped = await rebound(1, 150);
  expect(almostStopped.peak).toBeLessThanOrEqual(almostStopped.release + 0.1);
});

test('free rebound carries only remaining momentum from an interior release', async ({ page }) => {
  await setup(page, { dragFree: true, decelFriction: 0.25, initialPage: 3 }, cards, 'width:360px');
  const box = (await page.locator('#test .air-carousel__viewport').boundingBox())!;
  await page.evaluate(() => {
    const carousel = window.carousel;
    const edge = carousel.pages.at(-1)!.position;
    const controller = new AbortController();
    window.addEventListener('pointerup', () => {
      window.carouselFrames.push(carousel.position - edge);
      carousel.addEventListener('afterTransform', () => {
        window.carouselFrames.push(carousel.position - edge);
      }, { signal: controller.signal });
      carousel.addEventListener('settle', () => controller.abort(), { once: true });
    }, { capture: true, once: true });
  });

  const start = { x: box.x + box.width - 6, y: box.y + 43 };
  const finish = await swipe(page, [start, ...[80, 160, 250].map(distance => ({ ...start, x: start.x - distance }))], false);
  await finish();
  await expect.poll(() => page.evaluate(() => window.carousel.isMoving)).toBeFalsy();
  const frames = await page.evaluate(() => window.carouselFrames);
  expect(frames[0]).toBe(-110);
  expect(Math.max(...frames)).toBeGreaterThan(0);
  expect(Math.max(...frames)).toBeLessThan(80);
  expect(frames.at(-1)).toBe(0);
});

test('autoplay pauses, resumes, tracks progress and stops at the finite end', async ({ page }) => {
  await setup(page, { autoplay: { autoStart: false, timeout: 380 } });
  await page.evaluate(() => window.carousel.autoplay!.start());
  await expect.poll(() => page.evaluate(() => window.carousel.autoplay!.progressValue)).toBeGreaterThan(0);
  await page.locator('#test > .air-carousel__viewport').hover();
  await expect.poll(() => page.evaluate(() => window.carousel.autoplay!.isPlaying)).toBeFalsy();
  const paused = await page.evaluate(() => window.carousel.page);
  await page.waitForTimeout(430);
  expect(await page.evaluate(() => window.carousel.page)).toBe(paused);
  await page.mouse.move(2, 2);
  await expect.poll(() => page.evaluate(() => window.carousel.page)).toBeGreaterThan(paused);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await page.evaluate(() => window.carousel.autoplay!.isPlaying)).toBeFalsy();
  await page.evaluate(() => {
    window.carousel.slideTo('4');
    Reflect.deleteProperty(document, 'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(() => page.evaluate(() => window.carousel.autoplay!.isActive)).toBeFalsy();
  await page.evaluate(() => window.carousel.destroy());
  await expect(page.locator('#test .air-carousel__progress')).toHaveCount(0);
});

test('Sync copies each change once and relays child Panzoom events', async ({ page }) => {
  const zoom = '<article><div id="zoom-port" style="width:180px;height:80px"><div style="width:180px;height:80px">Zoom region</div></div></article>';
  await setup(page, { infinite: true }, zoom + cards);
  await page.evaluate(async () => {
    const carouselUrl = '/src/carousel.ts';
    const zoomUrl = '/src/panzoom.ts';
    const { AirCarousel } = await import(carouselUrl);
    const { AirPanzoom } = await import(zoomUrl);
    const sibling = document.createElement('div');
    document.body.append(sibling);
    window.pairedCarousel = new AirCarousel(sibling, {
      slides: Array.from({ length: 6 }, (_, index) => `<div>Paired ${index + 1}</div>`),
      slidesPerPage: 1, transition: 'none', sync: { target: carousel },
    });
    const port = document.getElementById('zoom-port')!;
    window.carouselPanzoom = new AirPanzoom(port, { content: port.firstElementChild, fit: 'external' });
    carousel.connectPanzoom(window.carouselPanzoom);
    window.carouselPanzoom.setTransform({ scale: 2 });
  });
  expect(await page.evaluate(() => carouselEvents.includes('Panzoom.afterTransform'))).toBeTruthy();
  await page.evaluate(() => {
    carouselEvents.length = 0;
    carousel.slidePrev();
    window.pairedCarousel.slideNext();
  });
  expect(await page.evaluate(() => [carousel.page, window.pairedCarousel.page, carouselEvents.filter(name => name === 'change').length]))
    .toEqual([0, 0, 2]);
});
