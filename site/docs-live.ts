import { mountLibraryPlan } from './library-plan';
import { AirCarousel } from 'stillglide/carousel';
import type { AirCarouselOptions, AirCarouselTransition } from 'stillglide/carousel';
import { AirLightbox } from 'stillglide/lightbox';
import type { AirLightboxOptions } from 'stillglide/lightbox';
import { AirPanzoom } from 'stillglide/panzoom';
import type { AirPanzoomZoomLevel } from 'stillglide/panzoom';
import 'stillglide/lightbox.css';
import 'stillglide/carousel.css';
import 'stillglide/panzoom.css';
import './docs-carousel.css';
import { siteCheckbox, siteIcon, styleSelects } from './docs-icons';

const photographs = [
  { file: 'still-water', caption: 'Still water', alt: 'Evergreens reflected in a quiet mountain lake' },
  { file: 'first-light', caption: 'First light', alt: 'Dawn on the pale rock of an alpine ridge' },
  { file: 'low-cloud', caption: 'Low cloud', alt: 'Bands of forest fading into mountain mist' },
  { file: 'last-light', caption: 'Last light', alt: 'Golden meadow below a dark mountain range' },
] as const;

const carouselNavigation = {
  previousTemplate: siteIcon('chevron-left', 21),
  nextTemplate: siteIcon('chevron-right', 21),
};

const carouselTransitions: Record<string, AirCarouselTransition> = {
  slide: 'slide', fade: 'fade', crossfade: 'crossfade', classic: 'classic', none: 'none',
  custom: ({ incoming, outgoing, progress }) => {
    for (const slide of incoming) slide.style.setProperty('--air-carousel-item-scale', String(.88 + progress * .12));
    for (const slide of outgoing) slide.style.setProperty('--air-carousel-item-opacity', String(1 - progress));
  },
};

function carouselSettings(slug: string): string {
  if (slug === 'carousel-axis') {
    return `<form class="demo-controls" aria-label="Track settings">
      <label>Axis <select name="axis"><option value="x">Horizontal</option><option value="rtl">Right to left</option><option value="y">Vertical</option></select></label>
      <label>Slides per page <select name="group"><option value="auto">Auto</option><option value="1" selected>One</option><option value="2">Two</option></select></label>
      ${siteCheckbox('adaptive', 'Adaptive height')}
      ${siteCheckbox('free', 'Free scroll')}
    </form>`;
  }
  if (slug === 'carousel-data') {
    return `<form class="demo-controls virtual-controls" aria-label="Virtual slides">
      <div class="slide-jump">
      <label>Slide <input name="index" type="number" min="1" value="36" required></label>
      <button class="site-button" type="submit">Go to slide</button>
      </div>
      <div class="slide-edits">
      <button class="site-button" type="button" data-edit="insert">Insert</button>
      <button class="site-button" type="button" data-edit="remove">Remove</button>
      </div>
      ${siteCheckbox('extend', 'Load near the end')}
      <output aria-live="polite"></output>
    </form>`;
  }
  if (slug !== 'carousel-motion') return '';
  return `<form class="demo-controls" aria-label="Carousel settings">
    <label>Transition <select name="transition"><option value="slide">Slide</option><option value="fade">Fade</option><option value="crossfade">Crossfade</option><option value="classic">Classic</option><option value="none">None</option><option value="custom">Custom</option></select></label>
    <label>Thumbnails <select name="thumbnails"><option value="off">Off</option><option value="modern">Modern</option><option value="classic">Classic</option></select></label>
    ${siteCheckbox('loop', 'Loop', true)}
  </form>`;
}

function mountCarousel(root: HTMLElement, slug: string, assetBase: string): void {
  root.classList.add('carousel-demo');
  root.innerHTML = carouselSettings(slug) + `<div class="inline-carousel ${slug}" aria-label="Alpine photographs"></div>`;
  styleSelects(root);
  const form = root.querySelector('form');
  const stage = root.querySelector<HTMLElement>('.inline-carousel')!;
  const axis = slug === 'carousel-axis';
  const virtual = slug === 'carousel-data';
  function slide(index: number) {
    const photo = photographs[index % photographs.length];
    const src = `${assetBase}photographs/${photo.file}`;
    const caption = virtual ? `Observation ${index + 1} · ${photo.caption}` : photo.caption;
    return {
      thumbnail: `${src}-small.webp`,
      thumbnailLabel: caption,
      render: () => {
        const figure = document.createElement('figure');
        const image = document.createElement('img');
        image.alt = photo.alt;
        image.width = 900;
        image.height = 600;
        image.dataset.lazySrc = slug === 'carousel-layout' ? `${src}-small.webp` : `${src}.webp`;
        const label = document.createElement('figcaption');
        label.textContent = caption;
        figure.append(image, label);
        return figure;
      },
    };
  }
  function settings(): Partial<AirCarouselOptions> {
    if (slug === 'carousel-layout') return { slidesPerPage: 'auto', center: false, preload: photographs.length };
    if (slug === 'carousel-centered') return { slidesPerPage: 1, initialSlide: 1, infinite: true, fill: false };
    if (slug === 'carousel-sync') return { slidesPerPage: 1, dots: false };
    if (slug === 'carousel-parallax') return { slidesPerPage: 1, preload: photographs.length };
    const data = new FormData(form!);
    if (axis) {
      const direction = data.get('axis');
      const group = data.get('group');
      const adaptive = form!.querySelector<HTMLInputElement>('[name="adaptive"]')!;
      adaptive.disabled = direction === 'y';
      stage.dataset.group = String(group);
      stage.toggleAttribute('data-adaptive', adaptive.checked && !adaptive.disabled);
      return {
        axis: direction === 'y' ? 'y' : 'x',
        direction: direction === 'rtl' ? 'rtl' : 'ltr',
        slidesPerPage: group === 'auto' ? 'auto' : Number(group),
        preload: photographs.length,
        adaptiveHeight: adaptive.checked && !adaptive.disabled,
        dragFree: data.has('free'),
      };
    }
    if (virtual) return {
      slidesPerPage: 1,
      autoplay: { autoStart: false, timeout: 2700, showProgress: false },
      dots: false,
    };
    const thumbs = data.get('thumbnails');
    return {
      slidesPerPage: 1,
      infinite: data.has('loop'),
      dots: thumbs === 'off',
      thumbnails: thumbs === 'classic'
        ? { type: 'classic', carousel: { center: false, fill: true, preload: photographs.length } }
        : thumbs === 'modern' ? 'modern' : false,
      transition: carouselTransitions[String(data.get('transition'))],
    };
  }
  let slideCount = virtual ? 64 : photographs.length;
  const carousel = new AirCarousel(stage, {
    infinite: false, transition: 'slide', navigation: carouselNavigation, dots: true,
    slides: Array.from({ length: slideCount }, (_, index) => slide(index)),
    ...settings(),
  });
  if (slug === 'carousel-sync') {
    mountSyncNavigation(root, carousel, assetBase);
    return;
  }
  if (slug === 'carousel-parallax') {
    const paint = () => {
      for (const slide of carousel.slides) {
        const progress = carousel.getProgress(carousel.getPageForSlide(slide.index));
        slide.el?.style.setProperty('--photo-shift', `${progress * 10}%`);
      }
    };
    carousel.addEventListener('afterTransform', paint);
    paint();
  }
  if (!form) return;
  if (!virtual) {
    form.addEventListener('change', () => carousel.reInit(settings()));
    return;
  }

  const result = form.querySelector('output')!;
  const index = form.querySelector<HTMLInputElement>('input[name="index"]')!;
  const extend = form.querySelector<HTMLInputElement>('input[name="extend"]')!;
  const update = () => {
    index.max = String(carousel.slides.length);
    form.querySelector<HTMLButtonElement>('[data-edit="remove"]')!.disabled = carousel.slides.length < 2;
    result.textContent = `${carousel.slides.filter(item => item.el).length} of ${carousel.slides.length} rendered`;
  };
  carousel.addEventListener('refresh', update);
  carousel.addEventListener('settle', update);
  carousel.addEventListener('afterTransform', () => {
    if (!extend.checked || carousel.pages.length === 0 || carousel.getPageFromPosition().pageIndex < carousel.pages.length - 2) return;
    carousel.appendSlide(Array.from({ length: 8 }, () => slide(slideCount++)));
  });
  update();
  form.addEventListener('submit', event => {
    event.preventDefault();
    const requested = index.valueAsNumber - 1;
    if (Number.isFinite(requested)) carousel.slideTo(carousel.getPageForSlide(requested));
  });
  form.querySelector('[data-edit="insert"]')!.addEventListener('click', () => {
    carousel.addSlide(carousel.activeSlide?.index ?? 0, slide(slideCount++));
  });
  form.querySelector('[data-edit="remove"]')!.addEventListener('click', () => {
    if (carousel.activeSlide) carousel.removeSlide(carousel.activeSlide.index);
  });
}

function mountSyncNavigation(root: HTMLElement, carousel: AirCarousel, assetBase: string): void {
  root.insertAdjacentHTML('beforeend', `<div class="carousel-sync-nav" aria-label="Choose a photograph">
    ${photographs.map(photo => `<div><button type="button" aria-label="Show ${photo.caption}">
      <img src="${assetBase}photographs/${photo.file}-small.webp" alt="" width="420" height="279">
    </button></div>`).join('')}
  </div>`);
  const stage = root.querySelector<HTMLElement>('.carousel-sync-nav')!;
  const buttons = Array.from(stage.querySelectorAll('button'));
  const navigation = new AirCarousel(stage, {
    slidesPerPage: 1, infinite: false, navigation: false, dots: false, transition: 'slide',
  });
  carousel.sync(navigation, { nav: true });
  const updateSelection = () => buttons.forEach((button, index) => {
    if (index === carousel.activeSlide?.index) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  });
  carousel.addEventListener('change', updateSelection);
  updateSelection();
}

function options(root: HTMLElement): AirLightboxOptions {
  const form = root.querySelector<HTMLFormElement>('form');
  if (!form) return {};
  const data = new FormData(form);
  const thumbnails = data.get('thumbnails');
  const backdrop = data.get('backdrop');
  const transition = data.get('effect');
  const slideTransition = data.get('slides');
  const toolbar = data.get('toolbar');
  const layout = data.get('layout');
  const idle = data.get('idle');
  const wheel = data.get('wheel');
  const click = data.get('click');
  const size = data.get('initial-size');
  const slideshow = data.get('slideshow');
  const customToolbar: AirLightboxOptions['toolbar'] = {
    start: ['count'],
    center: ['rotateLeft', 'rotateRight', 'flipX', 'flipY', {
      label: 'Reset view',
      action: viewer => viewer.getPanzoom()?.reset(),
    }],
    end: ['zoom', 'fullscreen', 'download', 'thumbnails', 'slideshow', 'close'],
  };
  return {
    thumbnails: thumbnails === 'off' ? false : thumbnails === 'classic' ? 'classic' : 'filmstrip',
    backdrop: backdrop === 'white' || backdrop === 'blur' ? backdrop : 'dark',
    showThumbnails: thumbnails !== 'hidden',
    transition: transition === 'backdrop' ? 'none' : transition === 'fade' || transition === 'none' ? transition : 'zoom',
    animated: transition === 'backdrop' ? true : transition === 'photo' ? false : undefined,
    slideTransition: slideTransition === 'fade' || slideTransition === 'crossfade' || slideTransition === 'classic' || slideTransition === 'none' ? slideTransition : 'slide',
    toolbar: toolbar === 'off' ? false : toolbar === 'transforms' ? customToolbar : true,
    fullscreen: data.has('fullscreen') ? { autoStart: true } : undefined,
    slideshow: {
      interval: 2800,
      autoplay: slideshow === 'open' || slideshow === 'slide' || slideshow === 'hidden',
      progressParent: slideshow === 'slide' ? null : undefined,
      showProgress: slideshow !== 'hidden',
    },
    compact: layout === 'compact' ? true : layout === 'standard' ? false : undefined,
    idle: idle === 'short' ? 1600 : idle === 'default' ? undefined : false,
    wheel: wheel === 'off' ? false : wheel === 'pan' || wheel === 'slide' || wheel === 'close' ? wheel : 'zoom',
    contentClick: click === 'off' ? false : click === 'iterateZoom' || click === 'toggleCover' || click === 'next' ? click : undefined,
    panzoom: click === 'iterateZoom' || size === 'max' ? { maxScale: 2 } : undefined,
    dragToClose: data.has('swipe-to-close'),
    keyboard: data.has('keyboard') ? undefined : false,
    mousePanning: data.has('mouse'),
    initialScale: data.has('mouse') ? 1.6 : 1,
    initialSize: size === 'fit' || size === 'cover' || size === 'full' || size === 'max' ? size : undefined,
  };
}

function formControls(): string {
  return `<form class="demo-viewer-settings" aria-label="Viewer settings">
    <div class="settings-fields">
      <label class="select-setting">Backdrop <select name="backdrop"><option value="dark">Dark</option><option value="blur">Blurred</option><option value="white">White</option></select></label>
      <label class="select-setting">Open and close <select name="effect"><option value="zoom">From thumbnail</option><option value="fade">Fade</option><option value="photo">Photo only</option><option value="backdrop">Backdrop only</option><option value="none">None</option></select></label>
      <label class="select-setting">Slide effect <select name="slides"><option value="slide">Slide</option><option value="fade">Fade</option><option value="crossfade">Crossfade</option><option value="classic">Classic</option><option value="none">None</option></select></label>
      <label class="select-setting">Thumbnails <select name="thumbnails"><option value="filmstrip">Filmstrip</option><option value="classic">Classic</option><option value="hidden">Hidden on open</option><option value="off">Off</option></select></label>
      <label class="select-setting">Toolbar <select name="toolbar"><option value="transforms">Transforms</option><option value="standard">Standard</option><option value="off">Off</option></select></label>
      <label class="select-setting">Layout <select name="layout"><option value="auto">Auto</option><option value="compact">Compact</option><option value="standard">Standard</option></select></label>
      <label class="select-setting">Auto-hide timer <select name="idle"><option value="off">Off</option><option value="short">1.6 seconds</option><option value="default">3.5 seconds</option></select></label>
      <label class="select-setting">Wheel action <select name="wheel"><option value="zoom">Zoom</option><option value="pan">Pan</option><option value="slide">Change slide</option><option value="close">Close</option><option value="off">Off</option></select></label>
      <label class="select-setting">Photo click <select name="click"><option value="">Default</option><option value="iterateZoom">Zoom levels</option><option value="toggleCover">Fill viewer</option><option value="next">Next image</option><option value="off">Off</option></select></label>
      <label class="select-setting">Initial size <select name="initial-size"><option value="">Default</option><option value="fit">Fit</option><option value="cover">Cover</option><option value="full">Original</option><option value="max">Maximum</option></select></label>
      <label class="select-setting">Slideshow <select name="slideshow"><option value="manual">Manual start</option><option value="open">Start on opening</option><option value="slide">Progress on slide</option><option value="hidden">Hide progress</option></select></label>
    </div>
    <div class="settings-fields">
      ${siteCheckbox('mouse', 'Follow pointer')}
      ${siteCheckbox('swipe-to-close', 'Swipe to close', true)}
      ${siteCheckbox('keyboard', 'Keyboard shortcuts', true)}
      ${document.fullscreenEnabled ? siteCheckbox('fullscreen', 'Open fullscreen') : ''}
    </div>
  </form>`;
}

function mountMedia(root: HTMLElement, slug: string, assetBase: string): void {
  const media = `${assetBase}media/`;
  if (slug === 'dialogs') {
    root.innerHTML = `<div class="demo-controls">
      <label>Close button <select name="closeButtonPosition">
        <option value="outside">Outside</option>
        <option value="inside">Inside</option>
      </select></label>
      ${siteCheckbox('swipe-to-close', 'Swipe to close', true)}
    </div>
    <div class="demo-action-grid">
      <a class="site-button" href="#field-form" data-air-lightbox data-air-type="inline">${siteIcon('form')}Open inline form${siteIcon('arrow-up-right', 16)}</a>
      <a class="site-button" href="#field-form" data-air-lightbox data-air-type="inline" data-air-mode="clone">${siteIcon('copy')}Open a copy${siteIcon('arrow-up-right', 16)}</a>
      <a class="site-button" href="#field-form" data-air-lightbox data-air-type="inline" data-keep-scrollbar>${siteIcon('lightbox')}Open and keep scrollbar${siteIcon('arrow-up-right', 16)}</a>
      <a class="site-button" href="#field-form" data-air-lightbox data-air-type="inline" data-content-close-off>${siteIcon('form')}Use the form’s Close${siteIcon('arrow-up-right', 16)}</a>
      <button class="site-button" type="button" data-html-demo>${siteIcon('code')}Open generated HTML${siteIcon('arrow-up-right', 16)}</button>
      <a class="site-button" href="#trail-journal" data-air-lightbox data-air-type="inline" data-air-height="460">${siteIcon('document')}Read a long note${siteIcon('arrow-up-right', 16)}</a>
      <a class="site-button" href="${media}field-notes.html" data-air-lightbox data-air-type="ajax" data-air-filter="#lake-note">${siteIcon('document')}Load HTML fragment${siteIcon('arrow-up-right', 16)}</a>
      <a class="site-button" href="${media}missing.html" data-air-lightbox data-air-type="ajax" data-air-filter="#missing-note">${siteIcon('error')}Try a failed request${siteIcon('arrow-up-right', 16)}</a>
    </div>
    <section id="field-form" hidden>
      <h2>Record an observation</h2>
      <p>What changed between shots? Write down one detail you would like to look for next time.</p>
      <label for="field-observation">Observation <input id="field-observation" type="text" name="observation"></label>
      <div class="site-actions">
        <a class="site-button" href="#field-note" data-air-demo-note data-air-type="inline" data-air-mode="clone">Open photography note</a>
        <button class="site-button" type="button" data-air-close>Close form</button>
      </div>
    </section>
    <section id="field-note" hidden>
      <h2>A note on light</h2>
      <p>Early sunlight makes the water appear darker than the sky above it.</p>
      <p>Try taking a second frame from a lower angle. Watch where the reflection of the ridge meets the reeds.</p>
      <button class="site-button" type="button" data-air-close>Close note</button>
    </section>
    <article id="trail-journal" hidden>
      <h2>Morning on the north shore</h2>
      <p>We reached the jetty before sunrise. The water was still enough to see the last few stars between the planks.</p>
      <p>I set the tripod on the bank. Every step on the boards sent a small wave through the reflection of the trees.</p>
      <h3>First light</h3>
      <p>For a few minutes the only patch of colour was a thin copper line on the ridge. I left most of the sky out of the picture and kept the line near the top.</p>
      <p>Then a breeze came across the lake. The line broke into a hundred bright pieces and the reflection was gone.</p>
      <h3>Along the path</h3>
      <p>Beyond the bend, a stand of birches sheltered a small inlet. The lake was calm here. I took the camera off the tripod and crouched beside a fallen trunk.</p>
      <p>From that height the tip of a branch touched the reflection of the summit. A step to the left opened a narrow strip of water between them.</p>
      <h3>Back at the jetty</h3>
      <p>By the time we got back, sunlight had reached the boards. A pair of wet footprints led from the ladder to a neatly folded towel.</p>
      <p>I took one last picture and put the camera away. On the way home, that was the frame I kept thinking about.</p>
    </article>`;
    styleSelects(root);
    const position = root.querySelector<HTMLSelectElement>('[name="closeButtonPosition"]')!;
    const swipe = root.querySelector<HTMLInputElement>('[name="swipe-to-close"]')!;
    const dialogOptions = (): AirLightboxOptions => ({
      closeButtonPosition: position.value === 'inside' ? 'inside' : 'outside',
      dragToClose: swipe.checked,
    });
    AirLightbox.bind(root, dialogOptions);
    AirLightbox.bind(root, '[data-keep-scrollbar]', () => ({ ...dialogOptions(), hideScrollbar: false }));
    AirLightbox.bind(root, '[data-content-close-off]', () => ({ ...dialogOptions(), closeButton: false }));
    AirLightbox.bind(document, '[data-air-demo-note]', dialogOptions);
    root.querySelector<HTMLButtonElement>('[data-html-demo]')!.addEventListener('click', event => {
      AirLightbox.show([{ type: 'html', src: `<h2>Observation checklist</h2>
        <p>Start with the time and the place. A landmark near the camera will help you find the same spot again.</p>
        <p>Describe the light. Where did the first shadows fall? Which part of the landscape stayed in shade the longest?</p>
        <p>Finish with one idea for the next visit. You might arrive earlier or try the view from the opposite bank.</p>` }], {
        ...dialogOptions(), trigger: event.currentTarget as HTMLButtonElement, transition: 'fade',
      });
    });
    return;
  } else {
    const trailNote = 'data:text/html;charset=utf-8,' + encodeURIComponent(`<!doctype html>
      <html lang="en">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Trail note</title>
      <style>
        body {
          box-sizing: border-box;
          min-height: 100vh;
          margin: 0;
          padding: 28px;
          display: grid;
          place-content: center;
          color: #232b25;
          background: #f7f8f6;
          font: 16px/1.6 system-ui, sans-serif;
        }
        h1 { margin: 0 0 8px; font: 400 clamp(1.75rem, 5vw, 2.4rem)/1.15 Georgia, serif; }
        p { margin: 0; }
      </style>
      <main>
        <h1>After the rain</h1>
        <p>The lakeside trail is still damp.</p>
      </main>
      </html>`);
    root.innerHTML = `<div class="demo-action-grid">
      <a class="site-button" href="${media}lake-study.mp4" data-air-width="900" data-air-height="600" data-air-lightbox data-air-poster="${assetBase}photographs/still-water.webp">${siteIcon('video')}Play local video${siteIcon('arrow-up-right', 16)}</a>
      <a class="site-button" href="${media}ambient-study.mp3" data-air-lightbox data-air-thumb="${assetBase}photographs/still-water.webp">${siteIcon('audio')}Play ambient audio${siteIcon('arrow-up-right', 16)}</a>
      <a class="site-button" href="${media}field-notes.pdf" data-air-width="960" data-air-height="720" data-air-lightbox>${siteIcon('document')}Open PDF${siteIcon('arrow-up-right', 16)}</a>
      <a class="site-button" href="${media}field-notes.html" data-air-lightbox data-air-type="iframe" data-air-width="680" data-air-title="Alpine field notes">${siteIcon('frame')}Open local iframe${siteIcon('arrow-up-right', 16)}</a>
      <a class="site-button" href="${media}field-notes.html" data-air-lightbox data-air-type="iframe" data-air-width="680" data-air-height="360" data-air-preload="false" data-air-title="Alpine field notes">${siteIcon('frame')}Show iframe immediately${siteIcon('arrow-up-right', 16)}</a>
      <a class="site-button" href="${trailNote}" data-air-lightbox data-air-sandbox="" data-air-title="Trail note">${siteIcon('code')}Open generated iframe${siteIcon('arrow-up-right', 16)}</a>
      <a class="site-button" href="https://www.google.com/maps/search/?api=1&amp;query=K%C3%B6nigssee%2C+Germany" data-air-lightbox data-air-caption="Königssee, Germany">${siteIcon('map')}Open Google Maps${siteIcon('arrow-up-right', 16)}</a>
      <a class="site-button" href="https://www.youtube.com/watch?v=aqz-KE-bpKQ" data-air-lightbox>${siteIcon('play')}Open YouTube${siteIcon('arrow-up-right', 16)}</a>
      <a class="site-button" href="https://player.vimeo.com/video/582518956?dnt=1&amp;muted=1" data-air-lightbox data-air-title="Longboard Family on Vimeo">${siteIcon('play')}Open Vimeo${siteIcon('arrow-up-right', 16)}</a>
      <a class="site-button primary-button" href="${assetBase}photographs/still-water.webp" data-air-lightbox="mixed-media" data-air-caption="Still water">${siteIcon('carousel')}Open mixed gallery${siteIcon('arrow-up-right', 16)}</a>
      <a href="${media}lake-study.mp4" data-air-width="900" data-air-height="600" data-air-lightbox="mixed-media" data-air-caption="Lake study" hidden>Video</a>
      <a href="${media}field-notes.pdf" data-air-lightbox="mixed-media" data-air-caption="Field notes" hidden>PDF</a>
    </div>`;
  }
  AirLightbox.bind(root);
}

function mountPanzoom(root: HTMLElement, slug: string, assetBase: string): void {
  const toolbar = { display: ['zoomIn', 'zoomOut', 'rotateCW', 'reset', 'toggleFS'], label: 'Panzoom controls' } as const;
  if (slug === 'panzoom-pins') {
    root.innerHTML = `<div class="inline-panzoom inline-plan" role="group" aria-label="Community library plan"></div>
      <p class="floor-details" id="floor-details" aria-live="polite">Tap the plan to zoom in or out. Select a room for details.</p>`;
    mountLibraryPlan(root.querySelector('.inline-plan')!, root.querySelector('#floor-details')!, assetBase + 'media/library-plan.svg');
    return;
  }

  root.innerHTML = `<form class="demo-controls" aria-label="Zoom settings">
    <label>Zoom level <select name="level"><option value="fit">Fit</option><option value="full">Full size</option><option value="cover">Cover</option><option value="max">Maximum</option></select></label>
    ${siteCheckbox('pointer', 'Follow pointer')}
    <output aria-label="Zoom scale">100%</output>
  </form>
  <figure class="inline-panzoom" aria-label="Alpine lake photograph" aria-describedby="zoom-caption">
    <img src="${assetBase}photographs/still-water.webp" alt="${photographs[0].alt}" width="1800" height="1200">
    <figcaption id="zoom-caption" data-air-panzoom-caption>Still water · Alpine lake at first light</figcaption>
  </figure>`;
  styleSelects(root);
  const zoom = new AirPanzoom(root.querySelector<HTMLElement>('.inline-panzoom')!, {
    maxScale: 3, toolbar: { ...toolbar, display: [...toolbar.display] },
  });
  const level = root.querySelector<HTMLSelectElement>('select')!;
  const pointer = root.querySelector<HTMLInputElement>('input')!;
  const output = root.querySelector('output')!;
  level.addEventListener('change', () => zoom.zoomTo(level.value as AirPanzoomZoomLevel));
  pointer.addEventListener('change', () => { zoom.options.panMode = pointer.checked ? 'mousemove' : 'drag'; });
  zoom.on('afterTransform', () => { output.value = `${Math.round(zoom.scale * 100)}%`; });
}

export function mountDemo(root: HTMLElement, slug: string, assetBase: string): void {
  if (slug === 'carousel-zoom') {
    root.innerHTML = `<div class="zoom-slide-carousel inline-carousel" aria-label="Photos with inline zoom">
      ${photographs.map(photo => `<div><figure class="zoom-slide-image" aria-label="${photo.caption}">
        <img src="${assetBase}photographs/${photo.file}.webp" alt="${photo.alt}" width="764" height="509" loading="lazy">
      </figure></div>`).join('')}
    </div>`;
    const track = root.querySelector<HTMLElement>('.zoom-slide-carousel')!;
    const zooms = [...track.querySelectorAll<HTMLElement>('.zoom-slide-image')].map(viewport => new AirPanzoom(viewport, {
      maxScale: 3, panOnlyZoomed: true, wheel: false, toolbar: { display: ['zoomOut', 'zoomIn', 'reset'] },
    }));
    const carousel = new AirCarousel(track, {
      slidesPerPage: 1, transition: 'slide', infinite: false, dots: true,
      navigation: { previousTemplate: siteIcon('chevron-left'), nextTemplate: siteIcon('chevron-right') },
    });
    let active = carousel.activeSlide?.index ?? 0;
    carousel.addEventListener('change', () => {
      const current = carousel.activeSlide?.index ?? 0;
      if (current !== active) zooms[active]?.reset(0);
      active = current;
    });
    return;
  }
  if (slug.startsWith('carousel-')) {
    mountCarousel(root, slug, assetBase);
    return;
  }
  if (slug.startsWith('panzoom-')) {
    mountPanzoom(root, slug, assetBase);
    return;
  }
  if (slug === 'media' || slug === 'dialogs') {
    mountMedia(root, slug, assetBase);
    return;
  }
  function asset(file: string, size = ''): string {
    return `${assetBase}photographs/${file}${size}.webp`;
  }
  function thumbnail(photo: typeof photographs[number]): string {
    return `<img src="${asset(photo.file, slug === 'composition' ? '' : '-small')}" alt="${photo.alt}" width="420" height="279">`;
  }
  function link(photo: typeof photographs[number], group = '', attributes = ''): string {
    return `<a class="photo" href="${asset(photo.file)}" data-air-lightbox="${group}" data-air-caption="${photo.caption}" ${attributes}>
      ${thumbnail(photo)}<span class="photo-open" aria-hidden="true">${siteIcon('expand', 16)}</span>
    </a>`;
  }
  function gallery(group: string, attributes: readonly string[] = []): string {
    const slides = photographs.slice(0, 3).map((photo, index) =>
      link(photo, group, attributes[index]));
    return `<div class="photo-grid photo-grid-group">${slides.join('')}</div>`;
  }
  const items = photographs.map(photo => ({
    src: asset(photo.file), thumbSrc: asset(photo.file, '-small'), caption: photo.caption, alt: photo.alt,
  }));
  const launch = (id: string, launchOptions: AirLightboxOptions) => {
    root.querySelector<HTMLButtonElement>(`#${id}`)?.addEventListener('click', event => {
      AirLightbox.show(items, { ...launchOptions, trigger: event.currentTarget as HTMLButtonElement });
    });
  };

  if (slug === 'field-notes-gallery') {
    root.innerHTML = `${gallery('field-notes')}`;
    const horizontal = matchMedia('(min-width: 860px) and (min-height: 500px)');
    const notes = [
      'The trees break at the shoreline. On a still morning the far ridge reflects across the lake.',
      'Early light warms the rock before it reaches the trees along the lower slope.',
      'Mist moves through the valley and briefly reveals the nearest rows of pines.',
    ];
    AirLightbox.bind(root, () => ({
      thumbnails: horizontal.matches ? 'classic' : 'filmstrip',
      commonCaption: true,
      idle: false,
      toolbar: { start: ['count'], end: ['zoom', 'thumbnails', 'close'] },
      caption: (item, index) => {
        const note = document.createElement('div');
        note.className = 'field-gallery-note';
        const title = document.createElement('strong');
        title.textContent = typeof item.caption === 'string' ? item.caption : '';
        const description = document.createElement('span');
        description.textContent = notes[index];
        note.append(title, description);
        return note;
      },
      on: { init: event => (event.currentTarget as AirLightbox).dialog.classList.add('field-gallery') },
    }));
    return;
  }

  if (slug === 'composition') {
    root.innerHTML = `<div class="composition-track inline-carousel" aria-label="Alpine photographs">${photographs.map(photo => link(photo, 'carousel-photos')).join('')}</div>
      <div class="demo-controls composition-actions"><button class="site-button primary-button" type="button">${siteIcon('expand', 16)}Open selected photograph</button><output aria-live="polite"></output></div>`;
    const track = root.querySelector<HTMLElement>('.composition-track')!;
    const carousel = new AirCarousel(track, {
      slidesPerPage: 1, transition: 'slide', infinite: false, dots: false,
      navigation: {
        previousTemplate: siteIcon('chevron-left'), nextTemplate: siteIcon('chevron-right'),
      },
    });
    AirLightbox.bind(track, { sync: carousel });
    const button = root.querySelector<HTMLButtonElement>('button.primary-button')!;
    const status = root.querySelector('output')!;
    const update = () => { status.textContent = `${carousel.page + 1} / ${items.length}`; };
    carousel.addEventListener('change', update);
    update();
    button.addEventListener('click', () => {
      const slides = items.map((item, index) => ({
        ...item, thumbnail: carousel.slides[index]?.el?.querySelector('img'),
      }));
      AirLightbox.show(slides, { startIndex: carousel.activeSlide?.index ?? 0, trigger: button, returnFocus: button, sync: carousel });
    });
    return;
  }

  if (slug === 'history') {
    root.innerHTML = `${gallery('field-series', ['', 'data-air-slide-slug="field-first-light"'])}<div class="demo-controls">
      <a class="site-button" href="#field-first-light">Open the second frame by URL</a>
    </div>`;
    AirLightbox.bind(root, {
      hash: 'stillglide-field',
      labels: { gallery: 'Field study', viewer: 'Field study viewer', close: 'Close field study' },
    });
    return;
  }

  if (slug === 'gestures') {
    root.innerHTML = formControls() + gallery('gesture-study');
    styleSelects(root);
    AirLightbox.bind(root, () => options(root));
    return;
  }

  root.innerHTML = `<div class="examples">
    <div><h3>Protected single image</h3><div class="photo-grid photo-grid-single">${link(photographs[3], '', `data-air-protected data-air-srcset="${asset('last-light', '-small')} 420w, ${asset('last-light')} 764w" data-air-sizes="100vw"`)}</div></div>
    <div><h3>Image gallery</h3>${gallery('field', ['data-air-caption-html="<strong>Still water</strong><br>Alpine lake at first light"'])}</div>
  </div>
  <div class="demo-controls">
    <button class="site-button" id="start-second" type="button">Start on the second frame</button>
    <button class="site-button" id="shared-caption" type="button">Use a shared caption</button>
    <a class="site-button" href="${asset('first-light')}" data-air-cover="field" data-air-index="1">Open from the cover</a>
  </div>
  <div class="demo-photo-set">
    <h3>Evening study</h3>
    <div class="photo-grid photo-grid-group photo-grid-pair">${photographs.slice(2).map(photo => link(photo, 'evening')).join('')}</div>
  </div>`;
  AirLightbox.bind(root);
  launch('start-second', { startIndex: 1 });
  launch('shared-caption', { commonCaption: true, caption: (_, index, viewer) => `Alpine field study · ${index + 1} of ${viewer.items.length}` });
}
