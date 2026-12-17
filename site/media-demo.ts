import { AirLightbox } from '../src/lightbox';
import '../src/lightbox.css';
import './site.css';
import { initializePageLanguage } from './language';
import { addSiteIcons } from './docs-icons';

await initializePageLanguage();
addSiteIcons(document);

AirLightbox.bind(document, '[data-air-lightbox]:not([data-air-lightbox="mixed"])');
AirLightbox.bind(document, '[data-air-lightbox="mixed"]', { slideshow: { interval: 4500 } });

document.querySelector<HTMLButtonElement>('#open-nested')?.addEventListener('click', event => {
  AirLightbox.show([{ type: 'html', src: '<h2>A note on light</h2><p>Look at the difference between the waterline and the far ridge.</p>' }], {
    trigger: event.currentTarget as HTMLButtonElement,
  });
});
