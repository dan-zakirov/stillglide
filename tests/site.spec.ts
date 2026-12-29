import { expect, test } from '@playwright/test';

const docs = '/v/0.1.6/';

test('the homepage leads to a live gallery, migration guide and downloadable examples', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.site-header .repo-link').first()).toHaveAttribute('href', 'https://github.com/dan-zakirov/stillglide');
  const cover = page.locator('#gallery-example [data-air-lightbox]').first();
  await cover.click();
  await expect(page.locator('dialog[open]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(cover).toBeFocused();
  await expect(page.locator('.intro')).not.toContainText('Fancybox');
  await page.locator('.intro .primary-button').click();
  await expect(page.locator('h1')).toHaveText('Quick start');
  const sections = page.locator('.mobile-sections summary');
  if (await sections.isVisible()) await sections.click();
  await page.locator('.doc-nav-list [href*="from-fancybox"]:visible').click();
  await expect(page).toHaveTitle('Migrating from Fancybox to Stillglide');
  const second = page.locator('.migration-gallery [data-air-lightbox]').nth(1);
  await second.click();
  await expect(page.locator('dialog[open]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(second).toBeFocused();
  await page.goto(docs + 'integrations/');
  for (const name of ['react', 'vue', 'wordpress']) {
    await page.locator(`[role="tab"][aria-controls="${name}"]`).click();
    await expect(page.locator(`a[href$="/stillglide-${name}-0.1.6.zip"]`)).toBeVisible();
  }
});

test('the language choice reaches the home page, standalone examples and embedded notes', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Русский' }).click();
  await expect(page.locator('h1')).toHaveText('Фотографии в движении');
  await page.getByRole('link', { name: 'Быстрый старт' }).click();
  await expect(page.locator('h1')).toHaveText('Быстрый старт');
  await page.locator('.wordmark').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await page.goto('/examples/carousel.html');
  await expect(page.locator('#transition option[value=fade]')).toHaveText('Затухание');
  await page.locator('#transition').selectOption({ label: 'Затухание' });
  await expect(page.locator('#transition')).toHaveValue('fade');
  await page.goto('/examples/panzoom.html#floor-plan');
  await page.locator('#reading-pin').click();
  await expect(page.locator('#floor-details')).toContainText('Открытые стеллажи');
  await page.goto('/examples/media.html');
  await page.getByRole('link', { name: 'Локальный iframe' }).click();
  const frame = page.frameLocator('dialog iframe');
  await expect(frame.locator('h1')).toHaveText('Заметки из Альп');
  await expect(frame.locator('.doc-language')).toBeHidden();
  await page.keyboard.press('Escape');
  await page.goto('/media/field-notes.html');
  await expect(page.locator('h2')).toHaveText('Тихая вода');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('h2')).toHaveText('Still water');
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('Give media room to move.');
});

test('dialog close is a bare icon outside or inside the panel, including nested and failed content', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(docs + 'demos/dialogs/?lang=ru');
  const position = page.locator('select[name=closeButtonPosition]');
  const modal = page.locator('dialog[open]').last();
  const close = modal.locator('.air-content-close');
  for (const side of ['outside', 'inside']) {
    await position.selectOption(side);
    for (const trigger of ['[data-html-demo]', '[data-air-mode=clone]', '[data-keep-scrollbar]', '[data-air-filter="#lake-note"]', '[href*="missing.html"]']) {
      await page.locator('.demo-action-grid ' + trigger).click();
      if (trigger.includes('missing')) await expect(modal.locator('.air-notice')).toHaveText('Не удалось загрузить содержимое.');
      else await expect(modal.locator('.air-content-panel')).toBeVisible();
      await expect(close).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      await expect(close).toHaveCSS('box-shadow', 'none');
      await expect(close).toHaveCSS('color', side === 'outside' ? 'rgb(255, 255, 255)' : 'rgb(23, 25, 28)');
      const button = (await close.boundingBox())!;
      const panel = (await modal.locator('.air-content-frame').boundingBox())!;
      expect(button.width).toBeGreaterThanOrEqual(44);
      expect(button.y).toBeGreaterThanOrEqual(0);
      if (side === 'outside') {
        expect(button.y + button.height).toBeLessThanOrEqual(panel.y);
        const edge = await close.locator('path').evaluate(path => {
          const stroke = parseFloat(getComputedStyle(path).strokeWidth) * path.getScreenCTM()!.a;
          return { stroke, right: path.getBoundingClientRect().right + stroke / 2 };
        });
        expect(edge.stroke).toBeLessThan(1.6);
        expect(Math.abs(edge.right - panel.x - panel.width)).toBeLessThan(1);
      } else expect(button.y).toBeGreaterThanOrEqual(panel.y);
      if (trigger.includes('clone')) {
        await modal.getByText('Открыть заметку о снимке').click();
        await expect(page.locator('dialog[open]')).toHaveCount(2);
        await expect(modal.locator('.air-content-frame')).toHaveAttribute('data-close-position', side);
        await close.click();
        await expect(page.locator('dialog[open]')).toHaveCount(1);
      }
      await close.click();
      await expect(page.locator('dialog[open]')).toHaveCount(0);
    }
  }
  await page.locator('[data-content-close-off]').click();
  await expect(close).toHaveCount(0);
  await modal.getByText('Закрыть форму').click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
});

test('a long dialog scrolls by keyboard with the close button fixed above the text', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(docs + 'demos/dialogs/?lang=ru');
  await page.locator('select[name=closeButtonPosition]').selectOption('inside');
  const launcher = page.getByRole('link', { name: 'Читать длинную заметку' });
  await launcher.focus();
  await page.keyboard.press('Enter');
  const panel = page.locator('dialog .air-content-panel');
  const close = page.locator('dialog .air-content-close');
  await expect(panel).toBeFocused();
  await expect(panel.locator('p')).toHaveCount(8);
  const initial = await close.boundingBox();
  const last = panel.locator('p').last();
  await expect(last).not.toBeInViewport();
  await page.keyboard.press('End');
  await expect.poll(() => panel.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(1);
  await expect(last).toBeInViewport({ ratio: .99 });
  await expect(last).toContainText('по дороге домой', { ignoreCase: true });
  expect(await close.boundingBox()).toEqual(initial);
  await page.keyboard.press('Home');
  await expect.poll(() => panel.evaluate(el => el.scrollTop)).toBe(0);
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(launcher).toBeFocused();
});

test('a touch scroll stays in the dialog until a new swipe pulls past an edge', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'touch');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(docs + 'demos/dialogs/');
  const panel = page.locator('dialog .air-content-panel');
  const client = await page.context().newCDPSession(page);
  const swipe = async (delta: number, target = panel) => {
    const box = (await target.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 8; i++) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + delta * i / 8 }] });
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const journal = page.getByRole('link', { name: 'Read a long note' });
  await journal.tap();
  await expect(panel).toBeFocused();
  await swipe(-185);
  await expect.poll(() => panel.evaluate(el => el.scrollTop)).toBeGreaterThan(50);
  await panel.evaluate(el => el.scrollTop = el.scrollHeight);
  await swipe(-185);
  await expect(panel).toHaveCount(0);
  await journal.tap();
  await expect(panel).toBeFocused();
  await swipe(185);
  await expect(panel).toHaveCount(0);

  const html = page.getByRole('button', { name: 'Open generated HTML' });
  await html.tap();
  await panel.locator('p').first().tap();
  await swipe(18);
  await expect(panel).toBeVisible();
  await swipe(180);
  await expect(panel).toHaveCount(0);
  await page.getByRole('link', { name: 'Open inline form' }).tap();
  const field = panel.getByRole('textbox');
  await field.fill('Sunrise');
  await swipe(180, field);
  await expect(field).toHaveValue('Sunrise');
  await page.locator('dialog .air-content-close').tap();
  await expect(panel).toHaveCount(0);
  await page.getByText('Swipe to close', { exact: true }).tap();
  await html.tap();
  await expect(panel).toBeVisible();
  await swipe(180);
  await expect(panel).toBeVisible();
  await page.locator('dialog .air-content-close').tap();
});

test('documentation language follows the reader and keeps the selected section and code', async ({ page }) => {
  await page.goto(docs + 'integrations/?ref=guide#vanilla');
  const example = page.locator('#vanilla pre code').first();
  const original = await example.textContent();
  const ru = page.getByRole('button', { name: 'Русский' });
  await ru.click();
  await expect(page).toHaveURL(/integrations\/\?ref=guide&lang=ru#vanilla$/);
  await expect(ru).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('h1')).toHaveText('Интеграции');
  await expect(page.locator('#vanilla')).toBeVisible();
  expect(await example.textContent()).toEqual(original);
  await page.goto(docs + 'api/lightbox/#backdrop');
  await expect(page.locator('h1')).toHaveText('API Lightbox');
  await expect(page.locator('#backdrop').locator('xpath=ancestor::tr')).toContainText('затемняет страницу');
  await page.reload();
  await expect(ru).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('h1')).toHaveText('Lightbox API');
  await expect(page).toHaveURL(/lang=en#backdrop$/);
  await page.goto(docs + 'start/');
  await expect(page.locator('h1')).toHaveText('Quick start');
});

test('language links still work when storage is disabled', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
    get() { throw new DOMException('Storage disabled', 'SecurityError'); },
  }));
  await page.goto(docs);
  await page.getByRole('button', { name: 'Русский' }).click();
  await page.locator('#start .site-button').filter({ hasText: 'Быстрый старт' }).click();
  await expect(page.locator('h1')).toHaveText('Быстрый старт');
  await page.locator('.viewer-choices a').first().click();
  await expect(page).toHaveURL(/guide\/lightbox\/\?lang=ru#image-only$/);
  await expect(page.locator('#image-only h2')).toHaveText('Одно фото');
});

test('the image-only viewer opens independently, restores focus and supports optional zoom', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(docs + 'guide/lightbox/?lang=ru#image-only');
  const link = page.locator('#lake-photo');
  await link.press('Enter');
  const viewer = page.locator('.air-image-lightbox');
  await expect(viewer).toBeVisible();
  await expect(viewer.locator('p')).toHaveText('Отражения в озере');
  await expect(viewer.locator('button')).toHaveCount(1);
  await expect(viewer.locator('.air-carousel,.air-panzoom')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);
  await expect(link).toBeFocused();
  await link.click();
  await viewer.click({ position: { x: 4, y: 30 } });
  await expect(viewer).toHaveCount(0);
  await page.locator('#ridge-photo').click();
  await expect(viewer).toHaveAttribute('data-backdrop', 'white');
  const photo = viewer.locator('.air-panzoom img');
  await expect(photo).toBeVisible();
  const before = await photo.boundingBox();
  const caption = await viewer.locator('p').boundingBox();
  const tools = viewer.locator('.air-image-tools');
  const panel = (await tools.boundingBox())!;
  expect(panel.y).toBe(16);
  expect(panel.x + panel.width).toBe(page.viewportSize()!.width - 16);
  await viewer.getByRole('button', { name: 'Увеличить' }).click();
  await expect.poll(async () => (await photo.boundingBox())!.width).toBeGreaterThan(before!.width + 20);
  expect(await tools.boundingBox()).toEqual(panel);
  expect(await viewer.locator('p').boundingBox()).toEqual(caption);
  await page.keyboard.press('0');
  await expect.poll(async () => (await photo.boundingBox())!.width).toBeCloseTo(before!.width, 0);
  await viewer.getByRole('button', { name: 'Закрыть окно' }).click();
  await expect(viewer).toHaveCount(0);
  await page.locator('#lake-grid a').first().click();
  await expect(page.locator('.air-lightbox[open]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a photo without zoom keeps its close button and caption at the image edges on resize', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(docs + 'guide/lightbox/?lang=ru#image-only');
  const viewer = page.locator('.air-image-lightbox');
  const close = viewer.locator('[autofocus]');
  const aligned = () => expect.poll(() => viewer.evaluate(dialog => {
    const image = dialog.querySelector('img')!.getBoundingClientRect();
    const button = dialog.querySelector('button[autofocus]')!;
    const mark = button.querySelector('path')!.getBoundingClientRect();
    const hit = button.getBoundingClientRect();
    const edge = dialog.querySelector('.air-image-stage')!.getBoundingClientRect();
    return Math.abs(mark.right - Math.min(edge.right, image.right)) <= 2 &&
      hit.bottom <= Math.max(edge.top, image.top) + 1 && hit.top >= 0 && hit.right <= innerWidth &&
      !!document.elementFromPoint(hit.right - 2, hit.top + 22)?.closest('button') &&
      !!document.elementFromPoint(innerWidth - 1, innerHeight / 2)?.closest('dialog');
  })).toBe(true);

  await page.locator('#lake-photo').click();
  await expect(close).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await aligned();
  await page.setViewportSize({ width: 844, height: 390 });
  await aligned();
  await expect.poll(() => viewer.evaluate(dialog => Math.round(dialog.querySelector('p')!.getBoundingClientRect().top -
    dialog.querySelector('img')!.getBoundingClientRect().bottom))).toBe(10);
  await close.click();
});

test('a zoomable photo centers off-axis clicks and keeps its controls fixed while panning', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const viewport = isMobile ? { width: 390, height: 844 } : { width: 1920, height: 992 };
  await page.setViewportSize(viewport);
  await page.goto(docs + 'guide/lightbox/?lang=ru#image-zoom');
  await page.locator('#forest-photo').click();
  const viewer = page.locator('.air-image-lightbox');
  const close = viewer.locator('[autofocus]');
  const photo = viewer.locator('.air-panzoom img');
  await expect(viewer.locator('button')).toHaveCount(1);
  await expect(photo).toBeVisible();
  const corner = await close.boundingBox();
  const width = async () => (await photo.boundingBox())!.width;
  const fit = await width();
  const caption = (await viewer.locator('p').boundingBox())!;
  expect(caption.y + caption.height).toBeCloseTo(viewport.height - 16, 0);
  const cx = viewport.width / 2;
  const cy = viewport.height / 2;
  await page.mouse.click(cx - 60, cy - 80);
  await expect.poll(width).toBeGreaterThan(fit * 1.9);
  const zoomed = (await photo.boundingBox())!;
  expect(Math.abs(zoomed.x + zoomed.width / 2 - cx)).toBeLessThan(1);
  expect(Math.abs(zoomed.y + zoomed.height / 2 - cy)).toBeLessThan(1);
  expect(await close.boundingBox()).toEqual(corner);
  await page.mouse.move(cx - 120, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 120, cy + 180, { steps: 10 });
  await expect.poll(async () => {
    const box = (await photo.boundingBox())!;
    return isMobile ? box.x : box.y;
  }).toBeCloseTo(0, 0);
  await page.mouse.up();
  expect(await close.boundingBox()).toEqual(corner);
  expect(await viewer.locator('p').boundingBox()).toEqual(caption);
  await photo.click();
  await expect.poll(width).toBeCloseTo(fit, 0);
  if (isMobile) {
    const client = await page.context().newCDPSession(page);
    for (const [type, span] of [['touchStart', 35], ['touchMove', 66]] as const) {
      await client.send('Input.dispatchTouchEvent', { type, touchPoints: [
        { x: 195 - span, y: 420, id: 1 }, { x: 195 + span, y: 420, id: 2 },
      ] });
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else await page.mouse.wheel(0, -120);
  await expect.poll(width).toBeGreaterThan(fit + 20);
  await page.keyboard.press('0');
  await expect.poll(width).toBeCloseTo(fit, 0);
  await page.keyboard.press('=');
  await expect.poll(width).toBeGreaterThan(fit + 20);
  await close.click();
  await expect(viewer).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-air-scroll-locked', /.*/);
});

test('cover headings have space and the source disclosure responds to the keyboard', async ({ page }) => {
  await page.goto(docs + 'demos/');
  const covers = page.locator('.catalog-cover');
  await expect(covers).toHaveCount(12);
  const gaps = await covers.evaluateAll(items => items.map(cover => {
    const picture = cover.getBoundingClientRect();
    const heading = cover.nextElementSibling!.getBoundingClientRect();
    return Math.max(heading.top - picture.bottom, heading.left - picture.right);
  }));
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(12);
  await page.goto(docs + 'guide/lightbox/');
  const summary = page.locator('#html summary');
  await expect(summary.locator('svg')).toHaveCount(1);
  await summary.press('Enter');
  await expect(page.locator('#html .code-bar')).toHaveCount(2);
  await expect(page.locator('#html .hljs-keyword').first()).toBeVisible();
  await summary.press('Space');
  await expect(page.locator('#html details')).not.toHaveAttribute('open');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await summary.click();
  await expect(page.locator('#html details')).not.toHaveAttribute('data-source-motion');
  await page.locator('#note-example a').click();
  await expect(page.getByRole('dialog').getByText('Lake trail')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.locator('#frame-example a').click();
  await expect(page.locator('dialog iframe')).toBeVisible();
});

test('carousel controls share one row or stay inside the photo', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(docs + 'demos/carousel-motion/');
  const track = page.locator('#live-example .carousel-motion');
  await expect(track.locator('.air-carousel__dots')).toBeVisible();
  for (const style of ['modern', 'classic']) {
    await page.locator('select[name="thumbnails"]').selectOption(style);
    await expect(track.locator('.air-carousel__dots')).toHaveCount(0);
    await expect(track.locator('.air-carousel__thumbnails button')).toHaveCount(4);
  }
  await page.locator('select[name="thumbnails"]').selectOption('off');
  await expect(track.locator('.air-carousel__dots')).toBeVisible();
  const perspective = page.locator('#perspective');
  const arrows = await perspective.locator('.air-carousel__navigation').boundingBox();
  const dots = await perspective.locator('.air-carousel__dots').boundingBox();
  expect(arrows!.y + arrows!.height / 2).toBeCloseTo(dots!.y + dots!.height / 2, 0);
  for (const id of ['#crossfade-track', '.carousel-data']) {
    if (id === '.carousel-data') await page.goto(docs + 'demos/carousel-data/');
    const carousel = page.locator(id);
    const play = carousel.locator(':scope > .air-carousel__autoplay');
    await expect(play).toBeVisible();
    await expect(carousel.locator(':scope > .air-carousel__dots')).toHaveCount(0);
    const box = await play.boundingBox();
    const photo = await carousel.locator(':scope > .air-carousel__viewport').boundingBox();
    expect(box!.y + box!.height).toBeLessThan(photo!.y + photo!.height);
    const label = await play.getAttribute('aria-label');
    await play.click();
    await expect(play).not.toHaveAttribute('aria-label', label!);
  }
  await page.goto(docs + 'demos/composition/');
  await expect(page.locator('.composition-actions button')).toBeVisible();
  await expect(page.locator('.composition-track > .air-carousel__dots')).toHaveCount(0);
});

test('synchronized tracks keep every thumbnail border visible', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (isMobile) await page.setViewportSize({ width: 320, height: 700 });
  await page.goto(docs + 'demos/carousel-data/#synchronized-tracks');
  const main = page.locator('.carousel-sync');
  const strip = page.locator('.carousel-sync-nav .air-carousel__viewport');
  const buttons = strip.locator('button');
  await expect(buttons).toHaveCount(4);
  await main.locator('[data-air-next]').click();
  await main.locator('[data-air-next]').click();
  await expect(buttons.nth(2)).toHaveAttribute('aria-current', 'true');
  if (!isMobile) await buttons.last().hover();
  await expect(buttons.first()).toBeInViewport({ ratio: 1 });
  await expect(buttons.last()).toBeInViewport({ ratio: 1 });
  await buttons.last().click();
  await expect(main.getByText('Last light')).toBeInViewport();
  await buttons.last().press('ArrowLeft');
  await expect(buttons.nth(2)).toHaveAttribute('aria-current', 'true');
  await expect(main.getByText('Low cloud')).toBeInViewport();
});

test('one click or tap zooms the floor plan and room pins keep the scale', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const url of [docs + 'demos/panzoom-pins/', '/examples/panzoom.html#floor-plan']) {
    await page.goto(url);
    const map = page.locator('.inline-plan');
    const content = map.locator('[data-air-panzoom-content]');
    await content.scrollIntoViewIfNeeded();
    const width = async () => (await content.boundingBox())!.width;
    const fitted = await width();
    const clickPlan = async () => {
      if (isMobile) await map.tap();
      else await map.click();
    };
    await clickPlan();
    await expect.poll(width).toBeCloseTo(fitted * 2, 0);
    const pin = map.locator('#reading-pin');
    if (isMobile) await pin.tap();
    else await pin.click();
    await expect(pin).toHaveAttribute('aria-pressed', 'true');
    expect(await width()).toBeCloseTo(fitted * 2, 0);
    await clickPlan();
    await expect.poll(width).toBeCloseTo(fitted, 0);
  }
});

test('floor plan labels stay operable and identify the selected room', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: isMobile ? 320 : 1213, height: 844 });
  await page.goto(docs + 'demos/panzoom-pins/');
  const map = page.locator('.inline-plan');
  await expect(map.locator('article img')).toHaveJSProperty('complete', true);
  expect(await map.locator('article img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  const pins = map.locator('.plan-pin');
  await expect(pins).toHaveCount(4);
  for (const pin of await pins.all()) {
    if (isMobile) await pin.tap();
    else await pin.click();
    await expect(pin).toHaveAttribute('aria-pressed', 'true');
    await expect(map.locator('.plan-pin[aria-pressed=true]')).toHaveCount(1);
    await expect(page.locator('#floor-details strong')).toHaveText(await pin.innerText());
  }
});

test('backdrop radios and gallery controls keep their states distinct in both themes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?lang=ru');
  const radios = page.getByRole('radiogroup').getByRole('radio');
  await expect(radios).toHaveCount(3);
  const diameter = (await page.locator('.settings input[type=checkbox]').boundingBox())!.width;
  for (const radio of await radios.all()) {
    const box = (await radio.boundingBox())!;
    expect([box.width, box.height]).toEqual([diameter, diameter]);
  }
  await radios.first().focus();
  for (const mode of ['dark', 'blur', 'white']) {
    const selected = radios.and(page.locator(`[value="${mode}"]`));
    if (mode !== 'dark') await page.locator('input[name=backdrop]:checked').press('ArrowRight');
    await expect(selected).toBeChecked();
    await expect(selected).toHaveCSS('appearance', 'none');
    await page.locator('#gallery-example .photo').nth(1).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toHaveAttribute('data-backdrop', mode);
    const close = dialog.locator('.air-top .air-close');
    const active = dialog.locator('.air-top [aria-pressed=true]');
    const arrows = dialog.locator('.air-nav');
    const palette = await close.evaluate(el => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
    for (const arrow of await arrows.all()) {
      await expect(arrow).toHaveCSS('color', palette[0]);
      await expect(arrow).toHaveCSS('background-color', palette[1]);
    }
    await expect(active).toHaveCSS('color', palette[0]);
    await expect(active).not.toHaveCSS('background-color', palette[1]);
    await expect(active).toHaveCSS('border-color', 'rgba(0, 0, 0, 0)');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  }
});

test('zoom fills the screen behind controls and stays in bounds when panned', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(docs + 'demos/gestures/');
  await page.locator('#live-example a[data-air-lightbox]').first().click();
  const dialog = page.getByRole('dialog');
  const image = dialog.locator('.air-slide[data-current] .air-image');
  await expect(image).not.toHaveAttribute('data-loading');
  const edgesCovered = () => image.evaluate(photo => [1, innerHeight - 1].every(y =>
    document.elementFromPoint(innerWidth / 3, y) === photo));
  await dialog.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect.poll(edgesCovered).toBe(true);
  for (const y of [0, 1079]) {
    await page.mouse.move(640, 540);
    await page.mouse.down();
    await page.mouse.move(640, y, { steps: 5 });
    await page.mouse.up();
    await expect.poll(edgesCovered).toBe(true);
  }
  await dialog.getByRole('button', { name: 'Zoom out', exact: true }).click();
  await expect.poll(edgesCovered).toBe(false);
});

test('each backdrop keeps captions legible and in their own layout row during zoom', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  for (const mode of ['white', 'dark', 'blur']) {
    await page.locator(`[name="backdrop"][value="${mode}"]`).check();
    await page.locator('#gallery-example .photo').first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toHaveAttribute('data-backdrop', mode);
    const shade = dialog.locator('.air-shade');
    if (mode === 'white') await expect(shade).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    if (mode === 'blur') await expect(shade).toHaveCSS('backdrop-filter', /blur/);
    if (mode === 'dark') await expect(shade).toHaveCSS('background-color', /rgba.*0\.89/);
    const image = dialog.locator('.air-slide[data-current] .air-image');
    await expect(image).not.toHaveAttribute('data-loading');
    await dialog.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await expect(image).toHaveAttribute('data-zoomed');
    await expect.poll(() => dialog.evaluate(root => {
      const area = root.querySelector('.air-slide[data-current] .air-slide-body')!;
      const caption = root.querySelector(root.hasAttribute('data-common-caption') ? '.air-caption' : '.air-slide[data-current] .air-slide-caption')!;
      return getComputedStyle(area).clipPath !== 'none'
        && area.getBoundingClientRect().bottom <= caption.getBoundingClientRect().top + 1
        && getComputedStyle(caption).backgroundColor !== 'rgba(0, 0, 0, 0)';
    })).toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  }
});

test('zoom controls and shortcuts keep the caption in its own row throughout the animation', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 950 });
  await page.goto('/');
  await page.locator('#gallery-example .photo').first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).not.toHaveAttribute('data-animating');
  const image = dialog.locator('.air-slide[data-current] .air-image');
  await expect(image).not.toHaveAttribute('data-loading');
  const initial = await image.evaluate(el => el.getBoundingClientRect().width);
  await dialog.evaluate(root => {
    const caption = root.querySelector('.air-slide[data-current] .air-slide-caption')!;
    const start = caption.getBoundingClientRect().top;
    const sample = () => {
      if (!root.isConnected) return;
      const delta = Math.abs(caption.getBoundingClientRect().top - start);
      if (delta > 0.5) root.setAttribute('data-caption-shift', String(delta));
      requestAnimationFrame(sample);
    };
    sample();
  });
  const width = () => image.evaluate(el => el.getBoundingClientRect().width);
  await dialog.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect.poll(width).toBeCloseTo(initial * 2, 0);
  await dialog.getByRole('button', { name: 'Zoom out', exact: true }).click();
  await expect.poll(width).toBeCloseTo(initial, 0);
  await page.keyboard.press('=');
  await expect.poll(width).toBeCloseTo(initial * 1.25, 0);
  await page.keyboard.press('-');
  await expect.poll(width).toBeCloseTo(initial, 0);
  await expect(dialog).not.toHaveAttribute('data-caption-shift');
});

test('the diagrams, fade and perspective examples move independently', async ({ page, isMobile }) => {
  await page.goto(docs + 'guide/carousel/');
  await expect(page.locator('#multiple-track .air-carousel__dots button')).toHaveCount(isMobile ? 6 : 3);
  for (const id of ['basic-track', 'multiple-track', 'vertical-track', 'fade-track', 'perspective']) {
    const track = page.locator('#' + id);
    await track.locator('[data-air-next]').click();
    await expect(track.locator('.air-carousel__dots button').nth(1)).toHaveAttribute('aria-current', 'true');
  }
  await expect(page.locator('#perspective [data-air-selected] img')).toHaveCSS('transform', /matrix/);
  await expect(page.locator('#fade-track [data-air-selected]')).toHaveCSS('opacity', '1');
  await expect(page.locator('#basic-track .air-carousel__slide[data-air-selected]')).toHaveText('2');
});

test('continuous scroll is optional, pausable, and respects reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const toggle = page.locator('[data-scroll-toggle]');
  await toggle.scrollIntoViewIfNeeded();
  await expect(toggle).toHaveAttribute('data-playing', 'false');
  const photo = page.locator('[data-scroll-strip] a').first();
  const x = () => photo.evaluate(el => el.getBoundingClientRect().left);
  const initial = await x();
  await toggle.click();
  await expect.poll(x).toBeLessThan(initial - 5);
  await toggle.click();
  const stopped = await x();
  await page.waitForTimeout(125);
  expect(await x()).toBeCloseTo(stopped, 1);
  const offsets = await page.locator('.showcase-control').evaluateAll(buttons => buttons.map(button => {
    const rect = button.getBoundingClientRect();
    const svg = Array.from(button.querySelectorAll('svg')).find(icon => icon.getBoundingClientRect().width)!;
    const icon = svg.getBoundingClientRect();
    return Math.hypot(rect.left + rect.width / 2 - icon.left - icon.width / 2,
      rect.top + rect.height / 2 - icon.top - icon.height / 2);
  }));
  expect(Math.max(...offsets)).toBeLessThan(1);
});

test('the standalone plan and the photo markers have accessible controls', async ({ page }) => {
  await page.goto('/examples/panzoom.html#floor-plan');
  await expect(page.locator('#plan .air-panzoom__toolbar button > svg')).toHaveCount(5);
  await page.locator('#reading-pin').click();
  await expect(page.locator('#floor-details')).toContainText('Open shelves');
  await page.goto(docs + 'guide/panzoom/');
  await page.getByRole('button', { name: '1. Forest', exact: true }).click();
  await expect(page.locator('#map-pins figcaption')).toHaveText('1. Forest');
  await page.locator('#custom-controls [data-air-panzoom-action="zoomIn"]').click();
  await expect(page.locator('#custom-controls img')).toHaveCSS('transform', /^matrix\(1\.5,/);
});

test('the close button fades with inline, generated and requested dialog content', async ({ page }) => {
  await page.goto(docs + 'demos/dialogs/');
  const dialog = page.getByRole('dialog');
  for (const name of ['Open inline form', 'Open generated HTML', 'Load HTML fragment', 'Try a failed request']) {
    await page.locator('.demo-action-grid').getByText(name, { exact: true }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog).not.toHaveAttribute('data-animating');
    const samples = await dialog.evaluate(root => {
      const button = root.querySelector<HTMLButtonElement>('.air-content-close')!;
      const panel = root.querySelector('.air-media:not([data-loading]), .air-notice:not([hidden])')!;
      const opacity = (node: Element) => {
        let value = 1;
        for (let el: Element | null = node; el && el !== root; el = el.parentElement) {
          value *= Number(getComputedStyle(el).opacity);
        }
        return value;
      };
      button.click();
      const animations = root.getAnimations({ subtree: true });
      animations.forEach(animation => animation.pause());
      const frames = [80, 245].map(time => {
        animations.forEach(animation => { animation.currentTime = time; });
        return [opacity(panel), opacity(button)];
      });
      animations.forEach(animation => animation.finish());
      return frames;
    });
    expect(samples[0][0]).toBeGreaterThan(0);
    expect(samples[0][0]).toBeLessThan(1);
    expect(samples[0][1]).toBeCloseTo(samples[0][0], 3);
    expect(samples[1]).toEqual([0, 0]);
    await expect(dialog).toHaveCount(0);
  }
});

test('gesture settings center their checkmarks and zoom stays centered after navigation', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: isMobile ? 390 : 880, height: 844 });
  await page.goto(docs + 'demos/gestures/');
  const settings = page.locator('.demo-viewer-settings');
  await expect(settings).toBeVisible();
  const offsets = await settings.locator('.site-checkbox-control').evaluateAll(nodes => nodes.map(node => {
    const field = node.querySelector('input')!.getBoundingClientRect();
    const tick = node.querySelector('svg')!.getBoundingClientRect();
    return Math.hypot(field.left - tick.left + (field.width - tick.width) / 2,
      field.top - tick.top + (field.height - tick.height) / 2);
  }));
  expect(offsets.length).toBeGreaterThanOrEqual(3);
  expect(Math.max(...offsets)).toBeLessThan(.5);
  await page.locator('#live-example a[data-air-lightbox]').first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).not.toHaveAttribute('data-animating');
  const image = dialog.locator('.air-slide[data-current] .air-image');
  const box = () => image.evaluate(node => {
    const r = node.getBoundingClientRect();
    return { center: r.x + r.width / 2, width: r.width };
  });
  const start = await box();
  await dialog.getByRole('button', { name: 'Next image' }).click();
  await expect(dialog.locator('.air-count')).toHaveText('2 / 3');
  await expect.poll(async () => (await box()).center).toBeCloseTo(start.center, 0);
  const fit = await box();
  await dialog.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect.poll(async () => (await box()).width).toBeCloseTo(fit.width * 2, 0);
  expect((await box()).center).toBeCloseTo(fit.center, 0);
});
