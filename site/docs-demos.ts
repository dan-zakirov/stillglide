import { npmVersion } from './repository';
import type { Demo } from './docs-routes';
import type { LinkTo, Page } from './docs-guides';
import { code } from './docs-guides';
import { copyLabel, siteIcon } from './docs-icons';
import { highlightCode } from './site-highlight';

const relatedOptions: Partial<Record<Demo['slug'], string>> = {
  dialogs: 'closeButtonPosition', media: 'plugins', 'carousel-layout': 'slidesPerPage',
  'carousel-data': 'preload', 'carousel-motion': 'transition', 'panzoom-photo': 'panMode',
  'panzoom-pins': 'plugins', 'carousel-cards': 'slidesPerPage', history: 'hash',
  gestures: 'toolbar', composition: 'methods-slideTo',
};

const instructions: Record<Exclude<Demo['slug'], 'carousel-cards'>, string> = {
  photos: 'Open the single image, or browse either gallery with arrow keys, swipes, and thumbnails. Try opening the first gallery from its cover or jump straight to the second frame.',
  gestures: 'Choose settings before opening any photograph. Swipe up or down at fit scale, then pinch to zoom and drag to pan. Set the slideshow to start on opening, or move its progress indicator from the toolbar to the active slide.',
  dialogs: 'Open a form or read the long note. On a touchscreen, scroll through the text. To close the window, swipe down at the top or up at the end.',
  media: 'Drag the video or the handle above a frame down to close it. Open the original from the top left. For PDFs, drag the lower right corner to resize or press the expand button to fill the viewer. Focus that button and use the arrow keys for fine adjustments.',
  history: 'Open the second frame from its named URL. Change frames, then use Back or Forward and watch the current item follow browser history.',
  'carousel-layout': 'Resize the window to see the track change between three cards per page and one. Drag or use the arrows to browse either layout.',
  'carousel-data': 'Jump to a slide, insert or remove it, or start playback. To load more during a drag, enable Load near the end and drag forward from slide 62.',
  'carousel-motion': 'Choose a transition, then swipe or use the arrow buttons to compare how the frames change.',
  'panzoom-photo': 'Use the toolbar, wheel, or pinch to zoom. Change the zoom level and enable Follow pointer to pan the enlarged image from the pointer position.',
  'panzoom-pins': 'Choose a pin to read its room details, then rotate or scale the plan and select it again.',
  composition: 'Swipe the carousel and select a photo to open it. Zoom in or move to another photo, then close the viewer to return to that slide in the carousel.',
};

const cardExamples = [
  { id: 'posts', title: 'Photo journal posts', kind: 'posts', instruction: 'Swipe through the photo journal or use the arrows. The number of posts per page adapts to the available space.' },
  { id: 'route-cards', title: 'Trail cards', kind: 'routes', instruction: 'Browse one card at a time. Each uses a photograph, a short description, and route details.' },
  { id: 'photo-series', title: 'Photo series', kind: 'photos', instruction: 'Browse a centered photograph with a caption. The neighboring frames stay in view and the sequence loops.' },
] as const;

function cardExample(kind: string): string {
  return `<div class="card-carousel-example"><div data-card-carousel="${kind}"></div></div>`;
}

const carouselSections: Partial<Record<Demo['slug'], {
  preview: string;
  examples: readonly { id: string; title: string; slug: string; instruction: string }[];
}>> = {
  'carousel-layout': {
    preview: 'Responsive cards',
    examples: [
      { id: 'centered-cards', title: 'Centered cards', slug: 'carousel-centered', instruction: 'Drag the centered card. Both neighbors stay visible, and the track wraps at either end.' },
      { id: 'axis-and-sizing', title: 'Axis and sizing', slug: 'carousel-axis', instruction: 'Switch to Vertical or Right to left to change the drag and arrow-key directions. In Horizontal mode, enable Adaptive height and browse to a taller slide.' },
    ],
  },
  'carousel-data': {
    preview: 'Virtual slides and playback',
    examples: [
      { id: 'synchronized-tracks', title: 'Synchronized tracks', slug: 'carousel-sync', instruction: 'Choose a thumbnail or focus either track and press an arrow key. The other track moves to the same photograph.' },
    ],
  },
  'carousel-motion': {
    preview: 'Slide transitions',
    examples: [
      { id: 'parallax-photos', title: 'Parallax photographs', slug: 'carousel-parallax', instruction: 'Drag slowly to see each photograph move inside its frame at a different speed from the track.' },
    ],
  },
  composition: {
    preview: 'Open a photo from a carousel',
    examples: [
      { id: 'inline-zoom', title: 'Zoom within a slide', slug: 'carousel-zoom', instruction: 'Swipe at fit scale to change photos. Zoom in and drag to explore the current photo, then reset to resume swiping.' },
      { id: 'field-notes-gallery', title: 'Gallery with field notes', slug: 'field-notes-gallery', instruction: 'Open the gallery to see the notes alongside each photograph. On a narrow screen, the notes appear below the image and the viewer opens with a filmstrip.' },
    ],
  },
};

function carouselExample(slug: string): string {
  return `<div data-carousel-example="${slug}"></div>`;
}

export function demoPage(demo: Demo, url: LinkTo): Page {
  const api = relatedOptions[demo.slug] ?? 'startIndex';
  const carousel = carouselSections[demo.slug];
  const examples = demo.slug === 'carousel-cards' ? cardExamples.map(example => ({
    id: example.id, title: example.title, html: `<p>${example.instruction}</p>${cardExample(example.kind)}`,
  })) : [
    { id: 'preview', title: carousel?.preview ?? 'Try it', html: `<p>${instructions[demo.slug]}</p><div id="live-example"></div>` },
    ...(carousel?.examples.map(example => ({
      id: example.id, title: example.title, html: `<p>${example.instruction}</p>${carouselExample(example.slug)}`,
    })) ?? []),
  ];
  return {
    title: demo.title,
    description: demo.description,
    sections: [
      ...examples,
      { id: 'source', title: 'Source files', html: sourcePanel(demo) },
      { id: 'settings', title: 'Related settings', html: `<p><a href="${url(`api/${demo.module}/#${api}`)}">API and settings</a> · <a href="${url(`guide/${demo.module}/`)}">Module guide</a></p>` },
    ],
  };
}

const sources = [
  { path: 'site/docs-icons.ts', read: () => import('./docs-icons.ts?raw') },
  { path: 'site/site.css', read: () => import('./site.css?raw') },
  { path: 'site/docs-carousel.css', read: () => import('./docs-carousel.css?raw') },
];

function sourceFiles(demo: Demo) {
  return demo.slug === 'carousel-cards'
    ? [{ path: 'site/docs-card-carousels.ts', read: () => import('./docs-card-carousels.ts?raw') }, ...sources]
    : [
      { path: 'site/docs-live.ts', read: () => import('./docs-live.ts?raw') },
      ...sources,
      { path: 'site/library-plan.ts', read: () => import('./library-plan.ts?raw') },
    ];
}

export function sourcePanel(demo: Demo): string {
  const paths = sourceFiles(demo).map(file => file.path).join(' ');
  return `<details class="source" data-demo-source="${demo.slug}">
    <summary>${siteIcon('chevron')} View and download source</summary>
    <div class="source-body" aria-live="polite">
      <p>Save all files beside index.html. Use the downloaded filenames without the <code>site/</code> prefix. Copy <code>photographs/</code> and <code>media/</code> from the <a href="https://github.com/dan-zakirov/stillglide/tree/dev/public">sample files</a> into the <code>public/</code> folder in that directory. Run these commands from the example directory.</p>
        ${code(`npm install ${__STILLGLIDE_NAME__}@${npmVersion} lucide@1.89.0
npm install --save-dev --save-exact vite@8.4.2
npx vite --host 127.0.0.1`, 'bash')}
      <div data-source-files="${paths}"><h3>index.html</h3>${code(bootstrap(demo), 'xml')}</div>
    </div>
  </details>`;
}

function bootstrap(demo: Demo): string {
  const cards = demo.slug === 'carousel-cards';
  const extras = carouselSections[demo.slug]?.examples.map(example => `
      <section id="${example.id}">
        <h2>${example.title}</h2>
        <p>${example.instruction}</p>
        ${carouselExample(example.slug)}
      </section>`).join('') ?? '';
  const preview = cards ? cardExamples.map(example => `
      <section id="${example.id}"><h2>${example.title}</h2><p>${example.instruction}</p>${cardExample(example.kind)}</section>`).join('') : `
      <div id="live-example"></div>${extras}`;
  const startup = cards ? `
      import { mountCardCarousels } from './docs-card-carousels.ts';
      mountCardCarousels(document, './');` : `
      import { mountDemo } from './docs-live.ts';
      mountDemo(document.getElementById('live-example'), ${JSON.stringify(demo.slug)}, './');
      for (const root of document.querySelectorAll('[data-carousel-example]')) {
        mountDemo(root, root.dataset.carouselExample, './');
      }`;
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${demo.title} · Stillglide</title>
    <link rel="stylesheet" href="./site.css">
  </head>
  <body>
    <main class="shell">
      <h1>${demo.title}</h1>${preview}
    </main>
    <script type="module">${startup}
    </script>
  </body>
</html>`;
}

export async function activateDemo(demo: Demo, assetBase: string): Promise<void> {
  const root = document.getElementById('live-example');
  if (root) {
    try {
      const { mountDemo } = await import('./docs-live');
      mountDemo(root, demo.slug, assetBase);
      for (const example of document.querySelectorAll<HTMLElement>('[data-carousel-example]')) {
        mountDemo(example, example.dataset.carouselExample!, assetBase);
      }
      if (carouselSections[demo.slug] && location.hash) {
        requestAnimationFrame(() => {
          document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
        });
      }
    } catch (error) {
      root.textContent = 'The example could not load. Reload this page to try again.';
      console.error(error);
    }
  }
  enableSource(demo);
}

export function enableSource(demo: Demo): void {
  const details = document.querySelector<HTMLDetailsElement>('[data-demo-source]')!;
  const content = details.querySelector<HTMLElement>('[data-source-files]')!;
  let loading = false;
  const load = async () => {
    if (!details.open || loading) return;
    loading = true;
    content.textContent = 'Loading source…';
    try {
      const entries = [
        { path: 'index.html', source: bootstrap(demo) },
        ...await Promise.all(sourceFiles(demo).map(async file => ({ path: file.path, source: (await file.read()).default }))),
      ];
      content.innerHTML = entries.map((file, index) => `<div class="source-header">
        <h3>${file.path}</h3>
        <div><button class="copy-code" data-copy-index="${index}" type="button">${copyLabel()}</button>
        <button class="copy-code" data-download-index="${index}" type="button">${siteIcon('download', 16)} Download</button></div>
      </div>${code(file.source, file.path.endsWith('.html') ? 'xml' : file.path.endsWith('.css') ? 'css' : 'typescript')}`).join('');
      highlightCode(content);
      entries.forEach((file, index) => {
        const copy = content.querySelector<HTMLButtonElement>(`[data-copy-index="${index}"]`)!;
        const download = content.querySelector<HTMLButtonElement>(`[data-download-index="${index}"]`)!;
        copy.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(file.source);
            copy.innerHTML = copyLabel(true);
            setTimeout(() => { copy.innerHTML = copyLabel(); }, 1800);
          } catch {
            const block = copy.closest('.source-header')?.nextElementSibling;
            if (!block) return;
            const selection = getSelection();
            const range = document.createRange();
            range.selectNodeContents(block);
            selection?.removeAllRanges();
            selection?.addRange(range);
          }
        });
        download.addEventListener('click', () => {
          const href = URL.createObjectURL(new Blob([file.source], { type: 'text/plain' }));
          const link = document.createElement('a');
          link.href = href;
          link.download = file.path.split('/').at(-1)!;
          link.click();
          setTimeout(() => URL.revokeObjectURL(href), 1000);
        });
      });
    } catch {
      loading = false;
      content.textContent = 'Source could not load. Close and reopen this section to retry.';
    }
  };
  details.addEventListener('toggle', () => void load());
  const showSource = () => {
    if (location.hash === '#source') details.open = true;
  };
  window.addEventListener('hashchange', showSource);
  showSource();
  void load();
}
