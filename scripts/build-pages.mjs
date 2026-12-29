import assert from 'node:assert/strict';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { chromium } from '@playwright/test';
import { candidateServer, sitePrefix } from './serve-candidate.mjs';
import { article, markdown, collections } from './markdown.mjs';

const { homepage, version } = JSON.parse(await readFile('package.json', 'utf8'));
const root = new URL(homepage).pathname;
const output = 'dist/site';
const files = (await readdir(output, { recursive: true }))
  .map(file => file.replaceAll('\\', '/'))
  .filter(file => file.endsWith('.html') && !file.startsWith('media/')).sort();
const pages = new Map();
const articles = [];
const sources = new Set();
const urls = [];
const titles = new Set();
const descriptions = new Set();

// Use the same text and templates as the live site, before controls or animations mount.
const server = candidateServer('dist', version);
const browser = await chromium.launch();
try {
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const tab = await browser.newPage({ reducedMotion: 'reduce' });
  tab.setDefaultTimeout(10000);
  await tab.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
  await tab.addInitScript(() => {
    document.addEventListener('stillglide:render', () => {
      window.initialContent = document.body.innerHTML;
    }, { once: true });
  });
  for (const file of files) {
    const path = file.replace(/index\.html$/, '');
    const template = await readFile(join(output, file), 'utf8');
    for (const lang of file === '404.html' ? ['en'] : ['en', 'ru']) {
      const prefix = lang === 'ru' ? 'ru/' : '';
      const url = homepage + prefix + path;
      await tab.goto(origin + sitePrefix + path + '?lang=' + lang);
      await tab.waitForFunction(() => window.initialContent);
      const md = prefix + file.replace(/\.html$/, '.md');
      const result = await tab.evaluate(render, { lang, root, template, url, homepage, path, version, md, file });
      if (file !== '404.html') {
        assert(result.description && !descriptions.has(result.description), 'Missing or duplicate description at ' + url);
        assert(result.title && !titles.has(result.title), 'Missing or duplicate title at ' + url);
        descriptions.add(result.description);
        titles.add(result.title);
        urls.push(url);
        const content = await tab.evaluate(article, { html: result.html, url });
        const text = markdown(content, url, version, lang);
        pages.set(md, text);
        articles.push({ lang, path, md, text, title: result.heading, description: result.description });
        for (const source of result.files) sources.add(source);
        if (result.example) pages.set(result.example.path, result.example.code);
      }
      pages.set(prefix + file, result.html);
    }
  }
} finally {
  await browser.close();
  server.close();
}

for (const source of sources) {
  assert(/^(?:index\.html|examples\/[\w-]+\.html|site\/[\w-]+\.(?:ts|css))$/.test(source), source);
  pages.set('sources/' + source + '.txt', await readFile(source, 'utf8'));
}
for (const [path, content] of collections(articles, homepage, version)) pages.set(path, content);
for (const [file, html] of pages) {
  const target = join(output, file);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, html);
  // Keep old patch links usable without indexing duplicate documentation.
  if (!file.startsWith('v/') && !file.startsWith('ru/v/')) continue;
  for (const patch of ['0.1.0', '0.1.1', '0.1.2', '0.1.3', '0.1.4', '0.1.5']) {
    const previous = join(output, file.replace(`v/${version}/`, `v/${patch}/`));
    const path = root + file.replace(/index\.html$/, '');
    await mkdir(dirname(previous), { recursive: true });
    if (file.endsWith('.md')) {
      await writeFile(previous, html);
      continue;
    }
    await writeFile(previous, `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex">
<title>Stillglide</title><script>location.replace("${path}" + location.search + location.hash)</script>
<noscript><meta http-equiv="refresh" content="0;url=${path}"></noscript><a href="${path}">Stillglide ${version}</a>`);
  }
}
await writeFile(join(output, 'sitemap.xml'), [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...urls.map(url => '  <url><loc>' + url + '</loc></url>'),
  '</urlset>\n',
].join('\n'));
await writeFile(join(output, 'robots.txt'), 'User-agent: *\nAllow: /\nSitemap: ' + homepage + 'sitemap.xml\n');
console.log('Generated ' + urls.length + ' localized pages and a custom 404.');

function render({ lang, root, template, url, homepage, path, version, md, file }) {
  const ru = lang === 'ru';
  const doc = new DOMParser().parseFromString(template, 'text/html');
  doc.documentElement.lang = lang;
  const add = (tag, attrs, content) => {
    const node = doc.createElement(tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    if (content) node.textContent = content;
    doc.head.append(node, '\n');
  };
  if (path === '404.html') {
    // Pages serves this file at the missing URL, including deeply nested paths.
    doc.head.prepend(Object.assign(doc.createElement('base'), { href: root }));
    add('meta', { name: 'robots', content: 'noindex' });
    return { html: '<!doctype html>\n' + doc.documentElement.outerHTML };
  }
  doc.body.innerHTML = window.initialContent;
  doc.querySelector('noscript')?.remove();
  doc.documentElement.dataset.siteRoot = root;
  // Navigation stays relative inside each language tree. Assets are shared.
  const attributes = ['href', 'src', 'data-lazy-src', 'data-air-thumb', 'data-air-poster', 'data-thumb-src'];
  for (const node of doc.querySelectorAll(attributes.map(name => '[' + name + ']').join(','))) {
    for (const key of attributes) {
      const value = node.getAttribute(key);
      if (!value || /^(#|\/|[a-z]+:)/i.test(value)) continue;
      const clean = value.replace(/^(\.\.?\/)+/, '');
      if (/^(assets\/|media\/|photographs\/|third-party\/|favicon\.svg|dan-zakirov\.jpg)/.test(clean)) {
        node.setAttribute(key, root + clean);
      } else if (key === 'href') {
        node.setAttribute(key, value.replace(/\?lang=(en|ru)(?=#|$)/, ''));
      }
    }
  }
  const route = doc.body.dataset.route ?? path;
  const heading = doc.querySelector('h1')?.textContent.trim();
  if (!heading || doc.querySelectorAll('h1').length !== 1) throw Error('Expected one heading at ' + url);
  const local = (en, russian) => ru ? russian : en;
  const files = [];
  let example;
  function link(parent, text, target) {
    const anchor = doc.createElement('a');
    anchor.href = root + target;
    anchor.textContent = text;
    parent.append(anchor);
  }
  const footer = doc.querySelector('.site-footer nav');
  link(footer, 'Markdown', md);
  link(footer, 'llms.txt', (ru ? 'ru/' : '') + 'llms.txt');
  add('link', { rel: 'alternate', type: 'text/markdown', href: homepage + md });
  add('link', { rel: 'help', type: 'text/plain', href: homepage + (ru ? 'ru/' : '') + 'llms.txt' });
  const panel = doc.querySelector('[data-source-files]');
  if (panel) {
    const slug = panel.closest('[data-demo-source]').dataset.demoSource;
    example = { path: 'sources/' + slug + '/index.html.txt', code: panel.querySelector('code').textContent };
    files.push(...panel.dataset.sourceFiles.split(' '));
    if (route.startsWith('guide:')) files.push('site/guide-examples.ts');
  } else if (!path || path.startsWith('examples/')) {
    files.push(file, 'site/site.css', 'site/docs-icons.ts', 'site/language.ts');
    if (path) {
      files.push('site/' + path.slice('examples/'.length, -5) + '-demo.ts');
      if (path === 'examples/panzoom.html') files.push('site/library-plan.ts');
    } else {
      files.push('site/main.ts', 'site/home-showcase.ts', 'site/home-showcase.css',
        'site/ribbon.ts', 'site/ribbon.css', 'site/ribbon-markup.ts');
      for (const id of ['html-source', 'ts-source']) {
        doc.getElementById(id).textContent = document.getElementById(id).textContent;
      }
    }
  }
  if (files.length) {
    const list = doc.createElement('ul');
    list.className = 'source-files';
    const entry = (label, target) => {
      const li = doc.createElement('li');
      link(li, label, target);
      list.append(li);
    };
    if (example) entry('index.html', example.path);
    for (const source of files) entry(source, 'sources/' + source + '.txt');
    if (panel) panel.before(list);
    else if (!path) doc.querySelector('#source .source-body').append(list);
    else {
      const section = doc.createElement('section');
      section.innerHTML = '<h2>' + local('Source files', 'Исходные файлы') + '</h2>';
      section.append(list);
      doc.querySelector('main').append(section);
    }
  }
  if (doc.querySelector('[role="tabpanel"]')) {
    for (const tab of doc.querySelectorAll('[role="tabpanel"]')) {
      tab.dataset.label = doc.getElementById(tab.getAttribute('aria-labelledby')).textContent.trim();
    }
    const fallback = doc.createElement('noscript');
    fallback.innerHTML = `<style>.integration-tab-bar:has([role=tablist]) {display:none}
      [role=tabpanel][hidden] {display:block!important}
      [role=tabpanel]::before {content:attr(data-label);display:block;font-weight:600;margin-block:1rem}</style>`;
    doc.head.append(fallback);
  }
  const custom = {
    '': [
      local('Stillglide - JavaScript Lightbox, Carousel and Panzoom', 'Stillglide - лайтбокс, карусель и масштабирование на JavaScript'),
      local('Build photo galleries, touch carousels and zoomable images with independent TypeScript modules. Explore live examples and copy the code.',
        'Создавайте фотогалереи, карусели и интерактивные схемы с помощью модулей TypeScript без внешних зависимостей. Попробуйте демо и скопируйте код.'),
    ],
    'examples/carousel.html': [local('Touch carousel and virtual slides', 'Сенсорная карусель и виртуальные слайды'),
      local('Try a photo carousel, change its layout and navigate a virtual collection of slides.', 'Листайте фотокарусель, меняйте расположение слайдов и проверьте работу виртуальной коллекции.')],
    'examples/media.html': [local('Lightbox for video, audio and PDF', 'Лайтбокс для видео, аудио и PDF'),
      local('Open a video, audio track, map or PDF in a lightbox and browse a mixed media gallery.', 'Откройте видео, аудиозапись, карту или PDF в лайтбоксе и пролистайте галерею с разными типами контента.')],
    'examples/panzoom.html': [local('Panzoom photo and floor plan demo', 'Демо Panzoom с фото и планом здания'),
      local('Zoom and rotate a landscape photo or explore an interactive floor plan with room markers.', 'Увеличьте и поверните пейзажный снимок или изучите интерактивный план этажа с метками помещений.')],
    version: [local('JavaScript gallery documentation', 'Документация по галереям на JavaScript')],
    start: [local('Install Stillglide and open your first photo', 'Установка Stillglide и первая фотогалерея')],
    demos: [local('Lightbox, Carousel and Panzoom examples', 'Примеры Lightbox, Carousel и Panzoom'),
      local('Try image galleries, dialogs, slideshows and zoom controls. View the HTML, CSS and JavaScript for each example.', 'Попробуйте фотогалереи, диалоги, слайд-шоу и масштабирование. Под каждым примером есть исходный код HTML, CSS и JavaScript.')],
    'guide:lightbox': [local('JavaScript lightbox for galleries, video and HTML', 'Лайтбокс для галерей, видео и HTML на JavaScript')],
    'guide:carousel': [local('JavaScript carousel with touch gestures and autoplay', 'Карусель на JavaScript с жестами и автопрокруткой')],
    'guide:panzoom': [local('Pan and zoom images and HTML with JavaScript', 'Масштабирование фото и HTML на JavaScript')],
  };
  const [label, summary] = custom[route] ?? [];
  const topic = route.startsWith('demo:') && !/carousel|карусел|lightbox|лайтбокс|panzoom/i.test(heading)
    ? (route.includes('carousel') ? 'Carousel' : route.includes('panzoom') ? 'Panzoom' : 'Lightbox') + ' - ' : '';
  const baseTitle = label ?? topic + heading;
  const title = path && route !== 'start' && !baseTitle.endsWith('Stillglide') ? `${baseTitle} · Stillglide` : baseTitle;
  const description = summary ?? doc.querySelector('.doc-heading p')?.textContent.trim();
  doc.title = title;
  doc.querySelector('meta[name="description"]')?.remove();
  const image = homepage + (ru ? 'stillglide-ru.jpg' : 'stillglide.jpg');
  const alt = local('Stillglide photo gallery with Alpine landscapes', 'Фотогалерея Stillglide с пейзажами Альп');
  add('link', { rel: 'canonical', href: url });
  for (const hreflang of ['en', 'ru', 'x-default']) {
    add('link', { rel: 'alternate', hreflang, href: homepage + (hreflang === 'ru' ? 'ru/' : '') + path });
  }
  for (const [name, content] of Object.entries({
    description, author: 'Dan Zakirov', robots: 'max-image-preview:large',
    'twitter:card': 'summary_large_image', 'twitter:title': title, 'twitter:description': description,
    'twitter:image': image, 'twitter:image:alt': alt,
  })) add('meta', { name, content });
  for (const [key, content] of Object.entries({
    type: 'website', site_name: 'Stillglide', title, description, url,
    locale: local('en_US', 'ru_RU'), 'locale:alternate': local('ru_RU', 'en_US'),
    image, 'image:width': '1440', 'image:height': '754', 'image:alt': alt,
  })) add('meta', { property: 'og:' + key, content });
  const schema = {
    '@context': 'https://schema.org', '@type': path.startsWith('v/') ? 'TechArticle' : 'WebPage',
    name: title, headline: heading, description, url, inLanguage: lang,
    author: { '@type': 'Person', name: 'Dan Zakirov' },
    isPartOf: { '@type': 'WebSite', name: 'Stillglide', url: homepage },
    about: {
      '@type': 'SoftwareSourceCode', name: 'Stillglide', programmingLanguage: 'TypeScript',
      url: homepage, sameAs: 'https://www.npmjs.com/package/stillglide',
      codeRepository: 'https://github.com/dan-zakirov/stillglide', license: 'https://opensource.org/license/mit',
      author: { '@type': 'Person', name: 'Dan Zakirov' }, version,
    },
  };
  add('script', { type: 'application/ld+json' }, JSON.stringify(schema).replaceAll('<', '\\u003c'));
  return { title, heading, description, files, example, html: '<!doctype html>\n' + doc.documentElement.outerHTML };
}
