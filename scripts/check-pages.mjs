import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { candidateServer } from './serve-candidate.mjs';

const { homepage, version } = JSON.parse(await readFile('package.json', 'utf8'));
const root = new URL(homepage).pathname;
const live = process.argv.includes('--live');
const server = live ? null : candidateServer('dist', version, root);
const browser = await chromium.launch();
const errors = new Set();

try {
  if (server) await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject));
  const origin = live ? new URL(homepage).origin : 'http://127.0.0.1:' + server.address().port;
  const base = origin + root;
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(7500);
  page.on('pageerror', error => errors.add(page.url() + ': ' + error.message));
  page.on('response', response => {
    if (response.url().startsWith(origin + '/') && response.status() >= 400 && !response.url().includes('unknown-page/')) {
      errors.add(response.status() + ' ' + response.url());
    }
  });
  const sitemap = await page.request.get(base + 'sitemap.xml');
  assert.equal(sitemap.status(), 200);
  const urls = Array.from((await sitemap.text()).matchAll(/<loc>(.*?)<\/loc>/g), match => match[1]);
  assert(urls.includes(homepage) && urls.includes(homepage + 'ru/'));
  assert.equal(new Set(urls).size, urls.length);
  const paths = new Set(urls.map(url => new URL(url).pathname));
  const links = new Set();
  const collections = {};
  async function textFile(path) {
    const response = await page.request.get(origin + path);
    assert.equal(response.status(), 200, path);
    const text = await response.text();
    assert(text.trim() && !text.startsWith('<!doctype html>'), path);
    return text;
  }
  for (const lang of ['en', 'ru']) {
    const prefix = root + (lang === 'ru' ? 'ru/' : '');
    const index = await textFile(prefix + 'llms.txt');
    const full = await textFile(prefix + 'llms-full.txt');
    assert(index.includes('guide/lightbox/index.md') && index.includes('llms-full.txt'));
    assert(full.includes('npm install stillglide') && full.includes('AirLightbox.bind'));
    collections[lang] = { index, full };
  }
  let panels = 0;
  for (const url of urls) {
    assert(url.startsWith(homepage));
    const path = new URL(url).pathname;
    const ru = path.startsWith(root + 'ru/');
    const lang = ru ? 'ru' : 'en';
    const other = homepage + (ru ? path.slice(root.length + 3) : 'ru/' + path.slice(root.length));
    assert(urls.includes(other), 'Missing translation for ' + url);
    await page.setViewportSize(ru ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    const response = await page.goto(origin + path);
    assert.equal(response.status(), 200, url);
    const html = await response.text();
    const meta = await page.evaluate(source => {
      const doc = new DOMParser().parseFromString(source, 'text/html');
      const value = selector => doc.querySelector(selector)?.getAttribute('content');
      return {
        lang: doc.documentElement.lang, title: doc.title, heading: doc.querySelectorAll('h1').length,
        canonical: doc.querySelector('link[rel="canonical"]')?.href,
        markdown: doc.querySelector('link[rel="alternate"][type="text/markdown"]')?.href,
        code: doc.querySelector('[data-source-files] pre code')?.textContent,
        files: doc.querySelectorAll('.source-files a').length,
        alternates: Array.from(doc.querySelectorAll('link[hreflang]'), a => a.href),
        description: value('meta[name="description"]'), image: value('meta[property="og:image"]'),
        og: value('meta[property="og:url"]'), json: JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent).url,
        links: Array.from(doc.querySelectorAll('a[href], img[src], link[rel="icon"]'), a => a.href || a.src),
      };
    }, html);
    assert.equal(meta.lang, lang, url);
    const md = url.endsWith('/') ? url + 'index.md' : url.replace(/\.html$/, '.md');
    assert.equal(meta.markdown, md);
    const text = await textFile(new URL(md).pathname);
    assert(text.startsWith('# ') && text.includes('](' + url + ')'), md);
    assert.equal((text.match(/^```/gm) ?? []).length % 2, 0, md);
    assert(collections[lang].index.includes('](' + md + ')'), md);
    assert(collections[lang].full.includes(text.trimEnd()), md);
    if (/\/(?:demos|guide)\/[^/]+\/$/.test(path)) {
      assert(meta.code?.includes('<!doctype html>') && text.includes(meta.code), url);
      assert(meta.files >= 5 && text.includes(homepage + 'sources/'), url);
      panels++;
    }
    if (path === root || path === root + 'ru/' || path.includes('/examples/')) {
      assert(meta.files && text.includes(homepage + 'sources/'), url);
    }
    assert.equal(meta.heading, 1, url);
    assert(meta.title && meta.description && meta.image && meta.alternates.includes(other), url);
    for (const address of [meta.canonical, meta.og, meta.json]) assert.equal(address, url);
    links.add(new URL(meta.image).pathname);
    for (const link of meta.links) {
      if (!link.startsWith(origin + '/')) continue;
      const target = new URL(link);
      if (target.pathname.endsWith('/') && !paths.has(target.pathname)) errors.add(path + ' links to ' + target.pathname);
      else if (!target.pathname.endsWith('/') && !paths.has(target.pathname)) links.add(target.pathname);
    }
    await page.locator('.doc-language button[aria-pressed=true]').waitFor({ state: 'attached' });
    const state = await page.evaluate(() => ({
      titles: document.querySelectorAll('h1').length, controls: document.querySelectorAll('.doc-language').length,
      overflow: document.documentElement.scrollWidth - innerWidth,
    }));
    if (state.titles !== 1 || state.controls !== 1 || state.overflow > 1) errors.add(path + ' ' + JSON.stringify(state));
  }
  for (const path of links) {
    const response = await page.request.head(origin + path);
    if (!response.ok()) errors.add(response.status() + ' ' + path);
  }

  const noScript = await browser.newPage({ javaScriptEnabled: false });
  const docs = base + 'ru/v/' + version + '/';
  await noScript.goto(docs + 'demos/photos/');
  await noScript.locator('[data-demo-source] summary').click();
  await noScript.locator('[data-source-files] pre').waitFor();
  await noScript.locator('.source-files a').first().waitFor();
  await noScript.goto(docs + 'integrations/');
  assert.equal(await noScript.locator('[role=tabpanel]:visible').count(), await noScript.locator('[role=tabpanel]').count());
  await noScript.close();
  for (const [path, selector] of [
    ['ru/', '#gallery-example [data-air-lightbox]'],
    ['ru/v/' + version + '/from-fancybox/', '.migration-gallery [data-air-lightbox]'],
  ]) {
    const early = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    early.setDefaultTimeout(7500);
    const locale = Promise.withResolvers();
    await early.route('**/assets/ru-*.js', async route => {
      await locale.promise;
      await route.continue();
    });
    try {
      await early.goto(base + path, { waitUntil: 'domcontentloaded' });
      const trigger = early.locator(selector).first();
      await trigger.press('Enter');
      await early.locator('dialog[open]').waitFor();
      await early.keyboard.press('Escape');
      await early.locator('dialog[open]').waitFor({ state: 'detached' });
      assert(await trigger.evaluate(el => el === document.activeElement));
    } finally {
      locale.resolve();
      await early.waitForLoadState('load');
      await early.close();
    }
  }
  for (const prefix of ['', 'ru/']) {
    await page.goto(base + prefix + 'v/' + version + '/from-fancybox/');
    const photo = page.locator('.migration-gallery [data-air-lightbox]').nth(1);
    await photo.click();
    const gallery = page.locator('dialog.air-lightbox[open]');
    await gallery.locator('.air-slide[data-current] img').last().waitFor();
    assert(await gallery.evaluate(el => el.clientWidth >= innerWidth - 20 && el.clientHeight >= innerHeight - 20),
      'The migration example must load the lightbox stylesheet');
    await page.keyboard.press('Escape');
    await gallery.waitFor({ state: 'detached' });
    assert(await photo.evaluate(el => el === document.activeElement));
  }
  await page.goto(docs + 'demos/photos/');
  await page.locator('[data-demo-source] summary').click();
  await page.locator('[data-download-index]').first().waitFor();
  const guide = 'v/' + version + '/guide/lightbox/';
  for (const patch of ['0.1.0', '0.1.1', '0.1.2', '0.1.3', '0.1.4']) {
    await page.goto(base + 'ru/v/' + patch + '/start/?ref=bookmark#browser');
    await page.waitForURL(base + 'ru/v/' + version + '/start/?ref=bookmark#browser');
    await page.locator('#browser h2').waitFor();
  }
  await page.goto(base + guide + '?lang=ru#image-only');
  await page.waitForURL(base + 'ru/' + guide + '#image-only');
  await page.locator('.doc-language [lang="en"]').click();
  await page.waitForURL(base + guide + '#image-only');
  await page.goto(base + 'ru/');
  await page.locator('#single-example .photo').click();
  await page.getByRole('dialog').waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  const missing = await page.goto(base + 'unknown-page/nested/');
  assert.equal(missing.status(), 404);
  await page.locator('h1').waitFor();
  assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex');
  assert.deepEqual([...errors], []);
  console.log('Checked ' + urls.length + ' HTML/Markdown pairs, ' + panels + ' source panels, ' + links.size + ' assets, language switching, lightbox and 404.');
} finally {
  await browser.close();
  server?.close();
}
