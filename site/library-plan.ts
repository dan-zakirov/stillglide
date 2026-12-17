import { AirPanzoom } from 'stillglide/panzoom';

const rooms = [
  { id: 'reading-pin', name: 'Reading room', x: 35, y: 28, text: 'Open shelves and space for quiet study.' },
  { id: 'workshop-pin', name: 'Workshop', x: 77, y: 29, text: 'Two shared tables for classes and group projects.' },
  { id: 'garden-pin', name: 'Courtyard', x: 35, y: 73, text: 'Outdoor seating beside the reading room.' },
  { id: 'entry-info', name: 'Entrance', x: 77, y: 73, text: 'A step-free route from the street.' },
];

export function mountLibraryPlan(stage: HTMLElement, details: HTMLElement, src: string) {
  stage.insertAdjacentHTML('afterbegin', `<article data-air-panzoom-content aria-label="Ground floor">
    <img alt="Community library floor plan" width="660" height="420" draggable="false" src="${src}">
  </article>${rooms.map(room => `
    <button type="button" class="plan-pin" id="${room.id}" data-air-panzoom-pin
      data-x="${room.x}%" data-y="${room.y}%" aria-controls="${details.id}" aria-pressed="false"
      aria-label="${room.name}${room.id === 'entry-info' ? '' : ' details'}">${room.name}</button>`).join('')}`);
  const pins = stage.querySelectorAll<HTMLButtonElement>('.plan-pin');
  pins.forEach((pin, index) => {
    pin.addEventListener('click', () => {
      const room = rooms[index];
      pins.forEach(other => other.setAttribute('aria-pressed', String(other === pin)));
      const name = document.createElement('strong');
      name.textContent = room.name;
      details.replaceChildren(name, ' · ' + room.text);
    });
  });
  new AirPanzoom(stage, {
    width: 660, height: 420, maxScale: 3, pins: true, click: false,
    on: {
      click(viewer, event) {
        // The plan can already fit at its native size. Zoom relative to the fitted view.
        if (event.detail > 1) return;
        viewer.zoomTo(viewer.targetScale > 1 ? 'fit' : 2, { event });
      },
    },
    toolbar: stage.querySelector('.air-panzoom__toolbar') ? undefined : {
      display: ['zoomIn', 'zoomOut', 'rotateCW', 'reset', 'toggleFS'], label: 'Floor plan controls',
    },
  });
}
