export type IntegrationFile = { name: string; language?: string; source: string };

const galleryPosters = `  { name: 'still-water', alt: 'Mountains reflected in a quiet lake' },
  { name: 'first-light', alt: 'Morning light on an alpine ridge' },`;

const carouselPhotos = `  { src: '/photographs/still-water.webp', alt: 'Mountains reflected in a lake' },
  { src: '/photographs/first-light.webp', alt: 'Morning light on an alpine ridge' },`;

const bindPhotoGallery = `  let viewer: AirLightbox | undefined;
  const unbind = AirLightbox.bind(root, {
    on: {
      init(event) {
        if (event.currentTarget instanceof AirLightbox) viewer = event.currentTarget;
      },
    },
  });
  const dispose = () => {
    unbind();
    viewer?.destroy();
  };`;

const createPhotoTrack = `  const carousel = new AirCarousel(root, {
    infinite: false,
    slidesPerPage: 1,
    slides: photos.map(photo => ({
      render() {
        const image = new Image();
        image.src = photo.src;
        image.alt = photo.alt;
        image.style.cssText = 'display:block;width:100%;height:auto';
        return image;
      },
    })),
  });`;

export const reactLightbox: IntegrationFile[] = [
  { name: 'PhotoGallery.tsx', source: `import { useEffect, useRef, type ReactNode } from 'react';
import { AirLightbox } from 'stillglide/lightbox';
import 'stillglide/lightbox.css';

export function PhotoGallery({ children }: { children: ReactNode }) {
  const gallery = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = gallery.current;
    if (!root) return;
${bindPhotoGallery.replace(/^/gm, '  ')}
    return dispose;
  }, []);

  return <section ref={gallery} aria-label="Alpine photographs">{children}</section>;
}` },
  { name: 'App.tsx', source: `import { PhotoGallery } from './PhotoGallery';

const photos = [
${galleryPosters}
];

export default function App() {
  return (
    <PhotoGallery>
      {photos.map(({ name, alt }) => (
        <a key={name} href={\`/photographs/\${name}.webp\`} data-air-lightbox="alpine">
          <img src={\`/photographs/\${name}-small.webp\`} alt={alt} width={160} />
        </a>
      ))}
    </PhotoGallery>
  );
}` },
];

export const reactCarousel: IntegrationFile[] = [
  { name: 'PhotoTrack.tsx', source: `import { useEffect, useRef } from 'react';
import { AirCarousel } from 'stillglide/carousel';
import 'stillglide/carousel.css';

type Photo = { src: string; alt: string };

export function PhotoTrack({ photos }: { photos: readonly Photo[] }) {
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = track.current;
    if (!root) return;
${createPhotoTrack.replace(/^/gm, '  ')}
    return () => carousel.destroy();
  }, [photos]);

  return <div ref={track} aria-label="Alpine photographs" />;
}` },
  { name: 'App.tsx', source: `import { PhotoTrack } from './PhotoTrack';

const photos = [
${carouselPhotos}
];

export default function App() {
  return <PhotoTrack photos={photos} />;
}` },
];

export const vueLightbox: IntegrationFile[] = [
  { name: 'PhotoGallery.vue', language: 'xml', source: `<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { AirLightbox } from 'stillglide/lightbox';
import 'stillglide/lightbox.css';

const gallery = ref<HTMLElement | null>(null);
let dispose: (() => void) | undefined;

onMounted(() => {
  const root = gallery.value;
  if (!root) return;
${bindPhotoGallery.replace('const dispose =', 'dispose =')}
});

onBeforeUnmount(() => dispose?.());
</script>

<template>
  <section ref="gallery" aria-label="Alpine photographs">
    <slot />
  </section>
</template>` },
  { name: 'App.vue', language: 'xml', source: `<script setup lang="ts">
import PhotoGallery from './PhotoGallery.vue';

const photos = [
${galleryPosters}
];
</script>

<template>
  <PhotoGallery>
    <a v-for="{ name, alt } in photos" :key="name" :href="\`/photographs/\${name}.webp\`"
       data-air-lightbox="alpine">
      <img :src="\`/photographs/\${name}-small.webp\`" :alt="alt" width="160">
    </a>
  </PhotoGallery>
</template>` },
];

export const vueCarousel: IntegrationFile[] = [
  { name: 'PhotoTrack.vue', language: 'xml', source: `<script setup lang="ts">
import { ref, watchEffect } from 'vue';
import { AirCarousel } from 'stillglide/carousel';
import 'stillglide/carousel.css';

type Photo = { src: string; alt: string };
const props = defineProps<{ photos: readonly Photo[] }>();
const track = ref<HTMLDivElement | null>(null);

watchEffect(onCleanup => {
  const root = track.value;
  if (!root) return;
  const photos = props.photos;
${createPhotoTrack}
  onCleanup(() => carousel.destroy());
}, { flush: 'post' });
</script>

<template>
  <div ref="track" aria-label="Alpine photographs" />
</template>` },
  { name: 'App.vue', language: 'xml', source: `<script setup lang="ts">
import PhotoTrack from './PhotoTrack.vue';

const photos = [
${carouselPhotos}
];
</script>

<template>
  <PhotoTrack :photos="photos" />
</template>` },
];

export const galleryMarkup = `<section id="gallery" aria-label="Alpine photographs">
  <a href="/photographs/still-water.webp" data-air-lightbox="alpine">
    <img src="/photographs/still-water-small.webp" alt="Mountains reflected in a lake" width="160">
  </a>
  <a href="/photographs/first-light.webp" data-air-lightbox="alpine">
    <img src="/photographs/first-light-small.webp" alt="Morning light on an alpine ridge" width="160">
  </a>
</section>`;

export const vanillaFiles: IntegrationFile[] = [
  { name: 'index.html', language: 'xml', source: `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Alpine photographs</title>
${galleryMarkup}
<script type="module" src="./gallery.js"></script>
</html>` },
  { name: 'gallery.js', language: 'javascript', source: `import { AirLightbox } from 'stillglide/lightbox';
import 'stillglide/lightbox.css';

const gallery = document.querySelector('#gallery');
if (gallery) AirLightbox.bind(gallery);` },
];

export const typescriptFile: IntegrationFile = {
  name: 'gallery.ts',
  source: `import { AirLightbox, type AirLightboxOptions } from 'stillglide/lightbox';
import 'stillglide/lightbox.css';

export function mountGallery(gallery: HTMLElement) {
  const options: AirLightboxOptions = { transition: 'fade' };
  return AirLightbox.bind(gallery, options);
}`,
};

export const angularFiles: IntegrationFile[] = [
  { name: 'gallery.ts', source: `import { afterNextRender, Component, DestroyRef, ElementRef, inject } from '@angular/core';
import { AirLightbox } from 'stillglide/lightbox';

@Component({
  selector: 'app-gallery',
  standalone: true,
  template: \`
    <a href="/photographs/still-water.webp" data-air-lightbox>
      <img src="/photographs/still-water-small.webp" alt="Mountains reflected in a lake" width="160">
    </a>
  \`,
})
export class Gallery {
  constructor() {
    const root = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
${bindPhotoGallery.replace(/^/gm, '    ')}
      destroy.onDestroy(dispose);
    });
  }
}` },
  { name: 'styles.css', language: 'css', source: `@import 'stillglide/lightbox.css';` },
];

export const wordpressFiles: IntegrationFile[] = [
  { name: 'functions.php', language: 'plaintext', source: `add_action('wp_enqueue_scripts', static function () {
    $base = get_stylesheet_directory_uri() . '/assets/stillglide';
    wp_enqueue_style('stillglide', $base . '/style.css', [], '${__STILLGLIDE_VERSION__}');
    wp_enqueue_script_module('stillglide-gallery', $base . '/gallery.mjs', [], '${__STILLGLIDE_VERSION__}');
});` },
  { name: 'gallery.mjs', language: 'javascript', source: `import { AirLightbox } from './index.mjs';

const gallery = document.querySelector('#gallery');
if (gallery) AirLightbox.bind(gallery);` },
  { name: 'Custom HTML', language: 'xml', source: galleryMarkup },
];
