import { AirCarousel, type AirCarouselOptions, type AirCarouselSlide } from './carousel.js';
import { icon } from './icons.js';
import { AirThumbnailMotion, observeThumbnailImages } from './thumbnail-motion.js';

type Template = string | (() => string | HTMLElement);

export interface AirCarouselNavigationOptions {
  previousTemplate?: Template;
  nextTemplate?: Template;
  className?: string;
}

export interface AirCarouselDotsOptions {
  minCount?: number;
  maxCount?: number;
  dynamicFrom?: number | false;
  template?: (page: number) => string | HTMLElement;
  className?: string;
}

export interface AirCarouselAutoplayOptions {
  autoStart?: boolean;
  pauseOnHover?: boolean;
  timeout?: number;
  showProgress?: boolean;
  showButton?: boolean;
  progressParent?: HTMLElement | (() => HTMLElement | null);
  on?: Partial<Record<'set' | 'pause' | 'resume' | 'stop', (event: Event) => void>>;
}

export interface AirCarouselThumbnailsOptions {
  type?: 'modern' | 'classic';
  minCount?: number;
  parent?: HTMLElement | (() => HTMLElement | null);
  className?: string;
  template?: (slide: AirCarouselSlide, label: string) => string | HTMLElement;
  carousel?: Omit<Partial<AirCarouselOptions>, 'slides' | 'thumbnails' | 'sync'>;
}

export interface AirCarouselSyncOptions {
  target?: AirCarousel;
  nav?: AirCarousel;
  friction?: number;
}

export interface AirCarouselControlOptions {
  navigation?: boolean | AirCarouselNavigationOptions;
  dots?: boolean | AirCarouselDotsOptions;
  autoplay?: boolean | AirCarouselAutoplayOptions;
  thumbnails?: 'modern' | 'classic' | boolean | AirCarouselThumbnailsOptions;
  sync?: false | AirCarouselSyncOptions;
}

function button(name: string, template?: string | HTMLElement): HTMLButtonElement {
  const control = document.createElement('button');
  control.type = 'button';
  control.setAttribute('aria-label', name);
  if (typeof template === 'string') control.innerHTML = template;
  else if (template) control.append(template);
  return control;
}

function region(className: string): HTMLDivElement {
  const el = document.createElement('div');
  el.className = className;
  return el;
}

function thumbnailSource(slide: AirCarouselSlide): string | undefined {
  const el = slide.el ?? slide.data.el;
  return slide.data.thumbnail ?? el?.dataset.thumbSrc ?? el?.dataset.thumbnail
    ?? el?.querySelector('img')?.dataset.lazySrc ?? el?.querySelector('img')?.getAttribute('src') ?? undefined;
}

function thumbnail(slide: AirCarouselSlide, label: string, lazy: boolean,
  template?: AirCarouselThumbnailsOptions['template']): HTMLButtonElement {
  const name = slide.data.thumbnailLabel ?? label;
  const control = button(name, template?.(slide, name));
  if (template) return control;
  const src = thumbnailSource(slide);
  if (!src) {
    control.textContent = String(slide.index + 1);
    return control;
  }
  const image = document.createElement('img');
  image.alt = '';
  image.draggable = false;
  if (lazy) image.dataset.lazySrc = src;
  else image.dataset.thumbSource = src;
  control.append(image);
  return control;
}

const resolve = (template?: Template) => typeof template === 'function' ? template() : template;
const pageText = (template: string, index: number) => template.replace('{page}', String(index + 1));

export class AirCarouselControls {
  private navigation?: HTMLDivElement;
  private previous?: HTMLButtonElement;
  private next?: HTMLButtonElement;
  private pagination?: HTMLDivElement;
  private dots: HTMLButtonElement[] = [];
  private thumbnails?: HTMLDivElement;
  private thumbnailSlides: readonly AirCarouselSlide[] = [];
  private thumbButtons: HTMLButtonElement[] = [];
  private thumbCarousel?: AirCarousel;
  private stopSync?: () => void;
  private thumbMotion?: AirThumbnailMotion;
  private thumbImages?: IntersectionObserver;

  constructor(private carousel: AirCarousel) {
    const config = carousel.settings.sync;
    if (config && config.target) this.stopSync = carousel.sync(config.target, { friction: config.friction });
    else if (config && config.nav) this.stopSync = carousel.sync(config.nav, { nav: true, friction: config.friction });
  }

  refresh(): void {
    const { carousel } = this;
    if (carousel.settings.controls === false) return;
    const count = carousel.pages.length;
    const { navigation, dots, thumbnails } = carousel.settings;
    if (navigation !== false && count > 1) this.makeNavigation(navigation);
    else {
      this.navigation?.remove();
      this.navigation = this.previous = this.next = undefined;
    }
    const dotOptions = typeof dots === 'object' ? dots : {};
    if (dots !== false && count >= (dotOptions.minCount ?? 2) && count <= (dotOptions.maxCount ?? Infinity)) {
      if (this.dots.length !== count) this.makeDots(count, dotOptions);
    } else {
      this.pagination?.remove();
      this.pagination = undefined;
      this.dots = [];
    }
    if (thumbnails) {
      const settings: AirCarouselThumbnailsOptions = typeof thumbnails === 'object' ? thumbnails
        : { type: thumbnails === true ? 'modern' : thumbnails };
      const count = settings.template ? carousel.slides.length : carousel.slides.filter(slide => thumbnailSource(slide)).length;
      if (count >= (settings.minCount ?? 2)) this.makeThumbnails(settings);
      else this.removeThumbnails();
    }
    this.update();
  }

  update(): void {
    const { carousel } = this;
    const focused = document.activeElement;
    const dotWasFocused = this.dots.some(dot => dot === focused);
    if (this.previous) this.previous.disabled = !carousel.isInfinite && carousel.page === 0;
    if (this.next) this.next.disabled = !carousel.isInfinite && carousel.page === carousel.pages.length - 1;
    const focusedArrowDisabled = (focused === this.previous && this.previous?.disabled)
      || (focused === this.next && this.next?.disabled);
    const options = typeof carousel.settings.dots === 'object' ? carousel.settings.dots : {};
    const dynamic = options.dynamicFrom !== false && this.dots.length >= (options.dynamicFrom ?? 11);
    const first = Math.max(0, Math.min(this.dots.length - 7, carousel.page - 3));
    for (const [index, dot] of this.dots.entries()) {
      const selected = index === carousel.page;
      dot.hidden = dynamic && (index < first || index > first + 6);
      dot.tabIndex = selected ? 0 : -1;
      dot.setAttribute('aria-current', selected ? 'true' : 'false');
      dot.toggleAttribute('data-small', dynamic && (index === first && first > 0
        || index === first + 6 && first + 6 < this.dots.length - 1));
    }
    if (focusedArrowDisabled) {
      const target = this.dots[carousel.page] ?? carousel.container;
      if (target === carousel.container && !target.hasAttribute('tabindex')) target.tabIndex = -1;
      target.focus({ preventScroll: true });
    } else if (dotWasFocused) this.focusDot();
    this.updateThumbs();
  }

  focusDot(): void { this.dots[this.carousel.page]?.focus({ preventScroll: true }); }

  destroy(): void {
    this.navigation?.remove();
    this.pagination?.remove();
    this.removeThumbnails();
    this.stopSync?.();
  }

  private makeNavigation(options: boolean | AirCarouselNavigationOptions = true): void {
    if (this.navigation) return;
    const { carousel } = this;
    const config = typeof options === 'object' ? options : {};
    this.navigation = region(`air-carousel__navigation ${config.className ?? ''}`);
    const indicator = `<span class="air-carousel__direction" aria-hidden="true">${icon('next')}</span>`;
    this.previous = button(carousel.l10n.previous, resolve(config.previousTemplate) ?? indicator);
    this.next = button(carousel.l10n.next, resolve(config.nextTemplate) ?? indicator);
    this.previous.dataset.airPrevious = '';
    this.next.dataset.airNext = '';
    this.previous.addEventListener('click', () => carousel.slidePrev({ reason: 'navigation' }));
    this.next.addEventListener('click', () => carousel.slideNext({ reason: 'navigation' }));
    this.navigation.append(this.previous, this.next);
    carousel.container.append(this.navigation);
  }

  private makeDots(count: number, options: AirCarouselDotsOptions): void {
    const { carousel } = this;
    const restoreFocus = this.pagination?.contains(document.activeElement);
    this.pagination?.remove();
    this.pagination = region(`air-carousel__dots ${options.className ?? ''}`);
    this.dots = Array.from({ length: count }, (_, index) => {
      const control = button(pageText(carousel.l10n.page, index), options.template?.(index));
      control.dataset.airDot = String(index);
      if (!options.template) control.append(document.createElement('i'));
      control.addEventListener('click', () => carousel.slideTo(index, { reason: 'dots' }));
      return control;
    });
    this.pagination.append(...this.dots);
    carousel.container.append(this.pagination);
    if (restoreFocus) this.focusDot();
  }

  private makeThumbnails(settings: AirCarouselThumbnailsOptions): void {
    const { carousel } = this;
    const type = settings.type ?? 'modern';
    if (this.thumbnailSlides.length === carousel.slides.length
      && this.thumbnailSlides.every((slide, index) => slide === carousel.slides[index])) return;
    this.removeThumbnails();
    this.thumbnailSlides = [...carousel.slides];
    this.thumbnails = region(`air-carousel__thumbnails air-carousel__thumbnails--${type} ${settings.className ?? ''}`);
    this.thumbnails.setAttribute('aria-label', carousel.l10n.thumbnails);
    const parent = typeof settings.parent === 'function' ? settings.parent() : settings.parent;
    (parent ?? carousel.container).append(this.thumbnails);
    if (type === 'classic') {
      this.thumbCarousel = new AirCarousel(this.thumbnails, {
        slides: carousel.slides.map(slide => ({
          render: () => thumbnail(slide, pageText(carousel.l10n.page, carousel.getPageForSlide(slide.index)), true, settings.template),
        })),
        initialSlide: carousel.activeSlide?.index,
        slidesPerPage: 1,
        infinite: false,
        fill: false,
        controls: false,
        transition: 'slide',
        preload: 1,
        ...settings.carousel,
      });
      this.thumbCarousel.sync(carousel);
      this.thumbCarousel.addEventListener('createSlide', event => {
        const slide = (event as CustomEvent<AirCarouselSlide>).detail;
        this.setThumbCurrent(slide.el?.querySelector('button') ?? undefined, slide.index);
      });
    } else {
      this.thumbButtons = carousel.slides.map(slide => {
        const control = thumbnail(slide, pageText(carousel.l10n.page, carousel.getPageForSlide(slide.index)), false, settings.template);
        control.addEventListener('click', () => {
          carousel.slideTo(carousel.getPageForSlide(slide.index), { reason: 'thumbs' });
        });
        return control;
      });
      this.thumbnails.append(...this.thumbButtons);
      this.thumbnails.dir = carousel.rtl ? 'rtl' : 'ltr';
      this.thumbMotion = new AirThumbnailMotion(carousel, this.thumbnails, this.thumbButtons);
      this.thumbImages = observeThumbnailImages(this.thumbnails);
    }
  }

  private setThumbCurrent(control: HTMLButtonElement | undefined, index: number): void {
    if (!control) return;
    const active = this.carousel.pages[this.carousel.page]?.slides.some(slide => slide.index === index);
    control.setAttribute('aria-current', active ? 'true' : 'false');
  }

  private updateThumbs(): void {
    if (!this.thumbnails) return;
    if (this.thumbCarousel) {
      for (const slide of this.thumbCarousel.slides) {
        this.setThumbCurrent(slide.el?.querySelector('button') ?? undefined, slide.index);
      }
      return;
    }
    for (const [index, control] of this.thumbButtons.entries()) this.setThumbCurrent(control, index);
    this.paintThumbnails();
  }

  paintThumbnails(): void {
    this.thumbMotion?.update();
  }

  private removeThumbnails(): void {
    this.thumbImages?.disconnect();
    this.thumbImages = undefined;
    this.thumbMotion = undefined;
    this.thumbCarousel?.destroy();
    this.thumbnails?.remove();
    this.thumbCarousel = undefined;
    this.thumbnails = undefined;
    this.thumbnailSlides = [];
    this.thumbButtons = [];
  }
}

type AutoplayHold = 'manual' | 'hover' | 'hidden' | 'focus' | 'drag' | 'move';

export class AirCarouselAutoplay extends EventTarget {
  private timer?: number;
  private started = 0;
  private remaining: number;
  private wantPlay = false;
  private holds = new Set<AutoplayHold>();
  private controller = new AbortController();
  private control?: HTMLButtonElement;
  private progress?: HTMLDivElement;
  private meter?: HTMLDivElement;
  private duration: number;

  constructor(private carousel: AirCarousel, options: true | AirCarouselAutoplayOptions) {
    super();
    const settings = options === true ? {} : options;
    this.duration = Math.max(50, settings.timeout ?? 3000);
    this.remaining = this.duration;
    const eventOptions = { signal: this.controller.signal };
    for (const [name, handler] of Object.entries(settings.on ?? {})) {
      this.addEventListener(name, handler, eventOptions);
    }
    if (settings.showProgress !== false) {
      this.progress = region('air-carousel__progress');
      this.progress.setAttribute('aria-hidden', 'true');
      this.meter = region('air-carousel__meter');
      this.progress.append(this.meter);
      const parent = typeof settings.progressParent === 'function' ? settings.progressParent() : settings.progressParent;
      (parent ?? carousel.container).append(this.progress);
    }
    if (settings.showButton !== false) {
      this.control = button(carousel.l10n.play);
      this.control.className = 'air-carousel__autoplay';
      this.control.addEventListener('click', () => {
        if (!this.wantPlay) this.start();
        else this.hold('manual', !this.holds.has('manual'));
      }, eventOptions);
      carousel.container.append(this.control);
    }
    if (settings.pauseOnHover !== false) {
      carousel.viewport.addEventListener('pointerenter', event => {
        if (event.pointerType === 'mouse') this.hold('hover', true);
      }, eventOptions);
      carousel.viewport.addEventListener('pointerleave', () => this.hold('hover', false), eventOptions);
    }
    carousel.viewport.addEventListener('focusin', () => this.hold('focus', true), eventOptions);
    carousel.viewport.addEventListener('focusout', event => {
      if (!carousel.viewport.contains(event.relatedTarget as Node | null)) this.hold('focus', false);
    }, eventOptions);
    document.addEventListener('visibilitychange', () => this.hold('hidden', document.hidden), eventOptions);
    carousel.addEventListener('dragStart', () => this.hold('drag', true), eventOptions);
    carousel.addEventListener('change', () => {
      this.hold('move', true);
      this.remaining = this.duration;
      this.update();
    }, eventOptions);
    carousel.addEventListener('settle', () => {
      this.hold('drag', false);
      this.hold('move', false);
    }, eventOptions);
    if (document.hidden) this.holds.add('hidden');
    if (settings.autoStart !== false) this.start();
    else this.update();
  }

  get isActive(): boolean { return this.wantPlay; }
  get isPlaying(): boolean { return this.timer !== undefined; }
  get progressValue(): number {
    return Math.max(0, Math.min(1, 1 - (this.remaining - (this.isPlaying ? performance.now() - this.started : 0)) / this.duration));
  }

  start(): void {
    if (this.wantPlay || this.carousel.pages.length < 2) return;
    this.wantPlay = true;
    this.remaining = this.duration;
    this.holds.delete('manual');
    this.schedule();
    this.update();
  }

  stop(): void {
    if (!this.wantPlay) return;
    this.resetTimer();
    this.wantPlay = false;
    this.remaining = this.duration;
    this.holds.delete('manual');
    this.dispatchEvent(new Event('stop'));
    this.update();
  }

  pause(): void { this.hold('manual', true); }
  resume(): void { this.hold('manual', false); }

  toggle(): void {
    if (this.wantPlay) this.stop();
    else this.start();
  }

  refresh(): void {
    if (this.carousel.pages.length < 2) this.stop();
    else if (this.wantPlay && !this.carousel.isMoving) {
      this.hold('drag', false);
      this.hold('move', false);
    }
    this.update();
  }

  destroy(): void {
    this.stop();
    this.controller.abort();
    this.control?.remove();
    this.progress?.remove();
  }

  private hold(reason: AutoplayHold, value: boolean): void {
    if (value) this.holds.add(reason);
    else this.holds.delete(reason);
    if (this.holds.size && this.isPlaying) {
      this.resetTimer();
      this.dispatchEvent(new Event('pause'));
    } else if (!this.holds.size && this.wantPlay && !this.isPlaying) {
      this.dispatchEvent(new Event('resume'));
      this.schedule();
    }
    this.update();
  }

  private resetTimer(): void {
    if (this.timer === undefined) return;
    clearTimeout(this.timer);
    this.timer = undefined;
    this.remaining = Math.max(0, this.remaining - (performance.now() - this.started));
  }

  private schedule(): void {
    if (this.holds.size || this.timer !== undefined) return;
    this.started = performance.now();
    this.timer = window.setTimeout(() => {
      this.timer = undefined;
      this.remaining = this.duration;
      if (!this.carousel.isInfinite && this.carousel.page >= this.carousel.pages.length - 1) {
        this.stop();
      } else {
        this.carousel.slideNext({ reason: 'autoplay' });
      }
    }, this.remaining);
    this.dispatchEvent(new Event('set'));
  }

  private update(): void {
    const playing = this.wantPlay && !this.holds.has('manual');
    if (this.control) {
      this.control.hidden = this.carousel.pages.length < 2;
      this.control.innerHTML = icon(playing ? 'pause' : 'play');
      this.control.setAttribute('aria-label', playing ? this.carousel.l10n.pause : this.carousel.l10n.play);
    }
    if (!this.meter || !this.progress) return;
    this.progress.hidden = !this.wantPlay;
    this.meter.style.transition = 'none';
    this.meter.style.transform = `scaleX(${this.progressValue})`;
    if (!this.isPlaying) return;
    this.meter.getBoundingClientRect();
    this.meter.style.transition = `transform ${Math.max(0, this.remaining - (performance.now() - this.started))}ms linear`;
    this.meter.style.transform = 'scaleX(1)';
  }
}
