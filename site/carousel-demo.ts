import '../src/carousel.css';
import './site.css';
import { initializePageLanguage, siteRoot } from './language';
import { AirCarousel, type AirCarouselTransition } from '../src/carousel';
import { AirLightbox } from '../src/lightbox';
import '../src/lightbox.css';
import { styleExampleControls } from './docs-icons';

await initializePageLanguage();
styleExampleControls(document);

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const select = (id: string) => get<HTMLSelectElement>(id);
const checked = (id: string) => get<HTMLInputElement>(id).checked;
const events = ['ready', 'change', 'refresh'];

function showPage(carousel: AirCarousel, id: string): void {
  const update = () => { get(id).textContent = `${carousel.page + 1} of ${carousel.pages.length}`; };
  for (const event of events) carousel.addEventListener(event, update);
  update();
}

const photos = new AirCarousel(get('photo-carousel'), {
  slidesPerPage: 1,
  transition: 'slide',
  thumbnails: 'modern',
  dots: false,
  autoplay: { autoStart: false, timeout: 4200 },
});
showPage(photos, 'photos-page');
AirLightbox.bind(document, { sync: photos });

const custom: AirCarouselTransition = ({ incoming, outgoing, progress }) => {
  for (const slide of incoming) slide.style.setProperty('--air-carousel-item-scale', String(0.9 + progress * 0.1));
  for (const slide of outgoing) slide.style.setProperty('--air-carousel-item-scale', String(1 - progress * (1 - progress) / 3));
};

function photosOptions(): void {
  const transition = select('transition').value;
  const thumbs = select('thumbs').value;
  photos.reInit({
    infinite: checked('loop'),
    transition: transition === 'custom' ? custom : transition as AirCarouselTransition,
    dots: thumbs === 'off',
    thumbnails: thumbs === 'classic'
      ? { type: 'classic', carousel: { center: false, fill: true, preload: 4 } }
      : thumbs === 'modern' ? 'modern' : false,
  });
}
for (const id of ['transition', 'thumbs', 'loop']) get(id).addEventListener('change', photosOptions);

const layout = new AirCarousel(get('layout-carousel'), {
  infinite: false,
  transition: 'slide',
  center: false,
  breakpoints: { '(max-width: 39rem)': { slidesPerPage: 1 } },
});
showPage(layout, 'layout-page');

function layoutOptions(): void {
  const direction = select('direction').value;
  const group = select('grouping').value;
  layout.reInit({
    axis: direction === 'y' ? 'y' : 'x',
    direction: direction === 'rtl' ? 'rtl' : 'ltr',
    slidesPerPage: group === 'auto' ? 'auto' : Number(group),
    breakpoints: direction === 'y' || group !== 'auto' ? {} : { '(max-width: 39rem)': { slidesPerPage: 1 } },
    dragFree: checked('free'),
    adaptiveHeight: checked('adaptive'),
  });
}
for (const id of ['direction', 'grouping', 'free', 'adaptive']) get(id).addEventListener('change', layoutOptions);

const places = ['Still water', 'First light', 'Low cloud', 'Last light'];
const images = ['still-water', 'first-light', 'low-cloud', 'last-light'];
const observation = (index: number) => ({
  render: () => {
    const article = document.createElement('article');
    const image = document.createElement('img');
    image.alt = '';
    image.dataset.lazySrc = new URL(`${siteRoot ?? '../'}photographs/${images[index % images.length]}.webp`, document.baseURI).href;
    const text = document.createElement('span');
    text.textContent = `${places[index % places.length]} · Observation ${index + 1}`;
    article.append(image, text);
    return article;
  },
});
let observations = 64;
const data = new AirCarousel(get('data-carousel'), {
  infinite: false,
  center: false,
  slidesPerPage: 'auto',
  preload: 1,
  transition: 'none',
  slides: Array.from({ length: observations }, (_, index) => observation(index)),
  dots: { dynamicFrom: 7 },
});
const dataUpdate = () => {
  const mounted = data.slides.filter(slide => slide.el).length;
  get('virtual-count').textContent = `${mounted} of ${data.slides.length} rendered`;
  get<HTMLInputElement>('jump-index').max = String(data.slides.length);
  get<HTMLButtonElement>('jump').disabled = data.slides.length === 0;
  get<HTMLButtonElement>('remove-slide').disabled = data.slides.length === 0;
};
for (const event of [...events, 'settle']) data.addEventListener(event, dataUpdate);
dataUpdate();
get('jump').addEventListener('click', () => {
  const index = get<HTMLInputElement>('jump-index').valueAsNumber - 1;
  if (!Number.isNaN(index)) data.slideTo(data.getPageForSlide(Math.min(Math.max(0, index), data.slides.length - 1)));
});
get('add-slide').addEventListener('click', () => data.addSlide(data.activeSlide?.index ?? 0, observation(observations++)));
get('remove-slide').addEventListener('click', () => {
  const slide = data.activeSlide;
  if (slide) data.removeSlide(slide.index);
});
