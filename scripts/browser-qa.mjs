import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, devices, firefox, webkit } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';

const base = new URL(process.argv[2] ?? 'http://127.0.0.1:4173/');
const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const targets = [
  { name: 'Chrome', engine: chromium, launch: { channel: 'chrome' } },
  { name: 'Edge', engine: chromium, launch: { channel: 'msedge' } },
  { name: 'Firefox', engine: firefox },
  { name: 'WebKit', engine: webkit },
  { name: 'Chromium touch emulation', engine: chromium, touch: true },
];

async function viewer(page) {
  const result = await page.goto(base.href);
  assert.equal(result?.status(), 200);
  const launcher = page.locator('#gallery-example [data-air-lightbox]').first();
  await launcher.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  await page.waitForFunction(() => !document.querySelector('.air-lightbox')?.dataset.animating);
  const image = dialog.locator('.air-slide[data-current] img');
  await image.evaluate(element => element.decode());
  assert.equal(Math.round((await dialog.boundingBox()).width), page.viewportSize().width);
  await dialog.getByRole('button', { name: 'Zoom in' }).click();
  await dialog.getByRole('button', { name: 'Zoom out' }).click();
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.querySelector('.air-count')?.textContent?.startsWith('2 /'));
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert(await launcher.evaluate(element => document.activeElement === element));
}

async function compactViewer(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(new URL(`v/${version}/demos/gestures/`, base).href);
  await page.locator('#live-example a[data-air-lightbox]').first().click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('.air-slide[data-current] img').evaluate(image => image.decode());
  await page.waitForFunction(() => {
    const header = document.querySelector('.air-top')?.getBoundingClientRect();
    const stage = document.querySelector('.air-stage')?.getBoundingClientRect();
    return header && stage && header.bottom <= stage.top + 1;
  });
  await dialog.getByRole('button', { name: 'Zoom in' }).click();
  await dialog.getByRole('button', { name: 'Reset view' }).click();
  await dialog.getByRole('button', { name: 'Zoom in' }).waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
}

async function modules(page) {
  await page.goto(new URL('examples/panzoom.html', base).href);
  assert(await page.locator('.air-panzoom').count() > 0);
  await page.getByRole('banner').getByRole('link', { name: 'Stillglide', exact: true }).click();
  await page.waitForURL(base.href);
  await page.goto(new URL('examples/carousel.html', base).href);
  assert(await page.locator('.air-carousel').count() > 0);
  await page.locator('#photo-carousel').getByRole('button', { name: 'Next page' }).click();
  await page.waitForFunction(() => {
    const rail = document.querySelector('#photo-carousel .air-carousel__thumbnails--modern');
    const active = rail?.querySelector('[aria-current="true"][aria-label="Go to page 2"]');
    if (!rail || !active) return false;
    const strip = rail.getBoundingClientRect();
    const thumb = active.getBoundingClientRect();
    return Math.abs(thumb.left + thumb.width / 2 - strip.left - strip.width / 2) < 2;
  });
  await page.goto(new URL('examples/media.html', base).href);
  const launch = page.getByRole('link', { name: 'Open inline form' });
  await launch.click();
  await page.getByRole('dialog').getByRole('textbox').fill('Still water');
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  await page.getByRole('link', { name: 'Open local iframe' }).click();
  const viewer = page.getByRole('dialog');
  await viewer.frameLocator('iframe').getByRole('heading', { name: 'Alpine field notes' }).waitFor();
  await page.keyboard.press('Escape');
  await viewer.waitFor({ state: 'detached' });
  await page.getByRole('link', { name: 'Open PDF', exact: true }).click();
  const documentLink = viewer.getByRole('link', { name: 'Open source', exact: true });
  await documentLink.waitFor();
  assert.match(await documentLink.getAttribute('href'), /field-notes\.pdf$/);
  await page.keyboard.press('Escape');
  await viewer.waitFor({ state: 'detached' });
}

async function siteExamples(page) {
  await page.goto(base.href);
  const showcase = page.locator('#showcase');
  const track = showcase.locator('[data-showcase-track]');
  await track.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const viewport = document.querySelector('[data-showcase-track] .air-carousel__viewport');
    const photos = viewport?.querySelectorAll('img');
    if (!viewport || !photos || !photos[0]?.naturalWidth || !photos[1]?.naturalWidth) return false;
    const bounds = viewport.getBoundingClientRect();
    const first = photos[0].getBoundingClientRect();
    const next = photos[1].getBoundingClientRect();
    return Math.abs(first.top - next.top) < 1 && next.left > bounds.left && next.left < bounds.right - 20;
  });
  await showcase.getByRole('button', { name: 'Next photo' }).click();
  const lake = track.getByRole('link', { name: 'Evergreens reflected' });
  await lake.click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  await page.waitForFunction(() => !document.querySelector('.air-lightbox')?.dataset.animating);
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.querySelector('[data-showcase-status]')?.textContent?.includes('Low cloud'));
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert(await track.getByRole('link', { name: 'Bands of forest fading' }).evaluate(el => el === document.activeElement));

  await showcase.getByRole('button', { name: 'Zoom in' }).click();
  await page.waitForFunction(() => Number.parseInt(document.querySelector('[data-showcase-scale]')?.value ?? '0') >= 145);
  await showcase.getByRole('button', { name: 'Reset zoom' }).click();
  await page.waitForFunction(() => document.querySelector('[data-showcase-scale]')?.value === '100%');

  await page.goto(new URL(`v/${version}/guide/carousel/`, base).href);
  const guide = page.locator('#guide-preview');
  await guide.locator('.composition-track [data-air-lightbox]').first().click();
  await dialog.waitFor();
  await page.waitForFunction(() => !document.querySelector('.air-lightbox')?.dataset.animating);
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.querySelector('#guide-preview output')?.textContent === '2 / 4');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert(await guide.getByRole('link', { name: 'Dawn on the pale rock' }).evaluate(el => el === document.activeElement));
}

async function audit(page) {
  const findings = [];
  const scan = async label => {
    const report = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    for (const { id, impact, nodes } of report.violations) findings.push({ label, id, impact, elements: nodes.map(node => node.target) });
  };
  await page.goto(base.href);
  await scan('Home');
  await page.locator('#gallery-example [data-air-lightbox]').first().click();
  await page.waitForFunction(() => !document.querySelector('.air-lightbox')?.dataset.animating);
  await scan('Lightbox');
  await page.goto(new URL(`v/${version}/integrations/`, base).href);
  await page.getByRole('tab', { name: 'Vue', exact: true }).click();
  await scan('Integrations');
  return findings;
}

let failures = 0;
for (const target of targets) {
  let browser;
  try {
    browser = await target.engine.launch(target.launch);
    const context = await browser.newContext(target.touch ? { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } : { viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await viewer(page);
    await modules(page);
    await siteExamples(page);
    if (target.engine === webkit) await compactViewer(page);
    assert.deepEqual(errors, []);
    let findings = [];
    if (target.name === 'Chrome' || target.touch) findings = await audit(page);
    if (findings.length) failures++;
    console.log(JSON.stringify({ browser: target.name, version: browser.version(), viewport: page.viewportSize(), findings }));
  } catch (error) {
    failures++;
    console.error(`${target.name}: ${String(error).split('\n').slice(0, 7).join(' ')}`);
  } finally { await browser?.close(); }
}
if (failures) process.exitCode = 1;
