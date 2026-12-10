import { createElement as h, StrictMode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { bindGallery, currentRoute, initialItems, linkAttributes, listenRoute, updatedItems, visit } from './common.mjs';

function Gallery() {
  const [items, setItems] = useState(initialItems);
  const root = useRef(null);
  const binding = useRef(null);
  useLayoutEffect(() => {
    binding.current = bindGallery(root.current);
    return () => binding.current.destroy();
  }, []);

  return h('section', { ref: root, 'data-gallery': '' },
    h('h2', null, 'Trail gallery'),
    h('button', { type: 'button', onClick: () => setItems(updatedItems) }, 'Change items'),
    h('button', { type: 'button', onClick: () => binding.current.open(items) }, 'Open from code'),
    h('ul', null, items.map(item =>
      h('li', { key: item.id }, h('a', linkAttributes(item), item.title)))),
    h('div', { 'data-viewer-portal': '' }),
  );
}

function App() {
  const [route, setRoute] = useState(currentRoute);
  useEffect(() => listenRoute(setRoute), []);
  return h('main', null,
    h('button', { type: 'button', onClick: () => visit('gallery') }, 'Gallery'),
    h('button', { type: 'button', onClick: () => visit('outside') }, 'Outside'),
    route === 'gallery' ? h(Gallery) : h('h2', null, 'Outside the gallery'),
  );
}

createRoot(document.querySelector('qa-root')).render(h(StrictMode, null, h(App)));
