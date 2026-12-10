import {
  clamp, equalTransforms, initialTransform, interpolateTransform, matrix,
  preserveOrigin, projectedSize, tolerance,
} from './panzoom-geometry.js';
import type {
  AirPanzoomBounds, AirPanzoomMetrics, AirPanzoomPoint, AirPanzoomState,
} from './panzoom-geometry.js';
import { AirPanzoomInput } from './panzoom-input.js';
import { AirPanzoomPins, AirPanzoomToolbar } from './panzoom-plugins.js';
import type { AirPanzoomToolbarOptions } from './panzoom-plugins.js';

export type {
  AirPanzoomBounds, AirPanzoomMetrics, AirPanzoomPoint, AirPanzoomRange, AirPanzoomSize, AirPanzoomState,
} from './panzoom-geometry.js';
export { AirPanzoomPins, AirPanzoomToolbar } from './panzoom-plugins.js';
export type { AirPanzoomToolbarOptions, AirPanzoomToolbarItem } from './panzoom-plugins.js';

export type AirPanzoomZoomLevel = 'fit' | 'full' | 'cover' | 'max' | 'next';
export type AirPanzoomClick = 'toggleZoom' | 'toggleCover' | 'toggleMax' | 'zoomToFit' | 'zoomToMax' | 'iterateZoom';
export type AirPanzoomAction = AirPanzoomClick | 'zoomIn' | 'zoomOut' | 'zoomToFull' | 'zoomToCover' |
  'panLeft' | 'panRight' | 'panUp' | 'panDown' | 'rotateCCW' | 'rotateCW' | 'flipX' | 'flipY' |
  'fitX' | 'fitY' | 'reset' | 'toggleFS';
type Value<T, E = undefined> = T | ((instance: AirPanzoom, event: E) => T);

export interface AirPanzoomEventMap {
  init: undefined;
  beforeLoad: undefined;
  afterLoad: Event | undefined;
  error: Event | undefined;
  ready: undefined;
  click: MouseEvent;
  dblClick: MouseEvent;
  wheel: WheelEvent;
  refresh: AirPanzoomMetrics;
  touchStart: PointerEvent;
  touchMove: PointerEvent;
  touchEnd: PointerEvent;
  decel: AirPanzoomPoint;
  mouseMove: MouseEvent;
  startAnimation: AirPanzoomState;
  endAnimation: AirPanzoomState;
  beforeTransform: AirPanzoomState;
  afterTransform: AirPanzoomState;
  enterFS: undefined;
  exitFS: undefined;
  destroy: undefined;
}

type EventName = keyof AirPanzoomEventMap;
type Listener<K extends EventName> = (instance: AirPanzoom, detail: AirPanzoomEventMap[K]) => void;
type AnyListener = (instance: AirPanzoom, event: EventName, detail: AirPanzoomEventMap[EventName]) => void;
export type AirPanzoomPlugin = (instance: AirPanzoom) => void | (() => void);
export type AirPanzoomClasses = Partial<Record<
  'content' | 'isLoading' | 'canZoomIn' | 'canZoomOut' | 'isDraggable' | 'isDragging' | 'inFullscreen' | 'htmlHasFullscreen',
  string
>>;

export interface AirPanzoomOptions {
  content?: HTMLElement | ((viewport: HTMLElement) => HTMLElement | null);
  fit?: 'contain' | 'external';
  input?: boolean;
  observe?: boolean;
  keyboard?: boolean;
  width?: Value<number | 'auto'>;
  height?: Value<number | 'auto'>;
  minScale?: Value<number>;
  maxScale?: Value<number>;
  zoom?: Value<boolean>;
  friction?: number;
  dragFriction?: number;
  decelFriction?: number;
  dragMinThreshold?: number;
  maxVelocity?: Value<number>;
  bounce?: boolean;
  rubberband?: boolean;
  bounds?: 'auto' | ((instance: AirPanzoom, state: AirPanzoomState) => AirPanzoomBounds);
  infinite?: boolean | 'x' | 'y';
  lockAxis?: false | 'x' | 'y' | 'xy';
  panOnlyZoomed?: Value<boolean | 'auto', PointerEvent | undefined>;
  panMode?: 'drag' | 'mousemove';
  mouseMoveFactor?: number;
  mouseMoveFriction?: number;
  touch?: Value<boolean, PointerEvent | undefined>;
  drag?: Value<boolean, PointerEvent | undefined>;
  pinchToZoom?: Value<boolean, PointerEvent | undefined>;
  wheel?: Value<false | 'zoom' | 'pan', WheelEvent>;
  wheelLimit?: number;
  click?: Value<false | AirPanzoomClick, MouseEvent>;
  dblClick?: Value<false | AirPanzoomClick, MouseEvent>;
  transformParent?: boolean;
  spinner?: boolean;
  classes?: AirPanzoomClasses;
  toolbar?: boolean | AirPanzoomToolbarOptions;
  pins?: boolean;
  l10n?: Partial<Record<AirPanzoomAction, string>>;
  plugins?: AirPanzoomPlugin[];
  on?: { [K in EventName]?: Listener<K> } & { '*'?: AnyListener };
}

export interface AirPanzoomZoomOptions {
  friction?: number | 'auto';
  originX?: number;
  originY?: number;
  event?: MouseEvent;
}

export interface AirPanzoomPanOptions extends Partial<AirPanzoomState>, AirPanzoomZoomOptions {
  ignoreBounds?: boolean;
}

export interface AirPanzoomChange extends Omit<AirPanzoomPanOptions, 'x' | 'y'> {
  panX?: number;
  panY?: number;
  bounce?: boolean;
}

const fullscreen = new WeakMap<Document, AirPanzoom>();
const axes = ['x', 'y'] as const;
const emptyMetrics: AirPanzoomMetrics = {
  viewport: { width: 0, height: 0 }, content: { width: 0, height: 0 },
  original: { width: 0, height: 0 }, center: { x: 0, y: 0 },
};

function restoreStyles(element: HTMLElement, properties: string[]): () => void {
  const saved = properties.map(name => ({
    name, value: element.style.getPropertyValue(name), priority: element.style.getPropertyPriority(name),
  }));
  return () => {
    for (const { name, value, priority } of saved) element.style.setProperty(name, value, priority);
  };
}

function range(center: number, containerSize: number, contentSize: number) {
  return contentSize <= containerSize ? { min: 0, max: 0 } :
    { min: containerSize - center - contentSize / 2, max: contentSize / 2 - center };
}

function metricsChanged(previous: AirPanzoomMetrics, next: AirPanzoomMetrics): boolean {
  for (const key of ['viewport', 'content', 'original'] as const) {
    if (Math.abs(previous[key].width - next[key].width) > tolerance ||
      Math.abs(previous[key].height - next[key].height) > tolerance) return true;
  }
  return Math.abs(previous.center.x - next.center.x) > tolerance ||
    Math.abs(previous.center.y - next.center.y) > tolerance;
}

export class AirPanzoom {
  static defaults = {
    fit: 'contain', input: true, observe: true, keyboard: true, width: 'auto', height: 'auto',
    minScale: 1, maxScale: 2, zoom: true, friction: 0.25, dragFriction: 0.35,
    decelFriction: 0.05, dragMinThreshold: 3, maxVelocity: 75, bounce: true, rubberband: true,
    bounds: 'auto', infinite: false, lockAxis: false, panOnlyZoomed: 'auto', panMode: 'drag',
    mouseMoveFactor: 1, mouseMoveFriction: 0.12, touch: true, drag: true, pinchToZoom: true, wheel: 'zoom',
    wheelLimit: 7, click: 'toggleZoom', dblClick: false, transformParent: false, spinner: true,
  } satisfies AirPanzoomOptions as Required<Omit<AirPanzoomOptions,
    'content' | 'toolbar' | 'pins' | 'classes' | 'l10n' | 'plugins' | 'on'>>;

  readonly options: typeof AirPanzoom.defaults & AirPanzoomOptions;
  readonly content: HTMLElement;
  private readonly surface: HTMLElement;
  private readonly image: HTMLImageElement | null;
  private readonly caption: HTMLElement | null;
  private readonly input: AirPanzoomInput;
  private readonly lifecycle = new AbortController();
  private readonly callbacks = new Map<EventName, Set<(instance: AirPanzoom, detail: never) => void>>();
  private readonly wildcard = new Set<AnyListener>();
  private readonly cleanup: (() => void)[] = [];
  private readonly classState = new Map<HTMLElement, Map<string, boolean>>();
  private readonly view: Window;
  private readonly authoredSize: () => void;
  private current = { ...initialTransform };
  private destination = { ...initialTransform };
  private measurement = emptyMetrics;
  private observer?: ResizeObserver;
  private imageObserver?: MutationObserver;
  private resizeFrame = 0;
  private frame = 0;
  private animation?: (timestamp: number) => void;
  private flipFactors?: AirPanzoomPoint;
  private spinner?: HTMLElement;
  private fullscreenFocus?: HTMLElement;
  private fullscreenAbort?: AbortController;
  private fullscreenTabindex = false;
  private hadError = false;
  private phaseValue: 'init' | 'loading' | 'ready' | 'error' | 'destroyed' = 'init';

  constructor(readonly viewport: HTMLElement, options: AirPanzoomOptions = {}) {
    this.options = { ...AirPanzoom.defaults, ...options };
    const suppliedContent = typeof options.content === 'function' ? options.content(viewport) : options.content;
    const content = suppliedContent ?? viewport.querySelector<HTMLElement>('[data-air-panzoom-content]') ??
      viewport.firstElementChild;
    if (!(content instanceof HTMLElement) || content === viewport || !viewport.contains(content)) {
      throw new TypeError('AirPanzoom requires a content element inside the viewport.');
    }

    this.content = content;
    const surface = this.options.transformParent ? content.parentElement : content;
    this.surface = surface && surface !== viewport ? surface : content;
    this.image = content instanceof HTMLImageElement ? content : content instanceof HTMLPictureElement ?
      content.querySelector('img') : null;
    this.caption = viewport.querySelector(':scope > [data-air-panzoom-caption], :scope > .air-panzoom__caption');
    if (this.caption && this.options.fit === 'contain') this.ownClass(this.caption, 'air-panzoom__caption');
    this.view = viewport.ownerDocument.defaultView ?? window;
    this.input = new AirPanzoomInput(this, this.view);
    this.authoredSize = restoreStyles(content, ['width', 'height']);
    this.cleanup.push(restoreStyles(this.surface, ['transform', 'transform-origin', 'transition']));
    if (this.options.fit === 'contain') {
      this.ownClass(viewport, 'air-panzoom');
      this.ownClass(content, 'air-panzoom__content');
      if (this.surface !== content) this.ownClass(this.surface, 'air-panzoom__content');
      this.cleanup.push(this.authoredSize);
    }
    this.surface.style.transformOrigin = 'center center';
    this.surface.style.transition = 'none';
    this.toggleClass(content, 'content', true);

    for (const [event, listener] of Object.entries(options.on ?? {})) {
      if (event === '*') this.on('*', listener as AnyListener);
      else this.on(event as EventName, listener as Listener<EventName>);
    }
    const plugins = [...(options.plugins ?? [])];
    if (options.toolbar) plugins.push(AirPanzoomToolbar(options.toolbar === true ? {} : options.toolbar));
    if (options.pins) plugins.push(AirPanzoomPins());
    for (const plugin of plugins) {
      const detach = plugin(this);
      if (detach) this.cleanup.push(detach);
    }
    this.emit('init', undefined);
    if (this.phaseValue === 'destroyed') return;
    this.refresh();
    if (this.options.input) this.attachEvents();
    if (this.options.observe) this.attachObserver();
    this.watchImage();
  }

  get container(): HTMLElement { return this.viewport; }
  get state(): AirPanzoomState { return { ...this.current }; }
  get target(): AirPanzoomState { return { ...this.destination }; }
  get scale(): number { return this.current.scale; }
  get targetScale(): number { return this.destination.scale; }
  get isAnimating(): boolean { return Boolean(this.animation); }
  get isDragging(): boolean { return this.input.isDragging; }
  get isResting(): boolean { return !this.isAnimating && !this.isDragging; }
  get isFullscreen(): boolean { return fullscreen.get(this.viewport.ownerDocument) === this; }
  get phase() { return this.phaseValue; }
  get minScale(): number { return Math.max(tolerance, this.value(this.options.minScale)); }
  get fullScale(): number {
    const { content, original } = this.measurement;
    return Math.max(content.width ? original.width / content.width : 0,
      content.height ? original.height / content.height : 0) || 1;
  }
  get maxScale(): number {
    return this.value(this.options.zoom) ? Math.max(this.minScale, 1, this.fullScale * this.value(this.options.maxScale)) : 1;
  }
  get coverScale(): number {
    const projected = projectedSize(this.measurement.content, { ...this.destination, scale: 1 });
    return Math.max(1, this.axisScale('width', projected), this.axisScale('height', projected));
  }
  get containerRect(): AirPanzoomMetrics['viewport'] { return { ...this.measurement.viewport }; }
  get contentRect() {
    const { content, original } = this.measurement;
    return { ...content, fitWidth: content.width, fitHeight: content.height, fullWidth: original.width,
      fullHeight: original.height, ...projectedSize(content, this.current) };
  }

  value<T, E = undefined>(option: Value<T, E>, event?: E): T {
    return typeof option === 'function' ? (option as (instance: AirPanzoom, event: E) => T)(this, event as E) : option;
  }

  on<K extends EventName>(event: K, callback: Listener<K>): this;
  on(event: '*', callback: AnyListener): this;
  on(event: EventName | '*', callback: ((instance: AirPanzoom, detail: never) => void) | AnyListener): this {
    if (event === '*') this.wildcard.add(callback as AnyListener);
    else {
      const listeners = this.callbacks.get(event) ?? new Set();
      listeners.add(callback as (instance: AirPanzoom, detail: never) => void);
      this.callbacks.set(event, listeners);
    }
    return this;
  }

  off<K extends EventName>(event: K, callback: Listener<K>): this;
  off(event: '*', callback: AnyListener): this;
  off(event: EventName | '*', callback: ((instance: AirPanzoom, detail: never) => void) | AnyListener): this {
    if (event === '*') this.wildcard.delete(callback as AnyListener);
    else this.callbacks.get(event)?.delete(callback as (instance: AirPanzoom, detail: never) => void);
    return this;
  }

  emit<K extends EventName>(event: K, detail: AirPanzoomEventMap[K]): void {
    if (this.phaseValue === 'destroyed' && event !== 'destroy') return;
    for (const callback of [...(this.callbacks.get(event) ?? [])]) callback(this, detail as never);
    for (const callback of [...this.wildcard]) callback(this, event, detail);
  }

  getMetrics(): AirPanzoomMetrics {
    const { viewport, content, original, center } = this.measurement;
    return { viewport: { ...viewport }, content: { ...content }, original: { ...original }, center: { ...center } };
  }

  getMatrix(source?: AirPanzoomState | DOMMatrix2DInit | number[]): DOMMatrix {
    if (!source) return matrix(this.current, this.flipFactors);
    if (Array.isArray(source)) return new DOMMatrix(source);
    return 'scale' in source && 'angle' in source ? matrix(source) : DOMMatrix.fromMatrix(source);
  }

  getBounds(state = this.current): AirPanzoomBounds {
    const { bounds, infinite } = this.options;
    const { viewport, content, center } = this.measurement;
    const size = projectedSize(content, state);
    const ranges = bounds === 'auto' ? {
      x: range(center.x, viewport.width, size.width),
      y: range(center.y, viewport.height, size.height),
    } : bounds(this, state);
    return {
      x: infinite === true || infinite === 'x' ? { min: -Infinity, max: Infinity } : { ...ranges.x },
      y: infinite === true || infinite === 'y' ? { min: -Infinity, max: Infinity } : { ...ranges.y },
    };
  }

  limit(state: AirPanzoomState, soften = false): AirPanzoomState {
    const result = { ...state };
    const bounds = this.getBounds(result);
    const { viewport } = this.measurement;
    for (const axis of axes) {
      const range = bounds[axis];
      const edge = clamp(result[axis], range.min, range.max);
      const excess = result[axis] - edge;
      const length = axis === 'x' ? viewport.width : viewport.height;
      result[axis] = soften && length ? edge + excess * 0.4 / (1 + Math.abs(excess) / length) : edge;
    }
    return result;
  }

  origin(clientX: number, clientY: number): AirPanzoomPoint {
    const rect = this.viewport.getBoundingClientRect();
    const { center } = this.measurement;
    return { x: clientX - rect.left - this.viewport.clientLeft - center.x,
      y: clientY - rect.top - this.viewport.clientTop - center.y };
  }

  contentToViewport(point: AirPanzoomPoint, state?: AirPanzoomState): AirPanzoomPoint {
    const { content, center } = this.measurement;
    const result = this.getMatrix(state).transformPoint({ x: point.x - content.width / 2, y: point.y - content.height / 2 });
    return { x: result.x + center.x, y: result.y + center.y };
  }

  viewportToContent(point: AirPanzoomPoint, state?: AirPanzoomState): AirPanzoomPoint {
    const { content, center } = this.measurement;
    const result = this.getMatrix(state).inverse().transformPoint({ x: point.x - center.x, y: point.y - center.y });
    return { x: result.x + content.width / 2, y: result.y + content.height / 2 };
  }

  setTransform(transform: Partial<AirPanzoomState>): void {
    if (this.phaseValue === 'destroyed') return;
    this.stop('current');
    const state = { ...this.current, ...transform };
    state.scale = Math.max(tolerance, state.scale);
    const frozenFlip = state.flipX === this.current.flipX && state.flipY === this.current.flipY ? this.flipFactors : undefined;
    this.destination = state;
    this.paint(state, frozenFlip);
  }

  panTo(options: AirPanzoomPanOptions = {}): void {
    const { x, y, angle, scale, flipX, flipY, friction, ignoreBounds } = options;
    const before = this.destination;
    let next = { ...before, angle: angle ?? before.angle, flipX: flipX ?? before.flipX, flipY: flipY ?? before.flipY,
      scale: this.limitScale(scale ?? before.scale) };
    if (options.event || options.originX !== undefined || options.originY !== undefined) {
      next = preserveOrigin(before, next, this.zoomOrigin(options));
    }
    next = { ...next, x: x ?? next.x, y: y ?? next.y };
    this.animateTo(ignoreBounds ? next : this.limit(next), friction);
  }

  applyChange(options: AirPanzoomChange = {}): void {
    const { panX = 0, panY = 0, scale = 1, angle = 0, flipX = false, flipY = false } = options;
    const before = this.destination;
    const next = preserveOrigin(before, {
      ...before, scale: this.limitScale(before.scale * scale), angle: before.angle + angle,
      flipX: before.flipX !== flipX, flipY: before.flipY !== flipY,
    }, this.zoomOrigin(options));
    next.x += panX;
    next.y += panY;
    const target = options.ignoreBounds ? next : this.limit(next);
    this.animateTo(target, options.friction, options.bounce ? this.edgeOvershoot(next, target) : undefined);
  }

  canZoomIn(): boolean { return this.value(this.options.zoom) && this.targetScale < this.maxScale - tolerance; }
  canZoomOut(): boolean { return this.value(this.options.zoom) && this.targetScale > this.minScale + tolerance; }
  zoomIn(scale = 1.5, options?: AirPanzoomZoomOptions): void { this.zoomTo(this.targetScale * scale, options); }
  zoomOut(scale = 1.5, options?: AirPanzoomZoomOptions): void { this.zoomTo(this.targetScale / scale, options); }
  zoomToFit(options?: AirPanzoomZoomOptions): void { this.zoomTo('fit', options); }
  zoomToCover(options?: AirPanzoomZoomOptions): void { this.zoomTo('cover', options); }
  zoomToFull(options?: AirPanzoomZoomOptions): void { this.zoomTo('full', options); }
  zoomToMax(options?: AirPanzoomZoomOptions): void { this.zoomTo('max', options); }
  iterateZoom(options?: AirPanzoomZoomOptions): void { this.zoomTo('next', options); }
  toggleZoom(options?: AirPanzoomZoomOptions): void { this.toggleLevel('full', options); }
  toggleCover(options?: AirPanzoomZoomOptions): void { this.toggleLevel('cover', options); }
  toggleMax(options?: AirPanzoomZoomOptions): void { this.toggleLevel('max', options); }
  fitX(options?: AirPanzoomZoomOptions): void { this.zoomTo(this.axisScale('width'), options, true); }
  fitY(options?: AirPanzoomZoomOptions): void { this.zoomTo(this.axisScale('height'), options, true); }
  rotateCW(): void { this.applyChange({ angle: 90 }); }
  rotateCCW(): void { this.applyChange({ angle: -90 }); }
  flipX(): void { this.applyChange({ flipX: true }); }
  flipY(): void { this.applyChange({ flipY: true }); }
  reset(friction?: number): void { this.animateTo({ ...initialTransform, scale: this.limitScale(1) }, friction); }

  zoomTo(level: number | AirPanzoomZoomLevel = 'fit', options: AirPanzoomZoomOptions = {}, axis = false): void {
    if (!this.value(this.options.zoom)) return;
    const levels = { fit: 1, full: this.fullScale, cover: this.coverScale, max: this.maxScale };
    const nextLevel = [levels.fit, levels.full, levels.max].find(scale => scale <= this.maxScale &&
      scale > this.targetScale + tolerance) ?? levels.fit;
    const scale = typeof level === 'number' ? level : level === 'next' ? nextLevel : levels[level];
    const next = preserveOrigin(this.destination, {
      ...this.destination, scale: axis ? Math.max(tolerance, scale) : this.limitScale(scale),
    }, this.zoomOrigin(options));
    this.animateTo(this.limit(next), options.friction);
  }

  private toggleLevel(level: 'full' | 'cover' | 'max', options?: AirPanzoomZoomOptions): void {
    const target = level === 'full' ? this.fullScale : level === 'cover' ? this.coverScale : this.maxScale;
    this.zoomTo(this.targetScale >= this.limitScale(target) - tolerance ? 'fit' : level, options);
  }

  limitScale(value: number): number {
    return this.value(this.options.zoom) ? clamp(value, this.minScale, this.maxScale) : 1;
  }

  private axisScale(dimension: 'width' | 'height', size = this.measurement.content): number {
    const available = this.measurement.viewport[dimension];
    const length = size[dimension];
    return available && length ? available / length : 1;
  }

  private zoomOrigin(options: AirPanzoomZoomOptions): AirPanzoomPoint {
    const { event, originX, originY } = options;
    const point = event ? this.origin(event.clientX, event.clientY) : { x: 0, y: 0 };
    return { x: originX ?? point.x, y: originY ?? point.y };
  }

  panWithMouse(event: MouseEvent, friction = this.options.mouseMoveFriction): void {
    const { x, y } = this.getBounds(this.destination);
    const { viewport, center } = this.measurement;
    const point = this.origin(event.clientX, event.clientY);
    const factor = this.options.mouseMoveFactor;
    const position = (coordinate: number, length: number, range: typeof x) => {
      if (!Number.isFinite(range.min) || !Number.isFinite(range.max) || !length) return 0;
      const progress = clamp(0.5 + (coordinate / length - 0.5) * factor, 0, 1);
      return range.max - (range.max - range.min) * progress;
    };
    this.panTo({ x: position(point.x + center.x, viewport.width, x),
      y: position(point.y + center.y, viewport.height, y), friction });
  }

  zoomWithWheel(event: WheelEvent): void { this.input.zoomWithWheel(event); }

  perform(action: AirPanzoomAction, options?: AirPanzoomZoomOptions): void {
    const movement = { panLeft: { panX: -48 }, panRight: { panX: 48 }, panUp: { panY: -48 }, panDown: { panY: 48 } };
    switch (action) {
      case 'panLeft': case 'panRight': case 'panUp': case 'panDown':
        this.applyChange(movement[action]); break;
      case 'zoomIn': case 'zoomOut':
        this[action](undefined, options); break;
      case 'reset':
        this.reset(typeof options?.friction === 'number' ? options.friction : undefined); break;
      default:
        this[action](options);
    }
  }

  actionAvailable(action: AirPanzoomAction): boolean {
    if (action === 'zoomIn') return this.canZoomIn();
    if (action === 'zoomOut') return this.canZoomOut();
    const { x, y } = this.getBounds(this.destination);
    const available: Partial<Record<AirPanzoomAction, boolean>> = {
      panLeft: this.destination.x > x.min + tolerance, panRight: this.destination.x < x.max - tolerance,
      panUp: this.destination.y > y.min + tolerance, panDown: this.destination.y < y.max - tolerance,
    };
    return available[action] ?? true;
  }

  settle(velocity: AirPanzoomPoint = { x: 0, y: 0 }): void {
    const { decelFriction, bounce } = this.options;
    const from = this.current;
    const friction = Number.isFinite(decelFriction) && decelFriction > 0 ? clamp(decelFriction, 0.01, 1) : 0;
    const stepDuration = 30;
    const maxSpeed = Math.max(0, this.value(this.options.maxVelocity)) / stepDuration;
    const x = clamp(velocity.x, -maxSpeed, maxSpeed);
    const y = clamp(velocity.y, -maxSpeed, maxSpeed);
    if (decelFriction === 0 && (x || y)) {
      const target = this.limit({ ...from, x: x ? 0 : from.x, y: y ? 0 : from.y });
      this.animateTo(target, 0.25, undefined, 1);
      this.emit('decel', { x, y });
      return;
    }
    const coasting = friction > 0 && Math.hypot(x, y) > 0.04;
    // Sum the geometric sequence of the remaining steps after damping.
    const travel = coasting ? stepDuration * (1 - friction) / friction : 0;
    const next = { ...from, x: from.x + x * travel, y: from.y + y * travel };
    const target = this.limit(next);
    if (coasting) this.emit('decel', { x, y });
    const crossesEdge = next.x !== target.x || next.y !== target.y;
    const overshoot = bounce && coasting && crossesEdge ? this.edgeOvershoot(next, target) : undefined;
    const freeCoast = coasting && !crossesEdge;
    this.animateTo(target, coasting ? Math.max(0.2, friction) : 0.25, overshoot, freeCoast ? friction : undefined);
  }

  private edgeOvershoot(from: AirPanzoomPoint, to: AirPanzoomPoint): AirPanzoomPoint {
    return { x: clamp((from.x - to.x) * 0.22, -24, 24), y: clamp((from.y - to.y) * 0.22, -24, 24) };
  }

  private animateTo(
    next: AirPanzoomState, friction: AirPanzoomZoomOptions['friction'] = 'auto', overshoot?: AirPanzoomPoint,
    deceleration?: number,
  ): void {
    if (this.phaseValue === 'destroyed') return;
    this.stop('current');
    const from = this.current;
    const flipFrom = this.flipFactors ?? { x: from.flipX ? -1 : 1, y: from.flipY ? -1 : 1 };
    const flipTo = { x: next.flipX ? -1 : 1, y: next.flipY ? -1 : 1 };
    const flipping = flipFrom.x !== flipTo.x || flipFrom.y !== flipTo.y;
    this.destination = next;
    const strength = clamp(friction === 'auto' ? this.options.friction : friction, 0, 0.99);
    if (!strength || this.view.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      (!flipping && equalTransforms(from, next))) {
      this.paint(next);
      return;
    }
    const duration = 85 + strength * 610 + strength ** 5 * 900;
    const started = this.view.performance.now();
    const coastDistance = Math.max(Math.abs(next.x - from.x), Math.abs(next.y - from.y));
    let remaining = 1;
    const animate = (timestamp: number) => {
      const progress = clamp((timestamp - started) / duration, 0, 1);
      if (deceleration !== undefined) remaining *= 1 - deceleration;
      const eased = deceleration === undefined ? 1 - (1 - progress) ** 3 : 1 - remaining;
      const complete = deceleration === undefined ? progress === 1 : remaining * coastDistance < 0.5;
      const state = interpolateTransform(from, next, eased);
      if (overshoot) {
        const spring = Math.sin(Math.PI * progress) * progress;
        state.x += overshoot.x * spring;
        state.y += overshoot.y * spring;
      }
      let factors: AirPanzoomPoint | undefined;
      if (flipping && !complete) {
        factors = { x: flipFrom.x + (flipTo.x - flipFrom.x) * eased, y: flipFrom.y + (flipTo.y - flipFrom.y) * eased };
        for (const axis of axes) {
          if (Math.abs(factors[axis]) < tolerance) factors[axis] = Math.sign(factors[axis] || flipTo[axis]) * tolerance;
        }
        state.flipX = factors.x < 0;
        state.flipY = factors.y < 0;
      }
      this.paint(complete ? next : state, factors);
      if (this.animation !== animate) return;
      if (complete) this.stop();
    };
    this.animation = animate;
    this.updateControls();
    this.emit('startAnimation', this.target);
    this.requestTick();
  }

  requestTick(): void {
    if (this.frame || this.phaseValue === 'destroyed') return;
    if (!this.animation) {
      const bounded = this.limit(this.destination);
      if (!equalTransforms(this.current, bounded)) this.animateTo(bounded);
      return;
    }
    this.frame = this.view.requestAnimationFrame(timestamp => {
      this.frame = 0;
      this.animation?.(timestamp);
      if (this.animation) this.requestTick();
    });
  }

  stop(freeze: 'current' | 'target' | false = false): void {
    const wasAnimating = !!this.animation;
    this.animation = undefined;
    this.view.cancelAnimationFrame(this.frame);
    this.frame = 0;
    if (freeze === 'current') this.destination = this.current;
    if (freeze === 'target' && (this.flipFactors || !equalTransforms(this.current, this.destination))) {
      this.paint(this.destination);
    }
    if (wasAnimating) this.emit('endAnimation', this.state);
  }

  toggleFS(): void {
    if (this.phaseValue === 'destroyed') return;
    const { viewport } = this;
    const document = viewport.ownerDocument;
    if (this.isFullscreen) {
      fullscreen.delete(document);
      this.fullscreenAbort?.abort();
      this.fullscreenAbort = undefined;
      if (this.fullscreenTabindex) viewport.removeAttribute('tabindex');
      this.fullscreenTabindex = false;
      document.documentElement.classList.remove('air-panzoom-fullscreen');
      viewport.classList.remove('air-panzoom--fullscreen');
      this.toggleClass(document.documentElement, 'htmlHasFullscreen', false);
      this.toggleClass(viewport, 'inFullscreen', false);
      this.refresh();
      this.fullscreenFocus?.focus({ preventScroll: true });
      this.fullscreenFocus = undefined;
      this.emit('exitFS', undefined);
      return;
    }
    fullscreen.get(document)?.toggleFS();
    this.fullscreenFocus = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    fullscreen.set(document, this);
    document.documentElement.classList.add('air-panzoom-fullscreen');
    viewport.classList.add('air-panzoom--fullscreen');
    this.toggleClass(document.documentElement, 'htmlHasFullscreen', true);
    this.toggleClass(viewport, 'inFullscreen', true);
    this.fullscreenAbort = new AbortController();
    const { signal } = this.fullscreenAbort;
    this.fullscreenTabindex = !viewport.hasAttribute('tabindex');
    if (this.fullscreenTabindex) viewport.tabIndex = -1;
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        this.toggleFS();
      }
      if (event.key === 'Tab' && !event.defaultPrevented) this.keepFullscreenFocus(event);
    }, { signal });
    this.refresh();
    (viewport.querySelector<HTMLElement>('[data-air-panzoom-action="toggleFS"], [data-air-panzoom-toolbar-action="toggleFS"]') ??
      viewport).focus({ preventScroll: true });
    this.emit('enterFS', undefined);
  }

  private keepFullscreenFocus(event: KeyboardEvent): void {
    const { viewport } = this;
    const elements = [...viewport.querySelectorAll<HTMLElement>(
      'button, a[href], input, select, textarea, summary, [tabindex], [contenteditable="true"]',
    )].filter(element => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length);
    const active = viewport.ownerDocument.activeElement;
    const first = elements[0] ?? viewport;
    const last = elements.at(-1) ?? first;
    if (!elements.length || !viewport.contains(active) || (event.shiftKey ? active === first : active === last)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus({ preventScroll: true });
    }
  }

  refresh(): void { this.updateMetrics(); }

  updateMetrics(silently = false): void {
    if (this.phaseValue === 'destroyed') return;
    const { viewport, content, surface } = this;
    const managed = this.options.fit === 'contain';
    const width = this.value(this.options.width);
    const height = this.value(this.options.height);
    if (managed && (this.image || width !== 'auto' || height !== 'auto')) this.authoredSize();
    const original = {
      width: width === 'auto' ? this.image?.naturalWidth || content.offsetWidth : width,
      height: height === 'auto' ? this.image?.naturalHeight || content.offsetHeight : height,
    };
    const available = {
      width: viewport.clientWidth, height: Math.max(0, viewport.clientHeight - (managed ? this.caption?.offsetHeight ?? 0 : 0)),
    };
    if (managed && original.width && original.height && available.width && available.height &&
      (this.image || width !== 'auto' || height !== 'auto')) {
      const ratio = Math.min(1, available.width / original.width, available.height / original.height);
      content.style.width = `${original.width * ratio}px`;
      content.style.height = `${original.height * ratio}px`;
    }
    const oldTransform = surface.style.transform;
    const oldTransformPriority = surface.style.getPropertyPriority('transform');
    // Measure the layout box even while a Web Animation is transforming the surface.
    surface.style.setProperty('transform', 'none', 'important');
    const base = content.getBoundingClientRect();
    const frame = viewport.getBoundingClientRect();
    if (surface !== content) {
      const wrapper = surface.getBoundingClientRect();
      const x = base.left - wrapper.left + base.width / 2;
      const y = base.top - wrapper.top + base.height / 2;
      surface.style.transformOrigin = `${x}px ${y}px`;
    }
    surface.style.setProperty('transform', oldTransform, oldTransformPriority);
    const previous = this.measurement;
    this.measurement = {
      viewport: available, original, content: { width: base.width, height: base.height },
      center: {
        x: base.left + base.width / 2 - frame.left - viewport.clientLeft,
        y: base.top + base.height / 2 - frame.top - viewport.clientTop,
      },
    };
    const constrained = managed ? this.limit({ ...this.current, scale: this.limitScale(this.scale) }) : this.current;
    const changed = metricsChanged(previous, this.measurement);
    if (managed && (changed || (!this.isAnimating && !equalTransforms(this.current, constrained)))) {
      this.stop('current');
      this.destination = constrained;
      this.paint(this.destination);
    } else {
      this.updateControls();
    }
    if (!silently) this.emit('refresh', this.getMetrics());
  }

  attachObserver(): void {
    if (this.observer || this.phaseValue === 'destroyed' || typeof ResizeObserver === 'undefined') return;
    this.observer = new ResizeObserver(() => {
      if (!this.resizeFrame) this.resizeFrame = this.view.requestAnimationFrame(() => {
        this.resizeFrame = 0;
        this.refresh();
      });
    });
    this.observer.observe(this.viewport);
    if (!this.image) this.observer.observe(this.content);
    if (this.caption) this.observer.observe(this.caption);
  }

  detachObserver(): void {
    this.observer?.disconnect();
    this.observer = undefined;
    this.view.cancelAnimationFrame(this.resizeFrame);
    this.resizeFrame = 0;
  }

  attachEvents(): void { if (this.phaseValue !== 'destroyed') this.input.attach(); }
  detachEvents(): void { this.input.detach(); }

  ownClass(element: HTMLElement, name: string): void {
    if (element.classList.contains(name)) return;
    element.classList.add(name);
    this.cleanup.push(() => element.classList.remove(name));
  }

  private toggleClass(element: HTMLElement, key: keyof AirPanzoomClasses, enabled: boolean): void {
    for (const name of (this.options.classes?.[key] ?? '').split(/\s+/).filter(Boolean)) {
      const existing = this.classState.get(element) ?? new Map<string, boolean>();
      if (!existing.has(name)) existing.set(name, element.classList.contains(name));
      this.classState.set(element, existing);
      element.classList.toggle(name, enabled);
    }
  }

  destroy(): void {
    if (this.phaseValue === 'destroyed') return;
    if (this.isFullscreen) this.toggleFS();
    this.phaseValue = 'destroyed';
    this.stop();
    this.detachEvents();
    this.detachObserver();
    this.imageObserver?.disconnect();
    this.lifecycle.abort();
    this.spinner?.remove();
    for (const release of this.cleanup.reverse()) release();
    for (const [element, classes] of this.classState) {
      for (const [name, existing] of classes) element.classList.toggle(name, existing);
    }
    this.classState.clear();
    this.emit('destroy', undefined);
    this.callbacks.clear();
    this.wildcard.clear();
  }

  private watchImage(): void {
    const ready = (event?: Event) => {
      if (this.phaseValue === 'destroyed') return;
      const wasReady = this.phaseValue === 'ready';
      this.phaseValue = 'ready';
      this.spinner?.remove();
      this.toggleClass(this.viewport, 'isLoading', false);
      this.refresh();
      if (this.image) this.emit('afterLoad', event);
      if (!wasReady && this.phaseValue === 'ready') this.emit('ready', undefined);
      this.hadError = false;
    };
    const error = (event?: Event) => {
      if (this.phaseValue === 'destroyed' || this.hadError) return;
      this.hadError = true;
      this.phaseValue = 'error';
      this.spinner?.remove();
      this.toggleClass(this.viewport, 'isLoading', false);
      this.emit('error', event);
    };
    if (!this.image) {
      queueMicrotask(() => ready());
      return;
    }
    const { signal } = this.lifecycle;
    this.image.addEventListener('load', ready, { signal });
    this.image.addEventListener('error', error, { signal });
    const loading = () => {
      if (this.phaseValue === 'loading' || this.phaseValue === 'destroyed') return;
      this.phaseValue = 'loading';
      this.hadError = false;
      this.toggleClass(this.viewport, 'isLoading', true);
      if (this.options.spinner && this.options.fit === 'contain') {
        this.spinner ??= this.viewport.ownerDocument.createElement('span');
        this.spinner.className = 'air-panzoom__spinner';
        this.spinner.setAttribute('aria-hidden', 'true');
        this.viewport.append(this.spinner);
      }
      this.emit('beforeLoad', undefined);
    };
    if (this.image.complete && (this.image.currentSrc || this.image.getAttribute('src'))) {
      queueMicrotask(() => this.image?.naturalWidth ? ready() : error());
    } else if (!this.image.complete) {
      loading();
    }
    if (typeof MutationObserver !== 'undefined') {
      this.imageObserver = new MutationObserver(loading);
      this.imageObserver.observe(this.content, {
        attributes: true, attributeFilter: ['src', 'srcset', 'sizes'], subtree: true,
      });
    }
  }

  private paint(state: AirPanzoomState, flipFactors?: AirPanzoomPoint): void {
    this.emit('beforeTransform', { ...state });
    if (this.phaseValue === 'destroyed') return;
    this.current = state;
    this.flipFactors = flipFactors;
    this.surface.style.transform = this.getMatrix().toString();
    this.updateControls();
    this.emit('afterTransform', this.state);
  }

  updateControls(): void {
    this.input.updateControls();
    if (!this.options.classes) return;
    const { viewport } = this;
    const { x, y } = this.getBounds();
    this.toggleClass(viewport, 'canZoomIn', this.canZoomIn());
    this.toggleClass(viewport, 'canZoomOut', this.canZoomOut());
    this.toggleClass(viewport, 'isDraggable', x.min < x.max || y.min < y.max);
    this.toggleClass(viewport, 'isDragging', this.isDragging);
  }
}
