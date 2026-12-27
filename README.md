# Stillglide

Build a photo lightbox, a touch carousel or a zoomable image with plain JavaScript or TypeScript. Each module works on its own. Stillglide is MIT licensed and has no runtime dependencies.

[Try the gallery](https://dan-zakirov.github.io/stillglide/) · [Examples](https://dan-zakirov.github.io/stillglide/v/0.1.5/demos/) · [Documentation](https://dan-zakirov.github.io/stillglide/v/0.1.5/) · [На русском](https://dan-zakirov.github.io/stillglide/ru/v/0.1.5/) · [npm](https://www.npmjs.com/package/stillglide)

[![Stillglide single photo and Alpine lightbox gallery](https://dan-zakirov.github.io/stillglide/stillglide.jpg)](https://dan-zakirov.github.io/stillglide/)

Looking for a free alternative to Fancybox? [Compare Stillglide, Fancybox, PhotoSwipe and GLightbox](https://dan-zakirov.github.io/stillglide/v/0.1.5/from-fancybox/) and try migrating a two-photo gallery while keeping your existing links.

## Download a working example

| Download | First step |
| --- | --- |
| [Browser ZIP](https://github.com/dan-zakirov/stillglide/releases/download/v0.1.5/stillglide-browser-0.1.5.zip) | Serve the extracted folder over HTTP and open `index.html`. |
| [React](https://github.com/dan-zakirov/stillglide/releases/download/v0.1.5/stillglide-react-0.1.5.zip) or [Vue](https://github.com/dan-zakirov/stillglide/releases/download/v0.1.5/stillglide-vue-0.1.5.zip) | Run `npm install` and `npm run dev` with Node.js 22.12 or later. Try both Gallery and Carousel. |
| [WordPress plugin](https://github.com/dan-zakirov/stillglide/releases/download/v0.1.5/stillglide-wordpress-0.1.5.zip) | Upload the ZIP in WordPress 6.5+, activate it, then choose the Stillglide style for a Gallery block linked to media files. |

[Integration guides](https://dan-zakirov.github.io/stillglide/v/0.1.5/integrations/) also cover lifecycle cleanup, Angular and plain JavaScript.

## Install from npm

```sh
npm install stillglide
```

```ts
import { AirLightbox } from 'stillglide/lightbox';
import 'stillglide/lightbox.css';

const unbind = AirLightbox.bind(document);
```

```html
<a href="lake.webp" data-air-lightbox data-air-caption="Still water">
  <img src="lake-small.webp" width="420" height="280" alt="A mountain lake at dawn" />
</a>
```

Call `unbind()` when the host view unmounts. For a programmatic viewer, call `AirLightbox.show(items, options)` and use the returned instance to navigate or close it.

Use `AirLightbox.bind(document, { backdrop: 'blur' })` for a blurred backdrop. The default `dark` shade is translucent. Use `white` for a solid white background with dark captions. Captions keep their own space when zooming. Adjust `--air-caption-background` and `--air-caption-color` together for a custom theme.

## Browser CDN

Use the markup above with this stylesheet and ES module. Keep both URLs on the same release.

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/stillglide@0.1.5/dist/style.css">
<script type="module">
  import { AirLightbox } from 'https://cdn.jsdelivr.net/npm/stillglide@0.1.5/dist/browser/index.mjs';
  AirLightbox.bind(document);
</script>
```

UNPKG also serves the [JavaScript module](https://unpkg.com/stillglide@0.1.5/dist/browser/index.mjs) and [stylesheet](https://unpkg.com/stillglide@0.1.5/dist/style.css). Use either provider.

## Single images

For a single photo, use the separate image viewer. It includes a text caption, a close button, Escape and backdrop dismissal. Its only supported content is an image. Gallery navigation, HTML dialogs, audio, video, frames and Panzoom are excluded.

```html
<a href="lake.webp" data-air-image data-air-caption="Still water">
  <img src="lake-small.webp" alt="Reflection in the lake">
</a>
```

```js
import { AirImageLightbox } from 'stillglide/lightbox-image';
import 'stillglide/lightbox-image.css';

const unbind = AirImageLightbox.bind(document, { backdrop: 'dark' });
```

Call `unbind()` to close the bound viewer and remove its click listener. For programmatic use, `AirImageLightbox.show({ src, alt, caption }, options)` returns `close()` and `destroy()`. Choose `dark`, `blur` or `white` for the backdrop. To add zoom, import `AirPanzoom` from `stillglide/panzoom`, load `stillglide/panzoom.css`, and pass `{ panzoom: AirPanzoom }`. Without a bundler use `dist/browser/lightbox-image.mjs` together with `dist/lightbox-image.css`.

## Continuous scroll

```ts
import { AirCarousel } from 'stillglide/carousel';
import { AirAutoscroll } from 'stillglide/autoscroll';
import 'stillglide/carousel.css';

const carousel = new AirCarousel(track, {
  infinite: true, slidesPerPage: 1, dragFree: true, transition: 'slide',
});
const scroll = AirAutoscroll(carousel, { speed: 32 });
pauseButton.onclick = () => scroll.pause();
playButton.onclick = () => scroll.play();
```

Use at least two pages. Motion pauses during interaction and while the track is offscreen. With reduced motion enabled, playback waits for an explicit start. Call `scroll.destroy()` to detach the controls or `carousel.destroy()` to remove both. The standalone browser module lives in `dist/browser/autoscroll.mjs`.

## Entry points

| Import | Exports | Styles |
| --- | --- | --- |
| `stillglide` | All three modules and their types | `stillglide/style.css` |
| `stillglide/lightbox` | `AirLightbox` and media options | `stillglide/lightbox.css` |
| `stillglide/lightbox-image` | `AirImageLightbox` for one photo | `stillglide/lightbox-image.css` |
| `stillglide/carousel` | `AirCarousel` and controls | `stillglide/carousel.css` |
| `stillglide/autoscroll` | `AirAutoscroll` for looping tracks | Uses Carousel styles |
| `stillglide/panzoom` | `AirPanzoom`, toolbar and pins | `stillglide/panzoom.css` |

In a browser without a bundler, serve `dist/browser/index.mjs` as a JavaScript module and link `dist/style.css`. Both files come from the same package version.

## Local development

Clone this repository and use Node.js 22.12 or later. To install a local build in another project, run `npm pack` after `npm ci`, copy the archive into that project and run `npm install ./stillglide-0.1.5.tgz`.

```sh
npm ci
npm run dev
npx playwright install
npm test
npm run candidate
npm run downloads
npm run build:pages
```

The Pages build uses Playwright Chromium to render English and Russian HTML in `dist/site/`, including localized metadata and a sitemap. The deployment workflow publishes this directory from `dev`.

The candidate command creates a deterministic npm archive, a static site built from that archive, CDN files, and a checksum manifest in `dist/candidate/0.1.5/`.

```sh
npm run serve:candidate
npm run qa:browsers -- http://127.0.0.1:4174/preview/stillglide/
node scripts/framework-qa.mjs dist/candidate/0.1.5/stillglide-0.1.5.tgz
```

The browser matrix uses installed Chrome and Edge plus the Playwright Firefox and WebKit engines. The framework check installs the archive into separate React, Vue, and Angular projects. The library is distributed under the MIT license.

## Contributing

[Report a bug or suggest a feature](https://github.com/dan-zakirov/stillglide/issues/new/choose) or read the [contribution guide](https://github.com/dan-zakirov/stillglide/blob/dev/CONTRIBUTING.md). If Stillglide helped you ship a gallery, [star the project on GitHub](https://github.com/dan-zakirov/stillglide).

[Markdown index](https://dan-zakirov.github.io/stillglide/llms.txt) · [Full documentation](https://dan-zakirov.github.io/stillglide/llms-full.txt) · [На русском](https://dan-zakirov.github.io/stillglide/ru/llms.txt)
