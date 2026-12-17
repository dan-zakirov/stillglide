import '../src/panzoom.css';
import './site.css';
import { initializePageLanguage, siteRoot } from './language';
import { mountLibraryPlan } from './library-plan';
import { addSiteIcons, styleExampleControls } from './docs-icons';

import { AirPanzoom } from '../src/panzoom';
import type { AirPanzoomZoomLevel } from '../src/panzoom';

await initializePageLanguage();
addSiteIcons(document);
styleExampleControls(document);

const image = new AirPanzoom(document.querySelector<HTMLElement>('#landscape')!, {
  toolbar: { display: ['zoomIn', 'zoomOut', 'rotateCW', 'reset', 'toggleFS'], label: 'Photograph controls' },
});
const level = document.querySelector<HTMLSelectElement>('#zoom-level')!;
const follow = document.querySelector<HTMLInputElement>('#follow-pointer')!;
const scale = document.querySelector<HTMLOutputElement>('#image-scale')!;
level.addEventListener('change', () => image.zoomTo(level.value as AirPanzoomZoomLevel));
follow.addEventListener('change', () => { image.options.panMode = follow.checked ? 'mousemove' : 'drag'; });
document.querySelector('#step-zoom')!.addEventListener('click', () => image.iterateZoom());
image.on('endAnimation', () => { scale.value = `${Math.round(image.scale * 100)}%`; });
image.on('afterTransform', () => {
  if (!image.isAnimating) scale.value = `${Math.round(image.scale * 100)}%`;
});

mountLibraryPlan(document.querySelector('#plan')!, document.querySelector('#floor-details')!, (siteRoot ?? '../') + 'media/library-plan.svg');
