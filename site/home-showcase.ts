import { AirCarousel } from 'stillglide/carousel';
import { AirLightbox } from 'stillglide/lightbox';
import { AirPanzoom } from 'stillglide/panzoom';
import 'stillglide/carousel.css';
import 'stillglide/panzoom.css';
import './home-showcase.css';
import './ribbon.css';
import { startRibbon } from './ribbon';
import { siteRoot } from './language';
import { ribbonPhotos, ribbonToggle } from './ribbon-markup';

export function enableShowcase(): void {
  const showcase = document.querySelector<HTMLElement>('#showcase');
  if (!showcase) return;

  const strip = showcase.querySelector<HTMLElement>('[data-scroll-strip]')!;
  const toggle = showcase.querySelector<HTMLButtonElement>('[data-scroll-toggle]')!;
  strip.innerHTML = ribbonPhotos(siteRoot ?? './');
  toggle.innerHTML = ribbonToggle();
  startRibbon(strip, toggle);

  const track = showcase.querySelector<HTMLElement>('[data-showcase-track]')!;
  const photos = Array.from(track.querySelectorAll<HTMLAnchorElement>('.showcase-photo'));
  const items = photos.map(photo => {
    const thumbnail = photo.querySelector('img')!;
    return { src: photo.href, thumbSrc: thumbnail.src, thumbnail, alt: thumbnail.alt, caption: photo.dataset.caption };
  });
  const carousel = new AirCarousel(track, {
    center: false, fill: false, infinite: true, navigation: false, dots: false,
    slidesPerPage: 1, transition: 'slide',
  });
  const status = showcase.querySelector<HTMLElement>('[data-showcase-status]')!;
  const showCurrent = () => {
    const active = carousel.activeSlide?.index ?? 0;
    const label = `${items[active].caption} · ${active + 1} of ${items.length}`;
    if (status.textContent !== label) status.textContent = label;
  };
  carousel.addEventListener('change', showCurrent);
  showCurrent();
  showcase.querySelector('[data-showcase-prev]')?.addEventListener('click', () => carousel.slidePrev());
  showcase.querySelector('[data-showcase-next]')?.addEventListener('click', () => carousel.slideNext());
  photos.forEach((photo, startIndex) => {
    photo.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
      event.preventDefault();
      AirLightbox.show(items, { startIndex, trigger: photo, sync: carousel });
    });
  });

  const canvas = showcase.querySelector<HTMLElement>('[data-showcase-zoom]')!;
  const zoom = new AirPanzoom(canvas, { maxScale: 3, wheel: false, keyboard: true });
  const scale = showcase.querySelector<HTMLOutputElement>('[data-showcase-scale]')!;
  const zoomIn = showcase.querySelector<HTMLButtonElement>('[data-showcase-action="zoomIn"]')!;
  const zoomOut = showcase.querySelector<HTMLButtonElement>('[data-showcase-action="zoomOut"]')!;
  function showScale(): void {
    const value = `${Math.round(zoom.scale * 100)}%`;
    if (scale.value !== value) scale.value = value;
    zoomIn.setAttribute('aria-disabled', String(!zoom.canZoomIn()));
    zoomOut.setAttribute('aria-disabled', String(!zoom.canZoomOut()));
  }
  zoom.on('afterTransform', showScale);
  showScale();
  zoomIn.addEventListener('click', () => { if (zoom.canZoomIn()) zoom.zoomIn(); });
  zoomOut.addEventListener('click', () => { if (zoom.canZoomOut()) zoom.zoomOut(); });
  showcase.querySelector('[data-showcase-action="reset"]')?.addEventListener('click', () => zoom.reset());
}
