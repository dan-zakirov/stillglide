import { AirCarousel } from 'stillglide/carousel';
import type { AirCarouselOptions } from 'stillglide/carousel';
import 'stillglide/carousel.css';
import './docs-carousel.css';
import { siteIcon } from './docs-icons';

const posts = [
  ['A second city in a puddle', 'Reflections', '35 mm', 'I held the camera just above the water. A tram crossed the sky upside down, and a single raindrop broke it into rings.'],
  ['The last lit window', 'Blue hour', '50 mm', 'The office lights went out floor by floor. I waited until one warm square was left in a wall of blue glass.'],
  ['One stop in the fog', 'Street photography', '85 mm', 'The fog hid every shop sign on the block. For a minute the whole street was a yellow coat and two bus headlights.'],
  ['A shortcut through the market', 'Morning light', '28 mm', 'Sunlight slipped through a tear in the awning. Every few seconds a pair of hands passed through it with a bag of oranges.'],
  ['Shadows on the stairs', 'Geometry', '50 mm', 'At noon the handrail cast a staircase of its own. I waited for someone to step from one set of lines into the other.'],
  ['The red line home', 'Long exposure', '24 mm', 'I rested the camera on the bridge for eight seconds. The night bus vanished, leaving a red line all the way to the bend.'],
] as const;

const routes = [
  ['still-water', 'North shore loop', 'Evergreens reflected in a quiet mountain lake', '4.2 km · Easy', 'A level path along the water with openings in the trees for a view of the ridge.'],
  ['first-light', 'Sunrise ridge', 'Dawn on the pale rock of an alpine ridge', '7.8 km · Moderate', 'A steady climb to an open ridge that catches the first light of the morning.'],
  ['low-cloud', 'Cloud forest path', 'Bands of forest fading into mountain mist', '5.1 km · Moderate', 'A sheltered trail through spruce forest with brief views across the valley.'],
  ['last-light', 'Meadow traverse', 'Golden meadow below a dark mountain range', '6.3 km · Easy', 'A path across open grassland with a long view of the mountains in late afternoon.'],
] as const;

const photos = [
  ['first-light', 'First light', 'Dawn on the pale rock of an alpine ridge'],
  ['low-cloud', 'Passing cloud', 'Bands of forest fading into mountain mist'],
  ['last-light', 'After the sun', 'Golden meadow below a dark mountain range'],
  ['still-water', 'Still water', 'Evergreens reflected in a quiet mountain lake'],
] as const;

function renderPosts(): string {
  return posts.map(([title, topic, lens, text]) => `<article class="demo-post-card">
    <header><h3>${title}</h3><ul class="demo-card-meta"><li>${topic}</li><li>${lens}</li></ul></header>
    <p>${text}</p>
  </article>`).join('');
}

function renderRoutes(assetBase: string): string {
  return routes.map(([file, title, alt, meta, summary]) => `<article class="demo-route-card">
    <img src="${assetBase}photographs/${file}-small.webp" alt="${alt}" width="420" height="279" decoding="async" loading="lazy">
    <div class="demo-route-copy"><h3>${title}</h3><p>${summary}</p><p class="demo-route-meta">${meta}</p></div>
  </article>`).join('');
}

function renderPhotos(assetBase: string): string {
  return photos.map(([file, caption, alt]) => `<figure class="demo-photo-card">
    <img src="${assetBase}photographs/${file}.webp" alt="${alt}" width="764" height="508" decoding="async" loading="lazy">
    <figcaption>${caption}</figcaption>
  </figure>`).join('');
}

const examples = {
  posts: { label: 'City photo journal', render: renderPosts, options: { center: false, infinite: false } },
  routes: { label: 'Example trail routes', render: renderRoutes, options: { slidesPerPage: 1, center: false, infinite: false } },
  photos: { label: 'Alpine photo series', render: renderPhotos, options: { slidesPerPage: 1, initialSlide: 1, fill: false } },
} as const satisfies Record<string, {
  label: string;
  render: (assetBase: string) => string;
  options: AirCarouselOptions;
}>;

export function mountCardCarousels(scope: ParentNode, assetBase: string): void {
  for (const root of scope.querySelectorAll<HTMLElement>('[data-card-carousel]')) {
    const kind = root.dataset.cardCarousel as keyof typeof examples;
    if (!Object.hasOwn(examples, kind)) continue;
    const example = examples[kind];
    root.classList.add('card-carousel-demo', `card-carousel-${kind}`);
    root.setAttribute('aria-label', example.label);
    root.innerHTML = example.render(assetBase);
    new AirCarousel(root, {
      preload: 2,
      transition: 'slide',
      navigation: {
        previousTemplate: siteIcon('arrow-left', 19),
        nextTemplate: siteIcon('arrow-right', 19),
      },
      ...example.options,
    });
  }
}
