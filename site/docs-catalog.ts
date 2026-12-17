import type { LinkTo } from './docs-guides';
import { siteIcon } from './docs-icons';
import { demos } from './docs-routes';
import type { Demo, ModuleSlug } from './docs-routes';
import './docs-catalog.css';

export const guidePreviews = {
  lightbox: 'photos', carousel: 'composition', panzoom: 'panzoom-photo',
} as const satisfies Record<ModuleSlug, Demo['slug']>;

const galleryCovers: Partial<Record<Demo['slug'], readonly string[]>> = {
  photos: ['still-water', 'first-light', 'last-light'],
  gestures: ['low-cloud'],
  media: ['still-water'],
  history: ['first-light'],
  'carousel-layout': ['last-light', 'low-cloud', 'first-light'],
  'carousel-cards': ['still-water', 'last-light'],
  'carousel-data': ['still-water', 'last-light', 'low-cloud'],
  'carousel-motion': ['low-cloud', 'first-light'],
  composition: ['first-light', 'still-water'],
  'panzoom-photo': ['still-water'],
};

function demoCover(demo: Demo, asset: LinkTo): string {
  const photos = galleryCovers[demo.slug];
  if (photos) {
    return `<span class="catalog-cover" aria-hidden="true">${photos.map(photo =>
      `<img src="${asset(`photographs/${photo}-small.webp`)}" width="420" height="279" alt="" loading="lazy">`).join('')}
      ${demo.slug === 'media' ? `<span class="catalog-play">${siteIcon('play', 20)}</span>` : ''}
      ${demo.slug === 'panzoom-photo' ? `<span class="catalog-loupe">${siteIcon('panzoom', 22)}</span>` : ''}</span>`;
  }
  if (demo.slug === 'panzoom-pins') {
    return `<span class="catalog-cover catalog-floor-plan" aria-hidden="true"><img src="${asset('media/library-plan.svg')}" width="660" height="420" alt="" loading="lazy">
      <span class="catalog-loupe">${siteIcon('panzoom', 22)}</span></span>`;
  }
  return `<span class="catalog-cover catalog-dialog" aria-hidden="true"><span>${siteIcon('lightbox', 32)}</span></span>`;
}

export function demoCards(module: ModuleSlug, href: LinkTo, asset: LinkTo, showCovers = false): string {
  return `<div class="catalog-grid">${demos.filter(demo => demo.module === module).map(demo =>
    `<a class="catalog-card${showCovers ? ' catalog-card-preview' : ''}" href="${href(`demos/${demo.slug}/`)}">
      ${showCovers ? demoCover(demo, asset) : ''}
      <h3>${demo.title} ${siteIcon('arrow-up-right')}</h3><p>${demo.description}</p>
    </a>`).join('')}</div>`;
}
