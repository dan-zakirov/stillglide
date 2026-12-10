import './site.css';
import { apiTable, referenceFor } from './docs-api';
import { demoCards, guidePreviews } from './docs-catalog';
import { activateDemo, demoPage } from './docs-demos';
import { accessibility, code, guide, integrations, quickStart } from './docs-guides';
import type { LinkTo, Page } from './docs-guides';
import { enableIntegrations } from './docs-integrations';
import { demos, modules } from './docs-routes';
import { enableAccordions, enableMenus, escapeHtml } from './docs-shared';
import { siteIcon } from './docs-icons';
import { highlightCode } from './site-highlight';

const route = document.body.dataset.route ?? '404';
const base = document.body.dataset.root ?? './';
const version = __STILLGLIDE_VERSION__;
const asset: LinkTo = path => `${base}${path}`;
const href: LinkTo = path => asset(`v/${version}/${path}`);
const activeDemo = demos.find(demo => route === `demo:${demo.slug}`);
const sectionGroup = route.split(':')[0];

type NavItem = readonly [id: string, label: string, url: string];
const moduleLinks = (section: 'guide' | 'api') => modules.map(module => [
  `${section}:${module.slug}`, module.name, href(`${section}/${module.slug}/`),
] as const);
const navGroups: readonly (readonly [string, readonly NavItem[]])[] = [
  ['Learn', [['version', 'Overview', href('')], ['start', 'Quick start', href('start/')]]],
  ['Guides', moduleLinks('guide')],
  ['API reference', moduleLinks('api')],
  ['Resources', [
    ['demos', 'Live examples', href('demos/')],
    ['integrations', 'Integrations', href('integrations/')],
    ['accessibility', 'Accessibility', href('accessibility/')],
    ['changelog', 'Changelog', asset('changelog/')],
    ['versions', 'Versions', asset('versions/')],
    ['licenses', 'Licenses', asset('licenses/')],
  ]],
];

function moduleCards(): string {
  return `<div class="module-grid">${modules.map(module => `<a class="module-card" href="${href(`guide/${module.slug}/`)}">
    ${siteIcon(module.slug, 24)}
    <h3>${module.name} ${siteIcon('arrow-up-right')}</h3>
    <p>${module.summary}</p>
  </a>`).join('')}</div>`;
}

function resources(): Page {
  if (route === 'changelog') return {
    title: 'Changelog',
    description: 'Changes in each Stillglide release and the commands to install a saved package.',
    sections: [
      { id: version, title: version, html: '<p>The first local candidate includes AirLightbox for modal media, AirCarousel for swipeable tracks, and AirPanzoom for interactive scaling. This release adds the documentation, runnable examples, and browser ESM entry.</p>' },
      { id: 'updating', title: 'Updating an installation', html: `<p>Install the exact release archive and update JavaScript and CSS together. If the site hosts more than one release, keep each version’s examples and assets under its own entry.</p><p><a href="${asset('versions/')}">View available versions</a></p>` },
    ],
  };
  if (route === 'versions') return {
    title: 'Versions',
    description: 'Open the documentation and examples for a specific package version.',
    sections: [
      { id: version, title: version, html: `<p><a href="${href('')}">Documentation</a> · <a href="${href('demos/')}">Examples</a> · <a href="${asset(`changelog/#${version}`)}">Release notes</a></p>
      <p>Local archive <code>${__STILLGLIDE_NAME__}-${version}.tgz</code>. The candidate manifest records archive integrity and hashes for the browser build.</p>` },
    ],
  };
  if (route === 'licenses') return {
    title: 'Licenses',
    description: 'Stillglide library code is licensed under the MIT License.',
    sections: [
      { id: 'package', title: 'Library', html: '<p>The package includes the full license text in <code>LICENSE</code>. Include that notice when redistributing the library.</p>' },
      { id: 'examples', title: 'Example materials', html: '<p>The photographs, lake study video, floor plan, and field notes were prepared for the Stillglide examples. Embedded maps and third-party videos are served by their respective providers.</p>' },
      { id: 'third-party', title: 'Documentation dependencies', html: `<ul><li><a href="${asset('third-party/lucide.txt')}">Lucide</a> (ISC)</li><li><a href="${asset('third-party/highlight-js.txt')}">Highlight.js</a> (BSD-3-Clause)</li></ul>` },
    ],
  };
  return {
    title: 'Page not found',
    description: 'This address does not match a page in the current documentation.',
    sections: [{ id: 'back', title: 'Continue browsing', html: `<div class="site-actions"><a class="site-button primary-button" href="${href('')}">Documentation</a><a class="site-button" href="${href('demos/')}">Live examples</a></div>` }],
  };
}

function choosePage(): Page {
  if (activeDemo) return demoPage(activeDemo, href, asset);
  if (route === 'version') return {
    title: 'Documentation',
    description: 'Learn the three Stillglide modules, run examples in the browser, and find the options that shape each interaction.',
    sections: [
      { id: 'start', title: 'Get started', html: `<p>Install a local archive or load the browser module over HTTP.</p><a class="site-button primary-button" href="${href('start/')}">Quick start ${siteIcon('arrow-right')}</a>` },
      { id: 'modules', title: 'Modules', html: moduleCards() },
      { id: 'examples', title: 'Live examples', html: demoCards('carousel', href, asset, true) + `<p><a href="${href('demos/')}">Browse all examples</a></p>` },
    ],
  };
  if (route === 'demos') return {
    title: 'Live examples',
    description: 'Try a scenario in the browser, inspect the settings, and take the source with you.',
    sections: modules.map(module => ({ id: module.slug, title: module.name, html: demoCards(module.slug, href, asset, true) })),
  };
  if (route === 'start') return quickStart(href);
  if (route === 'integrations') return integrations(href, asset);
  if (route === 'accessibility') return accessibility(href);
  const module = modules.find(entry => route.endsWith(`:${entry.slug}`));
  if (module && sectionGroup === 'guide') {
    const page = guide(module.slug, href);
    const preview = guidePreviews[module.slug];
    return { ...page, sections: [
      { id: 'live-preview', title: 'Try it', html: `<div id="guide-preview" data-guide-demo="${preview}"></div><p><a href="${href(`demos/${preview}/#source`)}">View the full example and source</a></p>` },
      ...page.sections,
      { id: 'examples', title: 'More examples', html: demoCards(module.slug, href, asset) },
    ] };
  }
  if (module && sectionGroup === 'api') {
    const api = referenceFor(module.slug);
    return {
      title: `${module.name} API`,
      description: `Imports, options, methods, and event details for ${module.symbol}.`,
      sections: [
        { id: 'imports', title: 'Imports and types', html: code(`import { ${module.symbol} } from 'stillglide/${module.slug}';
import 'stillglide/${module.slug}.css';`) + `<p>${escapeHtml(api.types)}</p>` },
        { id: 'options', title: 'Options', html: apiTable(api.options, 'Options') },
        { id: 'methods', title: 'Methods', html: apiTable(api.methods, 'Methods') },
        { id: 'events', title: 'Events', html: apiTable(api.events, 'Events') },
        { id: 'plugins', title: 'Extensions', html: `<p>${escapeHtml(api.plugins)}</p>` },
        { id: 'styles', title: 'Styles and labels', html: `<p>${escapeHtml(api.styles)}</p>` },
        { id: 'lifecycle', title: 'Lifecycle', html: `<p>${escapeHtml(api.cleanup)}</p>` },
        { id: 'examples', title: 'Live examples', html: demoCards(module.slug, href, asset) },
      ],
    };
  }
  return resources();
}

const page = choosePage();

function globalLinks(): string {
  return `<a href="${href('')}"${route === 'version' ? ' aria-current="page"' : ''}>Documentation</a>
    <a href="${href('demos/')}"${route === 'demos' ? ' aria-current="page"' : ''}>Examples</a>
    <a class="version-link" href="${asset('versions/')}"${route === 'versions' ? ' aria-current="page"' : ''} aria-label="Version ${version}">${version}</a>`;
}

function navigation(): string {
  return `<nav aria-label="Documentation sections">${navGroups.map(([title, items]) => `<div class="doc-nav-group">
    <h2>${title}</h2><ul class="doc-nav-list">${items.map(([id, label, url]) => `<li><a href="${url}"${id === route ? ' aria-current="page"' : id === 'demos' && activeDemo ? ' aria-current="location"' : ''}>${label}</a></li>`).join('')}</ul>
  </div>`).join('')}</nav>`;
}

function toc(): string {
  const entries = page.sections.flatMap(section => [section, ...(section.anchors ?? [])]);
  return `<nav aria-label="On this page"><ul class="doc-nav-list">${entries.map(section => `<li><a href="#${section.id}">${escapeHtml(section.title)}</a></li>`).join('')}</ul></nav>`;
}

document.title = `${page.title} · Stillglide`;
document.body.insertAdjacentHTML('beforeend', `
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="site-header">
    <div class="shell header-row">
      <a class="wordmark" href="${base}">${siteIcon('mark', 23)} Stillglide</a>
      <nav class="site-nav wide-nav" aria-label="Primary">${globalLinks()}</nav>
      <details class="mobile-nav" data-site-menu><summary>Menu ${siteIcon('chevron')}</summary><nav aria-label="Primary">${globalLinks()}</nav></details>
    </div>
  </header>
  <div class="shell docs-layout">
    <aside class="side-nav">${navigation()}</aside>
    <main class="doc-content" id="main">
      <details class="mobile-sections" data-site-menu><summary>Sections ${siteIcon('chevron')}</summary>${navigation()}</details>
      <details class="mobile-toc" data-site-menu><summary>On this page ${siteIcon('chevron')}</summary>${toc()}</details>
      <header class="doc-heading"><h1>${escapeHtml(page.title)}</h1><p>${escapeHtml(page.description)}</p></header>
      ${page.sections.map(({ id, title, html }) => `<section id="${id}" aria-labelledby="heading-${id}"><h2 id="heading-${id}"><a href="#${id}">${escapeHtml(title)}</a></h2>${html}</section>`).join('')}
    </main>
    <aside class="page-toc"><h2>On this page</h2>${toc()}</aside>
  </div>
  <footer class="site-footer shell">
    <a class="footer-brand" href="${base}">Stillglide</a>
    <nav aria-label="Resources"><a href="${asset('changelog/')}">Changelog</a><a href="${asset('versions/')}">Versions</a><a href="${asset('licenses/')}">Licenses</a></nav>
  </footer>`);
enableMenus();
enableAccordions();
if (route === 'integrations') enableIntegrations();
highlightCode();
if (activeDemo) void activateDemo(activeDemo, base);
const cardCarousels = document.querySelectorAll<HTMLElement>('[data-card-carousel]');
if (cardCarousels.length) {
  void import('./docs-card-carousels').then(({ mountCardCarousels }) => mountCardCarousels(document, base)).catch(error => {
    for (const carousel of cardCarousels) carousel.textContent = 'This example could not load. Reload the page to try again.';
    console.error(error);
  });
}
const guidePreview = document.querySelector<HTMLElement>('[data-guide-demo]');
const guideDemo = demos.find(demo => demo.slug === guidePreview?.dataset.guideDemo);
if (guidePreview && guideDemo) {
  void import('./docs-live').then(({ mountDemo }) => mountDemo(guidePreview, guideDemo.slug, base)).catch(error => {
    guidePreview.textContent = 'The preview could not load. Use the full example below.';
    console.error(error);
  });
}

function revealAnchor(behavior: ScrollBehavior): void {
  if (!location.hash) return;
  try {
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!target) return;
    const margin = Number.parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
    window.scrollTo({ top: scrollY + target.getBoundingClientRect().top - margin, behavior });
  } catch {
    // A malformed URL fragment has no matching document section.
  }
}

window.addEventListener('pageshow', () => requestAnimationFrame(() => revealAnchor('instant')));
window.addEventListener('hashchange', () => requestAnimationFrame(() => revealAnchor('auto')));
