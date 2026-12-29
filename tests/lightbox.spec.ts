import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

const activeImage = '.air-slide[data-current] img';
const track = '.air-track';

test('a later matching binding takes priority and detaching it restores the general binding', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    const root = document.createElement('section');
    root.id = 'gallery-bindings-example';
    root.innerHTML = '<button type="button">Detach the adaptation</button><a href="/photographs/still-water.webp" data-air-lightbox="lake">Lake photograph</a>';
    document.body.append(root);
    AirLightbox.bind(root, 'a', { labels: { viewer: 'General viewer' } });
    const detach = AirLightbox.bind(root, '[data-air-lightbox="lake"]', { labels: { viewer: 'Lake viewer' } });
    root.querySelector('button')!.addEventListener('click', detach);
  });
  const trigger = page.getByRole('link', { name: 'Lake photograph' });
  await trigger.click();
  await expect(page.getByRole('dialog', { name: 'Lake viewer' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();

  await page.getByRole('button', { name: 'Detach the adaptation' }).click();
  await trigger.click();
  await expect(page.getByRole('dialog', { name: 'General viewer' })).toBeVisible();
});

test('gallery binding can group by another attribute, group all matches or open each separately', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    const root = document.createElement('section');
    root.innerHTML = ['By series', 'All photographs', 'Separate photographs'].map(mode => `<div data-mode="${mode}">
      <a href="/photographs/first-light.webp" data-air-lightbox="default" data-series="lake">${mode} A</a>
      <a href="/photographs/still-water.webp" data-air-lightbox="default" data-series="lake">${mode} B</a>
      <a href="/photographs/low-cloud.webp" data-air-lightbox="default" data-series="cloud">${mode} C</a>
    </div>`).join('');
    document.body.append(root);
    AirLightbox.bind(root.querySelector<HTMLElement>('[data-mode="By series"]')!, 'a', { groupAttr: 'data-series' });
    AirLightbox.bind(root.querySelector<HTMLElement>('[data-mode="All photographs"]')!, 'a', { groupAll: true });
    AirLightbox.bind(root.querySelector<HTMLElement>('[data-mode="Separate photographs"]')!, 'a', { groupAttr: false });
  });
  const dialog = page.getByRole('dialog');
  const count = dialog.locator('.air-count');
  for (const [mode, total] of [['By series', '2 / 2'], ['All photographs', '2 / 3']] as const) {
    await page.getByRole('link', { name: `${mode} B` }).click();
    await expect(count).toHaveText(total);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  }
  await page.getByRole('link', { name: 'Separate photographs B' }).click();
  await expect(dialog).toHaveAttribute('aria-label', 'Image viewer');
  await expect(count).toBeHidden();
});

test('DOM-based launch preserves order, honors selector overrides and can open an empty viewer', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    const root = document.createElement('section');
    root.id = 'gallery-launch-example';
    root.innerHTML = `<a href="/photographs/first-light.webp" data-air-caption="First light">First light</a>
      <a href="/photographs/still-water.webp" data-air-caption="Still water">Still water</a>
      <button type="button" data-launch="bound">Open from binding</button>
      <button type="button" data-launch="ordered">Open in reverse order</button>
      <button type="button" data-launch="empty">Open from an empty selector</button>`;
    document.body.append(root);
    AirLightbox.bind('#gallery-launch-example a', { groupAttr: false, startIndex: 1, labels: { gallery: 'Saved gallery' } });
    root.querySelector('[data-launch="bound"]')!.addEventListener('click', () => {
      AirLightbox.fromSelector('#gallery-launch-example a', { startIndex: 0 });
    });
    root.querySelector('[data-launch="ordered"]')!.addEventListener('click', () => {
      AirLightbox.fromNodes([...root.querySelectorAll('a')].reverse());
    });
    root.querySelector('[data-launch="empty"]')!.addEventListener('click', () => {
      AirLightbox.fromSelector(root, '.unmatched-example');
    });
  });

  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Open from binding' }).click();
  await expect(dialog).toHaveAttribute('aria-label', 'Saved gallery');
  await expect(dialog.locator('.air-count')).toHaveText('1 / 2');
  await expect(dialog.locator('.air-caption:visible, .air-slide[data-current] .air-slide-caption:visible')).toHaveText('First light');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  await page.getByRole('button', { name: 'Open in reverse order' }).click();
  await expect(dialog.locator('.air-caption:visible, .air-slide[data-current] .air-slide-caption:visible')).toHaveText('Still water');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  const empty = page.getByRole('button', { name: 'Open from an empty selector' });
  await empty.click();
  await expect(dialog.getByRole('status')).toHaveText('No content to display.');
  await expect(dialog.getByRole('button', { name: 'Next image' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(empty).toBeFocused();
  await expect(dialog).toHaveCount(0);
});

test('a gallery cover opens the requested slide and returns focus to its thumbnail', async ({ page }) => {
  await page.goto('/v/0.1.6/demos/photos/');
  const cover = page.getByRole('link', { name: 'Open from the cover' });
  await cover.evaluate(element => { element.dataset.airIndex = '1'; });
  await cover.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.air-count')).toHaveText('2 / 3');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-air-lightbox="field"]').nth(1)).toBeFocused();
});

test('a shared caption updates with navigation and authored HTML captions retain markup', async ({ page }) => {
  await page.goto('/v/0.1.6/demos/photos/');
  const shared = page.getByRole('button', { name: 'Use a shared caption', exact: true });
  const dialog = page.getByRole('dialog');
  const caption = dialog.locator('.air-caption:visible, .air-slide[data-current] .air-slide-caption:visible');
  await shared.click();
  await expect(dialog.locator('.air-footer .air-caption')).toHaveText('Alpine field study · 1 of 4');
  await expect(caption).toHaveText('Alpine field study · 1 of 4');
  await dialog.getByRole('button', { name: 'Next image' }).click();
  await expect(caption).toHaveText('Alpine field study · 2 of 4');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  await page.locator('[data-air-lightbox="field"]').first().click();
  await expect(caption.locator('strong')).toHaveText('Still water');
  await expect(caption.locator('br')).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Next image' }).click();
  await expect(caption).toHaveText('First light');
  await expect(caption.locator('strong')).toHaveCount(0);
});

test('a portrait fits above a long caption and the thumbnail strip', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    const portrait = '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="1040"><rect width="480" height="1040" fill="slategray"/></svg>';
    const src = `data:image/svg+xml,${encodeURIComponent(portrait)}`;
    const captionHtml = `<strong>Alpine notes</strong><br>${'An observation next to the water. '.repeat(16)}`;
    AirLightbox.show([{ src, captionHtml }, { src }], { transition: 'none' });
  });
  const dialog = page.getByRole('dialog');
  await dialog.locator(activeImage).evaluate((image: HTMLImageElement) => image.decode());
  await expect(dialog.getByRole('group', { name: 'Image thumbnails' })).toBeVisible();
  await expect.poll(() => dialog.evaluate(element => {
    const image = element.querySelector('.air-slide[data-current] img')!.getBoundingClientRect();
    const caption = (element.hasAttribute('data-common-caption')
      ? element.querySelector('.air-caption') : element.querySelector('.air-slide[data-current] .air-slide-caption'))!.getBoundingClientRect();
    return image.bottom - caption.top;
  })).toBeLessThan(1);
  const scrollable = dialog.getByRole('region', { name: 'Caption', exact: true });
  await expect(scrollable).toHaveAttribute('tabindex', '0');
  await scrollable.focus();
  await page.keyboard.press('PageDown');
  await expect.poll(() => scrollable.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  await expect(dialog.locator('.air-count')).toHaveText('1 / 2');
});

test('individual captions follow neighboring photos during a held swipe', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    AirLightbox.show([
      { src: '/photographs/still-water.webp', caption: 'Current caption' },
      { src: '/photographs/first-light.webp', captionHtml: '<strong>Neighbor caption</strong>' },
    ], { compact: false, loop: false, transition: 'none' });
  });
  const viewer = page.getByRole('dialog');
  const caption = viewer.locator('.air-slide-caption', { hasText: 'Neighbor caption' });
  const photo = viewer.locator(activeImage);
  const viewport = page.viewportSize()!;
  await photo.evaluate((image: HTMLImageElement) => image.decode());
  await expect(caption.locator('strong')).toHaveText('Neighbor caption');
  const frame = (await photo.boundingBox())!;
  const start = Math.min(frame.x + frame.width * 0.94, viewport.width * 0.88);
  const y = frame.y + frame.height / 2;
  await page.mouse.move(start, y);
  await page.mouse.down();
  await page.mouse.move(start - viewport.width * 0.65, y, { steps: 7 });
  await expect(viewer.locator('.air-count')).toHaveText('1 / 2');
  await expect(caption).toBeInViewport();
  const layout = await caption.evaluate(element => {
    const slide = element.closest('.air-slide')!;
    const image = slide.querySelector('img')!.getBoundingClientRect();
    const label = element.getBoundingClientRect();
    return {
      overlap: image.bottom - label.top,
      offset: label.left + label.width / 2 - (image.left + image.width / 2),
      bottom: slide.getBoundingClientRect().bottom - label.bottom,
    };
  });
  expect(layout.overlap).toBeLessThanOrEqual(1);
  expect(Math.abs(layout.offset)).toBeLessThan(1);
  expect(Math.abs(layout.bottom)).toBeLessThan(1);
  await page.mouse.move(start, y, { steps: 6 });
  await page.mouse.up();
  await expect(viewer.locator('.air-count')).toHaveText('1 / 2');
  await expect(caption).not.toBeInViewport();
});

test('the common caption keeps its host and clears a slide with a disabled caption', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    const src = '/photographs/still-water.webp';
    const viewer = AirLightbox.show([
      { src, caption: 'Original label' },
      { src },
      { src, caption: false },
    ], {
      commonCaption: true, transition: 'none', slideTransition: 'none',
      caption: (item, index, instance) => {
        if (item.caption === false) return false;
        const label = document.createElement('strong');
        label.textContent = `${index + 1} of ${instance.items.length}`;
        return label;
      },
    });
    await new Promise<void>(resolve => viewer.addEventListener('opened', () => resolve(), { once: true }));
    const caption = viewer.dialog.querySelector('.air-caption')!;
    const first = caption.textContent;
    viewer.next();
    const sameHost = viewer.dialog.querySelector('.air-caption') === caption;
    const second = caption.querySelector('strong')?.textContent;
    viewer.next();
    return { first, sameHost, second, fading: caption.getAnimations().length > 0, textWhileFading: caption.textContent };
  });
  expect(result).toEqual({ first: '1 of 3', sameHost: true, second: '2 of 3', fading: true, textWhileFading: '2 of 3' });
  await expect(page.getByRole('dialog').locator('.air-caption')).toHaveText('');
});

test('viewer settings stay aligned and clickable when the fields reflow', async ({ page }, testInfo) => {
  await page.goto('/');
  const settings = page.getByRole('form', { name: 'Viewer settings' });
  await expect(settings.locator('.site-select > select')).toHaveCount(3);
  const widths = testInfo.project.name === 'desktop' ? [1440, 1213, 1001, 1000, 861, 860] : [390, 366, 365, 320];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    const layout = await settings.evaluate(async form => {
      await document.fonts.ready;
      form.scrollIntoView({ block: 'center', behavior: 'instant' });
      const center = (rect: DOMRect) => rect.top + rect.height / 2;
      const groups = [...form.querySelectorAll('.settings-fields > *')];
      return {
        form: form.getBoundingClientRect().toJSON(),
        heading: form.querySelector('h2')!.getBoundingClientRect().toJSON(),
        backdrop: form.querySelector('.backdrop-setting span')!.getBoundingClientRect().toJSON(),
        radio: form.querySelector('.backdrop-setting label')!.getBoundingClientRect().toJSON(),
        documentWidth: document.documentElement.scrollWidth,
        fields: groups.map(group => {
          const field = group.querySelector('select, input')!;
          const rect = field.getBoundingClientRect();
          const style = getComputedStyle(field);
          const label = group.matches('label') ? group : group.querySelector('label')!;
          const labelText = [...label.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())!;
          const textRange = document.createRange();
          textRange.selectNode(labelText);
          const labelStyle = getComputedStyle(label);
          return {
            group: group.getBoundingClientRect().toJSON(),
            fieldCenter: center(rect),
            labelCenter: center(textRange.getBoundingClientRect()),
            iconCenter: center(group.querySelector('.site-icon')!.getBoundingClientRect()),
            hit: document.elementFromPoint(rect.left + rect.width / 2, center(rect)) === field,
            appearance: style.appearance,
            alignment: style.alignItems,
            balancedPadding: style.paddingBlockStart === style.paddingBlockEnd,
            matchingTextMetrics: style.fontSize === labelStyle.fontSize && style.lineHeight === labelStyle.lineHeight,
            isSelect: field.matches('select'),
          };
        }),
      };
    });
    expect(layout.documentWidth).toBeLessThanOrEqual(width);
    for (const field of layout.fields) {
      expect(field.hit).toBe(true);
      expect(field.group.height).toBeGreaterThanOrEqual(44);
      expect(field.group.left).toBeGreaterThanOrEqual(layout.form.left);
      expect(field.group.right).toBeLessThanOrEqual(layout.form.right);
      expect(Math.abs(field.iconCenter - field.fieldCenter)).toBeLessThan(1);
      if (width > 860) expect(Math.abs(field.labelCenter - field.fieldCenter)).toBeLessThan(1);
      if (field.isSelect) {
        expect(field.balancedPadding).toBe(true);
        expect(field.matchingTextMetrics).toBe(true);
      }
      if (field.appearance === 'base-select') expect(field.alignment).toBe('center');
    }

    const rows = new Set(layout.fields.map(field => Math.round(field.fieldCenter)));
    expect(rows.size).toBe(width > 860 ? 1 : width > 365 ? 2 : 4);
    expect(layout.heading.bottom).toBeLessThan(layout.fields[0].group.top);
    if (width >= 1210) {
      expect(layout.backdrop.top).toBeCloseTo(layout.heading.top, 0);
      expect(layout.radio.y + layout.radio.height / 2).toBeCloseTo(layout.fields[0].fieldCenter, 0);
    } else {
      expect(layout.backdrop.top).toBeGreaterThan(layout.fields.at(-1)!.group.bottom);
    }

    const fieldPositions = () => settings.locator('select').evaluateAll(fields =>
      fields.map(field => field.getBoundingClientRect().toJSON()),
    );
    const positions = await fieldPositions();
    const opening = settings.getByRole('combobox', { name: 'Open and close' });
    const slides = settings.getByRole('combobox', { name: 'Slide effect' });
    await opening.selectOption('fade');
    await slides.selectOption('crossfade');
    expect(await fieldPositions()).toEqual(positions);
    await opening.selectOption('zoom');
    await slides.selectOption('slide');
  }

  await page.keyboard.press('Tab');
  const opening = settings.getByRole('combobox', { name: 'Open and close' });
  await opening.focus();
  await expect(opening).toHaveCSS('outline-offset', '-3px');
  await page.keyboard.press('Tab');
  const toolbar = settings.getByRole('checkbox', { name: 'Toolbar' });
  await expect(toolbar).toBeFocused();
  await expect(toolbar).toHaveCSS('outline-offset', '-3px');
});

test('wheel configuration can be canceled and thumbnails navigate independently', async ({ page }) => {
  await page.goto('/');
  await page.clock.install();
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    AirLightbox.show([
      { src: '/photographs/still-water.webp' },
      { src: '/photographs/first-light.webp' },
      { src: '/photographs/last-light.webp' },
    ], {
      startIndex: 1, transition: 'none', slideTransition: 'none', idle: false,
      wheel: (_viewer, event) => event.shiftKey ? 'slide' : false,
      on: {
        wheel: event => {
          const input = (event as CustomEvent<WheelEvent>).detail;
          if (input.altKey) input.preventDefault();
          if (input.ctrlKey) event.preventDefault();
        },
      },
    });
  });
  const viewer = page.getByRole('dialog');
  await expect(viewer).not.toHaveAttribute('data-animating');
  const count = viewer.locator('.air-count');
  const frame = viewer.locator('.air-slide[data-current]');
  const close = viewer.getByRole('button', { name: 'Close viewer' });
  const dispatch = (target: Locator, options: WheelEventInit = {}) =>
    target.dispatchEvent('wheel', { bubbles: true, cancelable: true, deltaY: 100, ...options });

  await dispatch(close, { shiftKey: true });
  await dispatch(frame, { shiftKey: true, altKey: true });
  await dispatch(frame, { shiftKey: true, ctrlKey: true });
  await dispatch(frame);
  await expect(count).toHaveText('2 / 3');
  await dispatch(frame, { shiftKey: true });
  await expect(count).toHaveText('3 / 3');

  await page.clock.runFor(270);
  const thumb = viewer.getByRole('group', { name: 'Image thumbnails' }).getByRole('button').first();
  await dispatch(thumb, { deltaX: -100, deltaY: 10 });
  await expect(count).toHaveText('2 / 3');
});

test('the wheel can zoom and pan the selected photo without changing slides', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    AirLightbox.show([{ src: '/photographs/still-water.webp' }, { src: '/photographs/first-light.webp' }], {
      transition: 'none', idle: false, wheel: (_viewer, event) => event.shiftKey ? 'pan' : 'zoom',
    });
  });
  const viewer = page.getByRole('dialog');
  await expect(viewer).not.toHaveAttribute('data-animating');
  const image = viewer.locator(activeImage);
  await image.evaluate((element: HTMLImageElement) => element.decode());
  const fit = (await image.boundingBox())!;
  const center = { clientX: fit.x + fit.width / 2, clientY: fit.y + fit.height / 2 };
  await image.dispatchEvent('wheel', { ...center, bubbles: true, cancelable: true, deltaY: -350 });
  const maximum = await image.evaluate((img: HTMLImageElement) => img.naturalWidth * 4);
  await expect.poll(async () => (await image.boundingBox())!.width).toBeCloseTo(Math.min(fit.width * Math.exp(1.05), maximum), 0);
  const zoomed = (await image.boundingBox())!;
  expect(zoomed.width).toBeGreaterThan(fit.width * 2);

  await image.dispatchEvent('wheel', { ...center, bubbles: true, cancelable: true, shiftKey: true, deltaX: 70 });
  const panned = (await image.boundingBox())!;
  expect(Math.abs(panned.width - zoomed.width)).toBeLessThan(1);
  expect(zoomed.x - panned.x).toBeCloseTo(140);
  await expect(viewer.locator('.air-count')).toHaveText('1 / 2');
});

test('a custom Panzoom reset updates the viewer control and the next zoom', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/v/0.1.6/demos/gestures/');
  await page.locator('a[data-air-lightbox]').first().click();
  const viewer = page.getByRole('dialog');
  const image = viewer.locator(activeImage);
  await image.evaluate((element: HTMLImageElement) => element.decode());

  const zoomIn = viewer.getByRole('button', { name: 'Zoom in' });
  const zoomOut = viewer.getByRole('button', { name: 'Zoom out' });
  await zoomIn.click();
  await expect(image).toHaveAttribute('data-zoomed');
  await expect(zoomOut).toHaveAttribute('aria-pressed', 'true');

  await viewer.getByRole('button', { name: 'Reset view' }).click();
  await expect(image).not.toHaveAttribute('data-zoomed');
  await expect(zoomIn).toHaveAttribute('aria-pressed', 'false');
  await zoomIn.click();
  await expect(image).toHaveAttribute('data-zoomed');
  await expect(zoomOut).toHaveAttribute('aria-pressed', 'true');
});

test('photo click cycles through fit, original size and maximum zoom', async ({ page, isMobile }) => {
  await page.goto('/v/0.1.6/demos/gestures/');
  await page.getByRole('combobox', { name: 'Photo click' }).selectOption('iterateZoom');
  await page.locator('#live-example a[data-air-lightbox]').first().click();
  const viewer = page.getByRole('dialog');
  const image = viewer.locator(activeImage);
  const original = await image.evaluate(async (element: HTMLImageElement) => {
    await element.decode();
    return element.naturalWidth;
  });
  await expect(viewer).not.toHaveAttribute('data-animating');
  const initial = (await image.boundingBox())!.width;
  const maximum = Math.max(original * 2, initial);
  const press = () => isMobile ? image.tap() : image.click();
  const widthDifference = (expected: number) => async () => Math.abs((await image.boundingBox())!.width - expected);

  if (original > initial + 1) {
    await press();
    await expect.poll(widthDifference(original)).toBeLessThan(3);
  }
  await press();
  await expect.poll(widthDifference(maximum)).toBeLessThan(3);
  await press();
  await expect.poll(widthDifference(initial)).toBeLessThan(1);
});

test('mouse clicks zoom an image in a compact viewer', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The touch profile uses taps for the idle controls.');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('#single-example .photo').click();
  const viewer = page.getByRole('dialog');
  const image = viewer.locator(activeImage);
  await expect(viewer).toHaveAttribute('data-compact');
  await expect(viewer).not.toHaveAttribute('data-animating');

  await image.click();
  await expect(image).toHaveAttribute('data-zoomed');
  await image.click();
  await expect(image).not.toHaveAttribute('data-zoomed');
});

test('default photo zoom remains visible when the image almost fits at original size', async ({ page, isMobile }) => {
  test.skip(isMobile, 'This viewport and click use the mouse profile.');
  await page.setViewportSize({ width: 1440, height: 638 });
  await page.goto('/');
  await page.locator('#single-example .photo').click();
  const viewer = page.getByRole('dialog');
  const image = viewer.locator(activeImage);
  await expect(viewer).not.toHaveAttribute('data-animating');
  const initial = await image.evaluate(async (element: HTMLImageElement) => {
    await element.decode();
    return { fitted: element.getBoundingClientRect().width, original: element.naturalWidth };
  });
  expect(initial.fitted).toBeLessThan(initial.original);
  expect(initial.original - initial.fitted).toBeLessThan(20);

  await image.click();
  await expect.poll(async () => (await image.boundingBox())!.width).toBeGreaterThan(initial.fitted * 1.5);
});

test('named initial size is visible at reveal and applies only to the opening photo', async ({ page }) => {
  await page.goto('/');
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/opening-photo.svg', async route => {
    await pending;
    await route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="1600"><rect width="100%" height="100%" fill="slategray"/></svg>',
    });
  });
  try {
    await page.evaluate(async () => {
      const entry = '/src/lightbox.ts';
      const { AirLightbox } = await import(entry);
      const thumb = document.createElement('img');
      thumb.src = '/photographs/still-water-small.webp';
      thumb.style.cssText = 'position:fixed;top:80px;left:40px;width:144px';
      document.body.append(thumb);
      await thumb.decode();
      const neighbor = '<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="1600"><rect width="100%" height="100%" fill="steelblue"/></svg>';
      const adjacentPhoto = `data:image/svg+xml,${encodeURIComponent(neighbor)}`;
      const viewer = AirLightbox.show([
        { src: adjacentPhoto },
        { src: '/opening-photo.svg', thumbnail: thumb },
        { src: adjacentPhoto },
      ], {
        startIndex: 1, initialSize: 'max', initialScale: 1.5, panzoom: { maxScale: 2 },
        slideTransition: 'none', idle: false,
        on: {
          reveal: (event: Event) => {
            const detail = (event as CustomEvent<{ content: HTMLElement; index: number; current: boolean }>).detail;
            if (detail.current && detail.index === 1) viewer.dialog.dataset.revealWidth = String(Math.round(detail.content.getBoundingClientRect().width));
          },
        },
      });
    });
    const viewer = page.getByRole('dialog');
    await expect(viewer.getByRole('status')).toHaveText('Loading…');
    release();
    await expect(viewer).toHaveAttribute('data-reveal-width', '4800');
    await expect(viewer).not.toHaveAttribute('data-animating');

    const count = viewer.locator('.air-count');
    const image = viewer.locator(activeImage);
    const currentScale = () => image.evaluate(element => new DOMMatrix(getComputedStyle(element).transform).a);
    await expect.poll(async () => Math.round((await image.boundingBox())!.width)).toBe(4800);
    await page.keyboard.press('ArrowRight');
    await expect(count).toHaveText('3 / 3');
    await expect.poll(currentScale).toBeCloseTo(1.5);
    await page.keyboard.press('ArrowLeft');
    await expect(count).toHaveText('2 / 3');
    await expect.poll(currentScale).toBeCloseTo(1.5);
  } finally { release(); }
});

test('named original and maximum sizes use the original pixels even when fit is larger', async ({ page }) => {
  await page.goto('/v/0.1.6/demos/gestures/');
  const initialSize = page.getByRole('combobox', { name: 'Initial size' });
  const first = page.locator('#live-example a[data-air-lightbox]').first();
  const viewer = page.getByRole('dialog');
  for (const [mode, multiplier] of [['full', 1], ['max', 2]] as const) {
    await initialSize.selectOption(mode);
    await first.click();
    const image = viewer.locator(activeImage);
    const naturalWidth = await image.evaluate(async (element: HTMLImageElement) => {
      await element.decode();
      return element.naturalWidth;
    });
    await expect(viewer).not.toHaveAttribute('data-animating');
    await expect.poll(async () => Math.round((await image.boundingBox())!.width)).toBe(naturalWidth * multiplier);
    await page.keyboard.press('Escape');
    await expect(viewer).toHaveCount(0);
  }
});

test('photo click callbacks, double-click and backdrop resolve distinct actions', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    AirLightbox.show([
      { src: '/photographs/still-water.webp' },
      { src: '/photographs/first-light.webp' },
      { src: '/photographs/last-light.webp' },
    ], {
      startIndex: 1, transition: 'none', slideTransition: 'none', compact: false, idle: false,
      contentClick: () => 'next', contentDblClick: 'previous', backdropClick: () => 'prev',
    });
  });
  const viewer = page.getByRole('dialog');
  const image = viewer.locator(activeImage);
  const count = viewer.locator('.air-count');
  await image.evaluate((element: HTMLImageElement) => element.decode());

  await image.dblclick();
  await expect(count).toHaveText('1 / 3');
  await image.click();
  await expect(count).toHaveText('2 / 3');
  await viewer.locator('.air-stage').click({ position: { x: 2, y: 4 } });
  await expect(count).toHaveText('1 / 3');
});

test('image protection applies to the gallery with a per-link override', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    const root = document.createElement('div');
    root.innerHTML = '<a href="/photographs/still-water.webp" data-air-lightbox="protection">Protected image</a><a href="/photographs/first-light.webp" data-air-lightbox="protection" data-air-protected="false">Downloadable image</a>';
    document.body.prepend(root);
    AirLightbox.bind(root, 'a', {
      transition: 'none', slideTransition: 'none', protectedImages: true,
      toolbar: { end: ['download', 'close'] },
    });
  });
  await page.getByRole('link', { name: 'Protected image' }).first().click();
  const viewer = page.getByRole('dialog');
  const image = viewer.locator(activeImage);
  const download = viewer.getByRole('button', { name: 'Download image' });
  const canOpenMenu = () => image.evaluate(element => element.dispatchEvent(new MouseEvent('contextmenu', { cancelable: true })));
  await expect(image).toHaveAttribute('data-protected');
  expect(await canOpenMenu()).toBe(false);
  await expect(download).toBeHidden();

  await page.keyboard.press('ArrowRight');
  await expect(image).not.toHaveAttribute('data-protected');
  expect(await canOpenMenu()).toBe(true);
  await expect(download).toBeVisible();
});

async function open(page: Page, gallery = true): Promise<Locator> {
  await page.goto('/');
  await page.locator(gallery ? '#gallery-example a' : '#single-example a').first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  expect((await dialog.boundingBox())!.width).toBe(page.viewportSize()!.width);
  await expect(dialog).not.toHaveAttribute('data-animating');
  await expect.poll(() => dialog.locator(activeImage).evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  return dialog;
}

async function horizontalOffset(dialog: Locator): Promise<number> {
  return dialog.locator(track).evaluate(element => new DOMMatrix(getComputedStyle(element).transform).m41);
}

test('one image opens from its launcher and returns keyboard focus', async ({ page }) => {
  await page.goto('/');
  const launcher = page.locator('#single-example a');
  await launcher.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Image viewer' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Next image' })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Close viewer' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Zoom in' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Close viewer' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(launcher).toBeFocused();
});

test('focus stays with the gallery if its original thumbnail disappears', async ({ page }) => {
  await page.goto('/');
  const first = page.locator('#gallery-example a').first();
  const launcher = page.locator('#gallery-example a').nth(1);
  await launcher.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).not.toHaveAttribute('data-animating');
  await launcher.evaluate(element => element.remove());
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(first).toBeFocused();
});

test('a live horizontal drag reveals both neighbors, cancels and then advances', async ({ page }) => {
  const dialog = await open(page);
  const image = (await dialog.locator(activeImage).boundingBox())!;
  const viewport = page.viewportSize()!;
  const centerX = viewport.width / 2;
  const centerY = image.y + image.height / 2;
  const distance = Math.min(290, viewport.width * .42);
  const rail = dialog.getByRole('group', { name: 'Image thumbnails' });
  const thumbnails = () => rail.getByRole('button').evaluateAll(buttons =>
    buttons.map(button => button.getBoundingClientRect().width));
  const initialWidths = await thumbnails();
  await page.mouse.move(centerX, centerY);
  await page.mouse.down();
  for (const fraction of [.25, .5, .75]) {
    await page.mouse.move(centerX - distance * fraction, centerY, { steps: 4 });
    expect(await horizontalOffset(dialog)).toBeCloseTo(-distance * fraction, -1);
  }
  const next = dialog.locator('[data-air-index="1"] img');
  expect((await next.boundingBox())!.x).toBeLessThan(viewport.width);
  const widthsWhileDragging = await thumbnails();
  expect(widthsWhileDragging[0]).toBeLessThan(initialWidths[0]);
  expect(widthsWhileDragging[1]).toBeGreaterThan(initialWidths[1]);
  await expect(rail.getByRole('button').first()).toHaveAttribute('aria-current', 'true');
  await page.mouse.move(centerX + distance * .75, centerY, { steps: 4 });
  expect(await horizontalOffset(dialog)).toBeGreaterThan(0);
  await page.mouse.move(centerX, centerY, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => horizontalOffset(dialog)).toBe(0);
  await expect(dialog.locator('.air-count')).toHaveText('1 / 3');
  expect(await thumbnails()).toEqual(initialWidths);

  await page.mouse.move(centerX, centerY);
  await page.mouse.down();
  const slow = 32;
  for (const fraction of [.25, .5, .75, 1]) {
    await page.mouse.move(centerX - slow * fraction, centerY);
    await page.waitForTimeout(140);
  }
  await page.mouse.up();
  await expect.poll(() => horizontalOffset(dialog)).toBe(0);
  await expect(dialog.locator('.air-count')).toHaveText('1 / 3');

  await page.mouse.move(centerX, centerY);
  await page.mouse.down();
  await page.mouse.move(centerX - distance, centerY, { steps: 3 });
  await page.mouse.up();
  await expect(dialog.locator('.air-count')).toHaveText('2 / 3');
  await page.keyboard.press('ArrowLeft');
  await expect(dialog.locator('.air-count')).toHaveText('1 / 3');
});

test('short gallery swipes wrap in either direction without requiring a flick', async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 1920, height: 948 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const dialog = await open(page);
  const count = dialog.locator('.air-count');
  await page.keyboard.press('End');
  await expect(count).toHaveText('3 / 3');
  const { width, height } = page.viewportSize()!;
  const start = { x: width / 2, y: height / 2 };
  const touch = isMobile ? await page.context().newCDPSession(page) : null;
  const drag = async (dx: number) => {
    const end = { ...start, x: start.x + dx };
    if (touch) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [end] });
    } else {
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(end.x, end.y, { steps: 4 });
    }
    // Let release velocity expire so only the gesture distance can change slides.
    await page.waitForTimeout(140);
    if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await page.mouse.up();
    await expect.poll(async () => (await dialog.locator('.air-slide[data-current]').boundingBox())!.x).toBeCloseTo(0, 0);
  };
  await drag(-18);
  await expect(count).toHaveText('3 / 3');
  const distance = isMobile ? 56 : 80;
  await drag(-distance);
  await expect(count).toHaveText('1 / 3');
  await drag(distance);
  await expect(count).toHaveText('3 / 3');
});

test('vertical feedback reverses for a short drag and closes in each direction', async ({ page }) => {
  let dialog = await open(page);
  const viewport = page.viewportSize()!;
  const x = viewport.width / 2;
  const y = viewport.height / 2;
  const opacity = () => dialog.evaluate(element => ['.air-shade', '.air-top', '.air-next', '.air-footer']
    .map(selector => Number(getComputedStyle(element.querySelector(selector)!).opacity)));

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 23, { steps: 3 });
  const dimmed = await opacity();
  expect(dimmed[0]).toBeLessThan(1);
  expect(dimmed).toEqual(Array(4).fill(dimmed[0]));
  await page.mouse.up();
  await expect.poll(opacity).toEqual([1, 1, 1, 1]);
  await expect(dialog).toBeVisible();

  for (const distance of [-330, 220]) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + distance, { steps: 8 });
    const transform = await dialog.locator('.air-vertical-track').evaluate(element => new DOMMatrix(getComputedStyle(element).transform).m42);
    expect(Math.abs(transform - distance)).toBeLessThan(2);
    if (distance === -330) expect(await opacity()).toEqual([0.5, 0.5, 0.5, 0.5]);
    await page.mouse.up();
    await expect(dialog).toHaveCount(0);
    if (distance < 0) dialog = await open(page);
  }
});

test('thumbnails, toolbar, slide effects and reduced motion are configurable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let dialog = await open(page);
  await dialog.getByRole('button', { name: 'Thumbnails', exact: true }).click();
  await expect(dialog.getByRole('group', { name: 'Image thumbnails' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Thumbnails', exact: true }).click();
  await expect(dialog.getByRole('group', { name: 'Image thumbnails' })).toBeVisible();
  await dialog.getByRole('button', { name: 'View image 3: Last light' }).click();
  await expect(dialog.locator('.air-count')).toHaveText('3 / 3');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  await page.getByLabel('Thumbnails', { exact: true }).selectOption('off');
  await page.getByLabel('Slide effect').selectOption('crossfade');
  await page.getByLabel('Toolbar').uncheck();
  await page.locator('#gallery-example a').first().click();
  dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Zoom in' })).toHaveCount(0);
  await expect(dialog.getByRole('group', { name: 'Image thumbnails' })).toHaveCount(0);
  await page.keyboard.press('ArrowRight');
  await expect(dialog.locator('.air-count')).toHaveText('2 / 3');
  expect(await dialog.evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0);
});

test('the thumbnail threshold counts previews and keeps other gallery positions selectable', async ({ page }) => {
  await page.goto('/');
  const launch = (items: string, minThumbnails?: number) => page.evaluate(async ({ items, minThumbnails }) => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    AirLightbox.show([...items].map((type, index) => type === 'p'
      ? { src: '/photographs/still-water.webp' }
      : { type: 'html', src: `<p>Note ${index + 1}</p>` }), {
      minThumbnails, toolbar: true, transition: 'none', slideTransition: 'none',
    });
  }, { items, minThumbnails });
  const viewer = page.getByRole('dialog');
  const toggle = viewer.getByRole('button', { name: 'Thumbnails', exact: true });
  const rail = viewer.getByRole('group', { name: 'Image thumbnails' });
  for (const items of ['hhh', 'phh', 'p']) {
    await launch(items);
    await expect(viewer).toBeVisible();
    await expect(toggle).toHaveCount(0);
    await expect(rail).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  await launch('p', 1);
  await expect(toggle).toBeVisible();
  await expect(rail.getByRole('button')).toHaveCount(1);
  await page.keyboard.press('Escape');

  await launch('php');
  await expect(rail.getByRole('button')).toHaveCount(3);
  await rail.getByRole('button', { name: 'View image 2', exact: true }).click();
  await expect(viewer.getByText('Note 2')).toBeVisible();
  await expect(rail.getByRole('button', { name: 'View image 2', exact: true })).toHaveAttribute('aria-current', 'true');
});

test('a thumbnail rail hidden on opening can be revealed and returns focus when hidden', async ({ page }) => {
  await page.goto('/v/0.1.6/demos/gestures/');
  await page.getByRole('combobox', { name: 'Thumbnails', exact: true }).selectOption('hidden');
  await page.locator('#live-example a[data-air-lightbox]').first().click();
  const viewer = page.getByRole('dialog');
  const toggle = viewer.getByRole('button', { name: 'Thumbnails', exact: true });
  const rail = viewer.getByRole('group', { name: 'Image thumbnails' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(rail).toHaveCount(0);
  await expect(viewer.locator('.air-thumbnails img[src]')).toHaveCount(0);

  await page.keyboard.press('t');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(rail.getByRole('button')).toHaveCount(3);
  await rail.getByRole('button').first().focus();
  await page.keyboard.press('t');
  await expect(toggle).toBeFocused();
  await expect(rail).toHaveCount(0);
  await toggle.click();
  await expect(rail).toBeVisible();
});

test('a long classic thumbnail rail centers the new selection after a held swipe', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    AirLightbox.show(Array.from({ length: 30 }, () => ({ src: '/photographs/still-water.webp' })), {
      startIndex: 13, thumbnails: 'classic', transition: 'none',
    });
  });
  const viewer = page.getByRole('dialog');
  const rail = viewer.getByRole('group', { name: 'Image thumbnails' });
  const initial = await rail.evaluate(element => element.scrollLeft);
  expect(initial).toBeGreaterThan(50);
  const track = viewer.locator('.air-slide[data-current] img');
  const frame = (await track.boundingBox())!;
  const x = frame.x + frame.width * .76;
  const y = frame.y + frame.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - Math.min(frame.width * .6, page.viewportSize()!.width * .57), y, { steps: 4 });
  expect(await rail.evaluate(element => element.scrollLeft)).toBe(initial);
  await expect(rail.locator('[aria-current=true]')).toHaveAttribute('aria-label', 'View image 14');
  await page.mouse.up();
  await expect(rail.locator('[aria-current=true]')).toHaveAttribute('aria-label', 'View image 15');
  await expect.poll(() => rail.evaluate(element => {
    const strip = element.getBoundingClientRect();
    const active = element.querySelector('[aria-current=true]')!.getBoundingClientRect();
    return Math.abs(active.left + active.width / 2 - strip.left - strip.width / 2);
  })).toBeLessThan(2);
  expect(await rail.evaluate(element => element.scrollLeft)).toBeGreaterThan(initial + 40);
});

test('Close follows the visible content when the toolbar is disabled', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/v/0.1.6/demos/gestures/');
  await page.getByRole('combobox', { name: 'Toolbar' }).selectOption('off');
  const launcher = page.locator('#live-example a[data-air-lightbox]').first();
  await launcher.click();
  const viewer = page.getByRole('dialog');
  const close = viewer.getByRole('button', { name: 'Close viewer' });
  const contentClose = viewer.locator('.air-slide[data-current] .air-content-close');
  await expect(viewer.getByRole('group', { name: 'Viewer controls' })).toHaveCount(0);
  await expect(close).toHaveCount(1);
  await expect(contentClose).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(viewer.locator('.air-count')).toHaveText('2 / 3');
  await expect(contentClose).toBeFocused();
  await expect(close).toHaveCount(1);
  const placement = await contentClose.evaluate(element => {
    const button = element.getBoundingClientRect();
    const content = element.parentElement!.getBoundingClientRect();
    return { gap: content.top - button.bottom, width: button.width, inside: button.top >= 0 && button.right <= innerWidth };
  });
  expect(placement).toEqual({ gap: 6, width: 44, inside: true });
  await close.click();
  await expect(viewer).toHaveCount(0);
  await expect(launcher).toBeFocused();
});

test('without the toolbar, photo controls fade with the footer during close', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await page.locator('input[name="toolbar"]').uncheck();
  for (const selector of ['#single-example', '#gallery-example']) {
    const launcher = page.locator(selector + ' .photo').first();
    await launcher.click();
    const viewer = page.getByRole('dialog');
    await expect(viewer).toBeVisible();
    await expect(viewer).not.toHaveAttribute('data-animating');
    const frames = await viewer.evaluate(dialog => {
      const current = dialog.querySelector('.air-slide[data-current]')!;
      const close = current.querySelector<HTMLButtonElement>('.air-content-close')!;
      // Compact layouts put the caption in the footer.
      const controls = [close, dialog.querySelector('.air-footer')!];
      if (!dialog.hasAttribute('data-common-caption')) controls.push(current.querySelector('.air-slide-caption')!);
      close.click();
      const fades = controls.flatMap(control => control.getAnimations());
      const samples = [50, 180].map(time => {
        for (const fade of fades) { fade.pause(); fade.currentTime = time; }
        return controls.map(control => Number(getComputedStyle(control).opacity));
      });
      for (const fade of fades) fade.finish();
      return samples;
    });
    expect(frames[0][0]).toBeGreaterThan(0);
    expect(frames[0][0]).toBeLessThan(1);
    for (const opacity of frames[0]) expect(opacity).toBeCloseTo(frames[0][0], 3);
    for (const opacity of frames[1]) expect(opacity).toBe(0);
    await expect(viewer).toHaveCount(0);
    await expect(launcher).toBeFocused();
  }
});

test('the photo Close button travels in both directions during zoom', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize(isMobile ? { width: 390, height: 844 } : { width: 1920, height: 990 });
  await page.goto('/');
  const [outward, back] = await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    const viewer = AirLightbox.show([{ src: '/photographs/first-light.webp' }], { toolbar: false });
    await new Promise<void>(resolve => viewer.addEventListener('opened', () => resolve(), { once: true }));
    const zoom = viewer.getPanzoom()!;
    const close = viewer.dialog.querySelector('.air-content-close')!;
    const position = () => {
      const rect = close.getBoundingClientRect();
      return innerWidth > innerHeight ? rect.right : rect.top;
    };
    const move = async (scale: number) => {
      const start = position();
      const samples = [];
      zoom.zoomTo(scale);
      while (zoom.isAnimating) {
        await new Promise(requestAnimationFrame);
        samples.push(position());
      }
      await Promise.all(close.getAnimations().map(anim => anim.finished));
      return { start, samples, end: position() };
    };
    return [await move(2), await move(1)];
  });
  expect(back.end).toBeCloseTo(outward.start, 1);
  for (const { start, samples, end } of [outward, back]) {
    expect(samples.some(x => x > Math.min(start, end) + 1 && x < Math.max(start, end) - 1)).toBe(true);
  }
});

test('the content Close option keeps custom toolbar choices independent', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    const variations = [
      { name: 'Close in both places', options: { closeButton: true as const, toolbar: true } },
      { name: 'Close in the toolbar only', options: { closeButton: false as const, toolbar: true } },
      { name: 'Custom toolbar without Close', options: { toolbar: { end: ['zoom' as const] } } },
      { name: 'No Close button', options: { closeButton: false as const, toolbar: false } },
    ];
    for (const { name, options } of variations) {
      const trigger = document.createElement('button');
      trigger.textContent = name;
      trigger.onclick = () => AirLightbox.show([{ src: '/photographs/still-water.webp' }], { ...options, trigger });
      document.body.prepend(trigger);
    }
  });

  const viewer = page.getByRole('dialog');
  for (const [name, toolbar, inline] of [
    ['Close in both places', 1, 1],
    ['Close in the toolbar only', 1, 0],
    ['Custom toolbar without Close', 0, 0],
    ['No Close button', 0, 0],
  ] as const) {
    const launcher = page.getByRole('button', { name, exact: true });
    await launcher.click();
    await expect(viewer.locator('.air-top .air-close')).toHaveCount(toolbar);
    await expect(viewer.locator('.air-content-close')).toHaveCount(inline);
    if (!toolbar && !inline) await expect(viewer).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(viewer).toHaveCount(0);
    await expect(launcher).toBeFocused();
  }
});

test('two actual touch pointers zoom the image without dismissing it', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'touch');
  const dialog = await open(page);
  const client = await page.context().newCDPSession(page);
  const image = dialog.locator(activeImage);
  const before = (await image.boundingBox())!;
  const x = before.x + before.width / 2;
  const y = before.y + before.height / 2;
  const points = (distance: number) => [{ x: x - distance, y, id: 1 }, { x: x + distance, y, id: 2 }];
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(38) });
  for (const distance of [54, 72, 91]) {
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(distance) });
  }
  await expect.poll(async () => (await image.boundingBox())!.width).toBeGreaterThan(before.width * 2);
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.air-count')).toHaveText('1 / 3');
  const reset = dialog.getByRole('button', { name: 'Zoom out' });
  await expect(reset).toBeVisible();

  const zoomed = (await image.boundingBox())!;
  const finger = async (type: 'touchStart' | 'touchMove', dx: number, dy: number) => {
    await client.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x: x + dx, y: y + dy, id: 3 }] });
  };
  await finger('touchStart', 0, 0);
  await finger('touchMove', 32, -40);
  await finger('touchMove', 65, -60);
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(async () => (await image.boundingBox())!.x).toBeGreaterThan(zoomed.x + 28);
  await expect(dialog).toBeVisible();
  await reset.tap();
  await expect.poll(async () => Math.round((await image.boundingBox())!.width)).toBe(Math.round(before.width));

  await finger('touchStart', 130, 0);
  await finger('touchMove', 0, 0);
  await finger('touchMove', -115, 0);
  await expect.poll(() => horizontalOffset(dialog)).toBeLessThan(-80);
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(dialog.locator('.air-count')).toHaveText('2 / 3');
});

test('a gallery retains a small window of mounted slides', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    AirLightbox.show(Array.from({ length: 160 }, (_, index) => ({
      src: '/photographs/still-water.webp',
      caption: `Photograph ${index + 1}`,
    })), { thumbnails: false, slideTransition: 'none' });
  });
  const dialog = page.getByRole('dialog');
  await expect(dialog).not.toHaveAttribute('data-animating');
  expect(await dialog.locator('.air-slide').count()).toBeLessThan(8);
  await page.keyboard.press('End');
  await expect(dialog.locator('.air-count')).toHaveText('160 / 160');
  expect(await dialog.locator('.air-slide').count()).toBeLessThan(8);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('fullscreen keeps the photograph and its toolbar together', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  await page.goto('/v/0.1.6/demos/gestures/');
  await page.locator('select[name=toolbar]').selectOption('transforms');
  await page.locator('#live-example a[data-air-lightbox]').first().click();
  const dialog = page.getByRole('dialog');
  const fullscreen = dialog.getByRole('button', { name: 'Fullscreen' });
  await fullscreen.click();
  await expect(fullscreen).toHaveAttribute('aria-pressed', 'true');
  expect(await dialog.evaluate(element => element.contains(document.fullscreenElement))).toBe(true);
  await expect(dialog.getByRole('button', { name: 'Close viewer' })).toBeVisible();
  await fullscreen.click();
  await expect(fullscreen).toHaveAttribute('aria-pressed', 'false');
});

test('fullscreen auto-start follows the trigger and releases fullscreen on close', async ({ page }) => {
  await page.goto('/v/0.1.6/demos/gestures/');
  const fullscreenEnabled = await page.evaluate(() => document.fullscreenEnabled);
  test.skip(!fullscreenEnabled, 'Native fullscreen is unavailable');
  const control = page.getByRole('checkbox', { name: 'Open fullscreen' });
  const launcher = page.locator('#live-example a[data-air-lightbox]').first();
  const viewer = page.getByRole('dialog');
  const fullscreen = viewer.getByRole('button', { name: 'Fullscreen' });
  const close = viewer.getByRole('button', { name: 'Close viewer' });
  const active = () => page.evaluate(() => document.fullscreenElement?.classList.contains('air-viewer-frame') ?? false);

  await control.check();
  await launcher.click();
  await expect.poll(active).toBe(true);
  await expect(fullscreen).toHaveAttribute('aria-pressed', 'true');
  await viewer.evaluate(element => {
    document.addEventListener('fullscreenchange', () => {
      document.body.dataset.fullscreenExitedBeforeDetach = String(element.isConnected && !document.fullscreenElement);
    }, { once: true });
  });
  await close.click();
  await expect(viewer).toHaveCount(0);
  await expect.poll(active).toBe(false);
  await expect(page.locator('body')).toHaveAttribute('data-fullscreen-exited-before-detach', 'true');
  await expect(launcher).toBeFocused();

  await control.uncheck();
  await launcher.click();
  await expect(fullscreen).toHaveAttribute('aria-pressed', 'false');
  expect(await active()).toBe(false);
});

test('closing during fullscreen startup cancels the entry', async ({ page }) => {
  await page.goto('/');
  const fullscreenEnabled = await page.evaluate(() => document.fullscreenEnabled);
  test.skip(!fullscreenEnabled, 'Native fullscreen is unavailable');
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    const trigger = document.createElement('button');
    trigger.textContent = 'Open and close fullscreen viewer';
    document.body.prepend(trigger);
    document.body.dataset.enteredFullscreen = 'false';
    document.addEventListener('fullscreenchange', () => {
      if (document.fullscreenElement) document.body.dataset.enteredFullscreen = 'true';
    });
    trigger.onclick = () => {
      const viewer = AirLightbox.show([{ src: '/photographs/still-water.webp' }], {
        fullscreen: { autoStart: true },
      });
      void viewer.close().then(() => { trigger.dataset.finished = 'true'; });
    };
  });
  const trigger = page.getByRole('button', { name: 'Open and close fullscreen viewer' });
  await trigger.click();
  await expect(trigger).toHaveAttribute('data-finished', 'true');
  await expect(page.locator('body')).toHaveAttribute('data-entered-fullscreen', 'false');
  expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
});

test('keeps the scrollbar on request and restores layout after nested viewers', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/v/0.1.6/demos/dialogs/');
  await page.addStyleTag({ content: `
    html::-webkit-scrollbar { width: 24px; }
    body { min-height: 180vh; }
    #flow-marker { height: 1px; }
    #fixed-marker { position: fixed; right: var(--air-scrollbar-right, 0px); width: 1px; height: 1px; }
  ` });
  await page.evaluate(() => {
    document.body.append(
      Object.assign(document.createElement('div'), { id: 'flow-marker' }),
      Object.assign(document.createElement('div'), { id: 'fixed-marker' }),
    );
  });
  const layout = () => page.evaluate(() => ({
    right: document.documentElement.getBoundingClientRect().right,
    overflow: getComputedStyle(document.documentElement).overflowY,
    flow: document.querySelector('#flow-marker')!.getBoundingClientRect().right,
    fixed: document.querySelector('#fixed-marker')!.getBoundingClientRect().right,
    gap: getComputedStyle(document.documentElement).getPropertyValue('--air-scrollbar-right'),
  }));
  const open = page.getByRole('link', { name: 'Open and keep scrollbar' });
  await open.scrollIntoViewIfNeeded();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const before = await layout();
  await open.click();
  const dialogs = page.locator('.air-lightbox[open]');
  await expect(dialogs).toHaveCount(1);
  expect(await layout()).toEqual(before);
  expect(await dialogs.first().evaluate(element => element.getBoundingClientRect().right)).toBeCloseTo(before.right, 0);

  await dialogs.first().getByRole('link', { name: 'Open photography note' }).click();
  await expect(dialogs).toHaveCount(2);
  const locked = await layout();
  expect(locked.overflow).toBe('hidden');
  expect(locked.flow).toBeCloseTo(before.flow, 1);
  expect(locked.fixed).toBeCloseTo(before.fixed, 1);
  expect(parseFloat(locked.gap)).toBeCloseTo(locked.right - before.right, 1);

  await page.keyboard.press('Escape');
  await expect(dialogs).toHaveCount(1);
  expect(await layout()).toEqual(locked);
  await page.keyboard.press('Escape');
  await expect(dialogs).toHaveCount(0);
  expect(await layout()).toEqual(before);
  await expect(open).toBeFocused();
});

test('opening effects can animate the photo and viewer independently', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/v/0.1.6/demos/gestures/');
  const effect = page.getByRole('combobox', { name: 'Open and close' });
  const launch = page.locator('#live-example a[data-air-lightbox]').first();
  const viewer = page.getByRole('dialog');
  const shade = viewer.locator('.air-shade');
  const panels = viewer.locator('.air-top');
  const image = viewer.locator(activeImage);
  const animating = (element: Locator) => element.evaluate(node => Boolean(node.getAnimations().length));

  await effect.selectOption('photo');
  await launch.click();
  expect(await animating(image)).toBe(true);
  await expect(shade).toHaveCSS('opacity', '1');
  await expect(panels).toHaveCSS('opacity', '1');
  await expect(viewer).not.toHaveAttribute('data-animating');

  const closing = await viewer.evaluate(dialog => {
    dialog.querySelector<HTMLButtonElement>('.air-close')!.click();
    return {
      photoMoves: Boolean(dialog.querySelector('.air-slide[data-current] img')?.getAnimations().length),
      backdropOpacity: getComputedStyle(dialog.querySelector('.air-shade')!).opacity,
      toolbarOpacity: getComputedStyle(dialog.querySelector('.air-top')!).opacity,
      arrowVisibility: getComputedStyle(dialog.querySelector('.air-next')!).visibility,
    };
  });
  expect(closing).toEqual({ photoMoves: true, backdropOpacity: '1', toolbarOpacity: '1', arrowVisibility: 'hidden' });
  await expect(viewer).toHaveCount(0);
  await expect(launch).toBeFocused();

  await effect.selectOption('backdrop');
  await launch.click();
  expect(await animating(shade)).toBe(true);
  expect(await animating(panels)).toBe(true);
  expect(await animating(image)).toBe(false);
  await expect(viewer).not.toHaveAttribute('data-animating');
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);
});

test('thumbnail zoom keeps anchors with a visible slice at the viewport edge', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const samples = await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    const thumbnail = new Image(144, 96);
    thumbnail.src = '/photographs/still-water-small.webp';
    thumbnail.style.position = 'fixed';
    thumbnail.style.left = '40px';
    document.body.append(thumbnail);
    await thumbnail.decode();
    const results = [];
    for (const visible of [95.625, 38, 8]) {
      thumbnail.style.top = `${innerHeight - visible}px`;
      const viewer = AirLightbox.show([{ src: thumbnail.src, thumbnail }], { animated: false });
      const image = viewer.dialog.querySelector('img')!;
      const opening = image.getAnimations()[0].effect as KeyframeEffect;
      const from = opening.getKeyframes()[0];
      await new Promise<void>(resolve => viewer.addEventListener('opened', () => resolve(), { once: true }));
      const close = viewer.close();
      const closing = image.getAnimations()[0].effect as KeyframeEffect;
      const to = closing.getKeyframes().at(-1);
      results.push({ fromThumbnail: typeof from.clipPath === 'string', toThumbnail: typeof to?.clipPath === 'string' });
      await close;
    }
    return results;
  });
  expect(samples).toEqual([
    { fromThumbnail: true, toThumbnail: true },
    { fromThumbnail: true, toThumbnail: true },
    { fromThumbnail: false, toThumbnail: false },
  ]);
});

test('a photo without a thumbnail stays transparent while the backdrop finishes fading', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    const viewer = AirLightbox.show([{ src: '/photographs/still-water-small.webp' }]);
    await new Promise<void>(resolve => viewer.addEventListener('opened', () => resolve(), { once: true }));
    const image = viewer.dialog.querySelector('img')!;
    const shade = viewer.dialog.querySelector('.air-shade')!;
    const close = viewer.close();
    const animations = [image.getAnimations()[0], shade.getAnimations()[0]];
    for (const animation of animations) {
      animation.pause();
      animation.currentTime = 240;
    }
    const opacity = [image, shade].map(element => Number(getComputedStyle(element).opacity));
    for (const animation of animations) animation.finish();
    await close;
    return { opacity, closed: !viewer.dialog.isConnected };
  });
  expect(result.opacity[0]).toBe(0);
  expect(result.opacity[1]).toBeGreaterThan(0);
  expect(result.closed).toBe(true);
});

test('thumbnail return and backdrop fade finish on the same rendered frame', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const results = await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    const src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000"><rect width="100%" height="100%" fill="slategray"/></svg>');
    const thumbnail = new Image(144, 90);
    thumbnail.src = src;
    thumbnail.style.cssText = 'position:fixed;top:80px;left:40px';
    document.body.append(thumbnail);
    await thumbnail.decode();
    const measurements = [];
    for (const height of [90, 144]) {
      thumbnail.height = height;
      const viewer = AirLightbox.show([{ src, thumbnail }]);
      await new Promise<void>(resolve => viewer.addEventListener('opened', () => resolve(), { once: true }));
      const image = viewer.dialog.querySelector('img')!;
      await image.decode();
      viewer.getPanzoom()!.applyChange({ angle: 90, scale: 2, friction: 0 });
      const before = new DOMMatrixReadOnly(getComputedStyle(image).transform);
      const enlargedAndRotated = Math.abs(before.b) > 1;
      const shade = viewer.dialog.querySelector('.air-shade')!;
      viewer.dialog.style.setProperty('--air-shade-opacity', '0.64');
      const close = viewer.close();
      const sourceOpacity = Number(getComputedStyle(shade).opacity);
      const animation = image.getAnimations()[0];
      const start = new DOMMatrixReadOnly(getComputedStyle(image).transform);
      const frame = animation.effect as KeyframeEffect;
      const target = frame.getKeyframes().at(-1)?.clipPath;
      const duration = Number(frame.getTiming().duration);
      await new Promise(requestAnimationFrame);
      const progress = Number(animation.currentTime) / duration;
      const opacities: number[] = [];
      while (viewer.dialog.isConnected && Number(animation.currentTime) < duration) {
        opacities.push(Number(getComputedStyle(shade).opacity));
        await new Promise(requestAnimationFrame);
      }
      measurements.push({
        enlargedAndRotated,
        startsFromCurrent: (['a', 'b', 'c', 'd', 'e', 'f'] as const).every(key => Math.abs(before[key] - start[key]) < 0.001),
        targetClip: typeof target === 'string',
        progress, sourceOpacity, opacities,
      });
      await close;
    }
    return measurements;
  });
  expect(results[0]).toMatchObject({ enlargedAndRotated: true, startsFromCurrent: true, targetClip: true });
  expect(results[1]).toMatchObject({ enlargedAndRotated: true, startsFromCurrent: true, targetClip: true });
  expect(results[0].progress).toBeCloseTo(0.33);
  expect(results[1].progress).toBeCloseTo(0.2);
  expect(results.map(result => result.opacities.length)).toEqual([16, 30]);
  for (const { sourceOpacity, opacities } of results) {
    expect(sourceOpacity).toBeCloseTo(0.64);
    expect(opacities[0]).toBeGreaterThan(0.5);
    expect(opacities.at(-1)).toBeLessThan(0.02);
  }
});

test('slideshow Space keeps native controls and zoom stops playback', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/v/0.1.6/demos/gestures/');
  await page.locator('#live-example a[data-air-lightbox]').first().click();
  const viewer = page.getByRole('dialog');
  await viewer.locator(activeImage).evaluate((image: HTMLImageElement) => image.decode());
  await viewer.focus();
  await expect(viewer).toBeFocused();
  await page.keyboard.press('Space');
  const pause = viewer.getByRole('button', { name: 'Pause slideshow' });
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(viewer.locator('.air-count')).toHaveText('2 / 3');
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
  await viewer.locator(activeImage).evaluate((image: HTMLImageElement) => image.decode());
  await viewer.getByRole('button', { name: 'Zoom in' }).click();
  await expect(viewer.getByRole('button', { name: 'Start slideshow' })).toHaveAttribute('aria-pressed', 'false');
  await viewer.getByRole('button', { name: 'Close viewer' }).focus();
  await page.keyboard.press('Space');
  await expect(viewer).toHaveCount(0);
});

test('slideshow progress follows the selected placement and clears when playback stops', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const viewer = page.getByRole('dialog');
  const progress = viewer.locator('.air-progress');
  const pause = viewer.getByRole('button', { name: 'Pause slideshow' });

  await page.goto('/');
  await page.locator('#gallery-example a').first().click();
  const start = viewer.getByRole('button', { name: 'Start slideshow' });
  await start.evaluate(button => button.scrollIntoView({ inline: 'start' }));
  expect(await viewer.evaluate(element => element.scrollLeft)).toBe(0);
  await start.click();
  await expect(pause.locator('.air-progress')).toHaveCount(1);
  await viewer.getByRole('button', { name: 'Close viewer' }).click();

  await page.goto('/v/0.1.6/demos/gestures/');
  await page.getByLabel('Open and close').selectOption('none');
  const select = page.getByRole('combobox', { name: 'Slideshow' });
  const toolbar = page.getByRole('combobox', { name: 'Toolbar' });
  const launch = page.locator('#live-example a[data-air-lightbox]').first();

  await select.selectOption('open');
  await launch.click();
  await expect(pause.locator('.air-progress')).toHaveCount(1);
  await expect(progress).toHaveAttribute('aria-hidden', 'true');
  await pause.click();
  await expect(progress).toHaveCount(0);
  await viewer.getByRole('button', { name: 'Close viewer' }).click();

  await toolbar.selectOption('off');
  await launch.click();
  await expect(pause).toHaveCount(0);
  await expect(viewer.locator('.air-viewer-frame > .air-progress')).toHaveCount(1);
  await viewer.getByRole('button', { name: 'Close viewer' }).click();

  await select.selectOption('slide');
  await launch.click();
  await expect(viewer.locator('.air-slide[data-current] > .air-progress')).toHaveCount(1);
  await viewer.getByRole('button', { name: 'Close viewer' }).click();

  await select.selectOption('hidden');
  await toolbar.selectOption('standard');
  await launch.click();
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
  await expect(progress).toHaveCount(0);
});

test('slideshow leaves a custom progress host clean on close and waits for pending media', async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/slideshow-pending.svg', async route => {
    await pending;
    await route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="100%" height="100%" fill="slategray"/></svg>' });
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    const host = Object.assign(document.createElement('div'), { id: 'my-progress' });
    document.body.append(host);
    AirLightbox.show([{ src: '/slideshow-pending.svg' }, { src: '/photographs/still-water.webp' }], {
      transition: 'none',
      slideshow: { autoplay: true, interval: 1500, progressParent: viewer => viewer.index === 0 ? host : null },
    });
  });
  const viewer = page.getByRole('dialog');
  const count = viewer.locator('.air-count');
  const customProgress = page.locator('#my-progress > .air-progress');
  try {
    await expect(viewer.getByRole('status')).toHaveText('Loading…');
    await page.clock.install();
    await page.clock.runFor(1600);
    await expect(count).toHaveText('1 / 2');
    await expect(customProgress).toHaveCount(0);
  } finally { release(); }
  await expect(customProgress).toHaveCount(1);
  await expect.poll(() => customProgress.evaluate(element => element.getAnimations()[0]?.effect?.getTiming().duration)).toBe(1500);
  await viewer.getByRole('button', { name: 'Close viewer' }).click();
  await expect(customProgress).toHaveCount(0);
  await expect(viewer).toHaveCount(0);
});

test('slideshow waits for a canceled and a committed horizontal swipe to settle', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Mouse input');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/v/0.1.6/demos/gestures/');
  await page.clock.install();
  await page.getByLabel('Open and close').selectOption('none');
  await page.getByRole('combobox', { name: 'Slideshow' }).selectOption('open');
  await page.locator('#live-example a[data-air-lightbox]').first().click();
  const viewer = page.getByRole('dialog');
  const count = viewer.locator('.air-count');
  const progress = viewer.locator('.air-slideshow-button > .air-progress');
  await expect(progress).toHaveCount(1);

  for (const [distance, before, landed] of [[18, '1 / 3', '1 / 3'], [120, '2 / 3', '3 / 3']] as const) {
    await page.mouse.move(1100, 420);
    await page.mouse.down();
    await page.mouse.move(1100 - distance, 420, { steps: 6 });
    await page.clock.runFor(2900);
    await expect(count).toHaveText(before);
    await expect(progress).toHaveCount(0);
    await page.mouse.up();

    await page.clock.runFor(650);
    await expect(count).toHaveText(landed);
    await expect(progress).toHaveCount(1);
    await page.clock.runFor(1300);
    await expect(count).toHaveText(landed);
    await page.clock.runFor(1550);
    await expect(count).not.toHaveText(landed);
    await page.clock.runFor(650);
    await expect(progress).toHaveCount(1);
  }
});
