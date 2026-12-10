import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import type { AirPanzoom } from '../src/panzoom';

type TestWindow = Window & {
  panzoomTest?: {
    instance: AirPanzoom;
    events: string[];
    releaseSpeed?: number;
    coastFrames?: number[];
  };
};

async function transform(content: Locator) {
  return content.evaluate(element => {
    const matrix = new DOMMatrix(getComputedStyle(element).transform);
    return { x: matrix.e, y: matrix.f, scale: Math.hypot(matrix.a, matrix.b) };
  });
}

async function mount(page: Page, options = {}) {
  await page.goto('/examples/panzoom.html');
  await page.evaluate(async settings => {
    const { AirPanzoom } = await import('/src/panzoom.ts');
    const viewport = document.createElement('div');
    viewport.id = 'test-panzoom';
    Object.assign(viewport.style, { position: 'fixed', inset: '20px auto auto 20px',
      width: '300px', height: '240px', zIndex: '50', background: 'white' });
    const content = document.createElement('img');
    content.src = '/photographs/still-water.webp';
    content.alt = 'Test landscape';
    viewport.append(content);
    document.body.append(viewport);
    const events: string[] = [];
    const instance = new AirPanzoom(viewport, { ...settings, on: { '*': (_, name) => { events.push(name); } } });
    (window as TestWindow).panzoomTest = { instance, events };
  }, options);
  await expect.poll(() => page.evaluate(() => (window as TestWindow).panzoomTest?.instance.phase)).toBe('ready');
  const viewport = page.locator('#test-panzoom');
  return { viewport, content: viewport.locator('img') };
}

test('image, named controls, zoom sequence, caption and fullscreen keep working together', async ({ page }) => {
  await page.goto('/examples/panzoom.html');
  const photo = page.locator('#landscape');
  const content = photo.locator('img');
  await expect(content).toBeVisible();
  await expect(page.getByText('Still water · Alpine lake at first light')).toBeVisible();
  await expect.poll(() => content.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await expect(photo.getByRole('button', { name: 'Zoom out' })).toBeDisabled();
  await page.getByRole('button', { name: 'Next zoom level' }).click();
  await expect.poll(async () => (await transform(content)).scale).toBeGreaterThan(1.005);
  const endScale = () => content.evaluate(() => document.querySelector('#image-scale')?.textContent ?? '');
  await expect.poll(endScale).not.toBe('100%');
  await page.getByRole('button', { name: 'Reset view' }).first().click();
  await expect.poll(async () => (await transform(content)).scale).toBe(1);
  const fullscreen = photo.getByRole('button', { name: 'Full screen' });
  await fullscreen.click();
  await expect(fullscreen).toHaveAttribute('aria-pressed', 'true');
  const screen = page.viewportSize()!;
  await expect.poll(async () => (await photo.boundingBox())?.width).toBe(screen.width);
  await page.keyboard.press('Escape');
  await expect(fullscreen).toHaveAttribute('aria-pressed', 'false');
  await expect(fullscreen).toBeFocused();
});

test('Lightbox exposes its independently mounted Panzoom and releases it on close', async ({ page }) => {
  const { content } = await mount(page);
  await page.evaluate(async () => {
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = '/src/lightbox.css';
    const styled = new Promise<void>((resolve, reject) => {
      style.addEventListener('load', () => resolve(), { once: true });
      style.addEventListener('error', () => reject(new Error('Lightbox styles did not load.')), { once: true });
    });
    document.head.append(style);
    await styled;
    const { AirLightbox } = await import('/src/lightbox.ts');
    AirLightbox.show([{ type: 'image', src: '/photographs/first-light.webp', alt: 'Ridge at dawn' }],
      { transition: 'none' });
  });
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('img', { name: 'Ridge at dawn' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Zoom in' }).click();
  const embeddedScale = () => page.evaluate(async () => {
    const { AirLightbox } = await import('/src/lightbox.ts');
    return AirLightbox.getInstance()?.getPanzoom()?.scale;
  });
  await expect.poll(embeddedScale).toBeGreaterThan(1);
  expect((await transform(content)).scale).toBe(1);
  await dialog.getByRole('button', { name: 'Zoom out' }).click();
  await expect.poll(embeddedScale).toBe(1);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(embeddedScale).toBeUndefined();
  await expect(content).toBeVisible();
});

test('desktop click and wheel anchor at the cursor and image moves before release', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Mouse and wheel input');
  const { viewport, content } = await mount(page, { dragFriction: 0, wheel: 'zoom' });
  const box = (await content.boundingBox())!;
  const x = box.x + box.width / 2 + 25;
  const y = box.y + box.height / 2;
  await page.mouse.click(x, y);
  await expect.poll(async () => (await transform(content)).scale).toBeGreaterThan(2);
  await expect.poll(() => page.evaluate(() => (window as TestWindow).panzoomTest!.instance.isResting)).toBe(true);
  const before = await transform(content);
  expect(before.x).toBeCloseTo((1 - before.scale) * 25, 0);
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, -120);
  await expect.poll(async () => (await transform(content)).scale).toBeGreaterThan(before.scale * 1.15);
  await expect.poll(() => page.evaluate(() => (window as TestWindow).panzoomTest!.instance.isResting)).toBe(true);
  const afterWheel = await transform(content);
  expect(afterWheel.x).toBeCloseTo((1 - afterWheel.scale) * 25, 0);
  await page.mouse.down();
  await page.mouse.move(x + 75, y + 32, { steps: 6 });
  const moved = await transform(content);
  expect(moved.x - afterWheel.x).toBeCloseTo(75, 0);
  expect(moved.y - afterWheel.y).toBeCloseTo(32, 0);
  await expect(viewport).toHaveAttribute('data-air-panzoom-active', '');
  await page.mouse.up();
  const events = await page.evaluate(() => (window as TestWindow).panzoomTest!.events);
  for (const event of ['click', 'wheel', 'touchStart', 'touchMove', 'touchEnd']) expect(events).toContain(event);
});

test('touch pinch preserves its off-center midpoint and canceled drag settles inside bounds', async ({ page, context, isMobile }) => {
  test.skip(!isMobile, 'Native touch input');
  const { viewport, content } = await mount(page, { maxScale: 2, panOnlyZoomed: true });
  const box = (await viewport.boundingBox())!;
  const centerX = box.x + box.width / 2 + 18;
  const centerY = box.y + box.height / 2;
  const session = await context.newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart', touchPoints: [{ x: centerX - 30, y: centerY, id: 1 }, { x: centerX + 30, y: centerY, id: 2 }],
  });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove', touchPoints: [{ x: centerX - 60, y: centerY, id: 1 }, { x: centerX + 60, y: centerY, id: 2 }],
  });
  const pinched = await transform(content);
  expect(pinched.scale).toBeCloseTo(2, 1);
  expect(pinched.x).toBeCloseTo(-18, 0);
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(() => page.evaluate(() => (window as TestWindow).panzoomTest!.instance.isResting)).toBe(true);
  await page.evaluate(() => {
    const panzoom = (window as TestWindow).panzoomTest!.instance;
    panzoom.panTo({ x: panzoom.getBounds().x.max, friction: 0 });
  });
  const edge = (await transform(content)).x;
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: centerX, y: centerY }] });
  await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: centerX + 75, y: centerY }] });
  const resisted = (await transform(content)).x;
  expect(resisted).toBeGreaterThan(edge + 2);
  expect(resisted).toBeLessThan(edge + 75);
  await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await expect.poll(async () => (await transform(content)).x).toBeCloseTo(edge, 0);
  const events = await page.evaluate(() => (window as TestWindow).panzoomTest!.events);
  expect(events).not.toContain('decel');
});

test('drag release loses a fraction of its remaining motion on each frame', async ({ page, context, isMobile }) => {
  const { viewport, content } = await mount(page, { maxScale: 8, dragFriction: 0, bounce: false });
  const box = (await viewport.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const session = await context.newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', offset = 0) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + offset, y }] });
  await page.evaluate(() => {
    const state = (window as TestWindow).panzoomTest!;
    state.instance.on('decel', (_, speed) => { state.releaseSpeed = speed.x; });
    state.instance.on('afterTransform', instance => {
      if (state.releaseSpeed) state.coastFrames?.push(instance.state.x);
    });
  });

  for (const [friction, maxVelocity] of [[0.05, 40], [0.25, 10], [0.5, 75]]) {
    await page.evaluate(({ friction, maxVelocity }) => {
      const state = (window as TestWindow).panzoomTest!;
      state.releaseSpeed = 0;
      state.coastFrames = [];
      state.events.length = 0;
      state.instance.options.decelFriction = friction;
      state.instance.options.maxVelocity = maxVelocity;
      state.instance.panTo({ x: 0, y: 0, scale: 8, friction: 0 });
    }, { friction, maxVelocity });
    if (isMobile) await touch('touchStart');
    else {
      await page.mouse.move(x, y);
      await page.mouse.down();
    }
    for (let offset = 15; offset <= 90; offset += 15) {
      if (isMobile) await touch('touchMove', offset);
      else await page.mouse.move(x + offset, y);
    }
    if (isMobile) await touch('touchEnd');
    else await page.mouse.up();

    await expect.poll(() => page.evaluate(() => (window as TestWindow).panzoomTest!.instance.isResting)).toBe(true);
    const { releaseSpeed, coastFrames, events } = await page.evaluate(() => {
      const state = (window as TestWindow).panzoomTest!;
      return { releaseSpeed: state.releaseSpeed!, coastFrames: state.coastFrames!, events: state.events };
    });
    expect(releaseSpeed).toBeGreaterThan(0);
    const step = releaseSpeed * 30;
    const retention = 1 - friction;
    expect(step).toBeLessThanOrEqual(maxVelocity);
    expect(coastFrames[0] - 90).toBeCloseTo(step * retention);
    expect(coastFrames[1] - coastFrames[0]).toBeCloseTo(step * retention ** 2);
    expect((await transform(content)).x - 90).toBeCloseTo(step * retention / friction, 0);
    expect(events.filter(event => ['decel', 'startAnimation', 'endAnimation'].includes(event)))
      .toEqual(['decel', 'startAnimation', 'endAnimation']);
  }

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const limited = await page.evaluate(() => {
    const { instance } = (window as TestWindow).panzoomTest!;
    instance.options.decelFriction = 0.00001;
    instance.options.infinite = true;
    instance.panTo({ x: 0, friction: 0 });
    instance.settle({ x: 0.5, y: 0 });
    return { position: instance.state.x, resting: instance.isResting };
  });
  expect(limited.position).toBeCloseTo(0.5 * 30 * 99);
  expect(limited.resting).toBe(true);
});

test('zero release friction returns only moving axes to center', async ({ page, context, isMobile }) => {
  const { viewport, content } = await mount(page, { maxScale: 8, dragFriction: 0, decelFriction: 0 });
  const box = (await viewport.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const session = await context.newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', dx = 0, dy = 0) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx, y: y + dy }] });

  for (const { vertical, paused } of [{ vertical: 3, paused: false }, { vertical: 30, paused: false }, { vertical: 3, paused: true }]) {
    await page.evaluate(() => (window as TestWindow).panzoomTest!.instance.panTo({ x: 110, y: -55, scale: 6, friction: 0 }));
    if (isMobile) await touch('touchStart');
    else {
      await page.mouse.move(x, y);
      await page.mouse.down();
    }
    for (let step = 1; step <= 6; step++) {
      if (isMobile) await touch('touchMove', step * 15, step * vertical / 6);
      else await page.mouse.move(x + step * 15, y + step * vertical / 6);
    }
    await expect.poll(async () => (await transform(content)).x, { intervals: [8, 16] }).toBeCloseTo(200);
    const held = await transform(content);
    if (paused) await page.waitForTimeout(150);
    if (isMobile) await touch('touchEnd');
    else await page.mouse.up();

    await expect.poll(async () => (await transform(content)).x).toBe(paused ? held.x : 0);
    expect(await transform(content)).toEqual({ x: paused ? held.x : 0, y: vertical === 30 ? 0 : held.y, scale: 6 });
  }
});

test('axis lock, wheel pan, double click, mouse panning and keyboard commands use one transform', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Mouse and keyboard settings');
  const { viewport, content } = await mount(page, {
    click: false, dblClick: 'toggleZoom', lockAxis: 'x', wheel: 'pan', dragFriction: 0,
  });
  const bounds = (await content.boundingBox())!;
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  await page.mouse.click(x, y);
  expect((await transform(content)).scale).toBe(1);
  await page.mouse.dblclick(x, y);
  await expect.poll(async () => (await transform(content)).scale).toBeGreaterThan(2);
  const rest = () => page.evaluate(() => (window as TestWindow).panzoomTest!.instance.isResting);
  await expect.poll(rest).toBe(true);

  await page.mouse.wheel(0, 76);
  await expect.poll(async () => (await transform(content)).y).toBeCloseTo(-76, 0);
  const afterWheel = await transform(content);
  await page.mouse.down();
  await page.mouse.move(x + 95, y + 60, { steps: 6 });
  expect((await transform(content)).y).toBeCloseTo(afterWheel.y);
  expect((await transform(content)).x).toBeGreaterThan(90);
  await page.mouse.up();
  await expect.poll(rest).toBe(true);
  const events = await page.evaluate(() => (window as TestWindow).panzoomTest!.events.slice());
  expect(events).toContain('decel');
  await page.evaluate(() => {
    (window as TestWindow).panzoomTest!.instance.options.panMode = 'mousemove';
  });
  await page.mouse.move(x - 110, y);
  await expect.poll(rest).toBe(true);
  const leftPointer = (await transform(content)).x;
  await page.mouse.move(x + 110, y);
  await expect.poll(async () => (await transform(content)).x).toBeLessThan(leftPointer - 90);
  await viewport.focus();
  await page.keyboard.press('0');
  await expect.poll(async () => (await transform(content)).scale).toBe(1);
  await page.keyboard.press('+');
  await expect.poll(async () => (await transform(content)).scale).toBeCloseTo(1.5, 1);
});

test('unhandled input, portrait resizing, load recovery and externally fitted content stay independent', async ({ page }) => {
  await page.route('**/temporarily-missing.webp', route => route.fulfill({ status: 404 }));
  const { viewport, content } = await mount(page, { touch: false, wheel: false, drag: false, click: false, pinchToZoom: false });
  await viewport.dispatchEvent('click', { clientX: 120, clientY: 120 });
  await viewport.dispatchEvent('wheel', { clientX: 120, clientY: 120, deltaY: -120, cancelable: true });
  expect((await transform(content)).scale).toBe(1);
  const results = await page.evaluate(async () => {
    const { AirPanzoom } = await import('/src/panzoom.ts');
    const { instance, events } = (window as TestWindow).panzoomTest!;
    const owner = document.createElement('div');
    const target = document.createElement('div');
    Object.assign(owner.style, { position: 'fixed', inset: '20px auto auto 20px', width: '210px', height: '290px', zIndex: '20' });
    Object.assign(target.style, { width: '110px', height: '240px', transform: 'translateX(7px)', transformOrigin: 'top left' });
    owner.append(target);
    document.body.append(owner);
    const external = new AirPanzoom(owner, { content: target, fit: 'external', input: false });
    external.setTransform({ x: 23, y: -11, scale: 2 });
    const before = external.state;
    owner.style.width = '200px';
    external.refresh();
    const after = { state: external.state, size: external.getMetrics().content, managed: owner.classList.contains('air-panzoom') };
    external.destroy();
    const original = target.style.transform;

    const canvas = document.createElement('canvas');
    canvas.width = 300;
    canvas.height = 620;
    const portraitLoaded = new Promise<void>(resolve => {
      const afterLoad = () => { instance.off('afterLoad', afterLoad); resolve(); };
      instance.on('afterLoad', afterLoad);
    });
    (instance.content as HTMLImageElement).src = canvas.toDataURL();
    await portraitLoaded;
    const portrait = instance.getMetrics().content;
    instance.viewport.style.width = '194px';
    instance.viewport.style.height = '180px';
    instance.refresh();
    const resized = instance.getMetrics().content;
    const waitForEvent = (name: 'error' | 'afterLoad') => new Promise<void>(resolve => {
      const settle = () => { instance.off(name, settle); resolve(); };
      instance.on(name, settle);
    });
    const error = waitForEvent('error');
    (instance.content as HTMLImageElement).src = '/temporarily-missing.webp';
    await error;
    const failed = instance.phase;
    const recovery = waitForEvent('afterLoad');
    (instance.content as HTMLImageElement).src = '/photographs/first-light.webp';
    await recovery;
    return { before, after, original, portrait, resized, failed, final: instance.phase, events };
  });
  expect(results.after).toMatchObject({
    state: results.before, size: { width: 110, height: 240 }, managed: false,
  });
  expect(results.original).toBe('translateX(7px)');
  expect(results.portrait.height).toBeGreaterThan(results.portrait.width);
  expect(results.resized.height).toBeLessThan(results.portrait.height);
  expect(results.failed).toBe('error');
  expect(results.final).toBe('ready');
  expect(results.events).toEqual(expect.arrayContaining(['beforeLoad', 'error', 'afterLoad']));
});

test('HTML controls remain interactive and pins track source points through gestures, transformations and resize', async ({ page, context, isMobile }) => {
  await page.goto('/examples/panzoom.html');
  const plan = page.locator('#plan');
  await plan.scrollIntoViewIfNeeded();
  await plan.getByRole('button', { name: 'Entrance' }).click();
  await expect(page.locator('#floor-details')).toHaveText('Entrance · A step-free route from the street.');
  const pin = page.locator('#reading-pin');
  await pin.click();
  await expect(page.locator('#floor-details')).toHaveText('Reading room · Open shelves and space for quiet study.');
  const verifyPin = () => plan.evaluate(surface => {
    const content = surface.querySelector<HTMLElement>('[data-air-panzoom-content]')!;
    const pinElement = surface.querySelector<HTMLElement>('#reading-pin')!;
    const width = Number.parseFloat(content.style.width);
    const height = Number.parseFloat(content.style.height);
    const bounds = content.getBoundingClientRect();
    const matrix = new DOMMatrix(getComputedStyle(content).transform);
    const point = matrix.transformPoint({ x: width * (0.35 - 0.5), y: height * (0.28 - 0.5) });
    const pinBounds = pinElement.getBoundingClientRect();
    const x = pinBounds.left + pinBounds.width / 2 - (bounds.left + bounds.width / 2 - matrix.e + point.x);
    const y = pinBounds.top + pinBounds.height / 2 - (bounds.top + bounds.height / 2 - matrix.f + point.y);
    return Math.hypot(x, y);
  });
  await plan.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect.poll(async () => (await transform(plan.locator('[data-air-panzoom-content]'))).scale).toBeCloseTo(1.5, 1);
  const bounds = (await plan.boundingBox())!;
  const x = bounds.x + bounds.width * 0.53;
  const y = bounds.y + bounds.height / 2;
  if (isMobile) {
    const touch = await context.newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart', touchPoints: [{ x: x - 27, y, id: 1 }, { x: x + 27, y, id: 2 }],
    });
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ x: x - 40, y, id: 1 }, { x: x + 40, y, id: 2 }],
    });
    await expect.poll(verifyPin).toBeLessThan(2);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 54, y + 25, { steps: 6 });
    await expect.poll(verifyPin).toBeLessThan(2);
    await page.mouse.up();
  }
  for (const name of ['Rotate right', 'Mirror horizontally', 'Zoom and rotate', 'Reset view']) {
    await plan.getByRole('button', { name, exact: true }).click();
    await expect.poll(verifyPin).toBeLessThan(2);
  }
  await plan.evaluate(el => { el.style.width = '80%'; });
  await expect.poll(verifyPin).toBeLessThan(2);
});

test('axis fit follows the original image axes after a quarter turn', async ({ page }) => {
  const { viewport, content } = await mount(page, {
    friction: 0, toolbar: { display: ['rotateCW', 'fitX', 'fitY', 'zoomToCover'] },
  });
  const { width, height } = await viewport.evaluate(el => ({ width: el.clientWidth, height: el.clientHeight }));
  await viewport.getByRole('button', { name: 'Rotate right' }).click();

  await viewport.getByRole('button', { name: 'Fit width' }).click();
  expect((await content.boundingBox())!.height).toBeCloseTo(width, 0);

  await viewport.getByRole('button', { name: 'Fit height' }).click();
  expect((await content.boundingBox())!.width).toBeCloseTo(height, 0);

  await viewport.getByRole('button', { name: 'Cover view' }).click();
  expect((await content.boundingBox())!.width).toBeCloseTo(width, 0);
});

test('metrics, zoom levels, animation interruption and destroy expose consistent state', async ({ page }) => {
  const { viewport } = await mount(page, { minScale: 0.8, maxScale: 2, friction: 0.83 });
  const results = await page.evaluate(async () => {
    const { instance, events } = (window as TestWindow).panzoomTest!;
    const metrics = instance.getMetrics();
    instance.zoomToFull({ friction: 0 });
    const full = instance.scale * metrics.content.width;
    instance.zoomToCover({ friction: 0 });
    const cover = instance.contentRect.height;
    instance.zoomToMax({ friction: 0 });
    const max = instance.scale;
    instance.fitX({ friction: 0 });
    const width = instance.contentRect.width;
    instance.fitY({ friction: 0 });
    const height = instance.contentRect.height;
    instance.applyChange({ scale: 1.5, angle: 90, flipX: true, flipY: true, friction: 0 });
    const flipped = instance.state;
    const point = { x: 28, y: 29 };
    const inverse = instance.viewportToContent(instance.contentToViewport(point));
    instance.reset(0);
    instance.flipX();
    for (let frame = 0; frame < 3; frame++) await new Promise(resolve => requestAnimationFrame(resolve));
    const intermediateFlip = instance.getMatrix().a;
    instance.stop('target');
    const finishedFlip = instance.getMatrix().a;
    instance.reset(0);
    instance.zoomToMax();
    const started = instance.isAnimating;
    instance.stop('current');
    const interruptedScale = instance.scale;
    instance.destroy();
    const savedLength = events.length;
    instance.setTransform({ scale: 5 });
    instance.content.dispatchEvent(new Event('load'));
    instance.viewport.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true }));
    return {
      metrics, full, cover, max, width, height, flipped, inverse, intermediateFlip, finishedFlip,
      started, interruptedScale, events,
      restoredTransform: instance.content.style.transform,
      noEventsAfterDestroy: events.length === savedLength,
    };
  });
  expect(results.full).toBeCloseTo(results.metrics.original.width, -1);
  expect(results.cover).toBeCloseTo(results.metrics.viewport.height, 0);
  expect(results.max).toBeGreaterThan(results.full / results.metrics.content.width);
  expect(results.width).toBeCloseTo(results.metrics.viewport.width, 0);
  expect(results.height).toBeCloseTo(results.metrics.viewport.height, 0);
  expect(results.flipped).toMatchObject({ angle: 90, flipX: true, flipY: true });
  expect(results.inverse.x).toBeCloseTo(28);
  expect(results.inverse.y).toBeCloseTo(29);
  expect(results.intermediateFlip).toBeGreaterThan(-1);
  expect(results.intermediateFlip).toBeLessThan(1);
  expect(results.finishedFlip).toBe(-1);
  expect(results.started).toBe(true);
  expect(results.interruptedScale).toBe(1);
  expect(results.events).toEqual(expect.arrayContaining(['ready', 'afterLoad', 'refresh', 'startAnimation',
    'endAnimation', 'beforeTransform', 'afterTransform', 'destroy']));
  expect(results.noEventsAfterDestroy).toBe(true);
  expect(results.restoredTransform).toBe('');
  await expect(viewport).not.toHaveAttribute('tabindex');
});
