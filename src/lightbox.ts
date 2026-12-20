import { AirCarousel } from './carousel.js';
import type { AirCarouselChange, AirCarouselOptions, AirCarouselSlide, AirCarouselTransition } from './carousel.js';
import { icon } from './icons.js';
import { AirGalleryHistory, parseGalleryIndex, readGalleryHash } from './lightbox-hash.js';
import { inferMediaType, isImage, mountMedia, observesLoading, thumbnailSource } from './lightbox-media.js';
import type { AirImage, AirLightboxItem, AirMediaKind, AirMountedMedia, AirVideoPlayback } from './lightbox-media.js';
import { airLightboxKeys, airLightboxLabels } from './lightbox-options.js';
import type { AirLightboxAction, AirLightboxKeyAction, AirLightboxKeyboard, AirLightboxLabels, AirToolbarItem, AirToolbarOptions } from './lightbox-options.js';
import { clamp, returnToThumbnail, thumbnailFrame, translate, tween } from './motion.js';
import type { Point } from './motion.js';
import { AirPanzoom } from './panzoom.js';
import { panRange, projectedSize } from './panzoom-geometry.js';
import type { AirPanzoomOptions, AirPanzoomState, AirPanzoomZoomLevel } from './panzoom.js';
import { AirThumbnailMotion, observeThumbnailImages } from './thumbnail-motion.js';

export type { AirImage, AirHtml, AirAjax, AirVideo, AirFrame, AirLightboxItem } from './lightbox-media.js';
export type { AirLightboxAction, AirLightboxClickCommand, AirLightboxKeyAction, AirLightboxKeyboard, AirLightboxLabels, AirToolbarAction, AirToolbarItem, AirToolbarOptions } from './lightbox-options.js';

export type AirSlideEffect = AirCarouselTransition;
export type AirLightboxEffect = 'zoom' | 'fade' | 'none';
export type AirLightboxWheelAction = 'zoom' | 'pan' | 'slide' | 'close' | false;
export type AirLightboxImageSize = Exclude<AirPanzoomZoomLevel, 'next'>;
export type AirLightboxImageDimension = number | 'auto' |
  ((viewer: AirLightbox, slide: Readonly<AirImage & { index: number }>) => number | 'auto');
export type AirThumbnails = 'filmstrip' | 'classic' | false;
export type AirLightboxTransition = (frames: { from: Keyframe; to: Keyframe; phase: 'open' | 'close' }) => readonly Keyframe[];

export interface AirLightboxSlideEventDetail {
  item: AirLightboxItem;
  index: number;
  slide: HTMLElement;
  content: HTMLElement;
  current: boolean;
}

interface SlideMedia extends Omit<AirLightboxSlideEventDetail, 'current'> {
  notice: HTMLElement;
  caption: HTMLElement;
  mounted: boolean;
  result?: 'load' | 'error';
  revealed?: boolean;
  start: () => void;
  updateSize?: () => void;
  player?: AirMountedMedia;
}

interface CarouselEventDetail {
  name: string;
  detail: unknown;
}

export interface AirLightboxSlideshowOptions {
  interval?: number;
  autoplay?: boolean;
  key?: string;
  showProgress?: boolean;
  progressParent?: HTMLElement | null | ((viewer: AirLightbox) => HTMLElement | null);
}

export interface AirLightboxOptions {
  startIndex?: number;
  trigger?: HTMLElement | null;
  returnFocus?: false | HTMLElement | (() => HTMLElement | null);
  autoFocus?: boolean;
  trapFocus?: boolean;
  thumbnails?: AirThumbnails;
  showThumbnails?: boolean;
  toolbar?: boolean | 'auto' | AirToolbarOptions;
  closeButton?: boolean | 'auto';
  closeButtonPosition?: 'inside' | 'outside';
  fullscreen?: false | { autoStart?: boolean };
  animated?: boolean;
  transition?: AirLightboxEffect | AirLightboxTransition;
  slideTransition?: AirSlideEffect;
  dragToClose?: boolean;
  loop?: boolean;
  width?: AirLightboxImageDimension;
  height?: AirLightboxImageDimension;
  caption?: string | false | ((item: AirLightboxItem, index: number, viewer: AirLightbox) => string | Node | false);
  commonCaption?: boolean;
  parent?: HTMLElement;
  closeExisting?: boolean;
  hideScrollbar?: boolean;
  compact?: boolean | string | ((viewer: AirLightbox) => boolean);
  showCaptions?: boolean;
  hash?: string | false;
  labels?: Partial<AirLightboxLabels>;
  minThumbnails?: number;
  slideshow?: false | AirLightboxSlideshowOptions;
  idle?: false | number;
  initialScale?: number;
  initialSize?: AirLightboxImageSize;
  mousePanning?: boolean;
  protectedImages?: boolean;
  contentClick?: AirLightboxAction;
  contentDblClick?: AirLightboxAction;
  backdrop?: 'dark' | 'white' | 'blur';
  backdropClick?: AirLightboxAction;
  keyboard?: false | AirLightboxKeyboard;
  wheel?: AirLightboxWheelAction | ((viewer: AirLightbox, event: WheelEvent) => AirLightboxWheelAction);
  carousel?: Omit<AirCarouselOptions, 'viewport' | 'track' | 'slides' | 'input' | 'controls' | 'initialSlide' | 'slidesPerPage' | 'axis'>;
  sync?: AirCarousel;
  panzoom?: Omit<AirPanzoomOptions, 'content' | 'input' | 'fit'>;
  groupAttr?: string | false;
  groupAll?: boolean;
  on?: Record<string, (event: Event) => void>;
}

interface DragSample extends Point { time: number }
interface Drag {
  index: number;
  start: Point;
  startOffset: number;
  samples: DragSample[];
  mode?: 'horizontal' | 'vertical' | 'pan' | 'pinch';
  origin: Point;
  onImage: boolean;
  panelTarget?: Element;
  pointerType: string;
}

const easing = 'cubic-bezier(.22,.75,.22,1)';
const fullFrame = { clipPath: 'inset(0% round 0px)' };
const compactViewport = '(max-width: 578px), (max-height: 578px)';

function canScrollPanel(target: Element, dy: number): boolean {
  for (let el: Element | null = target; el; el = el.parentElement) {
    const limit = el.scrollHeight - el.clientHeight;
    if (limit > 1 && (dy > 0 ? el.scrollTop > 1 : el.scrollTop < limit - 1)
      && /^(auto|scroll)$/.test(getComputedStyle(el).overflowY)) return true;
    if (el.classList.contains('air-content-panel')) break;
  }
  return false;
}

function focusable(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, iframe, video[controls], audio[controls], [tabindex], [contenteditable=true]')]
    .filter(element => element.tabIndex >= 0 && !element.matches(':disabled') && !element.closest('[inert]')
      && element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible');
}
const defaultSelector = '[data-air-lightbox]';
const mediaTypes = new Set<AirMediaKind>(['image', 'html', 'inline', 'ajax', 'iframe', 'pdf', 'map', 'video', 'youtube', 'vimeo']);

type OptionsSource = AirLightboxOptions | (() => AirLightboxOptions);
type BindingRoot = HTMLElement | Document;
interface Binding { options: OptionsSource }
interface Bindings {
  entries: Map<string, Binding>;
  controller: AbortController;
}

function imageDimension(value: number | 'auto' | undefined): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

function fromLink(item: HTMLElement): AirLightboxItem {
  const image = item.querySelector('img');
  const width = Number(item.dataset.airWidth || image?.getAttribute('width'));
  const height = Number(item.dataset.airHeight || image?.getAttribute('height'));
  const src = item.dataset.airSrc ?? item.getAttribute('href') ?? '';
  const autoplay = item.dataset.airAutoplay === undefined ? undefined : item.dataset.airAutoplay !== 'false';
  const requested = item.dataset.airType as AirMediaKind | undefined;
  const type = requested && mediaTypes.has(requested) ? requested : inferMediaType(src);
  const base = {
    src, slug: item.dataset.airSlideSlug, thumbnail: image ?? item, alt: image?.alt,
    thumbSrc: item.dataset.airThumb || image?.currentSrc || image?.src,
    downloadSrc: item.dataset.airDownloadSrc,
    downloadFilename: item.dataset.airDownloadFilename,
    caption: item.dataset.airCaption, captionHtml: item.dataset.airCaptionHtml,
    width: width || undefined, height: height || undefined,
  };
  switch (type) {
    case 'image': return {
      ...base, type, srcset: item.dataset.airSrcset, sizes: item.dataset.airSizes,
      width: Number(item.dataset.airWidth) || undefined, height: Number(item.dataset.airHeight) || undefined,
      protected: item.dataset.airProtected === undefined ? undefined : item.dataset.airProtected !== 'false',
      sources: [...item.querySelectorAll<HTMLSourceElement>('picture source')].map(source => ({ srcset: source.srcset, media: source.media, type: source.type, sizes: source.sizes })),
      aspectRatio: width > 0 && height > 0 ? width / height : undefined,
    };
    case 'html': case 'inline': return { ...base, type, mode: item.dataset.airMode === 'clone' ? 'clone' : 'move' };
    case 'ajax': return { ...base, type, filter: item.dataset.airFilter };
    case 'video': return { ...base, type, poster: item.dataset.airPoster ?? base.thumbSrc, autoplay };
    default: return {
      ...base, type, title: item.dataset.airTitle,
      autosize: item.dataset.airAutosize === undefined ? undefined : item.dataset.airAutosize !== 'false',
      preload: item.dataset.airPreload === undefined ? undefined : item.dataset.airPreload !== 'false',
      sandbox: item.dataset.airSandbox, allow: item.dataset.airAllow,
      params: autoplay === undefined || (type !== 'youtube' && type !== 'vimeo') ? undefined : { autoplay },
    };
  }
}

function node<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, className: string): HTMLElementTagNameMap[Tag] {
  const element = document.createElement(tag);
  element.className = className;
  return element;
}

function action(label: string, symbol: Parameters<typeof icon>[0], className = ''): HTMLButtonElement {
  const button = node('button', `air-button ${className}`.trim());
  button.type = 'button';
  button.setAttribute('aria-label', label);
  button.title = label;
  button.innerHTML = icon(symbol);
  return button;
}

function lockDocumentScroll(): void {
  const root = document.documentElement;
  if (root.hasAttribute('data-air-scroll-locked')) return;
  const bounds = root.getBoundingClientRect();
  const bodyStyle = getComputedStyle(document.body);
  const gutters = [
    { edge: 'left', width: Math.max(0, bounds.left + scrollX), padding: bodyStyle.paddingLeft },
    { edge: 'right', width: Math.max(0, innerWidth - bounds.right - scrollX), padding: bodyStyle.paddingRight },
  ];
  const compensated: string[] = [];
  for (const { edge, width, padding } of gutters) {
    root.style.setProperty(`--air-scrollbar-${edge}`, `${width}px`);
    if (width > 0) {
      document.body.style.setProperty(`--air-lock-padding-${edge}`, `${parseFloat(padding) + width}px`);
      compensated.push(edge);
    }
  }
  root.setAttribute('data-air-scroll-locked', compensated.join(' '));
}

function unlockDocumentScroll(): void {
  const root = document.documentElement;
  if (!root.hasAttribute('data-air-scroll-locked') || document.querySelector('.air-lightbox[open]')) return;
  root.removeAttribute('data-air-scroll-locked');
  for (const edge of ['left', 'right']) {
    root.style.removeProperty(`--air-scrollbar-${edge}`);
    document.body.style.removeProperty(`--air-lock-padding-${edge}`);
  }
}

export class AirLightbox extends EventTarget {
  static defaults: AirLightboxOptions = {};
  private static readonly instances = new Set<AirLightbox>();
  private static readonly bindings = new WeakMap<BindingRoot, Bindings>();

  static getInstance(): AirLightbox | undefined { return [...this.instances].at(-1); }
  static close(): Promise<void> | undefined { return this.getInstance()?.close(); }
  static destroyAll(): void { for (const instance of [...this.instances].reverse()) instance.destroy(false); }

  static unbind(selector: string): void;
  static unbind(root?: BindingRoot, selector?: string): void;
  static unbind(rootOrSelector: BindingRoot | string = document, selector?: string): void {
    const root = typeof rootOrSelector === 'string' ? document : rootOrSelector;
    const key = typeof rootOrSelector === 'string' ? rootOrSelector : selector;
    const bindings = this.bindings.get(root);
    if (!bindings) return;
    if (key) bindings.entries.delete(key);
    else bindings.entries.clear();
    if (bindings.entries.size === 0) {
      bindings.controller.abort();
      this.bindings.delete(root);
    }
  }

  static bind(selector: string, options?: OptionsSource): () => void;
  static bind(root?: BindingRoot, settings?: OptionsSource | string, override?: OptionsSource): () => void;
  static bind(rootOrSelector: BindingRoot | string = document, settings: OptionsSource | string = {}, override: OptionsSource = {}): () => void {
    const root = typeof rootOrSelector === 'string' ? document : rootOrSelector;
    const selector = typeof rootOrSelector === 'string' ? rootOrSelector : typeof settings === 'string' ? settings : defaultSelector;
    const options = typeof settings === 'string' ? override : settings;
    let bindings = this.bindings.get(root);
    if (!bindings) {
      bindings = { entries: new Map(), controller: new AbortController() };
      this.bindings.set(root, bindings);
      const { signal } = bindings.controller;
      root.addEventListener('click', event => { if (event instanceof MouseEvent) this.openBound(root, event); }, { signal });
      addEventListener('hashchange', () => this.openBoundHash(root), { signal });
    }
    const binding = { options };
    bindings.entries.set(selector, binding);
    queueMicrotask(() => { if (bindings.entries.get(selector) === binding) this.openBoundHash(root); });
    return () => { if (bindings.entries.get(selector) === binding) this.unbind(root, selector); };
  }

  private static bindingOptions(binding?: Binding): AirLightboxOptions {
    const options = binding?.options;
    return { ...this.defaults, ...(typeof options === 'function' ? options() : options) };
  }

  private static boundLinks(root: BindingRoot, selector: string, options: AirLightboxOptions, trigger: HTMLElement, cover?: string): HTMLElement[] {
    const groupAttr = options.groupAttr ?? 'data-air-lightbox';
    const group = cover ?? (groupAttr ? trigger.getAttribute(groupAttr) : null);
    if (!group && !options.groupAll) return [trigger];

    const candidates = options.sync ? options.sync.slides.flatMap(slide => {
      const element = slide.el ?? slide.data.el;
      const link = element?.matches(selector) ? element : element?.querySelector<HTMLElement>(selector);
      return link ? [link] : [];
    }) : [...root.querySelectorAll<HTMLElement>(selector)];
    if (options.groupAll && !cover) return candidates;
    return groupAttr ? candidates.filter(link => link.getAttribute(groupAttr) === group) : [];
  }

  private static openBound(root: BindingRoot, event: MouseEvent): void {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !(event.target instanceof Element)) return;
    const bindings = this.bindings.get(root);
    if (!bindings) return;
    const cover = event.target.closest<HTMLElement>('[data-air-cover]');
    for (const [selector, binding] of [...bindings.entries].reverse()) {
      const trigger = cover ?? event.target.closest<HTMLElement>(selector);
      if (!trigger || !root.contains(trigger)) continue;
      const options = this.bindingOptions(binding);
      const sync = options.sync?.container.contains(trigger) ? options.sync : undefined;
      const links = this.boundLinks(root, selector, { ...options, sync }, trigger, cover?.dataset.airCover);
      if (!links.length) continue;
      const startIndex = trigger.dataset.airIndex === undefined ? links.indexOf(trigger) : Number(trigger.dataset.airIndex);
      event.preventDefault();
      const viewer = this.fromNodes(links, {
        ...options, sync, trigger,
        hash: options.hash ?? trigger.dataset.airSlug ?? links[0].dataset.airSlug,
        startIndex: Math.max(0, startIndex),
      });
      // WebKit can mark the initially focused Close button as focus-visible after a click.
      if (event.isTrusted && event.detail > 0) viewer.dialog.dataset.pointerOpen = '';
      return;
    }
  }

  private static openBoundHash(root: BindingRoot): void {
    const requested = readGalleryHash();
    const bindings = this.bindings.get(root);
    if (!bindings || !requested || this.getInstance()?.galleryHistory?.indexFor(requested) !== undefined) return;
    const numbered = parseGalleryIndex(requested);
    for (const [selector, binding] of [...bindings.entries].reverse()) {
      const candidates = [...root.querySelectorAll<HTMLElement>(selector)];
      const exact = candidates.find(item => item.dataset.airSlideSlug === requested);
      if (!exact && !numbered) continue;
      const options = this.bindingOptions(binding);
      if (options.hash === false) continue;
      const entry = exact ?? (numbered && candidates.find(item => (options.hash ?? item.dataset.airSlug) === numbered.slug));
      if (!entry) continue;
      const links = this.boundLinks(root, selector, options, entry);
      const startIndex = exact ? links.indexOf(exact) : clamp(numbered?.index ?? 0, 0, links.length - 1);
      if (!links[startIndex]) continue;
      const hash = options.hash ?? entry.dataset.airSlug ?? links[0].dataset.airSlug;
      this.fromNodes(links, { ...options, hash, startIndex, trigger: links[startIndex] });
      return;
    }
  }

  static fromNodes(nodes: Iterable<HTMLElement> | ArrayLike<HTMLElement>, options: AirLightboxOptions = {}): AirLightbox {
    return this.show(Array.from(nodes, fromLink), options);
  }

  static fromSelector(selector: string, options?: AirLightboxOptions): AirLightbox;
  static fromSelector(root: BindingRoot | null, selector: string, options?: AirLightboxOptions): AirLightbox;
  static fromSelector(rootOrSelector: BindingRoot | string | null, selectorOrOptions?: string | AirLightboxOptions, options: AirLightboxOptions = {}): AirLightbox {
    const root = typeof rootOrSelector === 'string' ? document : rootOrSelector ?? document;
    const key = typeof rootOrSelector === 'string' ? rootOrSelector : typeof selectorOrOptions === 'string' ? selectorOrOptions : defaultSelector;
    const override = typeof selectorOrOptions === 'object' ? selectorOrOptions : options;
    const binding = this.bindingOptions(this.bindings.get(root)?.entries.get(key));
    return this.fromNodes(root.querySelectorAll<HTMLElement>(key), { ...binding, ...override });
  }

  static show(items: readonly AirLightboxItem[], options: AirLightboxOptions = {}): AirLightbox {
    return new AirLightbox(items, options);
  }

  readonly dialog = node('dialog', 'air-lightbox');
  readonly items: readonly AirLightboxItem[];
  private readonly fullscreenFrame = node('div', 'air-viewer-frame');
  private readonly shade = node('div', 'air-shade');
  private readonly header = node('header', 'air-top');
  private readonly stage = node('div', 'air-stage');
  private readonly verticalTrack = node('div', 'air-vertical-track');
  private readonly carouselRoot = node('div', 'air-viewer-carousel');
  private readonly carouselViewport = node('div', 'air-viewer-viewport');
  private readonly track = node('div', 'air-track');
  private readonly carousel!: AirCarousel;
  private readonly count = node('p', 'air-count');
  private readonly caption = node('div', 'air-caption');
  private captionFade?: Animation;
  private readonly footer = node('footer', 'air-footer');
  private readonly thumbs = node('div', 'air-thumbnails');
  private thumbMotion?: AirThumbnailMotion;
  private thumbImages?: IntersectionObserver;
  private readonly closeButton = action('Close viewer', 'close', 'air-close');
  private readonly zoomButton = action('Zoom in', 'zoomIn');
  private readonly thumbsButton = action('Thumbnails', 'thumbnails');
  private readonly slideshowButton = action('Start slideshow', 'play', 'air-slideshow-button');
  private readonly progress = node('div', 'air-progress');
  private readonly previousButton = action('Previous image', 'previous', 'air-nav air-previous');
  private readonly nextButton = action('Next image', 'next', 'air-nav air-next');
  private readonly pointers = new Map<number, Point>();
  private readonly trigger: HTMLElement | null;
  private readonly priorFocus: HTMLElement | null;
  private readonly startIndex: number;
  private readonly options: AirLightboxOptions;
  private readonly labels: AirLightboxLabels;
  private readonly lifecycle = new AbortController();
  private readonly mediaRequests = new AbortController();
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly compactQuery?: MediaQueryList;
  private readonly resizeObserver: ResizeObserver;
  private resizeFrame = 0;
  private position: number;
  private image: HTMLImageElement | null = null;
  private initialImageSize?: { image: HTMLImageElement; level: AirLightboxImageSize; ready?: () => void };
  private state: 'opening' | 'open' | 'closing' | 'closed' = 'opening';
  private requestingClose = false;
  private thumbsVisible: boolean;
  private drag?: Drag;
  private pinch?: { distance: number; scale: number; anchor: Point };
  private scale = 1;
  private angle = 0;
  private flipX = false;
  private flipY = false;
  private pan: Point = { x: 0, y: 0 };
  private offset: Point = { x: 0, y: 0 };
  private lastTap = 0;
  private verticalMovement?: Animation[];
  private currentSlide?: HTMLElement;
  private activeMedia?: HTMLElement;
  private readonly slideMedia = new Map<number, SlideMedia>();
  private selectedMedia?: SlideMedia;
  private openingMedia?: SlideMedia;
  private readonly videoPlayback = new Map<number, AirVideoPlayback>();
  private imagePanzoom?: AirPanzoom;
  private galleryHistory?: AirGalleryHistory;
  private playing = false;
  private slideReady = false;
  private slideshowTimer?: ReturnType<typeof setTimeout>;
  private slideshowProgress?: Animation;
  private idleTimer?: ReturnType<typeof setTimeout>;
  private clickTimer?: ReturnType<typeof setTimeout>;
  private lastWheel = -Infinity;

  constructor(items: readonly AirLightboxItem[], options: AirLightboxOptions = {}) {
    super();
    options = { ...AirLightbox.defaults, ...options };
    if (options.closeExisting) AirLightbox.destroyAll();
    this.items = items.map(item => {
      if (item.type !== undefined) return item;
      const type = inferMediaType(item.src);
      return type === 'image' ? item : { ...item, type };
    });
    this.options = options;
    if (options.compact === undefined || typeof options.compact === 'string') {
      this.compactQuery = matchMedia(options.compact ?? compactViewport);
      this.compactQuery.addEventListener('change', () => this.updateCompact(), { signal: this.lifecycle.signal });
    }
    this.labels = { ...airLightboxLabels, ...options.labels };
    for (const [names, listener] of Object.entries(options.on ?? {})) {
      for (const name of names.trim().split(/\s+/)) if (name) this.addEventListener(name, listener);
    }
    this.position = clamp(Number.isFinite(options.startIndex) ? Math.trunc(options.startIndex!) : 0, 0, Math.max(0, this.items.length - 1));
    this.startIndex = this.position;
    this.priorFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.trigger = options.trigger ?? this.priorFocus;
    this.thumbsVisible = this.hasThumbnails && options.showThumbnails !== false;
    this.resizeObserver = new ResizeObserver(() => {
      if (this.resizeFrame) return;
      this.resizeFrame = requestAnimationFrame(() => {
        this.resizeFrame = 0;
        this.measureHeader();
        this.measureFooter();
        for (const media of this.slideMedia.values()) if (media.caption.isConnected) this.measureSlideCaption(media);
        this.updatePanelTabStop();
        this.imagePanzoom?.refresh();
        this.applyZoom();
      });
    });
    this.emit('init');
    if (this.isClosing()) return;
    this.emit('attachPlugins');
    if (this.isClosing()) return;
    this.build();
    this.resizeObserver.observe(this.header);
    this.resizeObserver.observe(this.stage);
    this.resizeObserver.observe(this.footer);
    this.showDialog();
    if (options.hideScrollbar !== false) lockDocumentScroll();
    AirLightbox.instances.add(this);
    document.addEventListener('keydown', this.onKey, { signal: this.lifecycle.signal });
    this.emit('initLayout');
    if (this.isClosing()) return;
    const carouselEvents: CarouselEventDetail[] = [];
    this.carousel = new AirCarousel(this.carouselRoot, {
      ...options.carousel,
      viewport: this.carouselViewport, track: this.track,
      slides: this.items.map((item, index) => ({ render: () => this.makeSlide(item, index) })),
      input: false, controls: false, slidesPerPage: 1, initialSlide: this.startIndex,
      infinite: this.options.loop ?? options.carousel?.infinite ?? true,
      transition: this.options.slideTransition ?? options.carousel?.transition ?? 'slide',
    }, event => carouselEvents.push((event as CustomEvent<CarouselEventDetail>).detail));
    this.dialog.dir = this.carousel.rtl ? 'rtl' : 'ltr';
    if (this.thumbs.dataset.style === 'filmstrip' && this.hasThumbnails) {
      const motion = this.thumbMotion = new AirThumbnailMotion(this.carousel, this.thumbs, this.thumbs.children);
      this.carousel.addEventListener('afterTransform', () => motion.update());
    }
    this.carousel.addEventListener('refresh', () => this.revealCurrentThumb());
    this.carousel.addEventListener('beforeChange', event => {
      if (!this.emit('beforeChange', (event as CustomEvent<AirCarouselChange>).detail, true)) event.preventDefault();
    });
    this.carousel.addEventListener('change', event => {
      this.position = this.carousel.page;
      if (this.isClosing()) return;
      clearTimeout(this.clickTimer);
      this.lastTap = 0;
      this.render();
      const focused = document.activeElement;
      if (this.options.autoFocus !== false && (!this.dialog.contains(focused) || focused?.closest('.air-slide:not([data-current])'))) {
        this.focus();
      }
      this.galleryHistory?.update(this.index);
      this.emit('change', { ...(event as CustomEvent<AirCarouselChange>).detail, index: this.index });
      queueMicrotask(() => this.startMedia(this.index));
    });
    this.carousel.addEventListener('settle', event => {
      this.offset.x = 0;
      this.scheduleSlideshow();
      if (!this.isClosing()) this.emit('settle', { ...(event as CustomEvent<AirCarouselChange>).detail, index: this.index });
    });
    this.carousel.addEventListener('removeSlide', event => {
      const media = this.slideMedia.get((event as CustomEvent<AirCarouselSlide>).detail.index);
      if (media) {
        this.resizeObserver.unobserve(media.caption);
        this.stopMedia(media);
      }
    });
    this.carousel.addEventListener('*', event => {
      const { name, detail } = (event as CustomEvent<CarouselEventDetail>).detail;
      if (name === 'createSlide') queueMicrotask(() => this.forwardMount(detail as AirCarouselSlide));
      else if (name !== 'settle' || !this.isClosing()) this.emit(`Carousel.${name}`, detail);
    });
    this.emit('initCarousel');
    if (this.isClosing()) return;
    if (options.sync) this.carousel.sync(options.sync, { nav: true });
    document.addEventListener('visibilitychange', () => this.scheduleSlideshow(), { signal: this.lifecycle.signal });
    window.addEventListener('resize', event => {
      if (typeof this.options.compact === 'function') this.updateCompact();
      if (typeof this.options.width === 'function' || typeof this.options.height === 'function') {
        for (const media of this.slideMedia.values()) {
          if (this.hasMedia(media)) media.updateSize?.();
        }
        this.imagePanzoom?.refresh();
        this.applyZoom();
      }
      this.emit('resize', event);
    }, { signal: this.lifecycle.signal });
    this.emit('ready');
    if (this.isClosing()) return;
    this.render(this.index === this.startIndex ? options.initialSize : undefined);
    for (const { name, detail } of carouselEvents) {
      if (this.isClosing()) return;
      if (name === 'createSlide') this.forwardMount(detail as AirCarouselSlide);
      else this.emit(`Carousel.${name}`, detail);
    }
    if (this.isClosing()) return;
    if (options.hash !== false) {
      const slideSlugs = this.items.map(item => item.slug);
      if (options.hash || slideSlugs.some(Boolean)) {
        this.galleryHistory = new AirGalleryHistory(options.hash, slideSlugs, this.index, index => this.goTo(index), () => void this.close());
      }
    }
    if (options.autoFocus !== false) this.focus();
    if (options.fullscreen && options.fullscreen.autoStart) {
      queueMicrotask(() => {
        if (this.isTopmost() && !document.fullscreenElement && (navigator.userActivation?.isActive ?? true)) {
          void this.toggleFullscreen();
        }
      });
    }
    void this.open();
  }

  get index(): number { return this.position; }
  get slide(): AirLightboxItem | undefined { return this.items[this.position]; }
  getSlide(): AirLightboxItem | undefined { return this.selectedMedia?.item; }
  getCarousel(): AirCarousel { return this.carousel; }
  getPanzoom(): AirPanzoom | undefined { return this.imagePanzoom; }
  isTopmost(): boolean { return AirLightbox.getInstance() === this; }
  isFullscreen(): boolean { return document.fullscreenElement === this.fullscreenFrame; }
  focus(): void {
    if (!this.isTopmost() || this.isClosing()) return;
    const panel = this.activeMedia?.classList.contains('air-content-panel') ? this.activeMedia : undefined;
    const controls = panel ? focusable(panel) : [];
    const target = controls.find(element => element.hasAttribute('autofocus')) ?? controls[0]
      ?? (panel?.tabIndex === 0 ? panel : this.closeFocusTarget());
    target.focus({ preventScroll: true });
  }
  next(): void { this.goTo(this.index + 1); }
  previous(): void { this.goTo(this.index - 1); }

  private emit(name: string, detail?: unknown, cancelable = false): boolean {
    const event = detail === undefined ? new Event(name, { cancelable }) : new CustomEvent(name, { detail, cancelable });
    this.dispatchEvent(event);
    this.dispatchEvent(new CustomEvent('*', { detail: { name, detail, event } }));
    return !event.defaultPrevented;
  }

  private isClosing(): boolean { return this.state === 'closed' || this.state === 'closing'; }

  private showDialog(): void {
    const { parent, autoFocus, trapFocus, returnFocus } = this.options;
    let container = parent?.isConnected ? parent : document.body;
    if (returnFocus === false && autoFocus !== false) this.priorFocus?.blur();
    if (autoFocus !== false && trapFocus !== false) {
      container.append(this.dialog);
      this.dialog.showModal();
      return;
    }

    const activeModal = AirLightbox.getInstance()?.dialog.closest('dialog:modal');
    if (activeModal instanceof HTMLElement && !activeModal.contains(container)) container = activeModal;
    this.dialog.popover = 'manual';
    this.dialog.inert = autoFocus === false;
    container.append(this.dialog);
    this.dialog.show();
    this.dialog.showPopover();
    this.dialog.inert = false;
    if (autoFocus === false) this.priorFocus?.focus({ preventScroll: true });
    if (trapFocus !== false) {
      document.addEventListener('focusin', event => {
        if (event.target instanceof Node && !this.dialog.contains(event.target)) this.focus();
      }, { signal: this.lifecycle.signal });
    }
  }

  private forwardMount(slide: AirCarouselSlide): void {
    if (this.isClosing() || !slide.el) return;
    this.startMedia(slide.index);
    if (!this.isClosing() && slide.el) this.emit('Carousel.createSlide', slide);
  }

  private get hasThumbnails(): boolean {
    return this.options.thumbnails !== false && this.items.length > 0
      && this.items.filter(thumbnailSource).length >= Math.max(0, this.options.minThumbnails ?? 2);
  }

  private duration(ms: number): number { return this.reducedMotion.matches ? 0 : ms; }

  private get toolbarEnabled(): boolean {
    const toolbar = this.options.toolbar ?? 'auto';
    return toolbar === 'auto' ? !this.items.length || this.items.some(isImage) : toolbar !== false;
  }

  private get contentCloseEnabled(): boolean {
    const close = this.options.closeButton ?? 'auto';
    return close === true || (close === 'auto' && !this.toolbarEnabled);
  }

  private closeFocusTarget(): HTMLElement {
    if (this.header.contains(this.closeButton)) return this.closeButton;
    const content = this.currentSlide ?? this.stage;
    return content.querySelector<HTMLButtonElement>('.air-content-close') ?? this.dialog;
  }

  private build(): void {
    this.dialog.dataset.backdrop = this.options.backdrop ?? 'dark';
    this.dialog.setAttribute('aria-label', this.items.every(isImage)
      ? this.items.length > 1 ? this.labels.gallery : this.labels.viewer
      : this.labels.mediaViewer);
    this.dialog.setAttribute('aria-modal', String(this.options.trapFocus !== false));
    this.dialog.tabIndex = -1;
    this.dialog.toggleAttribute('data-content-close', this.contentCloseEnabled);
    const top = this.header;
    top.setAttribute('role', 'group');
    top.setAttribute('aria-label', this.labels.controls);
    this.count.setAttribute('aria-live', 'polite');
    this.count.setAttribute('aria-atomic', 'true');
    this.count.hidden = this.items.length < 2;
    this.zoomButton.hidden = !this.toolbarEnabled;
    this.thumbsButton.hidden = !this.hasThumbnails;
    this.slideshowButton.hidden = this.options.slideshow === false || this.items.length < 2;
    this.slideshowButton.setAttribute('aria-pressed', 'false');
    this.previousButton.hidden = this.nextButton.hidden = this.items.length < 2;
    this.label(this.closeButton, this.labels.close);
    this.label(this.thumbsButton, this.labels.thumbnails);
    this.label(this.previousButton, this.labels.previous);
    this.label(this.nextButton, this.labels.next);
    this.label(this.slideshowButton, this.labels.play);
    top.hidden = !this.toolbarEnabled;
    if (!top.hidden) this.buildToolbar(top);

    this.thumbs.setAttribute('role', 'group');
    this.thumbs.setAttribute('aria-label', this.labels.thumbnailGroup);
    this.thumbs.dataset.style = this.options.thumbnails || 'filmstrip';
    if (this.hasThumbnails) this.items.forEach((item, index) => {
      const button = node('button', 'air-thumb');
      button.type = 'button';
      button.setAttribute('aria-label', `${this.labels.slide} ${index + 1}${item.caption ? `: ${item.caption}` : ''}`);
      const source = thumbnailSource(item);
      if (source) {
        const image = new Image();
        image.alt = '';
        image.dataset.thumbSource = source;
        button.append(image);
      } else button.textContent = String(index + 1);
      button.addEventListener('click', () => this.goTo(index));
      this.thumbs.append(button);
    });
    if (this.hasThumbnails) this.thumbImages = observeThumbnailImages(this.thumbs);
    this.footer.append(this.caption, this.thumbs);
    this.carouselViewport.append(this.track);
    this.carouselRoot.append(this.carouselViewport);
    this.verticalTrack.append(this.carouselRoot);
    this.stage.append(this.verticalTrack);
    if (!this.items.length) {
      this.stage.append(this.makeNotice(this.labels.empty));
      if (this.contentCloseEnabled) this.stage.append(this.makeContentClose());
    }
    this.progress.setAttribute('aria-hidden', 'true');
    this.fullscreenFrame.append(this.shade, this.stage, top, this.footer);
    if (!this.count.parentNode) {
      this.count.classList.add('air-status-only');
      this.fullscreenFrame.append(this.count);
    }
    for (const navigation of [this.previousButton, this.nextButton]) if (!navigation.parentNode) this.fullscreenFrame.append(navigation);
    this.dialog.append(this.fullscreenFrame);
    this.updateThumbs();

    this.closeButton.addEventListener('click', () => void this.close());
    this.zoomButton.addEventListener('click', () => this.toggleZoom());
    this.thumbsButton.addEventListener('click', () => this.toggleThumbnails());
    this.slideshowButton.addEventListener('click', () => this.toggleSlideshow());
    this.previousButton.addEventListener('click', () => this.goTo(this.index - 1));
    this.nextButton.addEventListener('click', () => this.goTo(this.index + 1));
    this.dialog.addEventListener('cancel', event => {
      event.preventDefault();
      if (this.isTopmost() && this.keyAction('Escape') === 'close') void this.close();
    });
    this.dialog.addEventListener('click', event => {
      if (event.target instanceof Element && event.target.closest('.air-lightbox') === this.dialog) this.emit('click', event);
      const control = event.target instanceof Element ? event.target.closest('[data-air-close]') : null;
      if (!control || event.defaultPrevented || control.closest('.air-lightbox') !== this.dialog) return;
      event.preventDefault();
      void this.close();
    });
    this.fullscreenFrame.addEventListener('fullscreenchange', () => {
      const button = this.fullscreenFrame.querySelector('[data-air-tool="fullscreen"]');
      button?.setAttribute('aria-pressed', String(this.isFullscreen()));
    });
    this.shade.addEventListener('pointerup', this.backdropPress);
    this.dialog.addEventListener('pointermove', event => {
      if (event.pointerType !== 'touch' && !this.dialog.hasAttribute('data-compact')) this.wake();
    });
    this.dialog.addEventListener('focusin', this.wake);
    // Pointer events handle image gestures. Native fling handling can swallow the next toolbar tap.
    this.stage.addEventListener('touchstart', event => {
      if (event.cancelable && event.target === this.image && (this.scale > 1 || event.touches.length > 1)) {
        event.preventDefault();
      }
    }, { passive: false });
    this.stage.addEventListener('touchmove', event => {
      if (event.cancelable && this.activeMedia && this.drag?.mode === 'vertical' && this.options.dragToClose !== false) event.preventDefault();
    }, { passive: false });
    this.stage.addEventListener('pointerdown', this.onPointerDown);
    this.stage.addEventListener('pointermove', this.onPointerMove);
    this.stage.addEventListener('pointerup', this.onPointerEnd);
    this.stage.addEventListener('pointercancel', this.onPointerEnd);
    this.stage.addEventListener('lostpointercapture', this.onPointerEnd);
    this.fullscreenFrame.addEventListener('wheel', this.onWheel, { passive: false });
  }

  private label(button: HTMLButtonElement, label: string): void {
    button.title = label;
    button.setAttribute('aria-label', label);
  }

  private buildToolbar(top: HTMLElement): void {
    const config = typeof this.options.toolbar === 'object' ? this.options.toolbar : {
      start: ['count'],
      end: ['zoom', 'thumbnails', ...(this.options.slideshow === false ? [] : ['slideshow']), 'close'],
    } as AirToolbarOptions;
    const controls: Partial<Record<AirToolbarItem, HTMLElement>> = {
      count: this.count, zoom: this.zoomButton, thumbnails: this.thumbsButton, slideshow: this.slideshowButton,
      close: this.closeButton, previous: this.previousButton, next: this.nextButton,
    };
    const actions = {
      fullscreen: () => void this.toggleFullscreen(),
      download: () => this.download(),
      rotateLeft: () => this.rotate(-90), rotateRight: () => this.rotate(90),
      flipX: () => { this.flipX = !this.flipX; this.applyZoom(); },
      flipY: () => { this.flipY = !this.flipY; this.applyZoom(); },
      reset: () => this.resetImage(),
    };
    const used = new Set<AirToolbarItem>();
    for (const region of ['start', 'center', 'end'] as const) {
      const tools = node('div', `air-tools air-tools-${region}`);
      for (const item of config[region] ?? []) {
        if (typeof item === 'object') {
          const button = node('button', 'air-button air-custom-button');
          button.type = 'button';
          button.textContent = item.label;
          button.addEventListener('click', () => item.action(this));
          tools.append(button);
        } else if (!used.has(item)) {
          used.add(item);
          const existing = controls[item];
          if (existing) {
            if (existing === this.previousButton || existing === this.nextButton) existing.classList.remove('air-nav');
            tools.append(existing);
          } else if (item in actions) {
            const name = item as keyof typeof actions;
            const button = action(this.labels[name], name === 'fullscreen' ? 'expand' : name);
            button.dataset.airTool = name;
            if (name === 'fullscreen') button.setAttribute('aria-pressed', 'false');
            button.addEventListener('click', actions[name]);
            tools.append(button);
          }
        }
      }
      top.append(tools);
    }
  }

  async toggleFullscreen(): Promise<void> {
    if (this.isClosing()) return;
    try {
      if (this.isFullscreen()) await this.exitFullscreen();
      else if (document.fullscreenEnabled) {
        await this.fullscreenFrame.requestFullscreen();
        if (this.isClosing() && this.isFullscreen()) await this.exitFullscreen();
      }
    } catch { /* Fullscreen can be unavailable in the embedding document. */ }
  }

  private exitFullscreen(): Promise<void> {
    return document.exitFullscreen().catch(() => undefined);
  }

  private downloadTarget(item: AirLightboxItem | undefined): URL | undefined {
    if (!item || (isImage(item) && this.isProtectedImage(item))) return;
    const source = item.downloadSrc?.trim() || (isImage(item) ? this.image?.currentSrc || item.src : '');
    if (!source || !URL.canParse(source, document.baseURI)) return;
    const url = new URL(source, document.baseURI);
    if (['http:', 'https:', 'file:', 'blob:', 'data:'].includes(url.protocol)) return url;
  }

  private download(): void {
    const item = this.slide;
    const url = this.downloadTarget(item);
    if (!item || !url) return;
    const anchor = node('a', 'air-download');
    const basename = url.protocol === 'data:' ? '' : url.pathname.split('/').pop();
    anchor.href = url.href;
    anchor.download = item.downloadFilename?.trim() || basename || (isImage(item) ? 'image' : 'download');
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.click();
  }

  private rotate(degrees: number): void {
    if (!this.image) return;
    this.angle = (this.angle + degrees) % 360;
    this.applyZoom();
  }

  private isProtectedImage(item: AirImage): boolean {
    return item.protected ?? this.options.protectedImages ?? false;
  }

  resetImage(): void {
    this.angle = 0;
    this.flipX = this.flipY = false;
    this.pan = { x: 0, y: 0 };
    this.zoom(1);
  }

  private at(index: number): number {
    if (!this.items.length) return -1;
    if (!this.carousel.isInfinite) return clamp(index, 0, this.items.length - 1);
    return ((index % this.items.length) + this.items.length) % this.items.length;
  }

  private makeContentClose(): HTMLButtonElement {
    const control = action(this.labels.close, 'close', 'air-close air-content-close');
    control.dataset.airClose = '';
    return control;
  }

  private appendSlideContent(slide: HTMLElement, content: HTMLElement, notice: HTMLElement): void {
    if (!this.contentCloseEnabled) {
      slide.append(content, notice);
      return;
    }
    const frame = node('div', 'air-content-frame');
    const kind = content.dataset.kind;
    if (kind === 'inline' || kind === 'html' || kind === 'ajax') {
      frame.dataset.closePosition = this.options.closeButtonPosition ?? 'outside';
      const close = this.makeContentClose();
      // A fling inside the panel can suppress the next native click, even on the fixed close button.
      close.addEventListener('touchend', event => {
        const touch = event.changedTouches[0];
        if (!event.cancelable || event.defaultPrevented || event.touches.length || !touch
          || !close.contains(document.elementFromPoint(touch.clientX, touch.clientY))) return;
        event.preventDefault();
        close.click();
      }, { passive: false });
      frame.append(content, notice, close);
      slide.append(frame);
      return;
    }
    frame.append(content, this.makeContentClose());
    slide.append(frame, notice);
  }

  private makeSlide(item: AirLightboxItem, index: number): HTMLDivElement {
    const slide = node('div', 'air-slide');
    if (item.className) slide.classList.add(...item.className.split(/\s+/).filter(Boolean));
    const group = node('div', 'air-slide-group');
    const body = node('div', 'air-slide-body');
    const caption = node('div', 'air-slide-caption');
    group.append(body, caption);
    slide.append(group);
    this.resizeObserver.observe(caption);
    const notice = this.makeNotice(this.labels.loading);
    if (!isImage(item)) {
      const content = node('div', 'air-media');
      content.dataset.kind = item.type;
      content.inert = true;
      const media: SlideMedia = { item, index, slide, content, caption, notice, mounted: false, start: () => this.mountContent(media, item) };
      content.setAttribute('data-loading', '');
      this.appendSlideContent(body, content, notice);
      this.slideMedia.set(index, media);
      return slide;
    }

    const image = node('img', 'air-image');
    image.alt = item.alt ?? (item.caption || '');
    image.draggable = false;
    image.setAttribute('data-loading', '');
    if (item.fit === 'cover') image.dataset.fit = 'cover';
    if (this.isProtectedImage(item)) {
      image.dataset.protected = '';
      image.addEventListener('contextmenu', event => event.preventDefault());
    }
    const itemSize = { width: imageDimension(item.width), height: imageDimension(item.height) };
    const customSize = itemSize.width || itemSize.height || this.options.width !== undefined || this.options.height !== undefined;
    let size = itemSize;
    const updateLayout = () => {
      const { width, height } = size;
      const ratio = width && height ? width / height :
        image.naturalHeight ? image.naturalWidth / image.naturalHeight : item.aspectRatio || 1.5;
      image.style.setProperty('--air-ratio', String(ratio));
      if (!customSize) return;
      const availableWidth = Math.min(width ?? Infinity, image.naturalWidth || Infinity);
      const availableHeight = Math.min(height ?? Infinity, image.naturalHeight || Infinity);
      const capWidth = Number.isFinite(availableWidth) ? `${availableWidth}px` : '100cqw';
      const capHeight = Number.isFinite(availableHeight) ? `${availableHeight}px` : '100cqh';
      image.style.width = `min(100cqw, ${capWidth}, calc(min(var(--air-content-height), ${capHeight}) * var(--air-ratio)))`;
      image.style.height = 'auto';
    };
    const updateSize = () => {
      const slide = { ...item, index };
      const resolve = (option: AirLightboxImageDimension | undefined) =>
        imageDimension(typeof option === 'function' ? option(this, slide) : option);
      const width = resolve(this.options.width);
      const height = resolve(this.options.height);
      size = width && height ? { width, height } : itemSize.width && itemSize.height ? itemSize :
        { width: width ?? itemSize.width, height: height ?? itemSize.height };
      updateLayout();
    };
    updateLayout();
    const picture = item.sources?.length ? node('picture', 'air-picture') : undefined;
    if (picture) picture.append(image);
    this.appendSlideContent(body, picture ?? image, notice);
    const finish = (result: 'load' | 'error') => {
      updateLayout();
      if (result === 'error' && this.initialImageSize?.image === image) this.initialImageSize = undefined;
      const appliedInitialSize = result === 'load' && this.applyInitialImageSize(image);
      this.reportMedia(media, result);
      if (!appliedInitialSize && this.image === image && !this.isClosing()) {
        this.imagePanzoom?.refresh();
        this.applyZoom();
      }
    };
    const signal = this.lifecycle.signal;
    image.addEventListener('load', () => finish('load'), { signal });
    image.addEventListener('error', () => finish('error'), { signal });
    const start = () => {
      if (customSize) {
        updateSize();
        if (!this.hasMedia(media)) return;
      }
      if (!image.hasAttribute('src')) {
        if (picture) for (const config of item.sources ?? []) {
          const source = document.createElement('source');
          source.srcset = config.srcset;
          if (config.sizes) source.sizes = config.sizes;
          if (config.media) source.media = config.media;
          if (config.type) source.type = config.type;
          picture.insertBefore(source, image);
        }
        if (item.srcset) image.srcset = item.srcset;
        if (item.sizes) image.sizes = item.sizes;
        image.src = item.src;
      }
      if (image.complete) queueMicrotask(() => finish(image.naturalWidth ? 'load' : 'error'));
    };
    const media: SlideMedia = { item, index, slide, content: image, caption, notice, mounted: false, start,
      updateSize: customSize ? updateSize : undefined };
    this.slideMedia.set(index, media);
    return slide;
  }

  private render(initialSize?: AirLightboxImageSize): void {
    const item = this.slide;
    this.slideReady = false;
    this.clearSlideshowTimer();
    const previous = this.selectedMedia;
    this.selectedMedia = this.slideMedia.get(this.index);
    if (previous && previous !== this.selectedMedia) {
      if (!isImage(previous.item)) previous.content.inert = true;
      previous.player?.setActive(false);
    }
    if (this.selectedMedia && this.canPlay(this.selectedMedia)) this.selectedMedia.player?.setActive(true);
    this.activeMedia = item && !isImage(item) ? this.selectedMedia?.content : undefined;
    if (this.activeMedia) this.activeMedia.inert = false;
    this.imagePanzoom?.destroy();
    this.imagePanzoom = undefined;
    this.currentSlide?.removeAttribute('data-current');
    this.currentSlide = this.carousel.activeSlide?.el?.querySelector<HTMLElement>('.air-slide') ?? undefined;
    this.currentSlide?.setAttribute('data-current', '');
    this.updateCompact(false);
    this.renderCaption();
    if (this.isClosing()) return;
    this.image = item && isImage(item) ? this.currentSlide?.querySelector('img') ?? null : null;
    if (this.image && item) {
      // Measure relative to the moving slide so transitions cannot offset the zoom origin.
      const viewport = this.image.closest<HTMLElement>('.air-slide-body')!;
      const panzoom = new AirPanzoom(viewport, {
        maxScale: 4,
        bounds: (instance, state) => {
          const { center, content, viewport } = instance.getMetrics();
          const size = projectedSize(content, state);
          // Fitting reserves space for the UI. Zooming uses the entire height behind it.
          return {
            x: panRange(center.x, viewport.width, size.width),
            y: state.scale > 1
              ? panRange(this.stage.offsetTop + center.y, this.fullscreenFrame.clientHeight, size.height)
              : panRange(center.y, viewport.height, size.height),
          };
        },
        ...this.options.panzoom, content: this.image, input: false, fit: 'external',
      });
      this.imagePanzoom = panzoom;
      panzoom.on('afterTransform', (instance, transform) => {
        if (this.imagePanzoom === instance) this.syncImageTransform(transform);
      });
    }
    this.angle = 0;
    this.flipX = this.flipY = false;
    this.pan = { x: 0, y: 0 };
    this.zoom(initialSize ? 1 : this.options.initialScale ?? 1);
    this.count.textContent = item ? `${this.index + 1} / ${this.items.length}` : '';
    this.measureFooter();
    this.stage.toggleAttribute('data-interactive', !!item && !isImage(item));
    this.zoomButton.hidden = !this.toolbarEnabled || !this.image;
    for (const button of this.dialog.querySelectorAll<HTMLButtonElement>('[data-air-tool]')) {
      const tool = button.dataset.airTool;
      if (tool === 'download') {
        button.hidden = !!item && isImage(item) && this.isProtectedImage(item);
        button.disabled = !this.downloadTarget(item);
        const label = item && !isImage(item) ? this.options.labels?.download ?? 'Download file' : this.labels.download;
        this.label(button, label);
      } else {
        button.hidden = tool === 'fullscreen' ? !document.fullscreenEnabled : !this.image;
      }
    }
    this.previousButton.disabled = this.at(this.index - 1) === this.index;
    this.nextButton.disabled = this.at(this.index + 1) === this.index;
    for (const [index, thumb] of [...this.thumbs.children].entries()) {
      thumb.setAttribute('aria-current', String(index === this.index));
    }
    this.measureHeader();
    if (this.image && initialSize && initialSize !== 'fit') {
      this.initialImageSize = { image: this.image, level: initialSize };
      if (this.selectedMedia?.result === 'load') this.applyInitialImageSize(this.image);
    }
    this.revealCurrentThumb(this.state === 'open');
    if (this.selectedMedia?.revealed) this.activateMedia(this.selectedMedia);
  }

  private startMedia(index: number): void {
    const media = this.slideMedia.get(index);
    if (!media || media.mounted || this.isClosing() || !this.track.contains(media.slide)) return;
    media.mounted = true;
    if (media !== this.selectedMedia && !this.dialog.hasAttribute('data-common-caption')) this.renderSlideCaption(media);
    if (!this.hasMedia(media)) return;
    media.notice.textContent = this.labels.loading;
    media.notice.hidden = false;
    media.content.setAttribute('data-loading', '');
    if (observesLoading(media.item)) this.emitMedia('loading', media);
    if (this.hasMedia(media)) media.start();
  }

  private canPlay(media: SlideMedia): boolean {
    // Preload native media while opening, then start playback after the transition.
    return media.index === this.index && (media.item.type !== 'video' || this.state === 'open');
  }

  private mountContent(media: SlideMedia, item: Exclude<AirLightboxItem, AirImage>): void {
    let result: SlideMedia['result'];
    const report = (outcome: NonNullable<SlideMedia['result']>) => {
      if (media.player) this.reportMedia(media, outcome);
      else result = outcome;
    };
    const player = mountMedia(item, media.content, {
      loading: () => { if (this.hasMedia(media)) this.emitMedia('loading', media); },
      ready: () => report('load'), error: () => report('error'),
      title: this.labels.content, openSource: this.labels.openSource,
      signal: this.mediaRequests.signal, active: this.canPlay(media),
      playback: item.type === 'video' ? {
        previous: this.videoPlayback.get(media.index),
        save: state => this.videoPlayback.set(media.index, state),
      } : undefined,
    });
    if (!this.hasMedia(media)) {
      player.destroy();
      return;
    }
    media.player = player;
    if (result) this.reportMedia(media, result);
  }

  private stopMedia(media: SlideMedia): void {
    media.mounted = false;
    media.result = undefined;
    media.revealed = false;
    media.player?.destroy();
    media.player = undefined;
  }

  private updateCompact(refreshCaptions = true): void {
    const compact = this.options.compact;
    const active = typeof compact === 'function' ? compact(this) : this.compactQuery?.matches ?? compact === true;
    if (active !== this.dialog.hasAttribute('data-compact')) {
      this.dialog.toggleAttribute('data-compact', active);
      if (active) this.clearIdle();
      else this.wake();
      if (refreshCaptions && this.options.commonCaption !== true) this.renderCaption(true);
    }
  }

  private captionContent(item: AirLightboxItem | undefined, index: number): string | Node | false {
    if (!item || this.options.showCaptions === false) return false;
    const caption = this.options.caption;
    if (typeof caption === 'function') return caption(item, index, this);
    if (item.caption === false) return false;
    if (item.captionHtml !== undefined) {
      const markup = document.createElement('template');
      markup.innerHTML = item.captionHtml;
      return markup.content;
    }
    return item.caption ?? caption ?? false;
  }

  private renderSlideCaption(media: SlideMedia): void {
    const content = this.captionContent(media.item, media.index);
    if (typeof content === 'object' && content.parentElement?.matches('.air-caption, .air-slide-caption')
      && content.parentElement !== media.caption) {
      if (media === this.selectedMedia) {
        content.parentElement.replaceChild(content.cloneNode(true), content);
        media.caption.replaceChildren(content);
      } else media.caption.replaceChildren(content.cloneNode(true));
    } else media.caption.replaceChildren(...(content ? [content] : []));
    media.caption.scrollTop = 0;
    this.measureSlideCaption(media);
  }

  private updatePanelTabStop(): void {
    const panel = this.activeMedia;
    if (!panel?.classList.contains('air-content-panel')) return;
    if (panel.clientHeight && panel.scrollHeight > panel.clientHeight) panel.tabIndex = 0;
    else panel.removeAttribute('tabindex');
  }

  private updateCaptionTabStop(caption: HTMLElement): void {
    const scrollable = caption.clientHeight > 0 && caption.scrollHeight > caption.clientHeight;
    if (scrollable) {
      caption.tabIndex = 0;
      caption.setAttribute('role', 'region');
      caption.setAttribute('aria-label', this.labels.caption);
    } else {
      caption.removeAttribute('tabindex');
      caption.removeAttribute('role');
      caption.removeAttribute('aria-label');
    }
  }

  private measureSlideCaption(media: SlideMedia): void {
    this.updateCaptionTabStop(media.caption);
    const height = `${media.caption.offsetHeight}px`;
    if (media.slide.style.getPropertyValue('--air-caption-inset') !== height) {
      media.slide.style.setProperty('--air-caption-inset', height);
    }
  }

  private renderCaption(refreshAll = false): void {
    const shared = this.options.commonCaption === true || this.dialog.hasAttribute('data-compact');
    this.dialog.toggleAttribute('data-common-caption', shared);
    this.caption.hidden = !shared;
    this.captionFade?.cancel();
    this.captionFade = undefined;
    if (!shared) {
      this.caption.replaceChildren();
      if (this.selectedMedia) this.renderSlideCaption(this.selectedMedia);
      if (refreshAll) {
        for (const media of this.slideMedia.values()) {
          if (media !== this.selectedMedia && this.hasMedia(media)) this.renderSlideCaption(media);
        }
      }
      this.measureFooter();
      return;
    }
    const content = this.captionContent(this.slide, this.index);
    const empty = !content || (typeof content === 'object' && content.nodeType === Node.DOCUMENT_FRAGMENT_NODE && !content.hasChildNodes());
    const duration = this.duration(200);
    if (empty && this.caption.hasChildNodes() && this.state === 'open' && duration) {
      const fade = this.caption.animate([{ opacity: 1 }, { opacity: 0 }], { duration, easing, fill: 'both' });
      this.captionFade = fade;
      fade.onfinish = () => {
        if (this.captionFade !== fade) return;
        this.caption.replaceChildren();
        fade.cancel();
        this.captionFade = undefined;
        this.measureFooter();
      };
    } else {
      this.caption.replaceChildren(...(content ? [content] : []));
      this.caption.scrollTop = 0;
    }
    this.measureFooter();
  }

  private makeNotice(message: string): HTMLDivElement {
    const notice = node('div', 'air-notice');
    notice.setAttribute('role', 'status');
    notice.textContent = message;
    return notice;
  }

  private hasMedia(media: SlideMedia): boolean {
    return media.mounted && !this.isClosing() && this.track.contains(media.slide);
  }

  private emitMedia(name: string, media: SlideMedia): void {
    const { item, index, slide } = media;
    const content = media.result === 'error' ? media.notice : media.content;
    this.emit(name, { item, index, slide, content, current: index === this.index } satisfies AirLightboxSlideEventDetail);
  }

  private reportMedia(media: SlideMedia, result: 'load' | 'error'): void {
    if (!this.hasMedia(media) || media.result === result) return;
    media.revealed = false;
    media.result = result;
    const { type } = media.item;
    const frame = type === 'iframe' || type === 'pdf' || type === 'map';
    const loaded = result === 'error' || observesLoading(media.item);
    if (result === 'error') {
      media.notice.textContent = isImage(media.item) ? this.labels.imageError : this.labels.contentError;
      this.emitMedia('error', media);
    }
    if (loaded && !frame && this.hasMedia(media)) this.emitMedia('loaded', media);
    if (!this.hasMedia(media)) return;
    this.emitMedia('reveal', media);
    if (loaded && frame && this.hasMedia(media)) this.emitMedia('loaded', media);
    if (!this.hasMedia(media)) return;
    media.content.toggleAttribute('data-loading', result === 'error' && !media.content.querySelector('.air-open-source'));
    media.notice.hidden = result === 'load';
    media.revealed = true;
    if (media === this.selectedMedia) this.activateMedia(media);
    if (!this.hasMedia(media)) return;
    if (this.state === 'opening' && media.index === this.startIndex) this.openingMedia = media;
    else this.emitMedia('done', media);
  }

  private activateMedia(media: SlideMedia): void {
    this.slideReady = true;
    this.updatePanelTabStop();
    this.scheduleSlideshow();
    this.scheduleIdle();
    if (this.options.autoFocus !== false && this.closeFocusTarget() === document.activeElement) this.focus();
    if (media.result === 'load') this.emitMedia('load', media);
  }

  private completeOpeningMedia(): void {
    const media = this.openingMedia;
    this.openingMedia = undefined;
    if (media && this.hasMedia(media)) this.emitMedia('done', media);
  }

  private updateThumbs(): void {
    this.thumbs.hidden = !this.thumbsVisible;
    this.thumbsButton.setAttribute('aria-pressed', String(this.thumbsVisible));
    this.dialog.dataset.thumbnails = this.thumbsVisible ? 'visible' : 'hidden';
    this.measureFooter();
    this.revealCurrentThumb();
  }

  private measureFooter(): void {
    this.updateCaptionTabStop(this.caption);
    const footer = this.footer.getBoundingClientRect();
    const caption = this.caption.getClientRects()[0];
    const height = `${footer.bottom - Math.min(footer.top, caption?.top ?? footer.top)}px`;
    if (this.dialog.style.getPropertyValue('--air-footer-measured') !== height) {
      this.dialog.style.setProperty('--air-footer-measured', height);
    }
  }

  private measureHeader(): void {
    const height = this.header.getBoundingClientRect().height;
    const value = `${height}px`;
    if (this.dialog.style.getPropertyValue('--air-header-measured') !== value) {
      this.dialog.style.setProperty('--air-header-measured', value);
    }
  }

  private revealCurrentThumb(animate = false): void {
    if (this.thumbMotion) {
      this.thumbMotion.update();
      return;
    }
    const current = this.thumbs.children[this.index];
    if (!current || !this.thumbsVisible || this.thumbs.scrollWidth <= this.thumbs.clientWidth) return;
    const thumb = current.getBoundingClientRect();
    const strip = this.thumbs.getBoundingClientRect();
    this.thumbs.scrollTo({
      left: this.thumbs.scrollLeft + thumb.left - strip.left - (strip.width - thumb.width) / 2,
      behavior: animate && !this.reducedMotion.matches ? 'smooth' : 'instant',
    });
  }

  private imageControls(): HTMLElement[] {
    // Photos animate independently of their controls. Other content fades with the entire stage.
    return this.image && this.currentSlide
      ? Array.from(this.currentSlide.querySelectorAll<HTMLElement>('.air-content-close, .air-slide-caption:not(:empty)'))
      : [];
  }

  private viewerPanels(): HTMLElement[] {
    const navigation = [this.previousButton, this.nextButton].filter(button => button.parentElement === this.fullscreenFrame);
    return [this.header, this.footer, ...navigation, ...this.imageControls()];
  }

  toggleThumbnails(): void {
    if (!this.hasThumbnails) return;
    const restoreFocus = this.thumbsVisible && this.thumbs.contains(document.activeElement);
    this.thumbsVisible = !this.thumbsVisible;
    this.updateThumbs();
    if (restoreFocus) {
      if (this.thumbsButton.getClientRects().length) this.thumbsButton.focus({ preventScroll: true });
      else this.focus();
    }
  }

  private async open(): Promise<void> {
    const effect = this.options.transition ?? 'zoom';
    this.dialog.dataset.animating = 'opening';
    const duration = this.duration(effect === 'none' ? 0 : effect === 'zoom' ? 340 : 210);
    const uiDuration = (this.options.animated ?? (effect !== 'none')) ? this.duration(340) : 0;
    const image = this.image;
    const thumb = this.slide?.thumbnail;
    const shade = tween(this.shade, [{ opacity: 0 }, { opacity: 1 }], uiDuration, 'ease');
    const animations = [shade];
    if (uiDuration) {
      this.dialog.dataset.uiFade = 'opening';
      for (const element of this.viewerPanels()) animations.push(tween(element, [
        { opacity: 0 }, { opacity: 0, offset: 0.35, easing }, { opacity: 1 },
      ], uiDuration, 'linear'));
      void shade.then(() => {
        if (this.dialog.dataset.uiFade === 'opening') delete this.dialog.dataset.uiFade;
      });
    }
    const initialSize = this.initialImageSize;
    const waitForSize = initialSize && initialSize.image === image && effect === 'zoom' && duration > 0;
    if (waitForSize) {
      // Give the opening image a chance to resolve its size even when the backdrop is static.
      let timeout: ReturnType<typeof setTimeout> | undefined;
      const deadline = uiDuration ? shade : new Promise<void>(resolve => { timeout = setTimeout(resolve, duration); });
      await Promise.race([deadline, new Promise<void>(resolve => { initialSize.ready = resolve; })]);
      clearTimeout(timeout);
      if (this.state !== 'opening') return;
    }

    const awaitingSize = !!image && this.initialImageSize?.image === image;
    const from = effect === 'zoom' && image && !awaitingSize ? thumbnailFrame(thumb ?? null, image)?.frame : undefined;
    if (image && image === this.image && !(waitForSize && awaitingSize)) {
      const to = { ...fullFrame, ...(awaitingSize ? {} : { transform: image.style.transform || 'none' }), opacity: 1 };
      const start = from ?? { opacity: 0 };
      const frames = typeof effect === 'function' ? [...effect({ from: start, to, phase: 'open' })] : [start, to];
      animations.push(tween(image, frames, duration, easing));
    } else if (!image) {
      // The stage also contains the close button and loading or error notice.
      animations.push(tween(this.stage, [{ opacity: 0 }, { opacity: 1 }], duration, easing));
    }
    await Promise.all(animations);
    if (this.state !== 'opening') return;
    this.state = 'open';
    if (this.selectedMedia?.item.type === 'video') this.selectedMedia.player?.setActive(true);
    delete this.dialog.dataset.animating;
    delete this.dialog.dataset.uiFade;
    this.revealCurrentThumb();
    if (this.options.slideshow && this.options.slideshow.autoplay) this.toggleSlideshow(true);
    else this.scheduleSlideshow();
    this.emit('opened');
    this.completeOpeningMedia();
    this.scheduleIdle();
  }

  async close(vertical?: number): Promise<void> {
    if (this.isClosing() || this.requestingClose) return;
    this.requestingClose = true;
    const accepted = this.emit('shouldClose', { item: this.slide, index: this.index }, true);
    this.requestingClose = false;
    if (this.isClosing()) return;
    if (!accepted) {
      if (vertical !== undefined) this.restorePosition();
      return;
    }
    this.state = 'closing';
    this.selectedMedia?.player?.setActive(false);
    this.mediaRequests.abort();
    this.clearIdle();
    this.clearSlideshowTimer();
    if (this.isFullscreen()) await this.exitFullscreen();
    if (this.lifecycle.signal.aborted) return;
    this.emit('close');
    if (this.lifecycle.signal.aborted) return;
    if (!this.dialog.open) {
      this.destroy();
      return;
    }
    this.finishVerticalMovement(true);
    this.carousel?.cancelDrag({ immediate: true });
    const effect = this.options.transition ?? 'zoom';
    const image = this.image;
    const thumb = this.slide?.thumbnail ?? null;
    const frame = effect === 'zoom' && image ? thumbnailFrame(thumb, image) : undefined;
    const fadeOnly = (effect === 'zoom' || effect === 'fade') && !frame && vertical === undefined;
    const animateShell = this.options.animated !== false;
    const contentFadeMs = 210;
    const shellFadeMs = 340;
    const duration = this.duration(effect === 'none' ? 0 : fadeOnly ? (animateShell ? shellFadeMs : contentFadeMs) : 280);
    const fading = animateShell && duration ? [this.shade, this.header, this.footer, ...this.imageControls()].map(element => ({
      element, opacity: getComputedStyle(element).opacity,
    })) : [];
    const imageStyle = image ? getComputedStyle(image) : undefined;
    const imageFrame = { transform: imageStyle?.transform ?? 'none', clipPath: imageStyle?.clipPath === 'none' ? fullFrame.clipPath : imageStyle?.clipPath, opacity: imageStyle?.opacity };
    const content = image ?? this.stage;
    const fadeStart = image ? imageFrame : { opacity: getComputedStyle(content).opacity };
    this.dialog.dataset.animating = 'closing';
    this.clearPointers();
    for (const animation of this.dialog.getAnimations({ subtree: true })) {
      // Interrupting zoom must not snap the moving close button to its destination.
      if (animation instanceof CSSTransition && (animation.effect as KeyframeEffect)?.target?.classList.contains('air-content-close')) continue;
      animation.cancel();
    }
    if (fading.length) this.dialog.dataset.uiFade = 'closing';
    const backdrop = frame ? fading.find(({ element }) => element === this.shade) : undefined;
    const animations = fading.filter(layer => layer !== backdrop).map(({ element, opacity }) => tween(
      element, [{ opacity }, { opacity: 0 }],
      element === this.shade ? duration : Math.min(duration, fadeOnly ? 145 : 110),
      fadeOnly && element === this.shade ? 'cubic-bezier(.36,0,.3,1)' : 'ease-out',
    ));
    if (frame && image) {
      await (duration ? returnToThumbnail(image, imageFrame, frame, backdrop) : Promise.resolve());
    } else {
      if (typeof effect === 'function' && image) {
        animations.push(tween(image, [...effect({ from: imageFrame, to: { opacity: 0 }, phase: 'close' })], duration, easing));
      } else if (vertical !== undefined) {
        const target = Math.sign(vertical || 1) * this.dialog.clientHeight * 0.84;
        animations.push(tween(this.verticalTrack, [
          { transform: translate(this.offset.x, this.offset.y) },
          { transform: translate(this.offset.x, target), opacity: 0.2 },
        ], duration, easing));
      } else {
        const end = { opacity: 0 };
        const start = { ...fadeStart, easing: fadeOnly ? 'cubic-bezier(.38,.15,.25,1)' : easing };
        // Keep the content transparent while the backdrop finishes fading.
        const frames = fadeOnly && animateShell
          ? [start, { ...end, offset: contentFadeMs / shellFadeMs }, end]
          : [start, end];
        animations.push(tween(content, frames, duration, 'linear'));
      }
      await Promise.all(animations);
    }
    this.destroy();
  }

  destroy(restoreHistory = true): void {
    if (this.state === 'closed') return;
    this.state = 'closed';
    for (const instance of [...AirLightbox.instances].reverse()) {
      if (instance !== this && this.dialog.contains(instance.dialog)) instance.destroy(false);
    }
    const restore = this.isTopmost();
    const focusedInside = this.dialog.contains(document.activeElement);
    this.lifecycle.abort();
    this.mediaRequests.abort();
    this.clearSlideshowTimer();
    this.clearIdle();
    clearTimeout(this.clickTimer);
    this.finishVerticalMovement();
    this.clearPointers();
    this.resizeObserver.disconnect();
    this.thumbImages?.disconnect();
    cancelAnimationFrame(this.resizeFrame);
    this.initialImageSize = undefined;
    for (const media of this.slideMedia.values()) this.stopMedia(media);
    this.slideMedia.clear();
    this.selectedMedia = this.openingMedia = undefined;
    this.videoPlayback.clear();
    this.imagePanzoom?.destroy();
    this.imagePanzoom = undefined;
    this.carousel?.destroy();
    this.galleryHistory?.destroy(restoreHistory);
    for (const animation of this.dialog.getAnimations({ subtree: true })) animation.cancel();
    if (this.dialog.matches(':popover-open')) this.dialog.hidePopover();
    this.dialog.close();
    this.dialog.remove();
    AirLightbox.instances.delete(this);
    unlockDocumentScroll();
    if (restore) {
      if (this.options.returnFocus !== false) this.restoreFocus();
      else if (focusedInside && document.activeElement === this.priorFocus) this.priorFocus?.blur();
    }
    this.emit('destroy');
  }

  private restoreFocus(): void {
    const preferred = typeof this.options.returnFocus === 'function' ? this.options.returnFocus() : this.options.returnFocus;
    const nearby = this.items.map((item, index) => ({
      element: item.thumbnail?.closest<HTMLElement>('a[href], button, [tabindex]'),
      distance: Math.abs(index - this.startIndex),
    })).sort((a, b) => a.distance - b.distance).map(candidate => candidate.element);
    const activeSlide = this.options.sync?.activeSlide?.el;
    const synced = this.slide?.thumbnail?.closest<HTMLElement>('a[href], button, [tabindex]');
    const syncedFocus = synced && activeSlide?.contains(synced) ? synced : undefined;
    const coverFocus = this.trigger?.hasAttribute('data-air-cover') ? synced : undefined;
    const target = [preferred || null, syncedFocus, coverFocus, this.trigger, ...nearby, document.querySelector<HTMLElement>('[data-air-lightbox]')]
      .find(element => element?.isConnected && element.getClientRects().length && getComputedStyle(element).visibility === 'visible');
    target?.focus({ preventScroll: true });
  }

  private move(x: number, y: number): void {
    if (this.offset.x !== x) this.carousel.dragTo(x);
    this.offset = { x, y };
    this.verticalTrack.style.transform = translate(0, y);
    const footerHeight = this.thumbsVisible && !this.dialog.hasAttribute('data-compact') ? this.footer.offsetHeight : 0;
    const viewportHeight = Math.max(1, this.dialog.clientHeight - footerHeight);
    const opacity = Math.max(0.5, 1 - 1.5 * Math.abs(y) / viewportHeight);
    this.dialog.style.setProperty('--air-shade-opacity', String(opacity));
  }

  private finishVerticalMovement(preserveOffset = false): void {
    if (!this.verticalMovement) return;
    const y = preserveOffset ? new DOMMatrixReadOnly(getComputedStyle(this.verticalTrack).transform).f : 0;
    for (const animation of this.verticalMovement) animation.cancel();
    this.verticalMovement = undefined;
    this.move(this.offset.x, y);
    this.scheduleSlideshow();
  }

  private restorePosition(): void {
    this.carousel.cancelDrag();
    if (!this.offset.y) return;
    const duration = this.duration(260);
    if (!duration) {
      this.move(0, 0);
      this.scheduleSlideshow();
      return;
    }
    const options: KeyframeAnimationOptions = { duration, easing, fill: 'both' };
    const track = this.verticalTrack.animate([
      { transform: translate(0, this.offset.y) }, { transform: translate(0, 0) },
    ], options);
    const layers = [this.shade, ...this.viewerPanels()].map(element =>
      element.animate([{ opacity: getComputedStyle(element).opacity }, { opacity: 1 }], options));
    this.verticalMovement = [track, ...layers];
    track.onfinish = () => this.finishVerticalMovement();
  }

  goTo(index: number, velocity = 0): void {
    if (this.isClosing() || !this.carousel || !Number.isFinite(index)) return;
    if (this.state === 'opening' && this.dialog.dataset.animating !== 'opening') return;
    this.finishVerticalMovement();
    if (index === this.index + 1 || index === this.index - 1) this.carousel.slideBy(index > this.index ? 1 : -1, { velocity });
    else this.carousel.slideTo(index, { velocity });
  }

  private center(): Point {
    const viewport = this.currentSlide?.querySelector('.air-slide-body') ?? this.stage;
    const rect = viewport.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  }

  private applyInitialImageSize(image: HTMLImageElement): boolean {
    const initial = this.initialImageSize;
    const panzoom = this.imagePanzoom;
    if (initial?.image !== image || this.image !== image || !panzoom || this.isClosing()) return false;
    this.initialImageSize = undefined;
    panzoom.refresh();
    if (initial.level === 'full' && panzoom.fullScale < 1 && panzoom.value(panzoom.options.zoom)) {
      // The lightbox can fit an image larger than its original dimensions.
      panzoom.setTransform({ scale: panzoom.fullScale });
    } else {
      panzoom.zoomTo(initial.level, { friction: 0 });
    }
    initial.ready?.();
    return true;
  }

  private applyZoom(): void {
    const zoom = this.imagePanzoom;
    if (!zoom) return;
    zoom.setTransform(zoom.limit({ ...this.pan, scale: this.scale, angle: this.angle, flipX: this.flipX, flipY: this.flipY }));
  }

  private syncImageTransform({ x, y, scale, angle, flipX, flipY }: AirPanzoomState): void {
    if (scale !== this.scale) this.initialImageSize = undefined;
    this.pan = { x, y };
    this.scale = scale;
    this.angle = angle;
    this.flipX = flipX;
    this.flipY = flipY;
    const zoomed = scale > 1;
    const stopSlideshow = this.state === 'open' && this.playing && this.slideReady
      && zoomed && !this.image?.hasAttribute('data-zoomed');
    this.image?.toggleAttribute('data-zoomed', zoomed);
    // Move the close button back as soon as the return to fit starts.
    if (this.dialog.hasAttribute('data-content-close')) {
      this.image?.toggleAttribute('data-zoom-target', (this.imagePanzoom?.targetScale ?? scale) > 1);
    }
    this.image?.toggleAttribute('data-rotated', angle % 180 !== 0);
    if (this.zoomButton.getAttribute('aria-pressed') !== String(zoomed)) {
      this.label(this.zoomButton, zoomed ? this.labels.zoomOut : this.labels.zoomIn);
      this.zoomButton.setAttribute('aria-pressed', String(zoomed));
      this.zoomButton.innerHTML = icon(zoomed ? 'zoomOut' : 'zoomIn');
    }
    if (stopSlideshow) this.toggleSlideshow(false);
  }

  private zoom(scale: number, point = this.center()): void {
    this.initialImageSize = undefined;
    if (!this.image) return;
    const next = clamp(scale, 1, Math.max(1, this.imagePanzoom?.maxScale ?? 4));
    const center = this.center();
    const ratio = next / this.scale;
    this.pan = {
      x: (this.pan.x + center.x - point.x) * ratio - center.x + point.x,
      y: (this.pan.y + center.y - point.y) * ratio - center.y + point.y,
    };
    this.scale = next;
    this.applyZoom();
  }

  isIdle(): boolean { return this.dialog.hasAttribute('data-idle'); }

  clearIdle(): void {
    clearTimeout(this.idleTimer);
    this.idleTimer = undefined;
  }

  setIdle(now = false): void {
    this.clearIdle();
    if (this.isClosing()) return;
    if (now) {
      this.dialog.dataset.idle = '';
      this.emit('setIdle');
      return;
    }
    const delay = this.options.idle ?? 3500;
    if (delay !== false && Number.isFinite(delay) && delay > 0) {
      this.idleTimer = setTimeout(() => this.setIdle(true), delay);
    }
  }

  endIdle(): void {
    this.clearIdle();
    if (!this.isIdle()) return;
    this.dialog.removeAttribute('data-idle');
    this.emit('endIdle');
  }

  resetIdle(): void {
    this.endIdle();
    this.setIdle();
  }

  toggleIdle(): void {
    if (this.isIdle()) this.endIdle();
    else this.setIdle(true);
  }

  private scheduleIdle(): void {
    if (this.idleTimer === undefined && this.state === 'open' && this.slideReady && this.isTopmost()
      && !this.dialog.hasAttribute('data-compact') && !this.isIdle()) this.setIdle();
  }

  private wake = (): void => {
    if (this.state !== 'open' || !this.isTopmost()) return;
    this.endIdle();
    this.scheduleIdle();
  };

  private clearSlideshowTimer(): void {
    clearTimeout(this.slideshowTimer);
    this.slideshowTimer = undefined;
    this.slideshowProgress?.cancel();
    this.slideshowProgress = undefined;
    this.progress.remove();
  }

  private scheduleSlideshow(): void {
    if (!this.playing || !this.slideReady || this.state !== 'open' || document.hidden
      || this.drag || this.offset.y || this.carousel.isMoving || Math.abs(this.carousel.getProgress()) > 0.001) {
      this.clearSlideshowTimer();
      return;
    }
    if (this.slideshowTimer !== undefined) return;
    if (this.at(this.index + 1) === this.index) { this.toggleSlideshow(false); return; }
    const config = this.options.slideshow || undefined;
    const requestedInterval = config?.interval ?? 3000;
    const interval = Number.isFinite(requestedInterval) ? Math.max(requestedInterval, 200) : 3000;
    const timer = setTimeout(() => {
      this.clearSlideshowTimer();
      this.next();
    }, interval);
    this.slideshowTimer = timer;
    if (config?.showProgress !== false && !this.reducedMotion.matches) {
      const placement = config?.progressParent;
      const parent = typeof placement === 'function' ? placement(this) : placement;
      if (this.slideshowTimer !== timer) return;
      const defaultParent = this.slideshowButton.isConnected && !this.slideshowButton.hidden ? this.slideshowButton : this.fullscreenFrame;
      (parent ?? (placement === undefined ? defaultParent : this.currentSlide ?? this.fullscreenFrame)).append(this.progress);
      this.slideshowProgress = this.progress.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: interval, fill: 'both' });
    }
  }

  toggleSlideshow(playing = !this.playing): void {
    if (this.options.slideshow === false || this.items.length < 2 || playing === this.playing) return;
    this.playing = playing;
    this.label(this.slideshowButton, playing ? this.labels.pause : this.labels.play);
    this.slideshowButton.innerHTML = icon(playing ? 'pause' : 'play');
    this.slideshowButton.setAttribute('aria-pressed', String(playing));
    if (playing) {
      this.clearIdle();
      this.scheduleIdle();
    } else this.endIdle();
    this.emit(playing ? 'startSlideshow' : 'endSlideshow');
    this.emit('slideshow', { playing });
    this.scheduleSlideshow();
  }

  private applyAction(action: AirLightboxAction, event: PointerEvent): void {
    const command = typeof action === 'function' ? action(this, event) : action;
    if (typeof command !== 'string' || this.state !== 'open' || !this.isTopmost()) return;
    switch (command) {
      case 'zoom': this.toggleZoom({ x: event.clientX, y: event.clientY }); break;
      case 'next': this.next(); break;
      case 'prev': case 'previous': this.previous(); break;
      case 'close': void this.close(); break;
      case 'toggleZoom': case 'toggleCover': case 'toggleMax':
      case 'zoomToFit': case 'zoomToMax': case 'iterateZoom':
        this.imagePanzoom?.[command]({ event });
        break;
    }
  }

  private contentPress(event: PointerEvent, pointerType: string): void {
    const compact = this.dialog.hasAttribute('data-compact');
    const mouse = pointerType === 'mouse';
    if (!compact || mouse) this.wake();
    const zoom = (this.imagePanzoom?.fullScale ?? 1) >= 1.2 ? 'toggleZoom' : 'zoom';
    const primary = mouse ? zoom : compact ? () => this.toggleIdle() : false;
    const click = this.options.contentClick ?? primary;
    const double = this.options.contentDblClick ?? (mouse ? false : zoom);
    if (!double) { this.applyAction(click, event); return; }
    if (this.lastTap && event.timeStamp - this.lastTap < 290) {
      clearTimeout(this.clickTimer);
      this.lastTap = 0;
      this.applyAction(double, event);
    } else {
      this.lastTap = event.timeStamp;
      if (click) this.clickTimer = setTimeout(() => {
        if (this.state === 'open') this.applyAction(click, event);
      }, 290);
    }
  }

  private backdropPress = (event: PointerEvent): void => {
    if (this.dialog.hasAttribute('data-compact') && this.isIdle()) this.endIdle();
    else this.applyAction(this.options.backdropClick ?? 'close', event);
  };

  private toggleZoom(point?: Point): void {
    const zoom = this.imagePanzoom;
    if (this.state !== 'open' || !zoom) return;
    const center = this.center();
    zoom.zoomTo(zoom.targetScale > 1 ? 'fit' : 2, point
      ? { originX: point.x - center.x, originY: point.y - center.y }
      : undefined);
  }

  private clearPointers(): void {
    const ids = [...this.pointers.keys()];
    this.pointers.clear();
    for (const id of ids) if (this.stage.hasPointerCapture(id)) this.stage.releasePointerCapture(id);
    this.drag = undefined;
    this.pinch = undefined;
    delete this.stage.dataset.dragging;
  }

  private pointerPair(): { midpoint: Point; distance: number } {
    const [a, b] = this.pointers.values();
    return { midpoint: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, distance: Math.hypot(a.x - b.x, a.y - b.y) };
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (this.state !== 'open' || event.button !== 0 || this.pointers.size > 1) return;
    if (this.drag?.panelTarget) {
      this.clearPointers();
      this.restorePosition();
      return;
    }
    let panelTarget: Element | undefined;
    if (event.target instanceof Element && this.activeMedia?.contains(event.target)) {
      if (!this.activeMedia.classList.contains('air-content-panel') || this.options.dragToClose === false
        || event.pointerType !== 'touch' || !event.isPrimary || this.drag
        || event.target.closest('a, button, input, select, textarea, label, summary, audio, video, iframe, [data-air-close], [contenteditable], [role="button"], [role="slider"]')) return;
      panelTarget = event.target;
    }
    if (event.target instanceof Element && event.target.closest('.air-content-close, .air-slide-caption')) return;
    this.finishVerticalMovement();
    this.carousel.clearTransitions();
    const point = { x: event.clientX, y: event.clientY };
    this.pointers.set(event.pointerId, point);
    if (!panelTarget) this.stage.setPointerCapture(event.pointerId);
    if (!this.drag) {
      const startOffset = this.carousel.getProgress(this.carousel.page, true) * this.stage.clientWidth * (this.carousel.rtl ? -1 : 1);
      this.offset.x = startOffset;
      this.drag = { index: this.index, start: point, startOffset, origin: { ...this.pan }, samples: [{ ...point, time: event.timeStamp }], onImage: event.target === this.image, panelTarget, pointerType: event.pointerType };
      return;
    }
    this.drag.mode = 'pinch';
    this.clearSlideshowTimer();
    this.move(0, 0);
    const { midpoint, distance } = this.pointerPair();
    const center = this.center();
    this.pinch = {
      distance: Math.max(distance, 1),
      scale: this.scale,
      anchor: { x: (midpoint.x - center.x - this.pan.x) / this.scale, y: (midpoint.y - center.y - this.pan.y) / this.scale },
    };
    this.stage.dataset.dragging = '';
  };

  private onPointerMove = (event: PointerEvent): void => {
    const drag = this.drag;
    if (!drag || !this.pointers.has(event.pointerId)) {
      if (this.options.mousePanning && this.scale > 1 && event.pointerType === 'mouse') {
        this.imagePanzoom?.panWithMouse(event);
      }
      return;
    }
    const point = { x: event.clientX, y: event.clientY };
    this.pointers.set(event.pointerId, point);
    if (this.pinch) {
      const { midpoint, distance } = this.pointerPair();
      const center = this.center();
      this.scale = clamp(this.pinch.scale * distance / this.pinch.distance, 1, Math.max(1, this.imagePanzoom?.maxScale ?? 4));
      this.pan = { x: midpoint.x - center.x - this.pinch.anchor.x * this.scale, y: midpoint.y - center.y - this.pinch.anchor.y * this.scale };
      this.applyZoom();
      return;
    }
    const dx = point.x - drag.start.x;
    const dy = point.y - drag.start.y;
    if (!drag.mode && Math.hypot(dx, dy) >= 6) {
      // Decide once per touch. Scrolling to the end of a paragraph must never dismiss the panel.
      if (drag.panelTarget && (Math.abs(dx) >= Math.abs(dy) || canScrollPanel(drag.panelTarget, dy))) {
        this.clearPointers();
        return;
      }
      drag.mode = this.scale > 1 ? 'pan' : Math.abs(dx) >= Math.abs(dy) ? 'horizontal' : 'vertical';
      this.clearSlideshowTimer();
      this.stage.dataset.dragging = '';
    }
    drag.samples.push({ ...point, time: event.timeStamp });
    while (drag.samples.length > 2 && event.timeStamp - drag.samples[1].time > 105) drag.samples.shift();
    if (drag.mode === 'pan') {
      this.pan = { x: drag.origin.x + dx, y: drag.origin.y + dy };
      this.applyZoom();
    } else if (drag.mode === 'horizontal') {
      this.move(drag.startOffset + dx, 0);
    } else if (drag.mode === 'vertical' && this.options.dragToClose !== false) this.move(0, dy);
  };

  private onPointerEnd = (event: PointerEvent): void => {
    if (!this.pointers.delete(event.pointerId) || !this.drag) return;
    const drag = this.drag;
    if (this.pinch) {
      this.pinch = undefined;
      this.zoom(this.scale);
      const remaining = this.pointers.values().next().value;
      if (remaining) {
        drag.mode = 'pan';
        drag.start = remaining;
        drag.origin = { ...this.pan };
        return;
      }
    }
    this.clearPointers();
    if (event.type !== 'pointerup') { this.restorePosition(); return; }
    const last = drag.samples[drag.samples.length - 1];
    const first = drag.samples[0];
    const elapsed = Math.max(last.time - first.time, 15);
    const recent = event.timeStamp - last.time < 90;
    const vx = recent ? (last.x - first.x) / elapsed : 0;
    const vy = recent ? (last.y - first.y) / elapsed : 0;
    if (drag.mode === 'horizontal') {
      // Measure this gesture independently of any interrupted slide animation.
      const dx = last.x - drag.start.x;
      const distance = Math.abs(dx);
      const threshold = clamp(this.stage.clientWidth * 0.12, 40, 80);
      const flick = distance >= 24 && vx * Math.sign(dx) >= 0.5;
      if (distance >= threshold || flick) this.goTo(this.index + Math.sign(dx) * (this.carousel.rtl ? 1 : -1), vx);
      else this.restorePosition();
    } else if (drag.mode === 'vertical') {
      const dy = this.offset.y;
      const projected = Math.abs(dy + clamp(vy, -2.3, 2.3) * 80);
      if (Math.abs(dy) > 28 && projected >= Math.min(132, this.stage.clientHeight * 0.24)) void this.close(dy);
      else this.restorePosition();
    } else if (!drag.mode && !drag.panelTarget && drag.index === this.index) {
      if (Math.abs(drag.startOffset) > 1) { this.restorePosition(); return; }
      if (!drag.onImage) this.backdropPress(event);
      else this.contentPress(event, drag.pointerType);
    }
    this.scheduleSlideshow();
  };

  private onWheel = (event: WheelEvent): void => {
    const target = event.target;
    if (this.state !== 'open' || !this.isTopmost() || !(target instanceof Node)
      || this.header.contains(target) || this.caption.contains(target) || this.activeMedia?.contains(target)) return;
    if (this.selectedMedia?.caption.contains(target)) return;
    const wheel = this.options.wheel;
    const mode = this.thumbs.contains(target) ? 'slide' : typeof wheel === 'function' ? wheel(this, event) : wheel ?? 'zoom';
    const handled = this.emit('wheel', event, true);
    if (!handled || event.defaultPrevented || !mode || this.state !== 'open' || !this.isTopmost()) return;

    const direction = Math.sign(Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX);
    if (!direction || (mode === 'zoom' || mode === 'pan') && target !== this.image && !event.ctrlKey) return;
    event.preventDefault();
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? this.stage.clientHeight : 1;
    if (mode === 'zoom' && this.imagePanzoom) {
      const target = this.imagePanzoom.targetScale * Math.exp(-event.deltaY * unit * 0.003);
      this.imagePanzoom.zoomTo(target, { event, friction: 0.14 });
    } else if (mode === 'pan') {
      this.pan.x -= event.deltaX * unit * 2;
      this.pan.y -= event.deltaY * unit * 2;
      this.applyZoom();
    } else if (mode === 'close') void this.close();
    else if (event.timeStamp - this.lastWheel > 240) {
      this.lastWheel = event.timeStamp;
      this.goTo(this.index + direction);
    }
  };

  private keyAction(key: string): AirLightboxKeyAction | undefined {
    const keyboard = this.options.keyboard;
    if (keyboard === false) return;
    if (keyboard && Object.hasOwn(keyboard, key)) return keyboard[key];
    const slideshow = this.options.slideshow;
    if (slideshow !== false && key === (slideshow?.key ?? ' ')) return 'slideshow';
    if (Object.hasOwn(airLightboxKeys, key)) return airLightboxKeys[key];
  }

  private onKey = (event: KeyboardEvent): void => {
    if (!this.isTopmost() || this.isClosing() || event.defaultPrevented) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing
      || (event.shiftKey && event.key.length !== 1 && event.key !== 'Tab')) {
      if (event.key === 'Escape') event.preventDefault();
      return;
    }
    delete this.dialog.dataset.pointerOpen;
    this.wake();
    if (event.key === 'Tab') {
      if (this.options.trapFocus === false) return;
      const controls = focusable(this.dialog);
      const active = document.activeElement;
      const edge = event.shiftKey ? controls.at(-1) : controls[0];
      if (edge && (!this.dialog.contains(active) || active === this.dialog || active === (event.shiftKey ? controls[0] : controls.at(-1)))) {
        event.preventDefault();
        edge.focus();
      }
      return;
    }
    if (event.key !== 'Escape' && event.target instanceof HTMLElement && (event.target.isContentEditable
      || event.target.closest('input, textarea, select, video, audio'))) return;
    if (this.options.keyboard === false) {
      if (event.key === 'Escape') event.preventDefault();
      return;
    }
    if (!this.emit('keydown', event, true)) event.preventDefault();
    if (event.defaultPrevented || this.isClosing() || !this.isTopmost()) return;
    if (event.key === 'Escape') event.preventDefault();
    if (event.target instanceof Element && (event.target.matches('.air-content-panel[tabindex]')
      || event.target.closest('.air-caption[tabindex], .air-slide-caption[tabindex]'))
      && ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) return;
    const command = this.keyAction(event.key);
    if (command === 'slideshow' && event.key === ' ' && event.target instanceof Element
      && event.target.closest('button, a[href], summary, [role="button"]')) return;
    if (typeof command === 'function') command(this, event);
    else {
      switch (command) {
        case 'close': void this.close(); break;
        case 'next': this.next(); break;
        case 'previous': this.previous(); break;
        case 'first': this.goTo(0); break;
        case 'last': this.goTo(this.items.length - 1); break;
        case 'zoomIn': this.imagePanzoom?.zoomIn(1.25); break;
        case 'zoomOut': this.imagePanzoom?.zoomOut(1.25); break;
        case 'reset': this.resetImage(); break;
        case 'thumbnails': this.toggleThumbnails(); break;
        case 'slideshow':
          if (this.options.slideshow === false) return;
          if (!event.repeat) this.toggleSlideshow();
          break;
        default: return;
      }
    }
    event.preventDefault();
  };
}
