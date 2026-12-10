import { createApp, h, onBeforeUnmount, onMounted, ref } from 'vue';
import { bindGallery, currentRoute, initialItems, linkAttributes, listenRoute, updatedItems, visit } from './common.mjs';

const Gallery = {
  setup() {
    const items = ref(initialItems);
    const root = ref(null);
    let binding;
    onMounted(() => { binding = bindGallery(root.value); });
    onBeforeUnmount(() => binding.destroy());

    return () => h('section', { ref: root, 'data-gallery': '' }, [
      h('h2', 'Trail gallery'),
      h('button', { type: 'button', onClick: () => { items.value = updatedItems; } }, 'Change items'),
      h('button', { type: 'button', onClick: () => binding.open(items.value) }, 'Open from code'),
      h('ul', items.value.map(item =>
        h('li', { key: item.id }, [h('a', linkAttributes(item), item.title)]))),
      h('div', { 'data-viewer-portal': '' }),
    ]);
  },
};

createApp({
  setup() {
    const route = ref(currentRoute());
    const unsubscribe = listenRoute(next => { route.value = next; });
    onBeforeUnmount(unsubscribe);
    return () => h('main', [
      h('button', { type: 'button', onClick: () => visit('gallery') }, 'Gallery'),
      h('button', { type: 'button', onClick: () => visit('outside') }, 'Outside'),
      route.value === 'gallery' ? h(Gallery) : h('h2', 'Outside the gallery'),
    ]);
  },
}).mount('qa-root');
