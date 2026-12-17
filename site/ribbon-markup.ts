import { siteIcon } from './docs-icons';

export function ribbonPhotos(base: string) {
  const pictures = [
    ['first-light', 'Sunlit rock at dawn'],
    ['low-cloud', 'Fog drifting through a pine forest'],
    ['still-water', 'Reflections in the lake'],
    ['last-light', 'Evening light over the meadow'],
  ];
  return pictures.map(([file, label]) =>
    `  <a href="${base}photographs/${file}.webp" data-air-lightbox="landscapes" data-air-caption="${label}">
    <img src="${base}photographs/${file}.webp" alt="${label}" loading="lazy">
  </a>`).join('\n');
}

export function ribbonToggle() {
  return `${siteIcon('play', 18)}${siteIcon('pause', 18)}`;
}
