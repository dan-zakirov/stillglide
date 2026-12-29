import './site.css';
import { activateLessons, guideExamples, prepareLightboxLessons } from './guide-examples';
import { apiTable, referenceFor } from './docs-api';
import { demoCards, guidePreviews } from './docs-catalog';
import { activateDemo, demoPage, enableSource, sourcePanel } from './docs-demos';
import { accessibility, code, guide, integrations, quickStart } from './docs-guides';
import type { LinkTo, Page } from './docs-guides';
import { enableIntegrations } from './docs-integrations';
import { addRepositoryLinks, downloadUrl } from './repository';
import { migrationPage } from './migration';
import { demos, modules } from './docs-routes';
import { enableAccordions, enableMenus, escapeHtml } from './docs-shared';
import { siteIcon } from './docs-icons';
import { highlightCode } from './site-highlight';
import { docLink, enableLanguageSwitch, language, languageSwitch, localizeLinks, siteRoot } from './language';

const route = document.body.dataset.route ?? '404';
const base = siteRoot ?? document.body.dataset.root ?? './';
const version = __STILLGLIDE_VERSION__;
const asset: LinkTo = path => /^(versions|licenses|changelog)\//.test(path)
  ? docLink(base + path) : base + path;
const href: LinkTo = path => docLink(asset(`v/${version}/${path}`));
document.documentElement.lang = language;
const translations = language === 'ru' ? import('./ru') : undefined;
// Published pages already contain localized HTML. Bind their controls immediately.
const russian = siteRoot ? undefined : await translations;
const bindLightboxExamples = route === 'guide:lightbox' ? await prepareLightboxLessons() : undefined;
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
    ['migration', 'Migrating from Fancybox', href('from-fancybox/')],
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
      { id: '0.1.6', title: '0.1.6', html: '<p>Click anywhere on a single photo to zoom in on its center. Panning stops at the image edges. The controls and caption stay in place as you zoom.</p>' },
      { id: '0.1.5', title: '0.1.5', html: '<p>Download a browser build, a WordPress plugin or a React or Vue starter. The new guide compares four lightboxes and walks through a migration from Fancybox 5.</p>' },
      { id: '0.1.4', title: '0.1.4', html: '<p>On iPhone and iPad, standalone PDF links open in the native viewer so pages fit the screen. In galleries, a document card lets you open the PDF in a new tab.</p><p>Opening and closing a lightbox now preserves the scroll position on pages that set overflow on the body.</p>' },
      { id: '0.1.3', title: '0.1.3', html: '<p>The single-photo viewer keeps the close button near the photo and supports zoom without a toolbar. Videos fit their aspect ratio. Drag down to dismiss a player, open the original from the top left or resize a PDF without reloading it.</p>' },
      { id: '0.1.2', title: '0.1.2', html: '<p>With the toolbar hidden, the close button moves smoothly as you zoom in and out. When you close a photo, the button and caption fade with the viewer controls.</p>' },
      { id: '0.1.1', title: '0.1.1', html: '<p>Zoomed photos now extend behind the controls. Panning stops at the edges of the viewer, and captions stay in place.</p><p>Right-to-left carousels now align the first slide with the right edge, keeping adjacent cards in view.</p>' },
      { id: '0.1.0', title: '0.1.0', html: '<p>The first release includes AirLightbox for modal media, AirCarousel for swipeable tracks, and AirPanzoom for interactive scaling. It includes the optional AirAutoscroll module, interactive guides, runnable examples and browser ES modules.</p>' },
      { id: 'updating', title: 'Updating an installation', html: `<p>Use the same release for your JavaScript and CSS. When using a CDN, update the version in both URLs.</p><p><a href="${asset('versions/')}">View available versions</a></p>` },
    ],
  };
  if (route === 'versions') return {
    title: 'Versions',
    description: 'Open the documentation and examples for a specific package version.',
    sections: [
      { id: version, title: version, html: `<p class="related-links"><a href="${href('')}">Documentation</a><a href="${href('demos/')}">Examples</a><a href="${asset(`changelog/#${version}`)}">Release notes</a></p>
      <p class="related-links"><a href="${downloadUrl('browser')}">Download browser ZIP</a><a href="https://www.npmjs.com/package/${__STILLGLIDE_NAME__}/v/${version}">npm</a><a href="${href('start/#browser')}">jsDelivr / UNPKG</a></p>` },
      ...['0.1.5', '0.1.4', '0.1.3', '0.1.2', '0.1.1', '0.1.0'].map(id => ({
        id, title: id, html: `<p class="related-links"><a href="${asset('changelog/#' + id)}">Release notes</a><a href="https://www.npmjs.com/package/${__STILLGLIDE_NAME__}/v/${id}">npm</a></p>`,
      })),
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
  if (activeDemo) {
    const page = demoPage(activeDemo, href);
    const extra = activeDemo.slug === 'carousel-motion' ? ['fade', 'crossfade', 'creative'] :
      activeDemo.slug === 'carousel-layout' ? ['basic', 'multiple', 'vertical'] :
      activeDemo.slug === 'carousel-data' ? ['autoscroll'] : [];
    if (extra.length) {
      const samples = guideExamples('carousel', asset).filter(section => extra.includes(section.id));
      page.sections.splice(page.sections.findIndex(section => section.id === 'source'), 0, ...samples);
    }
    return page;
  }
  if (route === 'version') return {
    title: 'Documentation',
    description: 'Learn the three Stillglide modules, run examples in the browser, and find the options that shape each interaction.',
    sections: [
      { id: 'start', title: 'Get started', html: `<p>Install Stillglide from npm or use a CDN in plain HTML.</p><a class="site-button primary-button" href="${href('start/')}">Quick start ${siteIcon('arrow-right')}</a>` },
      { id: 'modules', title: 'Modules', html: moduleCards() },
      { id: 'examples', title: 'Live examples', html: demoCards('carousel', href, asset, true) + `<p><a href="${href('demos/')}">Browse all examples</a></p>` },
    ],
  };
  if (route === 'demos') return {
    title: 'Live examples',
    description: 'Try a scenario in the browser, inspect the settings, and take the source with you.',
    sections: modules.map(module => ({ id: module.slug, title: module.name, html: demoCards(module.slug, href, asset, true) })),
  };
  if (route === 'migration') return migrationPage(href, asset);
  if (route === 'start') return quickStart(href);
  if (route === 'integrations') return integrations(href, asset);
  if (route === 'accessibility') return accessibility(href);
  const module = modules.find(entry => route.endsWith(`:${entry.slug}`));
  if (module && sectionGroup === 'guide') {
    const page = guide(module.slug, href);
    const introCount = module.slug === 'lightbox' ? 2 : 1;
    const preview = demos.find(demo => demo.slug === guidePreviews[module.slug])!;
    return { ...page, sections: [
      { id: 'live-preview', title: 'Try it', html: `<div id="guide-preview" data-guide-demo="${preview.slug}"></div>${sourcePanel(preview)}` },
      ...page.sections.slice(0, introCount),
      ...guideExamples(module.slug, asset),
      ...page.sections.slice(introCount),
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
import 'stillglide/${module.slug}.css';`) + `<details class="source api-types"><summary>${siteIcon('chevron')} Exported types</summary>
          <div class="source-body"><ul>${api.types.replace(/\.$/, '').split(', ').map(type => `<li><code>${escapeHtml(type)}</code></li>`).join('')}</ul></div></details>` },
        ...(module.slug === 'lightbox' ? [{
          id: 'image-viewer', title: 'Single photo',
          html: `<p>Import the image viewer separately. Use bind() for links marked with data-air-image, or show() to open an image from code. The caption is plain text. Supply translated labels for viewer, close, error, zoomIn and zoomOut as needed.</p>` +
            code(`import { AirImageLightbox } from 'stillglide/lightbox-image';
import 'stillglide/lightbox-image.css';

const viewer = AirImageLightbox.show({
  src: '/photographs/still-water.webp',
  alt: 'Reflections on the lake',
  caption: 'Still water',
}, { backdrop: 'blur', labels: { close: 'Close photo' } });`) +
            `<p>For zoom, pass AirPanzoom as panzoom and import its CSS. Set zoomButtons to false to hide the zoom buttons and keep gestures and keyboard controls. With zoom enabled, the controls stay in the top corner of the window. The close button defaults to circle with zoom and plain without it. Use closeButtonStyle to override it.</p>
            <p>Use <code>close()</code> for a normal dismissal or <code>destroy()</code> for immediate cleanup. The remaining tables describe AirLightbox.</p>
            <p><a href="${href('guide/lightbox/#choose-viewer')}">Choose a lightbox</a></p>`,
        }] : []),
        { id: 'options', title: 'Options', html: apiTable(api.options, 'Options') },
        { id: 'methods', title: 'Methods', html: apiTable(api.methods, 'Methods') },
        { id: 'events', title: 'Events', html: apiTable(api.events, 'Events') },
        { id: 'plugins', title: 'Extensions', html: `<p>${escapeHtml(api.plugins)}</p>` },
        ...(module.slug === 'carousel' ? [{
          id: 'autoscroll', title: 'Autoscroll',
          html: '<p>Attach continuous motion to an infinite track with two or more pages. Leave timed autoplay off. A positive speed moves forward in CSS pixels per second. A negative speed reverses the direction.</p>' +
            code(`import { AirAutoscroll } from 'stillglide/autoscroll';

const scroll = AirAutoscroll(carousel, {
  speed: 32, autoStart: true, pauseOnHover: true,
});`) +
            `<p>Call <code>pause()</code> and <code>play()</code> from your controls. <code>enabled</code> reports the requested playback state. Dragging, keyboard focus, a hidden tab or an offscreen track temporarily suspend playback. Reduced motion disables automatic start. Call <code>destroy()</code> to detach the module early. Destroying the carousel also removes it.</p><p><a href="${href('guide/carousel/#autoscroll')}">Run the autoscroll example</a></p>`,
        }] : []),
        { id: 'styles', title: 'Styles and labels', html: `<p>${escapeHtml(api.styles)}</p>` },
        { id: 'lifecycle', title: 'Lifecycle', html: `<p>${escapeHtml(api.cleanup)}</p>` },
        { id: 'examples', title: 'Live examples', html: demoCards(module.slug, href, asset) },
      ],
    };
  }
  return resources();
}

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

function toc(page: Page): string {
  const entries = page.sections.flatMap(section => [section, ...(section.anchors ?? [])]);
  return `<nav aria-label="On this page"><ul class="doc-nav-list">${entries.map(section => `<li><a href="#${section.id}">${escapeHtml(section.title)}</a></li>`).join('')}</ul></nav>`;
}

if (!siteRoot) {
  const page = choosePage();
  const title = russian?.translate(page.title) ?? page.title;
  document.title = title.endsWith('Stillglide') ? title : `${title} · Stillglide`;
  localizeLinks();
  document.body.insertAdjacentHTML('afterbegin', `
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="site-header">
    <div class="shell header-row">
      <a class="wordmark" href="${docLink(base)}">${siteIcon('mark', 23)} Stillglide</a>
      <nav class="site-nav wide-nav" aria-label="Primary">${globalLinks()}</nav>
      ${languageSwitch()}
      <details class="mobile-nav" data-site-menu><summary>Menu ${siteIcon('chevron')}</summary><nav aria-label="Primary">${globalLinks()}</nav></details>
    </div>
  </header>
  <div class="shell docs-layout">
    <aside class="side-nav">${navigation()}</aside>
    <main class="doc-content" id="main">
      <div class="mobile-index">
        <details class="mobile-sections" data-site-menu><summary>Sections ${siteIcon('chevron')}</summary>${navigation()}</details>
        <details class="mobile-toc" data-site-menu><summary>On this page ${siteIcon('chevron')}</summary>${toc(page)}</details>
      </div>
      <header class="doc-heading"><h1>${escapeHtml(page.title)}</h1><p>${escapeHtml(page.description)}</p></header>
      ${page.sections.map(({ id, title, html }) => `<section id="${id}" aria-labelledby="heading-${id}"><h2 id="heading-${id}"><a href="#${id}">${escapeHtml(title)}</a></h2>${html}</section>`).join('')}
    </main>
    <aside class="page-toc"><h2>On this page</h2>${toc(page)}</aside>
  </div>`);
}
addRepositoryLinks();
enableLanguageSwitch();
if (siteRoot) void translations?.then(module => module.localizePage());
else russian?.localizePage();
document.dispatchEvent(new Event('stillglide:render'));
enableMenus();
enableAccordions();
if (route === 'integrations') enableIntegrations();
highlightCode();
if (activeDemo) void activateDemo(activeDemo, base);
if (bindLightboxExamples) bindLightboxExamples();
else if (document.querySelector('[data-lesson]')) {
  const subject = activeDemo?.module ?? modules.find(module => route === 'guide:' + module.slug)!.slug;
  void activateLessons(subject).then(() => revealAnchor('instant'));
}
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
  enableSource(guideDemo);
  void import('./docs-live').then(({ mountDemo }) => mountDemo(guidePreview, guideDemo.slug, base)).catch(error => {
    guidePreview.textContent = 'The preview could not load. Use the full example below.';
    console.error(error);
  });
}

const tocLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('.page-toc a'));
const tocTargets = tocLinks.map(link => document.getElementById(link.hash.slice(1)));
let active = -1;
function markSection() {
  const index = tocTargets.reduce((last, target, i) => target && target.getBoundingClientRect().top <= 128 ? i : last, -1);
  if (index === active) return;
  tocLinks[active]?.removeAttribute('aria-current');
  active = index;
  const link = tocLinks[index];
  if (!link) return;
  link.setAttribute('aria-current', 'location');
  const panel = link.closest<HTMLElement>('.page-toc')!;
  const bounds = panel.getBoundingClientRect();
  const item = link.getBoundingClientRect();
  if (item.bottom > bounds.bottom || item.top < bounds.top) {
    panel.scrollTop += item.top - bounds.top - 48;
  }
}
window.addEventListener('scroll', markSection, { passive: true });
markSection();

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
