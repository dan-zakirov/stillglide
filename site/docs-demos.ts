import type { Demo } from './docs-routes';
import type { LinkTo, Page } from './docs-guides';
import { code } from './docs-guides';
import { copyLabel, siteIcon } from './docs-icons';
import { highlightCode } from './site-highlight';

const existing = {
  dialogs: { name: 'media', anchor: '', api: 'methods-show' },
  media: { name: 'media', anchor: '', api: 'plugins' },
  'carousel-layout': { name: 'carousel', anchor: '#layout-title', api: 'slidesPerPage' },
  'carousel-data': { name: 'carousel', anchor: '#data-title', api: 'preload' },
  'carousel-motion': { name: 'carousel', anchor: '#photographs-title', api: 'transition' },
  'panzoom-photo': { name: 'panzoom', anchor: '#landscape', api: 'panMode' },
  'panzoom-pins': { name: 'panzoom', anchor: '#floor-plan', api: 'plugins' },
} as const;

const instructions: Record<Exclude<Demo['slug'], 'carousel-cards'>, string> = {
  photos: 'Open the single image, or browse either gallery with arrow keys, swipes, and thumbnails. Try opening the first gallery from its cover or jump straight to the second frame.',
  gestures: 'Choose settings before opening any photograph. Swipe up or down at fit scale, then pinch to zoom and drag to pan. Set the slideshow to start on opening, or move its progress indicator from the toolbar to the active slide.',
  dialogs: 'Open the inline form and type a note. Open and close the photography note to return to the form. Open a copy to edit a separate draft, or load a filtered HTML fragment.',
  media: 'Open the local film, iframe, and PDF. In a gallery, the local film pauses on slide change and returns to the same position. Use Open source in the viewer when a provider embed fails.',
  history: 'Open the second frame from its named URL. Change frames, then use Back or Forward and watch the current item follow browser history.',
  'carousel-layout': 'Resize the window to see the track change between three cards per page and one. Drag or use the arrows to browse either layout.',
  'carousel-data': 'Jump to a slide, insert or remove it, or start playback. To load more during a drag, enable Load near the end and drag forward from slide 62.',
  'carousel-motion': 'Choose a transition, then swipe or use the arrow buttons to compare how the frames change.',
  'panzoom-photo': 'Use the toolbar, wheel, or pinch to zoom. Change the zoom level and enable Follow pointer to pan the enlarged image from the pointer position.',
  'panzoom-pins': 'Choose a pin to read its room details, then rotate or scale the plan and select it again.',
  composition: 'Swipe the carousel and select a photo to open it. Zoom in or move to another photo, then close the viewer to return to that slide in the carousel.',
};

const cardExamples = [
  { id: 'vacancies', title: 'Vacancy cards', kind: 'jobs', instruction: 'Swipe or use the controls to browse a list of example vacancies. The track groups cards as the available width changes.' },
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

function frame(slug: Demo['slug']): (typeof existing)[keyof typeof existing] | undefined {
  return slug in existing ? existing[slug as keyof typeof existing] : undefined;
}

export function demoPage(demo: Demo, url: LinkTo, asset: LinkTo): Page {
  const sample = frame(demo.slug);
  const api = sample?.api ?? (demo.slug === 'carousel-cards' ? 'slidesPerPage' : demo.slug === 'history' ? 'hash' : demo.slug === 'gestures' ? 'toolbar' : demo.slug === 'composition' ? 'methods-slideTo' : 'startIndex');
  const src = sample ? asset(`examples/${sample.name}.html${sample.anchor}`) : '';
  const sampleName = sample?.name === 'media' ? 'media' : sample?.name === 'panzoom' ? 'Panzoom' : 'Carousel';
  const carousel = carouselSections[demo.slug];
  const examples = demo.slug === 'carousel-cards' ? cardExamples.map(example => ({
    id: example.id, title: example.title, html: `<p>${example.instruction}</p>${cardExample(example.kind)}`,
  })) : [
    { id: 'preview', title: carousel?.preview ?? 'Try it', html: `<p>${instructions[demo.slug]}</p><div id="live-example"></div>
      ${sample ? `<p><a href="${src}">Open the full ${sampleName} examples</a></p>` : ''}` },
    ...(carousel?.examples.map(example => ({
      id: example.id, title: example.title, html: `<p>${example.instruction}</p>${carouselExample(example.slug)}`,
    })) ?? []),
  ];
  return {
    title: demo.title,
    description: demo.description,
    sections: [
      ...examples,
      { id: 'source', title: 'Source files', html: `<details class="source" data-demo-source><summary>${siteIcon('chevron')} View and download source</summary><div class="source-body" aria-live="polite"></div></details>` },
      { id: 'settings', title: 'Related settings', html: `<p><a href="${url(`api/${demo.module}/#${api}`)}">API and settings</a> · <a href="${url(`guide/${demo.module}/`)}">Module guide</a></p><p>Scenarios ${demo.ids}</p>` },
    ],
  };
}

const sources = [
  { path: 'site/docs-icons.ts', read: () => import('./docs-icons.ts?raw') },
  { path: 'site/site.css', read: () => import('./site.css?raw') },
  { path: 'site/docs-carousel.css', read: () => import('./docs-carousel.css?raw') },
];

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
  const details = document.querySelector<HTMLDetailsElement>('[data-demo-source]')!;
  const content = details.querySelector<HTMLElement>('.source-body')!;
  let loading = false;
  const load = async () => {
    if (!details.open || loading) return;
    loading = true;
    content.textContent = 'Loading source…';
    try {
      const liveSource = demo.slug === 'carousel-cards'
        ? { path: 'site/docs-card-carousels.ts', read: () => import('./docs-card-carousels.ts?raw') }
        : { path: 'site/docs-live.ts', read: () => import('./docs-live.ts?raw') };
      const entries = [
        ...await Promise.all([liveSource, ...sources].map(async file => ({ path: file.path, source: (await file.read()).default }))),
        { path: 'index.html', source: bootstrap(demo) },
      ];
      content.innerHTML = `<p>Save the files in one directory. Copy <code>photographs/</code> and <code>media/</code> from the root of the static Stillglide build into a <code>public/</code> folder in that directory. Place the local package archive next to <code>index.html</code> and run:</p>
        ${code(`npm install ./${__STILLGLIDE_NAME__}-${__STILLGLIDE_VERSION__}.tgz lucide@1.89.0
npm install --save-dev --save-exact vite@8.4.2
npx vite --host 127.0.0.1`, 'bash')}` + entries.map((file, index) => `<div class="source-header">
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
}
