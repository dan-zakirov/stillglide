import type { ModuleSlug } from './docs-routes';
import { escapeHtml } from './docs-shared';
import { downloadUrl } from './repository';
import { integrationSections } from './docs-integrations';

export type Section = { id: string; title: string; html: string; anchors?: Array<{ id: string; title: string }> };
export type Page = { title: string; description: string; sections: Section[] };
export type LinkTo = (path: string) => string;

export function code(value: string, language = 'typescript'): string {
  return `<pre tabindex="0"><code data-language="${language}">${escapeHtml(value.trim())}</code></pre>`;
}

function links(href: LinkTo, items: ReadonlyArray<readonly [string, string]>): string {
  return `<p class="related-links">${items.map(([path, label]) => `<a href="${href(path)}">${label}</a>`).join('')}</p>`;
}

export function viewerChoices(href: LinkTo): Section {
  return {
    id: 'choose-viewer', title: 'Choose a lightbox',
    html: `<ul class="viewer-choices">
      <li><a href="${href('guide/lightbox/#image-only')}">Single photo</a><span>≈ 3.1 KB</span>
        <p>Use AirImageLightbox for a photo with a text caption and a close button. It loads no gallery, media players or HTML content handlers.</p>
        <code>stillglide/lightbox-image</code></li>
      <li><a href="${href('guide/lightbox/#image-zoom')}">Single photo with zoom</a><span>≈ 14.6 KB</span>
        <p>Pass AirPanzoom to add pinch, wheel, drag and zoom buttons. The gallery stays out of the bundle.</p>
        <code>stillglide/lightbox-image</code> + <code>stillglide/panzoom</code></li>
      <li><a href="${href('guide/lightbox/#mosaic')}">Full viewer</a><span>≈ 48.8 KB</span>
        <p>Use AirLightbox for galleries, thumbnails, slideshows, HTML dialogs, video and frames. Turning controls off hides them but keeps their code in the bundle.</p>
        <code>stillglide/lightbox</code></li>
    </ul><p class="size-note">Approximate transfer sizes for JS and CSS together, bundled with Vite 8 for ES2022 and compressed with gzip. Images are excluded. Your build may differ.</p>`,
  };
}

export function quickStart(href: LinkTo): Page {
  const photo = `<a href="large.webp" data-air-lightbox data-air-caption="A lake at dawn">
  <img src="small.webp" alt="Evergreens reflected in a quiet lake">
</a>`;
  const cdn = (host: string) => {
    const dist = `${host}/${__STILLGLIDE_NAME__}@${__STILLGLIDE_VERSION__}/dist`;
    return code(`<link rel="stylesheet" href="${dist}/style.css">

${photo}

<script type="module">
  import { AirLightbox } from '${dist}/browser/index.mjs';
  AirLightbox.bind(document);
</script>`, 'xml');
  };
  return {
    title: 'Quick start',
    description: 'Use npm with a bundler or add Stillglide directly to HTML via a CDN (jsDelivr or UNPKG).',
    sections: [
      { id: 'install', title: 'Install from npm', html: code(`npm install ${__STILLGLIDE_NAME__}`, 'bash') +
        '<p>Import the stylesheet for each module you use. Choose <code>stillglide/style.css</code> when you use all three.</p>' +
        '<p class="related-links"><a href="#first-gallery">First photo with npm</a><a href="#browser">Use a CDN without a bundler</a></p>' },
      { id: 'download', title: 'Browser download', html: `<p>The ZIP includes browser modules, styles and a working gallery. Serve the extracted folder over HTTP.</p><a class="site-button" href="${downloadUrl('browser')}">Download browser ZIP</a>` },
      { id: 'browser', title: 'Load from a CDN', html: '<p>Copy one example into your HTML and replace the two image paths. Keep the stylesheet and script on the same version.</p>' +
        '<h3>jsDelivr</h3>' + cdn('https://cdn.jsdelivr.net/npm') +
        '<h3>UNPKG</h3>' + cdn('https://unpkg.com') },
      { id: 'first-gallery', title: 'First photo with npm', html: code(photo, 'xml') + code(`import { AirLightbox } from 'stillglide/lightbox';
import 'stillglide/lightbox.css';

const unbind = AirLightbox.bind(document);
// Call unbind() when removing this integration.`) + links(href, [['demos/photos/', 'Try the example'], ['api/lightbox/#methods-bind', 'Binding API']]) },
      viewerChoices(href),
      { id: 'programmatic', title: 'Open from JavaScript', html: code(`const viewer = AirLightbox.show(
  [{ src: 'large.webp', caption: 'A lake at dawn' }],
  { transition: 'fade', trigger: button },
);
// The owner may call viewer.destroy() during teardown.`) },
      { id: 'support', title: 'Browser support', html: '<p>Use a current browser with JavaScript modules, dialog, Pointer Events, ResizeObserver, and Web Animations. The examples work by keyboard, mouse, and touch. Embedded PDF and player controls depend on browser and provider support.</p>' + links(href, [['accessibility/', 'Accessibility and input'], ['integrations/', 'Framework and CMS setup']]) },
    ],
  };
}

export function guide(slug: ModuleSlug, href: LinkTo): Page {
  if (slug === 'lightbox') return {
    title: 'Lightbox',
    description: 'Open images, video, documents, and inline content in a modal viewer with swipes, zoom, and a return path to the page.',
    sections: [
      viewerChoices(href),
      { id: 'start', title: 'Start with an image', html: '<p>Place the full asset in a link and put the thumbnail inside it. The thumbnail can supply the opening and closing animation. Bind a container once to include triggers added later.</p>' + links(href, [['start/#first-gallery', 'Copy a first gallery'], ['demos/photos/', 'Open a photo']]) },
      { id: 'grouping', title: 'Group and caption slides', html: '<p>Give links an identical <code>data-air-lightbox</code> value to form a set. Pass <code>groupAttr</code> for a different attribute or <code>groupAll</code> to include every match. When selectors overlap, the most recently added matching binding supplies the options.</p><p>Use <code>data-air-caption</code> per slide or supply the viewer’s <code>caption</code> callback for shared captions. On a cover, set <code>data-air-cover</code> to the group name and <code>data-air-index</code> to the initial index, starting at zero.</p>' + links(href, [['api/lightbox/#groupAttr', 'Grouping options'], ['api/lightbox/#caption', 'Captions'], ['demos/photos/', 'Grouping demo']]) },
      { id: 'images', title: 'Images and gestures', html: '<p>Provide intrinsic width and height where available. Use responsive image sources when different viewport and pixel densities need different files. Drag a fitted image to browse or close. At a larger scale the gesture moves the photo within its bounds.</p>' + links(href, [['api/lightbox/#transition', 'Transitions and options'], ['demos/gestures/', 'Gesture controls']]) },
      { id: 'media', title: 'Hosted video and maps', html: '<p>Pass a URL for a supported video, MP3, PDF, map, or player. Set a type to override URL detection or load an iframe or an Ajax fragment. MP3 slides can show a poster above their playback controls. YouTube and Vimeo keep playback parameters from the link. Set frame item <code>params</code> to override them. Vimeo links can include a start time and the access hash supplied with an unlisted link. Google Maps links support a place, search term, coordinates, or a ready-to-embed map.</p>' + links(href, [['demos/media/', 'Media demos'], ['demos/dialogs/', 'HTML and focus']]) },
      { id: 'frames', title: 'Iframe sizing and loading', html: '<p>Same-origin pages fit their content height by default. Pass <code>height</code> for a fixed frame or set <code>autosize: false</code> to use the layout height. Set <code>preload: false</code> to reveal the frame as soon as it mounts. PDFs show the frame and Open source link immediately. Generated <code>data:text/html</code> documents open in their own iframe and use the layout height.</p>' +
        '<p>On iPhone and iPad, standalone PDF links open in the native viewer so pages fit the screen. In galleries, a document card lets you open the PDF in a new tab.</p>' +
        '<p>Set an initial PDF width and height in pixels. Drag the lower right corner to resize the frame. Use the expand button to toggle the largest available size. The PDF reader controls page zoom.</p>' +
        code(`<a href="/media/field-notes.pdf" data-air-lightbox
   data-air-width="960" data-air-height="720">Open PDF</a>`, 'xml') +
        links(href, [['demos/media/', 'Try the iframe settings']]) },
      { id: 'plugins', title: 'Viewer panels and history', html: '<p>Arrange toolbar actions in three groups. Choose a filmstrip or classic rail, and control slideshow timing with <code>slideshow</code>. Set <code>hash</code> for numbered frame links or use <code>data-air-slide-slug</code> on a trigger to give a frame its own address.</p>' + links(href, [['api/lightbox/#toolbar', 'Toolbar and thumbnails'], ['api/lightbox/#hash', 'History option'], ['demos/history/', 'Shareable state']]) },
      { id: 'focus', title: 'Layout and focus', html: '<p>Keep a focusable trigger near the gallery. The viewer holds focus within the dialog, locks page scrolling, and restores focus on close. When the trigger will be removed, supply another connected element with <code>returnFocus</code>.</p>' + links(href, [['api/lightbox/#returnFocus', 'Focus restoration'], ['accessibility/#keyboard', 'Keyboard shortcuts']]) },
    ],
  };
  if (slug === 'carousel') return {
    title: 'Carousel',
    description: 'Build touch-driven tracks that measure, page, and load slides as they come into view.',
    sections: [
      { id: 'start', title: 'Create a track', html: code(`import { AirCarousel } from 'stillglide/carousel';
import 'stillglide/carousel.css';

const carousel = new AirCarousel(document.querySelector('#track'), {
  infinite: false,
  transition: 'slide',
});`) + '<p>Put slide nodes inside the container before initializing, or pass them in the <code>slides</code> option.</p>' + links(href, [['demos/carousel-layout/', 'Try track layouts']]) },
      { id: 'responsive', title: 'Responsive layout', html: '<p>Set slide widths in CSS and let <code>slidesPerPage: "auto"</code> group the cards that fit. Leave part of the next card in view to show that the row continues.</p><div class="card-carousel-example"><div data-card-carousel="posts"></div></div>' + links(href, [['demos/carousel-cards/', 'More card carousels'], ['demos/carousel-layout/', 'Track layout examples'], ['api/carousel/#breakpoints', 'Breakpoint options']]) + '<p>Use breakpoints for options that change with the viewport. The vertical axis uses a fixed viewport height, and adaptive height follows the current horizontal page.</p>' },
      { id: 'virtual-slides', title: 'Virtual and lazy slides', html: '<p>Provide slide data and a render callback for long tracks. Keep nearby media ready with <code>preload</code> and use <code>data-lazy-src</code> on images whose source is loaded as their slide approaches. Call <code>appendSlide()</code> as the track approaches its end to extend it during a drag.</p>' + links(href, [['api/carousel/#preload', 'Preload options'], ['demos/carousel-data/', 'Try editing a collection']]) },
      { id: 'effects', title: 'Effects and drag', html: '<p>Compare a slide, fade, crossfade, classic swap, or no effect. A custom effect can read animation progress to apply opacity or transforms. Drag-free mode keeps the released position instead of choosing a snap point.</p>' + links(href, [['api/carousel/#transition', 'Transition options'], ['demos/carousel-motion/', 'Compare effects']]) },
      { id: 'plugins', title: 'Controls and synchronization', html: '<p>Configure Navigation, Dots, Autoplay, and Thumbnails on the track. Use Sync to keep a main track and navigation track aligned. A Lightbox can start from the selected slide and return to it after closing.</p>' + links(href, [['api/carousel/#plugins', 'Carousel controls'], ['demos/composition/', 'View the composition']]) },
    ],
  };
  return {
    title: 'Panzoom',
    description: 'Zoom and pan a photograph or HTML surface with pointer controls and predictable coordinate transforms.',
    sections: [
      { id: 'start', title: 'Make a surface zoomable', html: code(`import { AirPanzoom } from 'stillglide/panzoom';
import 'stillglide/panzoom.css';

const zoom = new AirPanzoom(document.querySelector('#surface'), {
  maxScale: 3,
  toolbar: true,
});`) + '<p>Give the viewport a known size. Place the surface inside it, or pass a specific node as <code>content</code>.</p>' + links(href, [['demos/panzoom-photo/', 'Open the image example']]) },
      { id: 'zoom-levels', title: 'Scale and bounds', html: '<p>Fit uses the fitted image size, cover fills the viewport, full accounts for the natural image dimensions, and max reaches your configured limit. Numeric levels work with the same zoom API. Tune bounds and axis locking separately.</p>' + links(href, [['api/panzoom/#minScale', 'Scale options'], ['api/panzoom/#bounds', 'Bounds options']]) },
      { id: 'controls', title: 'Controls and captions', html: '<p>Pass toolbar actions or build external buttons with <code>perform()</code> and <code>actionAvailable()</code>. A caption with <code>data-air-panzoom-caption</code> has its own layer. Pointer-following is available through <code>panMode: "mousemove"</code>.</p>' + links(href, [['api/panzoom/#toolbar', 'Toolbar and l10n'], ['demos/panzoom-photo/', 'Try pointer following']]) },
      { id: 'pins', title: 'Pins on a plan', html: '<p>Place buttons or other interactive elements over points in the source coordinate system. The Pins plugin keeps them attached to the right spot during scale, rotation, and viewport changes.</p>' + links(href, [['api/panzoom/#plugins', 'Pins API'], ['demos/panzoom-pins/', 'Explore the plan']]) },
    ],
  };
}

export function integrations(href: LinkTo, asset: LinkTo): Page {
  return {
    title: 'Integrations',
    description: 'Set up Lightbox and Carousel in your framework, plain HTML, or WordPress.',
    sections: integrationSections(href, asset, code),
  };
}

export function accessibility(href: LinkTo): Page {
  return {
    title: 'Accessibility',
    description: 'Offer the same operations through keyboard, buttons, and pointer input, with focus and motion settings that suit the page.',
    sections: [
      { id: 'keyboard', title: 'Keyboard', html: '<ul><li>Use Enter to open a focused image link and Tab to move through the viewer controls. Escape, Delete and Backspace close the viewer. Inside an editable field, Escape closes and editing keys work normally.</li><li>Use the arrow keys or Page Up and Page Down to browse a group.</li><li>Use visible carousel navigation and thumbnail buttons to choose a page or slide.</li><li>Use Panzoom’s toolbar for zoom, reset, rotation, and fullscreen.</li></ul>' + links(href, [['demos/gestures/', 'Keyboard and toolbar demo'], ['api/lightbox/#keyboard', 'Customize shortcuts'], ['demos/dialogs/', 'Focus in nested dialogs']]) },
      { id: 'gestures', title: 'Alternatives to gestures', html: '<p>Keep touch-friendly buttons for actions otherwise tied to dragging, swiping, or pinching. When disabling a built-in panel, keep a visible close control and preserve the names of replacement controls.</p>' },
      { id: 'motion', title: 'Motion and focus', html: '<p>Check transitions with <code>prefers-reduced-motion</code>. Provide meaningful image alternatives and label interactive surfaces. When a dialog closes, return focus to a usable element in the originating view.</p>' + links(href, [['demos/carousel-motion/', 'Transition demo'], ['api/lightbox/#returnFocus', 'Focus restoration']]) },
    ],
  };
}
