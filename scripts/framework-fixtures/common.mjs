import { AirLightbox } from 'stillglide/lightbox';
import 'stillglide/style.css';

export const initialItems = [
  { id: 'shore', title: 'Shore' },
  { id: 'ridge', title: 'Ridge' },
];

export const updatedItems = [
  { id: 'pines', title: 'Pines' },
  { id: 'ridge', title: 'Ridge' },
  { id: 'harbor', title: 'Harbor' },
];

const counts = { requests: 0, ready: 0, changes: 0, destroyed: 0 };
const documentId = crypto.randomUUID();

export function currentRoute() {
  return location.hash === '#gallery' ? 'gallery' : 'outside';
}

export function visit(path) {
  if (currentRoute() === path) return;
  history.pushState(null, '', `#${path}`);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function listenRoute(render) {
  const listener = () => render(currentRoute());
  window.addEventListener('popstate', listener);
  listener();
  return () => window.removeEventListener('popstate', listener);
}

export function bindGallery(root) {
  const portal = root.querySelector('[data-viewer-portal]');
  const options = {
    parent: portal,
    hash: false,
    closeExisting: false,
    thumbnails: false,
    transition: 'none',
    slideTransition: 'none',
    on: {
      ready: () => { counts.ready++; },
      change: () => { counts.changes++; },
      destroy: () => { counts.destroyed++; },
    },
  };
  const unbind = AirLightbox.bind(root, () => {
    counts.requests++;
    return options;
  });
  return {
    open(items) {
      counts.requests++;
      AirLightbox.show(items.map(item => ({
        src: `#detail-${item.id}`, type: 'inline', mode: 'clone', caption: item.title,
      })), options);
    },
    destroy() {
      unbind();
      const current = AirLightbox.getInstance();
      if (current?.dialog.parentElement === portal) current.destroy(false);
    },
  };
}

export function linkAttributes(item) {
  return {
    href: `#detail-${item.id}`,
    'data-air-lightbox': 'trail',
    'data-air-type': 'inline',
    'data-air-mode': 'clone',
    'data-air-caption': item.title,
  };
}

window.frameworkQa = {
  state() {
    const viewer = AirLightbox.getInstance();
    return {
      ...counts,
      documentId,
      dialogs: document.querySelectorAll('dialog.air-lightbox').length,
      active: viewer?.getSlide().caption ?? null,
      items: viewer?.items.map(item => item.caption) ?? [],
      page: viewer?.getCarousel().page ?? null,
      position: viewer ? getComputedStyle(viewer.dialog).position : null,
      scrollLock: getComputedStyle(document.documentElement).overflowY === 'hidden',
    };
  },
};
