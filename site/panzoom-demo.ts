import '../src/panzoom.css';
import './site.css';
import { AirPanzoom } from '../src/panzoom';
import type { AirPanzoomZoomLevel } from '../src/panzoom';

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

new AirPanzoom(document.querySelector<HTMLElement>('#plan')!, {
  width: 660, height: 420, maxScale: 3, click: false, dblClick: 'toggleZoom', pins: true,
});
const details = document.querySelector<HTMLElement>('#floor-details')!;
const descriptions = {
  'reading-pin': 'Reading room · Open shelves and space for quiet study.',
  'garden-pin': 'Garden · An open courtyard with outdoor seating.',
  'entry-info': 'Entrance · A step-free route from the street.',
};
for (const [id, description] of Object.entries(descriptions)) {
  document.getElementById(id)!.addEventListener('click', () => { details.textContent = description; });
}
