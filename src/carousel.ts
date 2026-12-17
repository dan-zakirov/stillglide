import { AirCarouselControls, AirCarouselAutoplay, type AirCarouselControlOptions } from './carousel-controls.js';
import { clamp, translate } from './motion.js';
import type { AirPanzoom, AirPanzoomEventMap } from './panzoom.js';

type Value<T> = T | ((carousel: AirCarousel) => T);
type Axis = 'x' | 'y';
type Reason = 'api' | 'drag' | 'keyboard' | 'navigation' | 'dots' | 'autoplay' | 'thumbs' | 'sync' | 'refresh';

export interface AirCarouselFrame {
  carousel: AirCarousel;
  progress: number;
  incoming: HTMLElement[];
  outgoing: HTMLElement[];
}

export type AirCarouselTransition = 'slide' | 'fade' | 'crossfade' | 'classic' | 'none' | false
  | ((frame: AirCarouselFrame) => void);

export interface AirCarouselSlideData {
  html?: string;
  el?: HTMLElement;
  render?: () => HTMLElement | string;
  size?: number | string;
  gap?: number;
  className?: string;
  thumbnail?: string;
  thumbnailLabel?: string;
  transition?: AirCarouselTransition;
}

export type AirCarouselSlideInput = HTMLElement | string | AirCarouselSlideData;

export interface AirCarouselSlide {
  readonly data: AirCarouselSlideData;
  readonly isDom: boolean;
  el: HTMLElement | null;
  index: number;
  position: number;
  size: number;
  gap: number;
}

export interface AirCarouselPage {
  index: number;
  position: number;
  size: number;
  slides: AirCarouselSlide[];
}

export interface AirCarouselChange {
  from: number;
  to: number;
  reason: Reason;
}

export interface AirCarouselMove {
  transition?: AirCarouselTransition;
  immediate?: boolean;
  velocity?: number;
  friction?: number;
  reason?: Reason;
}

export interface AirCarouselLabels {
  previous: string;
  next: string;
  page: string;
  play: string;
  pause: string;
  thumbnails: string;
}

export interface AirCarouselClasses {
  container: string;
  viewport: string;
  track: string;
  slide: string;
  horizontal: string;
  vertical: string;
  ltr: string;
  rtl: string;
  selected: string;
}

export interface AirCarouselOptions extends AirCarouselControlOptions {
  viewport?: HTMLElement;
  track?: HTMLElement;
  slides?: readonly AirCarouselSlideInput[];
  axis?: Value<Axis>;
  direction?: Value<'ltr' | 'rtl'>;
  initialPage?: number;
  initialSlide?: number;
  infinite?: Value<boolean>;
  center?: Value<boolean>;
  fill?: Value<boolean>;
  adaptiveHeight?: Value<boolean>;
  slidesPerPage?: Value<number | 'auto'>;
  breakpoints?: Record<string, Omit<Partial<AirCarouselOptions>, 'breakpoints'>>;
  enabled?: boolean;
  input?: boolean;
  controls?: boolean;
  preload?: Value<number>;
  transition?: AirCarouselTransition;
  friction?: Value<number>;
  decelFriction?: Value<number>;
  dragFree?: Value<boolean>;
  classes?: Partial<AirCarouselClasses>;
  l10n?: Partial<AirCarouselLabels>;
  on?: Record<string, (event: CustomEvent) => void>;
}

interface Slide extends AirCarouselSlide {
  node?: HTMLElement;
  original?: {
    anchor: Comment | null;
    visibility: string | null;
    inert: boolean;
    classed: boolean;
    styles: [string, string, string][];
  };
}

interface Drag {
  id: number;
  x: number;
  y: number;
  origin: number;
  lockOnly?: boolean;
  release?: { position: number; frame?: number };
  startedAt: number;
  samples: { position: number; time: number; receivedAt: number }[];
  active: boolean;
  originEl: Element;
}

interface MotionProfile {
  duration: number;
  positionAt: (progress: number) => number;
}

const labels: AirCarouselLabels = {
  previous: 'Previous page', next: 'Next page', page: 'Go to page {page}',
  play: 'Play slideshow', pause: 'Pause slideshow', thumbnails: 'Thumbnails',
};

const modulo = (index: number, length: number) => ((index % length) + length) % length;
const defaultDecelFriction = 0.12;
const releaseRetention = 0.65;
const snapEpsilon = 0.1;
const width = (node: HTMLElement) => {
  // Keep fractional column widths when grouping slides, independent of transforms.
  const style = getComputedStyle(node);
  return style.boxSizing === 'border-box' ? Number.parseFloat(style.width) || node.offsetWidth : node.offsetWidth;
};
const height = (node: HTMLElement) => node.offsetHeight;
const slideProperties = ['item-size', 'item-move', 'item-opacity', 'item-layer', 'item-scale']
  .map(property => `--air-carousel-${property}`);

export class AirCarousel extends EventTarget {
  static defaults: AirCarouselOptions = {
    axis: 'x', direction: 'ltr', infinite: true, center: true, fill: true, enabled: true,
    input: true, controls: true, preload: 1, slidesPerPage: 'auto', transition: 'fade', friction: 0.12,
    decelFriction: defaultDecelFriction,
  };

  readonly viewport: HTMLElement;
  readonly track: HTMLElement;
  readonly container: HTMLElement;
  pages: AirCarouselPage[] = [];
  page = 0;
  position = 0;
  options: AirCarouselOptions;
  settings: AirCarouselOptions = {};
  autoplay?: AirCarouselAutoplay;

  private items: Slide[] = [];
  private selected = new Set<AirCarouselSlide>();
  private rendered = new Set<Slide>();
  private anchor?: AirCarouselSlide;
  private size = 0;
  private length = 0;
  private cycle = 0;
  private crossSize = 0;
  private rootTab: string | null;
  private rootRole: string | null;
  private rootDescription: string | null;
  private generatedViewport: boolean;
  private generatedTrack: boolean;
  private controller = new AbortController();
  private optionListeners?: AbortController;
  private observer: ResizeObserver;
  private breakpointListener?: AbortController;
  private controls?: AirCarouselControls;
  private drag?: Drag;
  private clickBlockedUntil = 0;
  private frame = 0;
  private refreshFrame = 0;
  private revision = 0;
  private destroyed = false;
  private transforming = false;
  private retarget?: (pagePosition: number, cycle: number) => void;
  private cleanEffect?: () => void;
  private preloadPages = 1;
  private axisValue: Axis = 'x';
  private rtlValue = false;
  private repeatValue = false;
  private centerValue = true;
  private customClasses = new Map<HTMLElement, Set<string>>();

  constructor(container: HTMLElement, options: AirCarouselOptions = {}, observeInitialEvent?: EventListener) {
    super();
    if (observeInitialEvent) this.addEventListener('*', observeInitialEvent);
    this.container = container;
    this.options = options;
    this.rootTab = container.getAttribute('tabindex');
    this.rootRole = container.getAttribute('role');
    this.rootDescription = container.getAttribute('aria-roledescription');
    this.generatedViewport = !options.viewport;
    this.generatedTrack = !options.track;
    this.viewport = options.viewport ?? document.createElement('div');
    this.track = options.track ?? document.createElement('div');
    this.observer = new ResizeObserver(() => this.checkMetrics());
    this.configure();
    this.emit('init');
    this.emit('initPlugins');
    this.makeLayout();
    this.emit('initLayout');
    this.emit('initSlides');
    this.watchBreakpoints();
    this.bindInput();
    this.measure();
    const startingSlide = this.settings.initialSlide === undefined ? undefined
      : clamp(Math.trunc(this.settings.initialSlide), 0, Math.max(0, this.items.length - 1));
    this.page = startingSlide === undefined
      ? this.normalize(this.settings.initialPage ?? 0)
      : Math.max(0, this.getPageForSlide(startingSlide));
    this.anchor = startingSlide === undefined ? this.pages[this.page]?.slides[0] : this.items[startingSlide];
    this.position = this.pages[this.page]?.position ?? 0;
    this.paint();
    this.select();
    this.syncControls();
    this.observer.observe(this.viewport);
    this.emit('initCarousel');
    this.emit('ready');
    if (observeInitialEvent) this.removeEventListener('*', observeInitialEvent);
  }

  get slides(): readonly AirCarouselSlide[] { return this.items; }
  get activeSlide(): AirCarouselSlide | undefined { return this.pages[this.page]?.slides[0]; }
  get axis(): Axis { return this.axisValue; }
  get rtl(): boolean { return this.rtlValue; }
  get isInfinite(): boolean { return this.repeatValue; }
  get isMoving(): boolean { return this.frame !== 0 || Boolean(this.drag?.active); }
  get l10n(): AirCarouselLabels { return { ...labels, ...this.settings.l10n }; }
  private get sign(): number { return this.rtl ? -1 : 1; }

  slideNext(options?: AirCarouselMove): void { this.slideBy(1, options); }
  slidePrev(options?: AirCarouselMove): void { this.slideBy(-1, options); }

  slideBy(direction: -1 | 1, options: AirCarouselMove = {}): void {
    this.navigate(this.page + direction, options, direction);
  }

  slideTo(index: number | string = this.page, options: AirCarouselMove = {}): void {
    this.navigate(Number(index), options);
  }

  slideToClosest(options: AirCarouselMove = {}): void {
    this.slideTo(this.getPageFromPosition().pageIndex, options);
  }

  setPageFromPosition(): void {
    const position = this.position;
    this.move(this.getPageFromPosition(position).pageIndex, position, { immediate: true });
  }

  updateMetrics(): void { this.refresh(); }

  setViewportHeight(): void {
    const selected = this.pages[this.page]?.slides ?? [];
    this.track.style.setProperty('--air-carousel-track-height', `${this.maximumHeight(selected)}px`);
  }

  dragTo(delta: number): void {
    if (this.destroyed || this.settings.enabled === false || !this.pages.length || !Number.isFinite(delta)) return;
    this.stopMotion();
    this.renderPosition(this.withResistance(this.nearestCopy(this.pages[this.page].position) - delta * this.sign, false));
  }

  cancelDrag(options: Pick<AirCarouselMove, 'immediate'> = {}): void {
    this.navigate(this.page, { ...options, reason: 'drag', transition: 'slide' });
  }

  clearTransitions(): void {
    if (!this.destroyed) this.cancelDrag({ immediate: true });
  }

  getPageForSlide(index: number): number {
    return this.pages.findIndex(page => page.slides.some(slide => slide.index === index));
  }

  getPageFromPosition(position = this.position): { pageIndex: number; page: number } {
    let pageIndex = 0;
    let distance = Number.POSITIVE_INFINITY;
    let page = 0;
    for (const candidate of this.pages) {
      const target = this.nearestCopy(candidate.position, position);
      if (Math.abs(target - position) < distance) {
        distance = Math.abs(target - position);
        pageIndex = candidate.index;
        const cycle = this.isInfinite ? Math.round((target - candidate.position) / this.cycle) : 0;
        page = cycle * this.pages.length + pageIndex;
      }
    }
    return { pageIndex, page };
  }

  getProgress(index = this.page, raw = false, ignoreInfinite = false): number {
    const page = this.pages[index];
    if (!page) return 0;
    const target = ignoreInfinite ? page.position : this.nearestCopy(page.position);
    const progress = (target - this.position) / Math.max(1, page.size);
    return raw ? progress : clamp(progress, -1, 1);
  }

  getVisibleSlides(multiplier = 1): Set<AirCarouselSlide> {
    if (multiplier <= 0) return new Set();
    const pad = this.size * (multiplier - 1) / 2;
    return new Set(this.items.filter(slide => {
      const position = this.displayPosition(slide);
      return position + slide.size > this.position - pad && position < this.position + this.size + pad;
    }));
  }

  addSlide(index: number, input: AirCarouselSlideInput | readonly AirCarouselSlideInput[]): void {
    if (this.destroyed) return;
    const slides = Array.isArray(input) ? input : [input as AirCarouselSlideInput];
    if (!slides.length) return;
    const at = clamp(Math.trunc(index), 0, this.items.length);
    const extendMotion = at === this.items.length && Boolean(this.drag || this.retarget || this.transforming);
    this.items.splice(at, 0, ...slides.map(slide => this.describe(slide)));
    this.refreshLayout(extendMotion);
  }

  appendSlide(input: AirCarouselSlideInput | readonly AirCarouselSlideInput[]): void {
    this.addSlide(this.items.length, input);
  }

  prependSlide(input: AirCarouselSlideInput | readonly AirCarouselSlideInput[]): void {
    this.addSlide(0, input);
  }

  removeSlide(index: number): void {
    if (this.destroyed || !Number.isInteger(index) || index < 0 || index >= this.items.length) return;
    const [slide] = this.items.splice(index, 1);
    if (this.anchor === slide) this.anchor = this.items[index] ?? this.items[index - 1];
    if (this.selected.delete(slide)) this.emit('unselectSlide', slide);
    this.unmount(slide);
    slide.original?.anchor?.remove();
    this.emit('destroySlide', slide);
    this.refresh();
  }

  refresh(): void {
    this.refreshLayout(false);
  }

  private refreshLayout(extendMotion: boolean): void {
    if (this.destroyed) return;
    const interrupted = this.isMoving;
    if (!extendMotion) {
      this.stopMotion();
      this.drag = undefined;
    }
    const from = this.page;
    const oldAnchor = this.activeSlide;
    const previousPosition = this.pages[from]?.position ?? this.position;
    const previousCycle = this.isInfinite ? this.cycle : 0;
    this.measure();
    const index = this.anchor ? this.items.indexOf(this.anchor as Slide) : -1;
    const to = index < 0 ? this.normalize(from) : this.getPageForSlide(index);
    const nextAnchor = this.pages[to]?.slides[0];
    const changed = from !== to || oldAnchor !== nextAnchor;
    const change: AirCarouselChange = { from, to, reason: 'refresh' };
    if (changed) this.emit('beforeChange', change);
    this.page = to;
    if (!this.anchor || index < 0) this.anchor = nextAnchor;
    if (extendMotion) {
      const drag = this.drag;
      const rawPosition = drag?.samples.at(-1)?.position;
      if (drag && rawPosition !== undefined) {
        // Keep the pointer offset when a previously resisted edge becomes scrollable.
        const offset = this.position - rawPosition;
        drag.origin += offset;
        for (const sample of drag.samples) sample.position += offset;
        if (drag.release) drag.release.position += offset;
      }
      this.retarget?.(previousPosition, previousCycle);
    } else {
      this.position = this.pages[to]?.position ?? 0;
    }
    if (!this.retarget) this.paint();
    this.select();
    this.syncControls();
    this.emit('refresh');
    if (changed) this.emit('change', change);
    if (!extendMotion && (changed || interrupted)) this.emit('settle', change);
  }

  reInit(options: Partial<AirCarouselOptions> = {}): void {
    if (this.destroyed) return;
    this.stopMotion();
    this.optionListeners?.abort();
    this.options = { ...this.options, ...options };
    this.configure();
    this.watchBreakpoints();
    if (options.slides !== undefined) {
      for (const slide of this.items.filter(slide => !slide.isDom)) {
        if (this.selected.delete(slide)) this.emit('unselectSlide', slide);
        this.unmount(slide);
        this.emit('destroySlide', slide);
      }
      this.items = this.items.filter(slide => slide.isDom).concat(options.slides.map(slide => this.describe(slide, false)));
    }
    if (options.initialSlide !== undefined) this.anchor = this.items[options.initialSlide];
    if (options.initialPage !== undefined && options.initialSlide === undefined) {
      this.anchor = undefined;
      this.page = options.initialPage;
    }
    this.resetControls();
    this.refresh();
    this.emit('ready');
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stopMotion();
    this.controller.abort();
    this.breakpointListener?.abort();
    this.observer.disconnect();
    cancelAnimationFrame(this.refreshFrame);
    this.resetControls();
    for (const slide of this.items) {
      this.unmount(slide);
      this.emit('destroySlide', slide);
      const original = slide.original;
      if (!original || !slide.node) continue;
      if (original.anchor) original.anchor.replaceWith(slide.node);
      else if (this.generatedTrack) this.container.append(slide.node);
      this.restoreSlide(slide.node, original);
    }
    if (this.generatedTrack) this.track.remove();
    else if (this.generatedViewport) this.viewport.before(this.track);
    if (this.generatedViewport) this.viewport.remove();
    this.track.style.removeProperty('--air-carousel-track-height');
    this.track.style.removeProperty('--air-carousel-track-move');
    this.container.classList.remove('air-carousel');
    this.viewport.classList.remove('air-carousel__viewport');
    this.track.classList.remove('air-carousel__track');
    for (const [el, classes] of this.customClasses) el.classList.remove(...classes);
    this.customClasses.clear();
    for (const attribute of ['data-air-carousel', 'data-air-axis', 'data-air-rtl', 'data-air-enabled', 'data-air-input']) {
      this.container.removeAttribute(attribute);
    }
    this.restoreAttribute(this.container, 'role', this.rootRole);
    this.restoreAttribute(this.container, 'aria-roledescription', this.rootDescription);
    this.restoreAttribute(this.container, 'tabindex', this.rootTab);
    this.emit('destroy');
    this.optionListeners?.abort();
  }

  connectPanzoom(panzoom: AirPanzoom): () => void {
    if (this.destroyed) return () => {};
    const relay = (instance: AirPanzoom, name: keyof AirPanzoomEventMap, data: AirPanzoomEventMap[keyof AirPanzoomEventMap]) => {
      const event = { panzoom: instance, name, data };
      this.emit(`Panzoom.${name}`, event);
      this.emit('Panzoom.*', event);
      if (name === 'destroy') disconnect();
    };
    const disconnect = () => {
      panzoom.off('*', relay);
      this.removeEventListener('destroy', disconnect);
    };
    this.addEventListener('destroy', disconnect, { once: true });
    panzoom.on('*', relay);
    return disconnect;
  }

  sync(other: AirCarousel, options: { nav?: boolean; friction?: number } = {}): () => void {
    const controller = new AbortController();
    const config = { signal: controller.signal };
    let updating = false;
    const move = (from: AirCarousel, to: AirCarousel, index = from.activeSlide?.index) => {
      if (updating || index === undefined) return;
      const page = to.getPageForSlide(index);
      if (page < 0 || page === to.page) return;
      updating = true;
      try {
        to.slideTo(page, { reason: 'sync', friction: options.friction });
      } finally {
        updating = false;
      }
    };
    const followThis = () => move(this, other);
    const followOther = () => move(other, this);
    this.addEventListener('change', followThis, config);
    other.addEventListener('change', followOther, config);
    this.addEventListener('refresh', followOther, config);
    other.addEventListener('refresh', followOther, config);
    const nav = options.nav ? other : this;
    const target = options.nav ? this : other;
    nav.addEventListener('click', event => {
      const { slide } = (event as CustomEvent<{ slide?: AirCarouselSlide }>).detail;
      if (!slide) return;
      const page = nav.getPageForSlide(slide.index);
      if (page !== nav.page) {
        updating = true;
        try {
          nav.slideTo(page, { reason: 'sync' });
        } finally {
          updating = false;
        }
      }
      move(nav, target, slide.index);
    }, config);
    const stop = () => controller.abort();
    this.addEventListener('destroy', stop, config);
    other.addEventListener('destroy', stop, config);
    move(target, nav);
    return stop;
  }

  private value<T>(value: Value<T> | undefined, fallback: T): T {
    return typeof value === 'function' ? (value as (carousel: AirCarousel) => T)(this) : value ?? fallback;
  }

  private emit(name: string, detail?: unknown): boolean {
    const accepted = this.dispatchEvent(new CustomEvent(name, { detail, cancelable: name === 'beforeChange' }));
    this.dispatchEvent(new CustomEvent('*', { detail: { name, detail } }));
    return accepted;
  }

  private configure(): void {
    this.settings = { ...AirCarousel.defaults, ...this.options };
    for (const [query, settings] of Object.entries(this.settings.breakpoints ?? {})) {
      if (matchMedia(query).matches) this.settings = { ...this.settings, ...settings };
    }
    this.optionListeners?.abort();
    this.optionListeners = new AbortController();
    for (const [name, listener] of Object.entries(this.settings.on ?? {})) {
      this.addEventListener(name, listener as EventListener, { signal: this.optionListeners.signal });
    }
    this.container.dataset.airEnabled = String(this.settings.enabled !== false);
    this.container.dataset.airInput = String(this.settings.input !== false);
    this.restoreAttribute(this.container, 'tabindex', this.settings.input === false ? this.rootTab : this.rootTab ?? '0');
  }

  private applyClasses(el: HTMLElement, ...keys: (keyof AirCarouselClasses)[]): void {
    const previous = this.customClasses.get(el);
    const config = this.settings.classes;
    if (!previous && !config) return;
    const next = new Set(keys.flatMap(key => config?.[key]?.trim().split(/\s+/).filter(Boolean) ?? []));
    for (const name of previous ?? []) if (!next.has(name)) el.classList.remove(name);
    const added = new Set([...next].filter(name => previous?.has(name) || !el.classList.contains(name)));
    el.classList.add(...added);
    if (added.size) this.customClasses.set(el, added);
    else this.customClasses.delete(el);
  }

  private makeLayout(): void {
    const source = this.generatedTrack
      ? Array.from((this.generatedViewport ? this.container : this.viewport).children)
      : Array.from(this.track.children);
    this.container.dataset.airCarousel = '';
    this.container.classList.add('air-carousel');
    if (!this.rootRole) this.container.setAttribute('role', 'region');
    if (!this.rootDescription) this.container.setAttribute('aria-roledescription', 'carousel');
    this.viewport.classList.add('air-carousel__viewport');
    this.track.classList.add('air-carousel__track');
    if (this.track.parentElement !== this.viewport) this.viewport.append(this.track);
    if (this.generatedViewport) this.container.append(this.viewport);
    this.items = source.filter((node): node is HTMLElement =>
      node instanceof HTMLElement && !node.matches('script, style, template'))
      .map(node => this.describe(node, true));
    this.items.push(...(this.settings.slides ?? []).map(slide => this.describe(slide, false)));
  }

  private describe(input: AirCarouselSlideInput, dom = input instanceof HTMLElement): Slide {
    const data: AirCarouselSlideData = input instanceof HTMLElement ? { el: input }
      : typeof input === 'string' ? { html: input } : input;
    const node = data.el;
    let original: Slide['original'];
    if (node) {
      const anchor = node.parentElement && node.parentElement !== this.track ? document.createComment('') : null;
      if (anchor) node.before(anchor);
      original = {
        anchor, visibility: node.getAttribute('aria-hidden'), inert: node.inert,
        classed: node.classList.contains('air-carousel__slide'),
        styles: slideProperties.map(name => [name, node.style.getPropertyValue(name), node.style.getPropertyPriority(name)]),
      };
    }
    const slide = { data, isDom: dom, node, original, el: null, index: 0, position: 0, size: 0, gap: 0 };
    this.emit('beforeInitSlide', slide);
    this.emit('initSlide', slide);
    return slide;
  }

  private mount(slide: Slide): HTMLElement {
    if (slide.el) return slide.el;
    const el = slide.node ?? document.createElement('div');
    if (!slide.node) {
      const content = slide.data.render?.() ?? slide.data.html;
      if (typeof content === 'string') el.innerHTML = content;
      else if (content) el.append(content);
      slide.node = el;
    }
    el.classList.add('air-carousel__slide');
    this.applyClasses(el, 'slide', ...(this.selected.has(slide) ? ['selected'] as const : []));
    if (slide.data.className) el.classList.add(...slide.data.className.trim().split(/\s+/).filter(Boolean));
    const size = slide.data.size;
    if (size !== undefined) el.style.setProperty('--air-carousel-item-size', typeof size === 'number' ? `${size}px` : size);
    el.dataset.airIndex = String(slide.index);
    slide.el = el;
    this.rendered.add(slide);
    if (el.parentElement !== this.track) {
      const next = [...this.rendered].filter(item => item.index > slide.index && item.el)
        .sort((a, b) => a.index - b.index)[0]?.el;
      this.track.insertBefore(el, next ?? null);
    }
    this.observer.observe(el);
    this.emit('createSlide', slide);
    return el;
  }

  private unmount(slide: Slide): void {
    const el = slide.el;
    if (!el) return;
    this.observer.unobserve(el);
    this.rendered.delete(slide);
    if (!this.destroyed || this.generatedTrack || !slide.isDom) el.remove();
    this.applyClasses(el);
    slide.el = null;
    this.emit('removeSlide', slide);
  }

  private restoreSlide(el: HTMLElement, original: NonNullable<Slide['original']>): void {
    if (!original.classed) el.classList.remove('air-carousel__slide');
    for (const [name, value, priority] of original.styles) {
      if (value) el.style.setProperty(name, value, priority);
      else el.style.removeProperty(name);
    }
    delete el.dataset.airIndex;
    delete el.dataset.airSelected;
    this.restoreAttribute(el, 'aria-hidden', original.visibility);
    el.inert = original.inert;
  }

  private restoreAttribute(el: HTMLElement, name: string, value: string | null): void {
    if (value === null) el.removeAttribute(name);
    else el.setAttribute(name, value);
  }

  private watchBreakpoints(): void {
    this.breakpointListener?.abort();
    this.breakpointListener = new AbortController();
    for (const query of Object.keys(this.options.breakpoints ?? AirCarousel.defaults.breakpoints ?? {})) {
      matchMedia(query).addEventListener('change', () => {
        this.configure();
        this.resetControls();
        this.refresh();
      }, { signal: this.breakpointListener.signal });
    }
  }

  private checkMetrics(): void {
    if (this.destroyed || this.refreshFrame) return;
    const main = this.axis === 'x' ? width : height;
    const viewportChanged = Math.abs(this.size - main(this.viewport)) >= 1;
    const itemChanged = [...this.rendered].some(slide => slide.el && Math.abs(slide.size - main(slide.el)) >= 1);
    const crossChanged = this.axis === 'x' && Math.abs(this.crossSize - this.measureCross()) >= 1;
    if (!viewportChanged && !itemChanged && !crossChanged) return;
    this.refreshFrame = requestAnimationFrame(() => {
      this.refreshFrame = 0;
      if (this.isMoving) {
        this.updateHeight();
        this.addEventListener('settle', () => this.checkMetrics(), { once: true, signal: this.controller.signal });
      } else {
        this.refresh();
      }
    });
  }

  private measure(): void {
    this.axisValue = this.value(this.settings.axis, 'x');
    this.rtlValue = this.axis === 'x' && this.value(this.settings.direction, 'ltr') === 'rtl';
    this.preloadPages = Math.max(0, Math.floor(this.value(this.settings.preload, 1)));
    this.container.dataset.airAxis = this.axis;
    this.container.dataset.airRtl = String(this.rtl);
    this.applyClasses(this.container, 'container', this.axis === 'x' ? 'horizontal' : 'vertical', this.rtl ? 'rtl' : 'ltr');
    this.applyClasses(this.viewport, 'viewport', ...(this.container === this.viewport
      ? ['container', this.axis === 'x' ? 'horizontal' : 'vertical', this.rtl ? 'rtl' : 'ltr'] as const : []));
    this.applyClasses(this.track, 'track');
    const main = this.axis === 'x' ? width : height;
    const trackGap = getComputedStyle(this.track).columnGap;
    this.items.forEach((slide, index) => {
      slide.index = index;
      if (slide.isDom || this.settings.enabled === false) this.mount(slide);
      if (slide.el) {
        slide.el.dataset.airIndex = String(index);
        this.applyClasses(slide.el, 'slide', ...(this.selected.has(slide) ? ['selected'] as const : []));
      }
    });
    const sample = this.anchor as Slide | undefined ?? this.items[0];
    const sampleEl = sample ? this.mount(sample) : undefined;
    const proposedSize = main(this.viewport);
    const sampleSize = sampleEl ? main(sampleEl) : 0;
    this.size = Math.max(1, proposedSize || sampleSize || main(this.container));
    const gap = (Number.parseFloat(trackGap) || 0) * (trackGap.endsWith('%') ? this.size / 100 : 1);
    let end = 0;
    for (const slide of this.items) {
      const size = slide.data.size;
      const estimated = typeof size === 'number' ? size
        : size?.endsWith('%') ? Number.parseFloat(size) / 100 * this.size
        : size?.endsWith('px') ? Number.parseFloat(size) : sampleSize;
      slide.size = Math.max(1, (slide.el ? main(slide.el) : 0) || estimated || this.size);
      slide.position = end;
      const style = slide.el ? getComputedStyle(slide.el) : undefined;
      const trailing = this.axis === 'y' ? style?.marginBottom : this.rtl ? style?.marginLeft : style?.marginRight;
      slide.gap = Math.max(0, slide.data.gap ?? (trailing ? Number.parseFloat(trailing) || gap : gap));
      end += slide.size + slide.gap;
    }
    this.cycle = end;
    this.length = Math.max(0, end - (this.items.at(-1)?.gap ?? 0));
    this.pages = [];
    const group = this.value(this.settings.slidesPerPage, 'auto');
    let current: AirCarouselPage | undefined;
    for (const slide of this.items) {
      const end = slide.position + slide.size;
      if (!current || (group === 'auto' ? end - current.position > this.size + 1
        : current.slides.length >= Math.max(1, group))) {
        current = { index: this.pages.length, position: slide.position, size: 0, slides: [] };
        this.pages.push(current);
      }
      current.slides.push(slide);
      current.size = end - current.position;
    }
    this.repeatValue = this.value(this.settings.infinite, true) && this.pages.length > 1 && this.cycle >= this.size;
    const center = this.value(this.settings.center, true);
    this.centerValue = center;
    const fill = this.value(this.settings.fill, true);
    for (const page of this.pages) {
      if (center) page.position += (page.size - this.size) / 2;
      if (fill && !this.isInfinite) {
        page.position = this.length < this.size && center ? (this.length - this.size) / 2
          : clamp(page.position, 0, Math.max(0, this.length - this.size));
      }
    }
  }

  private measureCross(): number {
    const slides = this.value(this.settings.adaptiveHeight, false)
      ? this.pages[this.page]?.slides ?? [] : [...this.rendered];
    return this.maximumHeight(slides);
  }

  private maximumHeight(slides: readonly AirCarouselSlide[]): number {
    return slides.reduce((maximum, slide) => Math.max(maximum, slide.el ? height(slide.el) : 0), 0);
  }

  private updateHeight(): void {
    if (this.axis === 'y') {
      this.track.style.removeProperty('--air-carousel-track-height');
      return;
    }
    this.crossSize = this.measureCross();
    if (this.generatedViewport || this.value(this.settings.adaptiveHeight, false)) {
      this.track.style.setProperty('--air-carousel-track-height', `${this.crossSize}px`);
    } else {
      this.track.style.removeProperty('--air-carousel-track-height');
    }
  }

  private normalize(index: number): number {
    if (!this.pages.length || !Number.isFinite(index)) return 0;
    return this.isInfinite ? modulo(Math.trunc(index), this.pages.length) : clamp(Math.trunc(index), 0, this.pages.length - 1);
  }

  private nearestCopy(position: number, reference = this.position): number {
    return this.isInfinite ? position + Math.round((reference - position) / this.cycle) * this.cycle : position;
  }

  private displayPosition(slide: AirCarouselSlide): number {
    const offset = (this.size - slide.size) / 2;
    return this.nearestCopy(slide.position, this.position + offset);
  }

  private paint(keep: readonly AirCarouselSlide[] = []): void {
    const move = -this.position * this.sign;
    this.track.style.setProperty('--air-carousel-track-move', this.axis === 'x' ? translate(move, 0) : translate(0, move));
    const visible = new Set([...this.getVisibleSlides(), ...keep]);
    const around = this.getPageFromPosition();
    for (const index of new Set([around.pageIndex, this.page])) {
      for (let offset = -this.preloadPages; offset <= this.preloadPages; offset++) {
        if (!this.isInfinite && (index + offset < 0 || index + offset >= this.pages.length)) continue;
        for (const slide of this.pages[this.normalize(index + offset)]?.slides ?? []) visible.add(slide);
      }
    }
    for (const slide of visible) this.mount(slide as Slide);
    for (const slide of this.rendered) {
      if (!slide.isDom && !visible.has(slide) && this.settings.enabled !== false && !slide.el?.contains(document.activeElement)) {
        this.unmount(slide);
        continue;
      }
      const offset = this.displayPosition(slide) * this.sign;
      slide.el?.style.setProperty('--air-carousel-item-move', this.axis === 'x' ? `${offset}px 0` : `0 ${offset}px`);
      if (visible.has(slide)) this.load(slide);
    }
    this.updateHeight();
  }

  private select(): void {
    const next = new Set(this.pages[this.page]?.slides ?? []);
    for (const slide of this.selected) if (!next.has(slide)) this.emit('unselectSlide', slide);
    for (const slide of next) if (!this.selected.has(slide)) this.emit('selectSlide', slide);
    this.selected = next;
    this.exposeVisibleSlides();
  }

  private exposeVisibleSlides(): void {
    const exposed = this.getVisibleSlides();
    for (const slide of this.rendered) {
      const el = slide.el;
      if (!el) continue;
      const show = this.settings.enabled === false || this.selected.has(slide) || exposed.has(slide)
        || el.contains(document.activeElement);
      this.applyClasses(el, 'slide', ...(this.selected.has(slide) ? ['selected'] as const : []));
      el.toggleAttribute('data-air-selected', this.selected.has(slide));
      this.restoreAttribute(el, 'aria-hidden', show ? slide.original?.visibility ?? null : 'true');
      el.inert = Boolean(slide.original?.inert) || !show;
    }
  }

  private load(slide: Slide): void {
    const el = slide.el;
    if (!el) return;
    const selector = '[data-lazy-src], [data-lazy-srcset], [data-lazy-bg]';
    const lazy = el.matches(selector) ? [el, ...el.querySelectorAll<HTMLElement>(selector)]
      : el.querySelectorAll<HTMLElement>(selector);
    for (const node of lazy) {
      const { lazySrc, lazySrcset, lazySizes, lazyBg } = node.dataset;
      if (lazySrc || lazySrcset || lazyBg) {
        const image = lazyBg ? new Image() : node;
        const loaded = () => {
          if (lazyBg) node.style.backgroundImage = `url(${JSON.stringify(lazyBg)})`;
          this.emit('load', { slide, element: node });
          this.checkMetrics();
        };
        const failed = () => this.emit('loadError', { slide, element: node });
        image.addEventListener('load', loaded, { once: true, signal: this.controller.signal });
        image.addEventListener('error', failed, { once: true, signal: this.controller.signal });
        if (lazySizes) image.setAttribute('sizes', lazySizes);
        if (lazySrcset) image.setAttribute('srcset', lazySrcset);
        if (lazySrc || lazyBg) image.setAttribute('src', lazySrc ?? lazyBg ?? '');
      }
      for (const name of ['lazySrc', 'lazySrcset', 'lazySizes', 'lazyBg']) delete node.dataset[name];
    }
  }

  private resetControls(): void {
    this.controls?.destroy();
    this.autoplay?.destroy();
    this.controls = undefined;
    this.autoplay = undefined;
  }

  private syncControls(): void {
    if (this.settings.enabled === false) return;
    this.controls ??= new AirCarouselControls(this);
    this.controls.refresh();
    if (this.settings.autoplay && !this.autoplay) this.autoplay = new AirCarouselAutoplay(this, this.settings.autoplay);
    this.autoplay?.refresh();
  }

  private navigate(index: number, options: AirCarouselMove, direction?: -1 | 1): void {
    if (this.destroyed || this.settings.enabled === false || !this.pages.length || !Number.isFinite(index)) return;
    const to = this.normalize(index);
    const page = this.pages[to];
    let target = this.nearestCopy(page.position);
    if (direction && this.isInfinite && to !== this.page) {
      const current = this.nearestCopy(this.pages[this.page].position);
      if (direction * (target - current) <= 0) target += direction * this.cycle;
    }
    this.move(to, target, options);
  }

  private move(to: number, target: number, options: AirCarouselMove, profile?: MotionProfile): void {
    const from = this.page;
    const change: AirCarouselChange = { from, to, reason: options.reason ?? 'api' };
    const revision = this.revision;
    if (from !== to && !this.emit('beforeChange', change)) {
      if (this.revision === revision) this.cancelDrag({ immediate: options.immediate });
      return;
    }
    if (this.revision !== revision || this.destroyed) return;
    this.stopMotion();
    const moveRevision = this.revision;
    let position = this.position;
    const incoming = this.pages[to]?.slides ?? [];
    const outgoing = this.pages[from]?.slides ?? [];
    this.page = to;
    if (from !== to) this.anchor = incoming[0];
    this.paint(outgoing);
    this.select();
    this.controls?.update();
    if (from !== to) this.emit('change', change);
    if (moveRevision !== this.revision || this.destroyed) return;
    const transition = options.transition ?? incoming[0]?.data.transition ?? this.settings.transition;
    const complete = () => {
      this.frame = 0;
      this.retarget = undefined;
      this.cleanEffect?.();
      this.cleanEffect = undefined;
      this.renderPosition(this.isInfinite ? this.nearestCopy(target, this.pages[this.page]?.position ?? 0) : target);
      if (moveRevision === this.revision) this.emit('settle', { ...change, to: this.page });
    };
    if (options.immediate || transition === false || transition === 'none'
      || matchMedia('(prefers-reduced-motion: reduce)').matches || (!profile && Math.abs(target - position) < snapEpsilon)) {
      complete();
      return;
    }
    const effect = from !== to ? this.makeEffect(transition, outgoing, incoming, position, target) : undefined;
    const speed = Math.abs(options.velocity ?? 0);
    const friction = clamp(options.friction ?? this.value(this.settings.friction, 0.12), 0.025, 0.85);
    const durationFor = (distance: number) => clamp((120 + Math.abs(distance) * 0.32) * (0.12 / friction) / (1 + speed * 0.65), 140, 540);
    let duration = profile?.duration ?? durationFor(target - position);
    let started = performance.now();
    let effectProgress = 0;
    let effectStart = 0;
    this.retarget = (pagePosition, previousCycle) => {
      const offset = target - pagePosition;
      const copy = previousCycle ? Math.round(offset / previousCycle) : 0;
      const next = (this.pages[this.page]?.position ?? pagePosition) + offset - copy * previousCycle
        + copy * (this.isInfinite ? this.cycle : 0);
      if (Math.abs(next - target) < snapEpsilon) return;
      const now = performance.now();
      position = this.position;
      target = next;
      profile = undefined;
      duration = Math.max(duration - (now - started), durationFor(target - position));
      started = now;
      effectStart = effectProgress;
    };
    const step = (time: number) => {
      const progress = clamp((time - started) / duration, 0, 1);
      effectProgress = effectStart + (1 - effectStart) * progress;
      if (progress === 1) {
        const destination = target;
        effect?.(1);
        if (moveRevision === this.revision) {
          if (target === destination) complete();
          else this.frame = requestAnimationFrame(step);
        }
        return;
      }
      const ease = 1 - (1 - progress) ** 3;
      const current = profile?.positionAt(progress) ?? position + (target - position) * ease;
      this.renderPosition(current, [...outgoing, ...incoming]);
      if (moveRevision !== this.revision) return;
      effect?.(effectProgress);
      if (moveRevision === this.revision) this.frame = requestAnimationFrame(step);
    };
    effect?.(0);
    if (moveRevision === this.revision) this.frame = requestAnimationFrame(step);
  }

  private makeEffect(transition: AirCarouselTransition | undefined, outgoing: AirCarouselSlide[], incoming: AirCarouselSlide[],
    from: number, to: number): ((progress: number) => void) | undefined {
    const slides = new Set([...outgoing, ...incoming]);
    this.cleanEffect = () => {
      for (const slide of slides) for (const prop of ['item-opacity', 'item-layer', 'item-scale']) {
        slide.el?.style.removeProperty(`--air-carousel-${prop}`);
      }
    };
    if (typeof transition === 'function') {
      const nodes = (slides: AirCarouselSlide[]) => slides.flatMap(slide => slide.el ? [slide.el] : []);
      return progress => transition({ carousel: this, progress, incoming: nodes(incoming), outgoing: nodes(outgoing) });
    }
    if (transition !== 'crossfade' && transition !== 'fade' && transition !== 'classic') return;
    const outgoingStart = outgoing[0]?.position ?? 0;
    const incomingStart = incoming[0]?.position ?? 0;
    const outgoingCopy = this.nearestCopy(outgoingStart, from);
    const incomingCopy = this.nearestCopy(incomingStart, to);
    return progress => {
      for (const slide of slides) {
        const el = slide.el;
        if (!el) continue;
        const arriving = incoming.includes(slide);
        const offset = arriving ? incomingCopy + slide.position - incomingStart - to
          : outgoingCopy + slide.position - outgoingStart - from;
        const dissolve = transition === 'fade'
          ? arriving ? clamp((progress - 0.36) / 0.64, 0, 1) : clamp(1 - progress / 0.48, 0, 1)
          : arriving ? progress : 1 - progress;
        const drift = transition === 'classic' ? Math.sign(to - from) * 24 * (arriving ? 1 - progress : -progress) : 0;
        const position = (this.position + offset + drift) * this.sign;
        el.style.setProperty('--air-carousel-item-move', this.axis === 'x' ? `${position}px 0` : `0 ${position}px`);
        el.style.setProperty('--air-carousel-item-opacity', String(dissolve));
        el.style.setProperty('--air-carousel-item-layer', arriving ? '2' : '1');
        if (transition === 'classic') el.style.setProperty('--air-carousel-item-scale', String(arriving ? 0.96 + progress * 0.04 : 1));
      }
    };
  }

  private stopMotion(): void {
    this.revision++;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.retarget = undefined;
    this.cleanEffect?.();
    this.cleanEffect = undefined;
  }

  private renderPosition(position: number, keep?: readonly AirCarouselSlide[]): void {
    const previous = this.transforming;
    const revision = this.revision;
    this.position = position;
    this.transforming = true;
    try {
      this.emit('beforeTransform', { position });
      if (revision !== this.revision) return;
      this.paint(keep);
      this.exposeVisibleSlides();
      this.controls?.paintThumbnails();
      this.emit('afterTransform', { position: this.position });
    } finally {
      this.transforming = previous;
    }
  }

  private withResistance(position: number, free?: boolean): number {
    const bounded = this.bound(position);
    const delta = position - bounded;
    if (!delta) return position;
    const size = Math.max(1, this.size);
    if (free ?? this.value(this.settings.dragFree, false)) {
      // Resistance grows smoothly as the stretch approaches a fraction of the viewport.
      const stretch = -Math.expm1(-0.75 * Math.abs(delta) / size);
      return bounded + Math.sign(delta) * 0.64 * size * stretch;
    }
    return bounded + delta * 0.32 / (1 + Math.abs(delta) / size);
  }

  private bound(position: number): number {
    return this.isInfinite ? position : clamp(position, this.pages[0]?.position ?? 0, this.pages.at(-1)?.position ?? 0);
  }

  private pageAtLeadingEdge(position: number): number {
    const offset = this.isInfinite ? modulo(position, this.cycle) : position;
    for (let index = this.pages.length - 1; index > 0; index--) {
      const first = this.pages[index].slides[0];
      const gap = this.items[first.index - 1]?.gap ?? 0;
      if (offset >= first.position - gap / 2) return index;
    }
    return 0;
  }

  private estimateReleasePosition(samples: readonly { position: number; time: number }[], time: number): number {
    // Weight the input samples for snapping while the displayed track follows the pointer.
    const interval = 8;
    let previous = samples[0];
    let position = previous.position;
    for (const sample of samples.slice(1)) {
      const idle = Math.max(0, (sample.time - previous.time) / interval - 1);
      position = previous.position + (position - previous.position) * releaseRetention ** idle;
      position = sample.position + (position - sample.position) * releaseRetention;
      previous = sample;
    }
    const held = Math.max(0, time - previous.time) / interval;
    return previous.position + (position - previous.position) * releaseRetention ** held;
  }

  private queueReleasePosition(drag: Drag, release: NonNullable<Drag['release']>): void {
    if (release.frame !== undefined) return;
    const advance = () => {
      release.frame = undefined;
      const target = drag.samples.at(-1)?.position;
      if (this.drag !== drag || this.destroyed || target === undefined) return;
      release.position = target + (release.position - target) * releaseRetention;
      if (Math.abs(release.position - target) >= snapEpsilon) release.frame = requestAnimationFrame(advance);
    };
    release.frame = requestAnimationFrame(advance);
  }

  private rebound(boundary: number, outward: number, step: number, damping: number, origin: number): MotionProfile | undefined {
    const retained = 1 - damping;
    const spring = 0.14;
    const visible = (this.position - boundary) * outward;
    let velocity = step * outward;
    let offset = velocity > 0 ? Math.min(visible, (origin - boundary) * outward) : visible;
    const positions = [offset];
    for (let tick = 0; tick < 120; tick++) {
      if (tick && offset > 0) velocity -= offset * spring;
      velocity *= retained;
      offset += velocity;
      positions.push(offset);
      if (velocity <= 0) break;
    }
    if (offset < 0 || velocity > 0) return undefined;
    const turn = positions.length - 1;
    // The visible track may have already covered the first part of the projected motion.
    const crossing = positions.findIndex(position => position >= visible);
    let phase = 0;
    if (crossing > 0) {
      const previous = positions[crossing - 1];
      phase = crossing - 1 + (visible - previous) / (positions[crossing] - previous);
    } else if (crossing < 0) {
      offset = visible;
      phase = turn;
    }
    // Let the spring return monotonically once the outward motion turns around.
    const logDecay = Math.log1p(-spring * retained);
    const returnSteps = Math.ceil(Math.log(0.5 / Math.max(0.5, offset)) / logDecay);
    const steps = turn + returnSteps - phase;
    return {
      duration: Math.min(750, steps * 1000 / 240),
      positionAt: progress => {
        const tick = phase + progress * steps;
        const index = Math.floor(tick);
        const stretch = index >= turn ? offset * Math.exp((tick - turn) * logDecay)
          : positions[index] + (positions[index + 1] - positions[index]) * (tick - index);
        return boundary + stretch * outward;
      },
    };
  }

  private coast(drag: Drag, releasedAt: number): void {
    const last = drag.samples.at(-1);
    if (!last || drag.lockOnly) return;
    const first = drag.samples.find(sample => releasedAt - sample.receivedAt < 100);
    const stepDuration = 30;
    const configured = this.value(this.settings.decelFriction, defaultDecelFriction);
    const damping = Number.isFinite(configured) && configured > 0
      ? clamp(configured, 0.01, 1) : defaultDecelFriction;
    const speed = first ? (last.position - first.position) / Math.max(1, releasedAt - first.receivedAt) : 0;
    const step = clamp(speed * stepDuration, -100, 100);
    // Sum the remaining geometric sequence of damped steps.
    const travel = step * (1 - damping) / damping;
    const samples = drag.samples.filter(sample => last.receivedAt - sample.receivedAt <= 105)
      .map(sample => ({ position: sample.position, time: sample.receivedAt }));
    const origin = travel ? this.withResistance(
      drag.release?.position ?? this.estimateReleasePosition(samples, releasedAt), true,
    ) : this.position;
    const projection = origin + travel;
    const target = this.bound(projection);
    const outward = Math.sign(projection - target);
    const profile = outward && damping < 1 ? this.rebound(target, outward, step, damping, origin) : undefined;
    const page = this.centerValue ? this.getPageFromPosition(target).pageIndex : this.pageAtLeadingEdge(target);
    this.move(page, target, { transition: 'slide', velocity: step / stepDuration, reason: 'drag' }, profile);
  }

  private own(event: Event): Element | undefined {
    const el = event.target;
    return el instanceof Element && el.closest('[data-air-carousel][data-air-enabled="true"]') === this.container ? el : undefined;
  }

  private bindInput(): void {
    const options = { signal: this.controller.signal };
    this.viewport.addEventListener('pointerdown', event => this.onDown(event), options);
    window.addEventListener('pointermove', event => this.onMove(event), { ...options, passive: false });
    window.addEventListener('pointerup', event => this.onUp(event), options);
    window.addEventListener('pointercancel', event => this.onUp(event, true), options);
    this.viewport.addEventListener('dragstart', event => {
      if (this.own(event) && this.settings.input !== false) event.preventDefault();
    }, options);
    this.container.addEventListener('click', event => {
      const el = this.own(event);
      if (!el) return;
      if (event.detail !== 0 && performance.now() < this.clickBlockedUntil) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      const index = Number((el.closest('[data-air-index]') as HTMLElement | null)?.dataset.airIndex);
      this.emit('click', { event, slide: this.items[index] });
    }, { ...options, capture: true });
    this.container.addEventListener('keydown', event => this.onKey(event), options);
  }

  private onDown(event: PointerEvent): void {
    const el = this.own(event);
    if (el && event.button === 0) this.clickBlockedUntil = 0;
    if (!el || this.drag || this.settings.input === false || this.settings.enabled === false
      || this.pages.length < 2 || event.button !== 0 || event.defaultPrevented
      || el.closest('input,textarea,select,[contenteditable],[data-air-carousel-ignore],[data-air-panzoom-active]')) return;
    this.drag = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      origin: this.position, startedAt: performance.now(), active: false, samples: [], originEl: el,
    };
  }

  private onMove(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.id !== event.pointerId) return;
    if (drag.originEl.closest('[data-air-panzoom-active]')) {
      this.onUp(event, true);
      return;
    }
    const receivedAt = performance.now();
    const x = event.clientX - drag.x;
    const y = event.clientY - drag.y;
    const main = this.axis === 'x' ? x : y;
    const cross = this.axis === 'x' ? y : x;
    if (!drag.active) {
      if (Math.hypot(x, y) < 6) return;
      if (Math.abs(cross) > Math.abs(main) || event.defaultPrevented) {
        this.drag = undefined;
        return;
      }
      this.stopMotion();
      drag.origin = this.position;
      // Vertical free dragging starts where the gesture locks to the axis.
      drag.lockOnly = this.axis === 'y' && this.value(this.settings.dragFree, false);
      if (drag.lockOnly) {
        drag.origin += main;
        drag.release = { position: this.position };
      }
      drag.active = true;
      this.viewport.setPointerCapture(event.pointerId);
      this.emit('dragStart', { event, position: this.position });
    } else {
      drag.lockOnly = false;
    }
    if (event.cancelable) event.preventDefault();
    const position = drag.origin - main * this.sign;
    const time = event.timeStamp;
    if (drag.samples.length === 0) {
      drag.samples.push({ position: drag.origin, time: time - 16, receivedAt: drag.startedAt });
    }
    drag.samples = drag.samples.filter(sample => time - sample.time <= 105 || receivedAt - sample.receivedAt <= 105);
    drag.samples.push({ position, time, receivedAt });
    if (!drag.lockOnly) {
      if (drag.release) this.queueReleasePosition(drag, drag.release);
      this.renderPosition(this.withResistance(position));
    }
  }

  private onUp(event: PointerEvent, canceled = false): void {
    const drag = this.drag;
    if (!drag || drag.id !== event.pointerId) return;
    const receivedAt = performance.now();
    this.drag = undefined;
    if (!drag.active) return;
    if (this.viewport.hasPointerCapture(event.pointerId)) this.viewport.releasePointerCapture(event.pointerId);
    this.clickBlockedUntil = performance.now() + 120;
    this.emit('dragEnd', { event, canceled });
    if (this.destroyed || this.settings.enabled === false || !this.pages.length) return;
    if (canceled) {
      this.cancelDrag();
      return;
    }
    if (this.value(this.settings.dragFree, false)) {
      this.coast(drag, receivedAt);
      return;
    }
    const time = event.timeStamp;
    const last = drag.samples.at(-1);
    const samples = last ? drag.samples.filter(sample => last.time - sample.time <= 105) : [];
    const first = samples.find(sample => time - sample.time < 100);
    const velocity = first && last
      ? clamp((last.position - first.position) / Math.max(16, time - first.time), -3, 3) : 0;
    const direction = Math.abs(velocity) > 0.17 ? Math.sign(velocity) : 0;
    const position = this.bound(direction ? this.estimateReleasePosition(samples, time) : this.position);
    const cycle = this.isInfinite ? Math.floor(position / this.cycle) : 0;
    const page = this.centerValue ? this.getPageFromPosition(position).page
      : this.pageAtLeadingEdge(position) + cycle * this.pages.length;
    const index = page + direction;
    const to = this.normalize(index);
    const destination = this.pages[to];
    if (!destination) return;
    const turn = this.isInfinite ? Math.floor(index / this.pages.length) : 0;
    const target = destination.position + turn * this.cycle;
    this.move(to, target, { transition: 'slide', velocity, reason: 'drag' });
  }

  private onKey(event: KeyboardEvent): void {
    const el = this.own(event);
    if (!el || event.defaultPrevented || this.settings.input === false || this.settings.enabled === false
      || this.pages.length < 2 || event.altKey || event.ctrlKey || event.metaKey
      || el.closest('input,textarea,select,[contenteditable]')) return;
    const previous = this.axis === 'y' ? 'ArrowUp' : this.rtl ? 'ArrowRight' : 'ArrowLeft';
    const next = this.axis === 'y' ? 'ArrowDown' : this.rtl ? 'ArrowLeft' : 'ArrowRight';
    if (![previous, next, 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const options = { reason: 'keyboard' } as const;
    if (event.key === previous) this.slidePrev(options);
    else if (event.key === next) this.slideNext(options);
    else this.slideTo(event.key === 'Home' ? 0 : this.pages.length - 1, options);
    if (el.hasAttribute('data-air-dot')) this.controls?.focusDot();
  }
}
