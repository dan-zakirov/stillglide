import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/examples/media.html');
});

test('preserves moved content and restores focus from a nested viewer', async ({ page }) => {
  const launcher = page.getByRole('link', { name: 'Open inline form' });
  await launcher.click();
  const outer = page.locator('dialog').first();
  await outer.getByRole('textbox').fill('Light on the water');
  const nestedLauncher = outer.getByRole('button', { name: 'Open photography note' });
  await nestedLauncher.click();
  const inner = page.locator('dialog').last();
  await expect(inner.getByRole('heading', { name: 'A note on light' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).toHaveCount(1);
  await expect(nestedLauncher).toBeFocused();
  await expect(outer.getByRole('textbox')).toHaveValue('Light on the water');
  await page.keyboard.press('Escape');
  await expect(launcher).toBeFocused();
  await expect(page.locator('#notes')).toBeHidden();
  await launcher.click();
  await expect(outer.getByRole('textbox')).toHaveValue('Light on the water');
});

test('focus and in-content close follow the active HTML dialog', async ({ page }) => {
  await page.goto('/v/0.1.5/demos/dialogs/');
  const launcher = page.getByRole('link', { name: 'Open inline form' });
  await launcher.focus();
  await page.keyboard.press('Enter');
  const outer = page.locator('dialog').first();
  await expect(outer.getByRole('textbox', { name: 'Observation' })).toBeFocused();
  await page.keyboard.type('Still water');

  const nested = outer.getByRole('link', { name: 'Open photography note' });
  await nested.click();
  const note = page.locator('dialog').last().getByRole('button', { name: 'Close note', exact: true });
  await expect(note).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('dialog')).toHaveCount(1);
  await expect(nested).toBeFocused();
  await expect(outer.getByRole('textbox')).toHaveValue('Still water');

  await outer.getByRole('button', { name: 'Close form', exact: true }).click();
  await expect(page.locator('dialog')).toHaveCount(0);
  await expect(launcher).toBeFocused();
  await expect(page.locator('#field-form')).toBeHidden();
});

test('an inline copy keeps its label association and does not edit the source field', async ({ page }) => {
  await page.goto('/v/0.1.5/demos/dialogs/');
  const launcher = page.getByRole('link', { name: 'Open a copy', exact: true });
  await launcher.waitFor();
  const original = page.locator('#field-form #field-observation');
  await original.evaluate(element => { (element as HTMLInputElement).value = 'From source'; });
  await launcher.click();

  const dialog = page.getByRole('dialog');
  const copy = dialog.getByRole('textbox', { name: 'Observation', exact: true });
  await expect(copy).toHaveValue('From source');
  await expect(page.locator('#field-observation')).toHaveCount(1);
  expect(await copy.evaluate(element => (element as HTMLInputElement).labels?.[0]?.closest('dialog') === element.closest('dialog'))).toBe(true);
  await copy.fill('Edited copy');

  await dialog.getByRole('button', { name: 'Close form', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(launcher).toBeFocused();
  await expect(original).toHaveValue('From source');
});

test('loads only the requested HTML fragment and aborts work when closed', async ({ page }) => {
  const launcher = page.getByRole('link', { name: 'Load HTML' });
  await launcher.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Still water' })).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Alpine field notes' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  let release: () => void = () => {};
  const wait = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/media/field-notes.html', async route => {
    await wait;
    await route.abort().catch(() => undefined);
  });
  await launcher.click();
  await expect(dialog.getByRole('status')).toHaveText('Loading…');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.getByRole('link', { name: 'Open inline form' }).click();
  release();
  await expect(dialog.getByRole('heading', { name: 'Record an observation' })).toBeVisible();
});

test('players fit the video and support vertical drags without stealing the seek bar', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/v/0.1.5/demos/media/');
  await page.route(/^https:\/\/(?:www\.youtube(?:-nocookie)?\.com|player\.vimeo\.com)\//, route =>
    route.fulfill({ contentType: 'text/html', body: '<title>Player</title>' }));
  const dialog = page.locator('.air-lightbox[open]');
  const client = await page.context().newCDPSession(page);
  const drag = async (x: number, y: number, dy: number) => {
    if (isMobile) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (let i = 1; i <= 8; i++) {
        await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + dy * i / 8 }] });
      }
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y + dy, { steps: 8 });
      await page.mouse.up();
    }
  };
  for (const [name, aspect] of [['Play local video', 3 / 2], ['Open YouTube', 16 / 9], ['Open Vimeo', 16 / 9]] as const) {
    await page.getByRole('link', { name, exact: true }).click();
    const player = dialog.locator('video, iframe');
    await expect(player).toBeVisible();
    const box = (await player.boundingBox())!;
    expect(box.width / box.height).toBeCloseTo(aspect, 2);
    expect((await dialog.locator('.air-media').boundingBox())!.height).toBeCloseTo(box.height, 0);
    if (name === 'Play local video') {
      await drag(box.x + box.width / 2, box.y + box.height - 16, -150);
      await expect(dialog).toBeVisible();
      await drag(box.x + box.width * .35, box.y + box.height / 2, 170);
    } else {
      const source = (await dialog.getByRole('link', { name: 'Open source' }).boundingBox())!;
      expect(source.y + source.height).toBeLessThan(box.y);
      const grip = (await dialog.locator('.air-media-grip').boundingBox())!;
      await drag(grip.x + grip.width / 2, grip.y + grip.height / 2, 170);
    }
    await expect(dialog).toHaveCount(0);
  }
});

test('PDF dimensions adjust without replacing the document and remain inside the viewport', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('link', { name: 'Open PDF' }).click();
  const dialog = page.locator('.air-lightbox[open]');
  const frame = dialog.locator('iframe');
  const original = await frame.elementHandle();
  const before = (await frame.boundingBox())!;
  const expand = dialog.getByRole('button', { name: 'Expand document' });
  const corner = (await dialog.locator('.air-document-resize').boundingBox())!;
  await page.mouse.move(corner.x + 16, corner.y + 16);
  await page.mouse.down();
  await page.mouse.move(corner.x - 16, corner.y - 36, { steps: 8 });
  await page.mouse.up();
  const resized = (await frame.boundingBox())!;
  expect(resized.width).toBeCloseTo(before.width - 64, 0);
  expect(resized.height).toBeCloseTo(before.height - 104, 0);
  await expand.press('ArrowRight');
  expect((await frame.boundingBox())!.width).toBeCloseTo(resized.width + 32, 0);
  await expand.click();
  await expect(expand).toHaveAttribute('aria-pressed', 'true');
  const large = (await frame.boundingBox())!;
  expect(large.height).toBeGreaterThan(resized.height);
  expect(large.width).toBeGreaterThan(resized.width);
  expect(large.y + large.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  await expand.click();
  expect((await frame.boundingBox())!.height).toBeCloseTo(resized.height, 0);
  expect(await original!.evaluate(el => el.isConnected)).toBe(true);
});

test('iPhone Safari follows single PDF links directly and keeps the original URL', async ({ page }) => {
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1' });
  });
  const link = page.getByRole('link', { name: 'Open PDF' });
  await link.evaluate(el => el.setAttribute('href', '/media/field-notes.pdf?version=2#page=3'));
  await page.route('**/media/field-notes.pdf*', route => route.fulfill({ contentType: 'text/html', body: 'Document' }));
  await link.click();
  await expect(page).toHaveURL(/\/media\/field-notes\.pdf\?version=2#page=3$/);
  await page.goBack();
  await expect(link).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('iPad desktop mode offers a PDF card inside a mixed gallery without preloading a frame', async ({ page }) => {
  await page.evaluate(async () => {
    Object.defineProperties(navigator, {
      platform: { value: 'MacIntel' },
      maxTouchPoints: { value: 5 },
      userAgent: { value: 'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Version/26.2 Safari/605.1.15' },
    });
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    AirLightbox.show([
      { type: 'pdf', title: 'Field notes', src: '/media/Alpine%20field%20notes%20from%20the%20northern%20valley.pdf?rev=2' },
      { type: 'html', src: '<p>Next slide</p>' },
    ], { hash: false });
  });
  const dialog = page.getByRole('dialog');
  const source = dialog.getByRole('link', { name: 'Open PDF' });
  await expect(source).toBeVisible();
  await expect(dialog.getByText('Field notes', { exact: true })).toBeVisible();
  await expect(dialog.locator('.air-pdf-name')).toHaveText('Alpine field notes from the northern valley.pdf');
  await expect(source).toHaveAttribute('href', /valley\.pdf\?rev=2$/);
  await expect(source).toHaveAttribute('target', '_blank');
  await page.setViewportSize({ width: 320, height: 568 });
  const panel = dialog.locator('.air-pdf-panel');
  await expect.poll(() => panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  expect((await source.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(dialog.locator('iframe, .air-document-resize')).toHaveCount(0);
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByText('Next slide')).toBeVisible();
});

test('loads a local iframe and keeps the PDF source available before the frame responds', async ({ page }) => {
  await page.getByRole('link', { name: 'Open local iframe' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.frameLocator('iframe').getByRole('heading', { name: 'Alpine field notes' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  const response = await page.request.get('/media/field-notes.pdf');
  expect(response.headers()['content-type']).toContain('application/pdf');
  expect((await response.body()).toString('ascii', 0, 5)).toBe('%PDF-');

  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/media/field-notes.pdf', async route => {
    await pending;
    await route.continue();
  });
  try {
    await page.getByRole('link', { name: 'Open PDF' }).click();
    const frame = dialog.locator('iframe');
    const source = dialog.getByRole('link', { name: 'Open source', exact: true });
    await expect(frame).toHaveAttribute('src', /field-notes\.pdf$/);
    await expect(source).toBeVisible();
    await expect(source).toHaveAttribute('href', /field-notes\.pdf$/);
    await frame.dispatchEvent('error');
    await expect(dialog.getByRole('status')).toHaveText('This content could not be loaded.');
    await expect(source).toBeVisible();
  } finally { release(); }
});

test('a same-origin iframe waits for its document and fits after a viewport resize', async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  let requests = 0;
  await page.route('**/media/responsive-frame.html', async route => {
    requests++;
    await pending;
    await route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}main{height:230px}@media (max-width:500px){main{height:310px}}</style><main><h1>Field index</h1></main>',
    });
  });
  await page.setViewportSize({ width: 1100, height: 850 });
  await page.evaluate(async () => {
    const path = '/src/lightbox.ts';
    const { AirLightbox } = await import(path);
    AirLightbox.show([{ type: 'iframe', src: '/media/responsive-frame.html', width: 680 }], { transition: 'none' });
  });

  const dialog = page.getByRole('dialog');
  const frame = dialog.locator('iframe');
  try {
    await expect.poll(() => requests).toBe(1);
    await expect(dialog.getByRole('status')).toHaveText('Loading…');
    await expect(frame).toBeHidden();
  } finally { release(); }
  await expect(dialog.frameLocator('iframe').getByRole('heading', { name: 'Field index' })).toBeVisible();
  await expect.poll(async () => Math.round((await frame.boundingBox())!.height)).toBe(230);
  expect(Math.round((await frame.boundingBox())!.width)).toBe(680);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(async () => Math.round((await frame.boundingBox())!.height)).toBe(310);
  expect(requests).toBe(1);
});

test('an immediate iframe is visible before response and keeps its fixed height', async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  let requested = false;
  await page.route('**/media/field-notes.html', async route => {
    requested = true;
    await pending;
    await route.fulfill({ contentType: 'text/html', body: '<!doctype html><h1>Alpine field notes</h1>' });
  });
  await page.getByRole('link', { name: 'Show iframe immediately' }).click();
  const dialog = page.getByRole('dialog');
  const frame = dialog.locator('iframe');
  try {
    await expect.poll(() => requested).toBe(true);
    await expect(frame).toBeVisible();
    await expect(dialog.getByRole('status')).toHaveCount(0);
    expect(await frame.evaluate((element: HTMLIFrameElement) => element.contentDocument?.URL ?? 'about:blank')).toBe('about:blank');
  } finally { release(); }
  await expect(dialog.frameLocator('iframe').getByRole('heading', { name: 'Alpine field notes' })).toBeVisible();
  expect(Math.round((await frame.boundingBox())!.height)).toBe(360);
});

test('explicit iframe item dimensions survive preloading and a narrow viewport', async ({ page }) => {
  let requests = 0;
  await page.route('**/media/fixed-size.html', route => {
    requests++;
    return route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><h1>Fixed document</h1>',
    });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(async () => {
    const url = '/src/lightbox.ts';
    const { AirLightbox } = await import(url);
    AirLightbox.show([
      { type: 'html', src: '<h2>Contents</h2>' },
      { type: 'iframe', src: '/media/fixed-size.html', title: 'Fixed document', width: 410, height: 190 },
    ], { loop: false, transition: 'none', slideTransition: 'none' });
  });
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Contents' })).toBeVisible();
  await expect.poll(() => requests).toBe(1);
  await dialog.getByRole('button', { name: 'Next image' }).click();
  const frame = dialog.getByTitle('Fixed document');
  await expect(frame).toBeVisible();
  const dimensions = () => frame.evaluate(node => {
    const { width, height } = node.getBoundingClientRect();
    return [width, height];
  });
  await expect.poll(dimensions).toEqual([410, 190]);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(dimensions).toEqual([382, 190]);
  expect(requests).toBe(1);
});

test('viewer image dimensions use slide callbacks during preload and on viewport resize', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(async () => {
    const url = '/src/lightbox.ts';
    const { AirLightbox } = await import(url);
    const gallery = document.body;
    const dimension = (axis: string, desktop: number, mobile: number) => (
      viewer: { getSlide(): { alt?: string } | undefined }, slide: { index: number },
    ) => {
      gallery.dataset.sizing = (gallery.dataset.sizing ?? '') +
        `${axis}:${slide.index}:${viewer.getSlide()?.alt}:${innerWidth};`;
      return slide.index === 1 ? 'auto' : innerWidth > 900 ? desktop : mobile;
    };
    AirLightbox.show([
      { type: 'image', src: '/photographs/first-light.webp', alt: 'First photograph', width: 430, height: 215 },
      { type: 'image', src: '/photographs/last-light.webp', alt: 'Second photograph', width: 480, height: 240 },
    ], { width: dimension('w', 640, 270), height: dimension('h', 260, 155), loop: false, transition: 'none' });
  });
  const dialog = page.getByRole('dialog');
  const first = dialog.getByAltText('First photograph');
  const neighbor = dialog.getByAltText('Second photograph');
  await expect(first).toBeVisible();
  const dimensions = (image: typeof first) => image.evaluate(node => [node.offsetWidth, node.offsetHeight]);
  await expect.poll(() => dimensions(first)).toEqual([640, 260]);
  await expect.poll(() => dimensions(neighbor)).toEqual([480, 240]);
  await expect(page.locator('body')).toHaveAttribute('data-sizing', /w:1:First photograph:1440;/);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => dimensions(first)).toEqual([270, 155]);
  await expect.poll(() => dimensions(neighbor)).toEqual([382, 191]);
  await expect(page.locator('body')).toHaveAttribute('data-sizing', /h:1:First photograph:390;/);
});

test('download uses the active slide source, suggested name and protection', async ({ page }) => {
  await page.route('**/media/save-probe/*.txt', route => route.fulfill({
    contentType: 'text/plain',
    body: 'Field observations',
  }));
  await page.evaluate(async () => {
    const url = '/src/lightbox.ts';
    const { AirLightbox } = await import(url);
    const root = document.createElement('section');
    root.innerHTML = `
      <a data-air-lightbox="downloads" href="/photographs/still-water.webp">Save field gallery</a>
      <a data-air-lightbox="downloads" href="/photographs/first-light.webp" data-air-download-src="/media/save-probe/notes.txt" data-air-download-filename="field-notes.txt">Named photograph file</a>
      <a data-air-lightbox="downloads" href="/media/field-notes.html" data-air-type="iframe" data-air-download-src="/media/save-probe/document.txt">Document file</a>
      <a data-air-lightbox="downloads" href="/media/lake-study.mp4" data-air-type="video" data-air-autoplay="false" data-air-download-src="/media/save-probe/transcript.txt" data-air-download-filename="video-transcript.txt">Video transcript</a>
      <a data-air-lightbox="downloads" data-air-type="html" data-air-src="<h2>Checklist</h2>" data-air-download-src="/media/save-probe/checklist.txt">Checklist file</a>
      <a data-air-lightbox="downloads" data-air-type="html" data-air-src="<h2>Summary</h2>" data-air-download-filename="summary.txt">Summary without a file</a>
      <a data-air-lightbox="downloads" href="/photographs/first-light.webp" data-air-protected="true" data-air-download-src="/media/save-probe/protected.txt">Protected photograph</a>
    `;
    document.body.append(root);
    AirLightbox.bind(root, {
      toolbar: { start: ['count'], end: ['download', 'close'] },
      loop: false, idle: false, transition: 'none', slideTransition: 'none',
    });
  });
  await page.getByRole('link', { name: 'Save field gallery' }).click();
  const viewer = page.getByRole('dialog');
  const next = viewer.getByRole('button', { name: 'Next image' });
  const image = viewer.getByRole('button', { name: 'Download image' });
  const file = viewer.getByRole('button', { name: 'Download file' });
  const files = [
    { button: image, url: '/photographs/still-water.webp', filename: 'still-water.webp' },
    { button: image, url: '/media/save-probe/notes.txt', filename: 'field-notes.txt' },
    { button: file, url: '/media/save-probe/document.txt', filename: 'document.txt' },
    { button: file, url: '/media/save-probe/transcript.txt', filename: 'video-transcript.txt' },
    { button: file, url: '/media/save-probe/checklist.txt', filename: 'checklist.txt' },
  ];
  for (const [index, item] of files.entries()) {
    await expect(viewer.getByText(`${index + 1} / 7`, { exact: true })).toBeVisible();
    const pending = page.waitForEvent('download');
    await item.button.click();
    const download = await pending;
    expect(new URL(download.url()).pathname).toBe(item.url);
    expect(download.suggestedFilename()).toBe(item.filename);
    expect(await download.failure()).toBeNull();
    await next.click();
  }
  await expect(file).toBeVisible();
  await expect(file).toBeDisabled();
  await next.click();
  await expect(viewer.locator('[data-air-tool="download"]')).toBeHidden();
});

test('generated HTML renders in its iframe with a separate document origin', async ({ page }) => {
  const launcher = page.getByRole('link', { name: 'Open generated iframe' });
  await launcher.click();
  const dialog = page.getByRole('dialog');
  const frame = dialog.locator('iframe');
  await expect(dialog.frameLocator('iframe').getByRole('heading', { name: 'After the rain' })).toBeVisible();
  expect(await frame.evaluate((element: HTMLIFrameElement) => element.contentDocument === null)).toBe(true);
  await expect(dialog.getByRole('link', { name: 'Open source' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(launcher).toBeFocused();
});

test('Google Maps links open embedded views with their location and place details', async ({ page }) => {
  await page.route(/https:\/\/(?:maps|www)\.google\.com\//, route =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Map preview</title>' }));
  const cases = [
    { source: 'https://www.google.com/maps/@47.562,12.974,14.7z', path: '/', parameters: { ll: '47.562,12.974', z: '14', output: 'embed' } },
    { source: 'https://www.google.com/maps/place/K%C3%B6nigssee/@47.562,12.974,14z/data=!1m0', path: '/', parameters: { ll: '47.562,12.974', z: '14', data: '!1m0', output: 'embed' } },
    { source: 'https://www.google.com/maps/search/?api=1&query=K%C3%B6nigssee&query_place_id=sample-id', path: '/maps', parameters: { q: 'Königssee', query_place_id: 'sample-id', output: 'embed' } },
    { source: 'https://www.google.com/maps/search/K%C3%B6nigssee,+Germany/', path: '/maps', parameters: { q: 'Königssee, Germany', output: 'embed' } },
    { source: 'https://www.google.com/maps/embed?pb=!1m0', path: '/maps/embed', parameters: { pb: '!1m0' } },
  ];
  const dialog = page.getByRole('dialog');
  for (const { source, path, parameters } of cases) {
    await page.evaluate(async src => {
      const entry = '/src/lightbox.ts';
      const { AirLightbox } = await import(entry);
      AirLightbox.show([{ src }], { transition: 'none' });
    }, source);
    const frame = dialog.locator('iframe');
    await expect(frame).toBeVisible();
    const address = new URL((await frame.getAttribute('src'))!);
    expect(address.pathname).toBe(path);
    expect(Object.fromEntries(address.searchParams)).toEqual(parameters);
    await expect(dialog.getByRole('link', { name: 'Open source' })).toHaveAttribute('href', source);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  }
});

test('a preloaded video pauses offscreen and restores playback on return', async ({ page }) => {
  await page.getByRole('link', { name: 'Video', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const video = dialog.locator('video');
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState)).toBeGreaterThanOrEqual(1);
  await expect(dialog).not.toHaveAttribute('data-animating');
  expect(await video.evaluate((element: HTMLVideoElement) => element.autoplay)).toBe(true);
  await video.evaluate((element: HTMLVideoElement) => {
    element.muted = true;
    element.currentTime = 1.5;
    return element.play();
  });
  const handle = (await video.elementHandle())!;
  await dialog.getByRole('button', { name: 'Next image' }).click();
  await expect(video).toHaveCount(1);
  expect(await handle.evaluate(element => ({ paused: element.paused, current: element.closest('.air-slide')?.hasAttribute('data-current') }))).toEqual({ paused: true, current: false });

  await dialog.getByRole('button', { name: 'Previous image' }).click();
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => ({
    resumed: element.currentTime >= 1.5 && !element.paused,
    muted: element.muted,
  }))).toEqual({ resumed: true, muted: true });

  const pausedTime = await video.evaluate((element: HTMLVideoElement) => { element.pause(); return element.currentTime; });
  await dialog.getByRole('button', { name: 'Next image' }).click();
  await dialog.getByRole('button', { name: 'Previous image' }).click();
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeCloseTo(pausedTime, 1);
  expect(await video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(true);

  await dialog.getByRole('button', { name: 'Close viewer' }).click();
  await expect(dialog).toHaveCount(0);
  expect(await handle.evaluate(element => element.getAttribute('src'))).toBeNull();
});

test('a provider video requests autoplay unless the launcher disables it', async ({ page }) => {
  await page.route('https://player.vimeo.com/video/**', route => route.fulfill({ contentType: 'text/html', body: '<title>Vimeo player</title>' }));
  const launcher = page.getByRole('link', { name: 'Open Vimeo' });
  const dialog = page.getByRole('dialog');
  await launcher.click();
  await expect(dialog.locator('iframe')).toHaveAttribute('src', /[?&]autoplay=1(?:&|$)/);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  await launcher.evaluate(element => { element.dataset.airAutoplay = 'false'; });
  await launcher.click();
  await expect(dialog.locator('iframe')).toHaveAttribute('src', /[?&]autoplay=0(?:&|$)/);
});

test('Vimeo share and player addresses retain access, time and playback options', async ({ page }) => {
  await page.route('https://player.vimeo.com/video/**', route => route.fulfill({ contentType: 'text/html', body: '<title>Vimeo player</title>' }));
  const launcher = page.getByRole('link', { name: 'Open Vimeo' });
  const dialog = page.getByRole('dialog');
  const frame = dialog.locator('iframe');
  const share = 'https://vimeo.com/123456789/a1b2c3d4e5#t=1m5s';
  await launcher.evaluate((element: HTMLAnchorElement, address) => { element.href = address; }, share);
  await launcher.click();
  await expect(frame).toHaveAttribute('src', 'https://player.vimeo.com/video/123456789?h=a1b2c3d4e5&autoplay=1#t=1m5s');
  await expect(dialog.getByRole('link', { name: 'Open source' })).toHaveAttribute('href', share);
  await page.keyboard.press('Escape');
  await expect(launcher).toBeFocused();

  const embed = 'https://player.vimeo.com/video/123456789?h=a1b2c3d4e5&muted=1&autoplay=0#t=12s';
  await page.evaluate(async src => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    AirLightbox.show([{ src }], { transition: 'none' });
  }, embed);
  await expect(frame).toHaveAttribute('src', embed);
});

test('provider share URLs keep authored playback parameters and allow explicit overrides', async ({ page }) => {
  await page.route(/https:\/\/(?:www\.youtube-nocookie\.com\/embed|player\.vimeo\.com\/video)\//, route =>
    route.fulfill({ contentType: 'text/html', body: '<title>Player</title>' }));
  const viewer = page.getByRole('dialog');
  const cases = [
    {
      src: 'https://youtu.be/aqz-KE-bpKQ?t=1m5s&end=90&autoplay=0&loop=1',
      expected: { start: '65', end: '90', autoplay: '0', loop: '1' },
    },
    {
      src: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ&start=21&t=42s&end=90&autoplay=1',
      params: { autoplay: false, end: 100 },
      expected: { start: '42', end: '100', autoplay: '0' },
    },
    {
      src: 'https://vimeo.com/582518956/aabbcceeff?autoplay=0&loop=1&muted=1#t=65s',
      expected: { autoplay: '0', loop: '1', muted: '1', h: 'aabbcceeff' },
      hash: '#t=65s',
    },
  ];
  for (const { src, params, expected, hash = '' } of cases) {
    await page.evaluate(async ({ src, params }) => {
      const entry = '/src/lightbox.ts';
      const { AirLightbox } = await import(entry);
      AirLightbox.show([{ src, params }], { transition: 'none' });
    }, { src, params });
    const frame = viewer.locator('iframe');
    await expect(frame).toBeAttached();
    const url = new URL((await frame.getAttribute('src'))!);
    expect(Object.fromEntries(url.searchParams)).toMatchObject(expected);
    expect(url.hash).toBe(hash);
    await expect(viewer.getByRole('link', { name: 'Open source' })).toHaveAttribute('href', src);
    await page.keyboard.press('Escape');
    await expect(viewer).toHaveCount(0);
  }
});

test('an MP3 link plays audio with its poster visible', async ({ page }) => {
  const launcher = page.getByRole('link', { name: 'Play ambient audio' });
  await launcher.click();
  const dialog = page.getByRole('dialog');
  const player = dialog.locator('audio');
  await expect(player).toHaveAttribute('controls');
  await player.evaluate(async audio => {
    audio.muted = true;
    await audio.play();
  });
  await expect.poll(() => player.evaluate(audio => audio.currentTime)).toBeGreaterThan(0.1);
  const poster = dialog.locator('.air-audio-poster');
  await expect(poster).toBeVisible();
  expect(await poster.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect(launcher).toBeFocused();
});

test('hash opens the requested slide and Back and Forward restore gallery state', async ({ page }) => {
  const first = page.getByRole('link', { name: 'Photograph', exact: true });
  await first.click();
  const dialog = page.getByRole('dialog');
  await expect(page).toHaveURL(/#field-series-1$/);
  await dialog.getByRole('button', { name: 'Next image' }).click();
  await expect(page).toHaveURL(/#field-series-2$/);
  await page.goBack();
  await expect(dialog).toHaveCount(0);
  await expect(first).toBeFocused();
  await page.goForward();
  await expect(dialog.locator('.air-count')).toHaveText('2 / 4');
  await page.reload();
  await expect(dialog.locator('.air-count')).toHaveText('2 / 4');
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/media\.html$/);
});

test('a gallery follows and updates the carousel that opened it', async ({ page }) => {
  await page.goto('/examples/carousel.html');
  const carousel = page.locator('#photo-carousel');
  await carousel.getByRole('button', { name: 'Next page' }).click();
  await expect(page.locator('#photos-page')).toHaveText('2 of 4');
  await carousel.locator('[data-air-selected] [data-air-lightbox]').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.air-count')).toHaveText('2 / 4');
  await dialog.getByRole('button', { name: 'Next image' }).click();
  await expect(dialog.locator('.air-count')).toHaveText('3 / 4');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('#photos-page')).toHaveText('3 of 4');
  await expect(carousel.locator('[data-air-selected] [data-air-lightbox]')).toBeFocused();
});

test('a composition opened from a separate button restores that button', async ({ page }) => {
  await page.goto('/v/0.1.5/demos/composition/');
  const launcher = page.getByRole('button', { name: 'Open selected photograph' });
  await launcher.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).not.toHaveAttribute('data-animating');
  await page.keyboard.press('ArrowRight');
  await expect(dialog.locator('.air-count')).toHaveText('2 / 4');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(launcher).toBeFocused();
});
test('the inline form can use its own Close without a generated button', async ({ page }) => {
  await page.goto('/v/0.1.5/demos/dialogs/');
  const launcher = page.getByRole('link', { name: 'Use the form’s Close' });
  await launcher.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Close viewer' })).toHaveCount(0);
  await expect(dialog.getByRole('textbox', { name: 'Observation' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Close form' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(launcher).toBeFocused();
});

test('preloaded HTML keeps its embedded image separate from photo controls', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    const trigger = document.createElement('button');
    trigger.textContent = 'Open illustrated form gallery';
    trigger.onclick = () => {
      const viewer = AirLightbox.show([
        { src: '/photographs/still-water.webp', alt: 'Gallery photograph' },
        { type: 'html', src: '<form><img alt="Form illustration" src="/photographs/still-water-small.webp"><label>Title <input></label></form>' },
      ], {
        toolbar: false, trigger,
        on: { change: () => { trigger.dataset.hasPanzoom = String(Boolean(viewer.getPanzoom())); } },
      });
    };
    document.body.prepend(trigger);
  });
  const launcher = page.getByRole('button', { name: 'Open illustrated form gallery' });
  await launcher.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('form img')).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByRole('img', { name: 'Form illustration' })).toBeVisible();
  await expect(launcher).toHaveAttribute('data-has-panzoom', 'false');
  await expect(dialog.getByRole('textbox', { name: 'Title' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Close viewer' }).click();
  await expect(launcher).toBeFocused();
});
