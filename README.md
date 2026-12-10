# Stillglide

Stillglide provides a lightbox, a carousel, and pan and zoom controls for images and HTML. The modules use TypeScript and have zero runtime dependencies.

## Local installation

```sh
npm install ./stillglide-0.1.0.tgz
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

## Entry points

| Import | Exports | Styles |
| --- | --- | --- |
| `stillglide` | All three modules and their types | `stillglide/style.css` |
| `stillglide/lightbox` | `AirLightbox` and media options | `stillglide/lightbox.css` |
| `stillglide/carousel` | `AirCarousel` and controls | `stillglide/carousel.css` |
| `stillglide/panzoom` | `AirPanzoom`, toolbar and pins | `stillglide/panzoom.css` |

In a browser without a bundler, serve `dist/browser/index.mjs` as a JavaScript module and link `dist/style.css`. Both files come from the same package version.

## Local development

```sh
npm ci
npm run dev
npx playwright install
npm test
npm run candidate
```

The candidate command creates a deterministic npm archive, a static site built from that archive, CDN files, and a checksum manifest in `dist/candidate/0.1.0/`.

```sh
npm run serve:candidate
npm run qa:browsers -- http://127.0.0.1:4174/preview/stillglide/
node scripts/framework-qa.mjs dist/candidate/0.1.0/stillglide-0.1.0.tgz
```

The browser matrix uses installed Chrome and Edge plus the Playwright Firefox and WebKit engines. The framework check installs the archive into separate React, Vue, and Angular projects. The library is distributed under the MIT license.
