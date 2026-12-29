import type { AirPanzoomOptions } from 'stillglide/panzoom';
import type { LinkTo, Section } from './docs-guides';
import type { ModuleSlug } from './docs-routes';
import { code } from './docs-guides';
import { siteIcon } from './docs-icons';
import { ribbonPhotos, ribbonToggle } from './ribbon-markup';
import ribbonSource from './ribbon.ts?raw';
import ribbonCss from './ribbon.css?raw';
import fadeSource from './fade.ts?raw';
import creativeSource from './creative.ts?raw';

const photos = [
  ['still-water', 'Reflections on the lake'],
  ['first-light', 'Sunrise on the ridge'],
  ['low-cloud', 'Among the pines'],
  ['last-light', 'Evening in the meadow'],
];

type Example = {
  id: string;
  title: string;
  intro: string;
  html: string;
  css?: string;
  script: string;
};

function example({ id, title, intro, html, css, script }: Example, asset: LinkTo): Section {
  const local = html.replaceAll('="/', '="' + asset(''));
  return { id, title, html: `<p>${intro}</p>
    <div class="guide-example" data-lesson="${id}">${css ? `<style>${css}</style>` : ''}${local}</div>
    <details class="source lesson-code">
      <summary>${siteIcon('chevron')} View code<span class="code-types">HTML${css ? ' · CSS' : ''} · TS</span></summary>
      <div class="source-body">${code(html, 'xml')}${css ? code(css, 'css') : ''}${code(script)}</div>
    </details>` };
}

function lightboxSamples(): Example[] {
  const bind = (id: string, options = '') => `import { AirLightbox } from 'stillglide/lightbox';
import 'stillglide/lightbox.css';

AirLightbox.bind(document.querySelector<HTMLElement>('#${id}')!${options});`;
  const grid = (id: string, items: number) => `<div id="${id}">
${photos.slice(0, items).map(([name, label]) => `  <a href="/photographs/${name}.webp" data-air-lightbox="${id}"
     data-air-caption="${label}">
    <img src="/photographs/${name}-small.webp" alt="${label}">
  </a>`).join('\n')}
</div>`;
  return [
    {
      id: 'image-only', title: 'Single photo',
      intro: 'Open this photo without a carousel. Close it with Escape, the backdrop or the close button. Bind once per container. Call unbind() on teardown to close its viewer and remove the listener.',
      html: `<a id="lake-photo" href="/photographs/still-water.webp" data-air-image
   data-air-caption="Reflections on the lake">
  <img src="/photographs/still-water-small.webp" alt="Reflections on the lake">
</a>`,
      css: '#lake-photo img { display: block; width: min(100%, 420px); border-radius: 14px; }',
      script: `import { AirImageLightbox } from 'stillglide/lightbox-image';
import 'stillglide/lightbox-image.css';

const unbind = AirImageLightbox.bind(document.querySelector<HTMLElement>('#lake-photo')!);`,
    },
    {
      id: 'image-zoom', title: 'Single photo with zoom',
      intro: 'Click anywhere on the photo to zoom in on its center. Click again to fit. Pinch or use the mouse wheel to zoom in on a detail. Use + and - to change the zoom level and 0 to reset.',
      html: `<div class="photo-zoom-pair">
  <a id="forest-photo" href="/photographs/low-cloud.webp" data-air-image
     data-air-caption="Among the pines">
    <img src="/photographs/low-cloud-small.webp" alt="Among the pines">
    <span>Close button only</span>
  </a>
  <a id="ridge-photo" href="/photographs/first-light.webp" data-air-image
     data-air-caption="Sunrise on the ridge">
    <img src="/photographs/first-light-small.webp" alt="Sunrise on the ridge">
    <span>With zoom buttons</span>
  </a>
</div>`,
      css: `.photo-zoom-pair {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
  gap: 20px;
}
.photo-zoom-pair a { display: grid; gap: 10px; cursor: zoom-in; }
.photo-zoom-pair img { width: 100%; aspect-ratio: 3 / 2; object-fit: cover; border-radius: 14px; }`,
      script: `import { AirImageLightbox } from 'stillglide/lightbox-image';
import { AirPanzoom } from 'stillglide/panzoom';
import 'stillglide/lightbox-image.css';
import 'stillglide/panzoom.css';

const forest = document.querySelector<HTMLElement>('#forest-photo')!;
const ridge = document.querySelector<HTMLElement>('#ridge-photo')!;
const unbindForest = AirImageLightbox.bind(forest, { panzoom: AirPanzoom, zoomButtons: false });
const unbindRidge = AirImageLightbox.bind(ridge, { panzoom: AirPanzoom, backdrop: 'white' });`,
    },
    {
      id: 'mosaic', title: 'Image layouts',
      intro: 'Let the first photo span both rows. Each link points to a full image. The smaller file inside it supplies the thumbnail. Use one group name for the entire grid.',
      html: grid('lake-grid', 3),
      css: `#lake-grid {
  display: grid;
  grid-template: repeat(2, minmax(0, 1fr)) / 1.65fr 1fr;
  height: clamp(240px, 42vw, 410px);
  gap: 10px;
}
#lake-grid a:first-child { grid-row: span 2; }
#lake-grid img {
  display: block; width: 100%; height: 100%;
  object-fit: cover; border-radius: 12px;
}`,
      script: bind('lake-grid'),
    },
    {
      id: 'backdrops', title: 'Backdrops and captions',
      intro: 'Open a frame and zoom in. The caption keeps its own space as you pan. Use dark for a dimmed page, blur for frosted glass or white for an opaque white background. Set commonCaption to place the caption above the thumbnail strip.',
      html: grid('ridge-grid', 4),
      css: `#ridge-grid {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px;
}
#ridge-grid img {
  display: block; width: 100%; aspect-ratio: 3 / 4;
  object-fit: cover; border-radius: 10px;
}
@media (max-width: 520px) {
  #ridge-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  #ridge-grid img { aspect-ratio: 4 / 3; }
}`,
      script: bind('ridge-grid', ", {\n  backdrop: 'blur', commonCaption: true,\n}"),
    },
    {
      id: 'html', title: 'HTML content',
      intro: 'Point the link at a hidden element by ID. Inline mode moves the element into the dialog and restores it on close. To leave the original in place, add data-air-mode="clone".',
      html: `<div id="note-example">
  <a href="#trail-note" data-air-lightbox data-air-type="inline">Read the field note</a>
  <article id="trail-note" hidden>
    <h3>Lake trail</h3>
    <p>The last bend opens onto the water. Look for the wooden jetty.</p>
    <button type="button" data-air-close>Close note</button>
  </article>
</div>`,
      script: bind('note-example', ", {\n  closeButtonPosition: 'inside', // 'outside' by default\n}"),
    },
    {
      id: 'videos', title: 'Video',
      intro: 'Link to an MP4 and set a poster. The player reads the video dimensions. Supply the width and height in advance to reserve space. YouTube and Vimeo default to 16:9. Set both dimensions for a different aspect ratio.',
      html: `<div id="film-example">
  <a href="/media/lake-study.mp4" data-air-width="900" data-air-height="600" data-air-lightbox
     data-air-poster="/photographs/still-water.webp"
     data-air-caption="A minute by the lake">Play the lake study</a>
</div>`, script: bind('film-example'),
    },
    {
      id: 'iframe-example', title: 'Embed an iframe',
      intro: 'Set the content type explicitly for a web page. Give the frame a descriptive title and a maximum width. Keep a direct link available for pages that block embedding.',
      html: `<div id="frame-example">
  <a href="/media/field-notes.html" data-air-lightbox
     data-air-type="iframe" data-air-width="680"
     data-air-title="Alpine field notes">Open the field journal</a>
</div>`, script: bind('frame-example'),
    },
  ];
}

const diagramStyles = `.number-track {
  display: grid; grid-template-columns: minmax(0, 1fr);
  --air-carousel-gap: 8px;
}
.number-track > .air-carousel__viewport,
.number-track > .air-carousel__navigation { grid-area: 1 / 1; }
.number-track .air-carousel__slide {
  display: grid; place-items: center;
  height: 166px; background: #f3f3f5;
  color: #974324; border-radius: 12px; font-size: 2rem;
}
.number-track .air-carousel__navigation {
  z-index: 1; align-self: center; justify-content: space-between;
  margin: 0; padding: 8px; pointer-events: none;
}
.number-track .air-carousel__navigation button {
  pointer-events: auto; background: white;
}`;

const layouts = [
  ['basic', 'One slide', 'Drag the panel, choose a dot or use the arrow keys. Each number represents one slide.'],
  ['multiple', 'Multiple slides', 'Resize the window. At 560 px or less, the breakpoints option changes the page size from four slides to two. A matching CSS media query adjusts their widths and keeps the gap at 8 px.'],
  ['vertical', 'Vertical track', 'Set the axis to y and give the viewport a height. Swipe up or down, or use the vertical arrow keys.'],
] as const;

const trackOptions = {
  basic: { transition: 'slide' },
  multiple: {
    transition: 'slide', slidesPerPage: 4, center: false,
    breakpoints: { '(max-width: 560px)': { slidesPerPage: 2 } },
  },
  vertical: { transition: 'slide', axis: 'y' },
  crossfade: { transition: 'crossfade', infinite: true, dots: false, autoplay: { timeout: 4200, pauseOnHover: true } },
} as const;

function trackScript(id: keyof typeof trackOptions) {
  const options = JSON.stringify(trackOptions[id], null, 2).replace(/"([a-zA-Z]+)":/g, '$1:');
  return `import { AirCarousel } from 'stillglide/carousel';
import 'stillglide/carousel.css';

const track = document.querySelector<HTMLElement>('#${id}-track')!;
new AirCarousel(track, ${options});`;
}

function carouselSamples(): Example[] {
  const figures = photos.map(([name, label]) =>
    `  <figure>
    <img src="/photographs/${name}.webp" alt="${label}">
    <figcaption>${label}</figcaption>
  </figure>`).join('\n');
  return [
    ...layouts.map(([id, title, intro]) => ({
      id, title, intro,
      html: `<div id="${id}-track" class="number-track" aria-label="${title}">
  ${Array.from({ length: id === 'multiple' ? 12 : 5 }, (_, i) => `<div>${i + 1}</div>`).join('\n  ')}
</div>`,
      css: diagramStyles + (id === 'multiple' ? `
#multiple-track { --air-carousel-slide-size: calc((100% - 24px) / 4); }
@media (max-width: 560px) {
  #multiple-track { --air-carousel-slide-size: calc((100% - 8px) / 2); }
}` : id === 'vertical' ? `
#vertical-track { --air-carousel-height: 210px; }
#vertical-track .air-carousel__navigation {
  flex-direction: column; align-self: stretch; justify-self: center;
}` : ''), script: trackScript(id),
    })),
    ...(['fade', 'crossfade'] as const).map(id => ({
      id, title: id === 'fade' ? 'Fade mode' : 'Crossfade with captions',
      intro: id === 'fade' ? 'Drag slowly to blend two frames before you release the pointer. The track measures the distance while CSS keeps the slides in place. For a fade after release, use the built-in fade transition.' :
        'Use the button in the lower right to pause or resume playback. Each caption enters with the selected slide. Hovering over a photo pauses the timer.',
      html: `<div id="${id}-track" class="fade-track" aria-label="Mountain light">
${figures}
</div>`,
      css: `.fade-track { display: grid; grid-template-columns: minmax(0, 1fr); }
.fade-track :is(.air-carousel__viewport, .air-carousel__navigation) { grid-area: 1 / 1; }
.fade-track .air-carousel__viewport { border-radius: 16px; }
.fade-track img {
  display: block; width: 100%; height: clamp(240px, 32vw, 370px);
  object-fit: cover;
}
.fade-track figcaption {
  position: absolute; inset: auto 0 0;
  padding: 64px 24px 24px; color: white;
  font: 500 clamp(20px, 3vw, 30px)/1.2 system-ui;
  background: linear-gradient(transparent, rgb(0 0 0 / .78));
}
.fade-track .air-carousel__navigation {
  align-self: center; z-index: 1; justify-content: space-between;
  margin: 0; padding: 10px; pointer-events: none;
}
.fade-track .air-carousel__navigation button { pointer-events: auto; }
#crossfade-track figcaption { padding: 64px 78px 24px 20px; }
#crossfade-track .air-carousel__autoplay {
  grid-area: 1 / 1; place-self: end; z-index: 1; margin: 16px;
  color: white; background: rgb(20 22 27 / .76); border: 1px solid #ffffff80;
}
#crossfade-track .air-carousel__autoplay:hover { background: #17191c; }
#crossfade-track .air-carousel__progress {
  grid-area: 1 / 1; align-self: end; margin: 0 20px 8px;
  z-index: 1; color: white; border-radius: 2px;
}
@media (prefers-reduced-motion: no-preference) {
  .fade-track [data-air-selected] figcaption { animation: rise .55s both; }
  @keyframes rise { from { opacity: 0; translate: 0 12px; } }
}` + (id === 'fade' ? `
#fade-track .air-carousel__track { transform: none; background: #101318; }
#fade-track .air-carousel__slide { translate: none; }` : ''),
      script: id === 'fade' ? fadeSource + `\nmountFade(document.getElementById('fade-track')!);` : trackScript(id),
    })),
    {
      id: 'creative', title: 'Creative perspective',
      intro: 'Drag slowly to turn the side panels. The distance from the center controls rotation and scale on every frame, including while you hold the pointer down.',
      html: `<div id="perspective" aria-label="Alpine triptych">
${photos.map(([name, label]) => `  <div><img src="/photographs/${name}.webp" alt="${label}"></div>`).join('\n')}
</div>`,
      css: `#perspective {
  --air-carousel-slide-size: 36%; --air-carousel-gap: 8px;
  display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; row-gap: 12px;
}
#perspective .air-carousel__viewport { grid-column: 1 / -1; }
#perspective .air-carousel__navigation { grid-area: 2 / 2; margin: 0; }
#perspective .air-carousel__dots { grid-area: 2 / 1; justify-content: start; }
#perspective img {
  display: block; width: 100%; height: clamp(205px, 32vw, 360px);
  object-fit: cover; border-radius: 16px;
}
@media (prefers-reduced-motion: reduce) {
  #perspective img { transform: none !important; }
}`, script: creativeSource + `\nmountPerspective(document.getElementById('perspective')!);`,
    },
    {
      id: 'autoscroll', title: 'Continuous autoscroll',
      intro: 'Import this optional module separately. It moves the track at 32 CSS pixels per second. Hover or drag to hold it, or use the pause button. Motion starts paused when reduced motion is enabled.',
      html: `<div class="scroll-demo">
<button type="button" data-scroll-toggle aria-label="Pause scrolling">${ribbonToggle()}</button>
<div class="scroll-strip" aria-label="Alpine views">
${ribbonPhotos('/')}
</div>
</div>`,
      css: ribbonCss, script: ribbonSource + `
startRibbon(
  document.querySelector<HTMLElement>('.scroll-strip')!,
  document.querySelector<HTMLButtonElement>('[data-scroll-toggle]')!,
);`,
    },
  ];
}

const zoomSettings = {
  'pointer-pan': { panMode: 'mousemove', maxScale: 3, toolbar: { display: ['zoomIn', 'zoomOut', 'reset'] } },
  'custom-controls': { maxScale: 3, wheel: false },
  'map-pins': { width: 764, height: 509, maxScale: 3, pins: true, toolbar: { display: ['zoomIn', 'zoomOut', 'reset'] } },
} satisfies Record<string, AirPanzoomOptions>;

function panzoomSamples(): Example[] {
  return (Object.keys(zoomSettings) as (keyof typeof zoomSettings)[]).map(id => {
    const pins = id === 'map-pins';
    const custom = id === 'custom-controls';
    const photo = photos[pins ? 0 : custom ? 3 : 1];
    const controls = custom ? `
  <div class="zoom-actions">
    <button data-air-panzoom-action="zoomIn">Zoom in</button>
    <button data-air-panzoom-action="rotateCW">Rotate</button>
    <button data-air-panzoom-action="reset">Reset</button>
  </div>` : '';
    const markers = pins ? `
  <button data-air-panzoom-pin data-x="34%" data-y="44%" aria-label="1. Forest">1</button>
  <button data-air-panzoom-pin data-x="66%" data-y="72%" aria-label="2. Lake">2</button>` : '';
    return {
      id, title: pins ? 'Pins on a photograph' : custom ? 'Custom controls' : 'Follow the pointer',
      intro: pins ? 'Zoom and move the photo. The markers follow the source coordinates and keep their size. Choose a marker to identify the feature.' : custom ?
        'Use data-air-panzoom-action on a button inside the viewport. The library handles the action and leaves the caption outside the moving layer.' :
        'Zoom in, then move the mouse across the photograph. On a touch screen, drag to pan. Use Reset to fit the image again.',
      html: `<figure id="${id}-surface" class="photo-lesson" aria-label="${photo[1]}">
  <img data-air-panzoom-content src="/photographs/${photo[0]}.webp"
       alt="${photo[1]}">${markers}${controls}
  <figcaption data-air-panzoom-caption>${photo[1]}</figcaption>
</figure>`,
      css: `.photo-lesson {
  height: clamp(270px, 42vw, 440px);
  margin: 0; border-radius: 16px; background: #f3f4f6;
}
.photo-lesson figcaption { text-align: center; padding: 10px; }` + (custom ? `
.zoom-actions {
  position: absolute; display: flex; gap: 5px;
  inset: 10px 10px auto auto;
}
.zoom-actions button {
  background: white; color: #141518; border: 1px solid #ddd;
  border-radius: 24px; padding: 0 12px; min-height: 44px; cursor: pointer;
}` : pins ? `
.photo-lesson [data-air-panzoom-pin] {
  width: 44px; height: 44px; border-radius: 50%; cursor: pointer;
  background: #16231b; color: white; border: 2px solid white;
}` : ''),
      script: `import { AirPanzoom } from 'stillglide/panzoom';
import 'stillglide/panzoom.css';

const surface = document.querySelector<HTMLElement>('#${id}-surface')!;
new AirPanzoom(surface, ${JSON.stringify(zoomSettings[id], null, 2).replace(/"([a-zA-Z]+)":/g, '$1:')});` + (pins ? `
for (const pin of surface.querySelectorAll('button[data-air-panzoom-pin]')) {
  pin.addEventListener('click', () => {
    surface.querySelector('figcaption')!.textContent = pin.getAttribute('aria-label');
  });
}` : ''),
    };
  });
}

export function guideExamples(slug: ModuleSlug, asset: LinkTo): Section[] {
  const samples = slug === 'lightbox' ? lightboxSamples() : slug === 'panzoom' ? panzoomSamples() : carouselSamples();
  return samples.map(sample => example(sample, asset));
}

const byId = (id: string) => document.getElementById(id)!;

export async function prepareLightboxLessons() {
  const [{ AirImageLightbox }, { AirPanzoom }, { AirLightbox }] = await Promise.all([
    import('stillglide/lightbox-image'), import('stillglide/panzoom'), import('stillglide/lightbox'),
    import('stillglide/lightbox-image.css'), import('stillglide/panzoom.css'),
  ]);
  return () => {
    AirImageLightbox.bind(byId('lake-photo'));
    AirImageLightbox.bind(byId('forest-photo'), { panzoom: AirPanzoom, zoomButtons: false });
    AirImageLightbox.bind(byId('ridge-photo'), { panzoom: AirPanzoom, backdrop: 'white' });
    for (const id of ['lake-grid', 'film-example', 'frame-example']) AirLightbox.bind(byId(id));
    AirLightbox.bind(byId('note-example'), { closeButtonPosition: 'inside' });
    AirLightbox.bind(byId('ridge-grid'), { backdrop: 'blur', commonCaption: true });
  };
}

export async function activateLessons(slug: ModuleSlug): Promise<void> {
  if (slug === 'panzoom') {
    const { AirPanzoom } = await import('stillglide/panzoom');
    for (const key of Object.keys(zoomSettings) as (keyof typeof zoomSettings)[]) {
      const surface = byId(key + '-surface');
      new AirPanzoom(surface, zoomSettings[key]);
      for (const pin of surface.querySelectorAll('button[data-air-panzoom-pin]')) {
        pin.addEventListener('click', () => {
          surface.querySelector('figcaption')!.textContent = pin.getAttribute('aria-label');
        });
      }
    }
  } else {
    const { AirCarousel } = await import('stillglide/carousel');
    for (const [id, options] of Object.entries(trackOptions)) {
      const track = byId(id + '-track');
      if (!track) continue;
      new AirCarousel(track, options);
    }
    const fade = byId('fade-track');
    if (fade) {
      const { mountFade } = await import('./fade');
      mountFade(fade);
    }
    const perspective = byId('perspective');
    if (perspective) {
      const { mountPerspective } = await import('./creative');
      mountPerspective(perspective);
    }
    if (byId('autoscroll')) {
      const { startRibbon } = await import('./ribbon');
      startRibbon(byId('autoscroll').querySelector('.scroll-strip')!, byId('autoscroll').querySelector('button')!);
    }
  }
}
