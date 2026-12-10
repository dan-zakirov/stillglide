import { AirCarousel } from 'stillglide/carousel';
import type { AirCarouselOptions } from 'stillglide/carousel';
import 'stillglide/carousel.css';
import './docs-carousel.css';
import { siteIcon } from './docs-icons';

const vacancies = [
  ['BI Developer', 'Tableau', 'Muscat', '8-month contract', 'Build dashboards that help operations teams spot changes in demand and understand what is driving them.'],
  ['Data Engineer', 'Data platforms', 'Hybrid', 'Full-time', 'Design reliable pipelines that bring operational data into a shared warehouse for analysis and reporting.'],
  ['Power Platform Developer', 'Power Apps', 'Remote', '6-month contract', 'Replace manual approvals with accessible apps and workflows that teams can maintain in-house.'],
  ['UX Researcher', 'Product research', 'Hybrid', 'Full-time', 'Plan interviews and usability studies, then turn the findings into practical changes to the product.'],
  ['Analytics Engineer', 'Data modelling', 'Remote', 'Full-time', 'Build reusable models for finance and product teams, and document how each measure is calculated.'],
  ['Delivery Lead', 'Project delivery', 'Muscat', '12-month contract', 'Coordinate delivery across teams and help them make clear decisions about dependencies and priorities.'],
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

function renderVacancies(): string {
  return vacancies.map(([title, specialty, location, contract, summary]) => `<article class="demo-job-card">
    <header><h3>${title}</h3><ul class="demo-card-meta"><li>${specialty}</li><li>${location}</li><li>${contract}</li></ul></header>
    <p>${summary}</p>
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
  jobs: { label: 'Example vacancies', render: renderVacancies, options: { center: false, infinite: false } },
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
