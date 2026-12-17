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
        alternates: Array.from(doc.querySelectorAll('link[hreflang]'), a => a.href),
        description: value('meta[name="description"]'), image: value('meta[property="og:image"]'),
        og: value('meta[property="og:url"]'), json: JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent).url,
        links: Array.from(doc.querySelectorAll('a[href], img[src], link[rel="icon"]'), a => a.href || a.src),
      };
    }, html);
    assert.equal(meta.lang, lang, url);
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

  const guide = 'v/' + version + '/guide/lightbox/';
  await page.goto(base + 'ru/v/0.1.0/start/?ref=bookmark#browser');
  await page.waitForURL(base + 'ru/v/' + version + '/start/?ref=bookmark#browser');
  await page.locator('#browser h2').waitFor();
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
  console.log('Checked ' + urls.length + ' pages, ' + links.size + ' assets, language switching, lightbox and 404.');
} finally {
  await browser.close();
  server?.close();
}
