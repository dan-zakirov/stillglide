import { clamp, preserveOrigin, tolerance } from './panzoom-geometry.js';
import type { AirPanzoomPoint, AirPanzoomState } from './panzoom-geometry.js';
import type { AirPanzoom, AirPanzoomAction, AirPanzoomChange } from './panzoom.js';

const activeAttribute = 'data-air-panzoom-active';
const releaseSampleWindow = 100;
const controlSelector = '[data-air-panzoom-action], [data-air-panzoom-change], [data-air-panzoom-control]';
const interactiveSelector = 'a[href], button, input, select, textarea, label, summary, audio, video, [contenteditable], [role="button"], [data-air-panzoom-ignore], [data-air-panzoom-caption], .air-panzoom__caption';
const actions = new Set<AirPanzoomAction>([
  'zoomIn', 'zoomOut', 'toggleZoom', 'toggleCover', 'toggleMax', 'iterateZoom',
  'zoomToFit', 'zoomToFull', 'zoomToCover', 'zoomToMax', 'panLeft', 'panRight', 'panUp', 'panDown',
  'rotateCCW', 'rotateCW', 'flipX', 'flipY', 'fitX', 'fitY', 'reset', 'toggleFS',
]);
const keyActions: Record<string, AirPanzoomAction> = {
  '+': 'zoomIn', '=': 'zoomIn', '-': 'zoomOut', '0': 'reset', f: 'toggleFS',
  ArrowLeft: 'panLeft', ArrowRight: 'panRight', ArrowUp: 'panUp', ArrowDown: 'panDown',
};

interface Gesture {
  start: AirPanzoomState;
  center: AirPanzoomPoint;
  distance: number;
  axis?: 'x' | 'y';
}

interface Sample extends AirPanzoomPoint { time: number }

function geometry(points: Iterable<AirPanzoomPoint>) {
  const [first, second] = points;
  return second ? {
    center: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
    distance: Math.hypot(first.x - second.x, first.y - second.y),
  } : { center: first, distance: 0 };
}

export class AirPanzoomInput {
  private events?: AbortController;
  private readonly pointers = new Map<number, AirPanzoomPoint>();
  private readonly captured = new Set<number>();
  private readonly controls = new Map<HTMLButtonElement, boolean>();
  private samples: Sample[] = [];
  private gesture?: Gesture;
  private goal?: AirPanzoomState;
  private frame = 0;
  private clickTimer = 0;
  private suppressUntil = 0;
  private wheelDirection = 0;
  private wheelTally = 0;
  private priorTabindex: string | null = null;
  private wasActive = false;
  private dragged = false;

  constructor(private readonly panzoom: AirPanzoom, private readonly view: Window) {}

  get isDragging(): boolean { return this.dragged; }

  attach(): void {
    if (this.events) return;
    this.events = new AbortController();
    const { signal } = this.events;
    const { viewport, options } = this.panzoom;
    this.priorTabindex = viewport.getAttribute('tabindex');
    this.wasActive = viewport.hasAttribute(activeAttribute);
    if (options.keyboard && this.priorTabindex === null) viewport.tabIndex = 0;
    viewport.classList.add('air-panzoom--interactive');
    viewport.addEventListener('pointerdown', this.down, { signal });
    viewport.addEventListener('pointermove', this.hover, { signal });
    viewport.addEventListener('lostpointercapture', this.lostCapture, { signal });
    viewport.addEventListener('dragstart', this.nativeDrag, { signal });
    viewport.addEventListener('wheel', this.wheel, { passive: false, signal });
    viewport.addEventListener('click', this.click, { signal });
    viewport.addEventListener('dblclick', this.doubleClick, { signal });
    if (options.keyboard) viewport.addEventListener('keydown', this.key, { signal });
    this.view.addEventListener('pointermove', this.move, { signal, capture: true });
    this.view.addEventListener('pointerup', this.up, { signal, capture: true });
    this.view.addEventListener('pointercancel', this.up, { signal, capture: true });
    this.view.addEventListener('blur', this.cancelGesture, { signal });
    this.updateControls();
  }

  detach(): void {
    if (!this.events) return;
    this.events.abort();
    this.events = undefined;
    const { viewport, options } = this.panzoom;
    this.view.clearTimeout(this.clickTimer);
    if (options.keyboard && this.priorTabindex === null) viewport.removeAttribute('tabindex');
    viewport.classList.remove('air-panzoom--interactive', 'air-panzoom--touch-scroll', 'air-panzoom--touch-native',
      'air-panzoom--dragging', 'air-panzoom--draggable', 'air-panzoom--can-zoom');
    viewport.toggleAttribute(activeAttribute, this.wasActive);
    for (const [button, disabled] of this.controls) button.disabled = disabled;
    this.controls.clear();
    this.clearPointers();
    this.wheelDirection = this.wheelTally = this.suppressUntil = 0;
  }

  updateControls(): void {
    if (!this.events) return;
    const { viewport, options, scale } = this.panzoom;
    const draggable = this.canPan(undefined);
    viewport.toggleAttribute(activeAttribute, draggable || this.pointers.size > 1);
    viewport.classList.toggle('air-panzoom--dragging', this.dragged);
    viewport.classList.toggle('air-panzoom--draggable', draggable);
    viewport.classList.toggle('air-panzoom--can-zoom', this.panzoom.canZoomIn());
    const touch = this.panzoom.value(options.touch);
    const pinch = this.panzoom.value(options.pinchToZoom) && this.panzoom.value(options.zoom);
    const atFit = scale <= Math.max(1, this.panzoom.minScale) + tolerance;
    viewport.classList.toggle('air-panzoom--touch-native', !touch);
    viewport.classList.toggle('air-panzoom--touch-scroll', touch && atFit && (!draggable || !pinch));
    for (const button of viewport.querySelectorAll<HTMLButtonElement>('button[data-air-panzoom-action]')) {
      const action = button.dataset.airPanzoomAction as AirPanzoomAction;
      if (!actions.has(action)) continue;
      if (!this.controls.has(button)) this.controls.set(button, button.disabled);
      button.disabled = (this.controls.get(button) ?? false) || !this.panzoom.actionAvailable(action);
    }
  }

  private canPan(event?: PointerEvent): boolean {
    const { options, scale } = this.panzoom;
    if (!this.panzoom.value(options.drag, event)) return false;
    const onlyZoomed = this.panzoom.value(options.panOnlyZoomed, event);
    const atFit = scale <= Math.max(1, this.panzoom.minScale) + tolerance;
    if (atFit && (onlyZoomed === true || (onlyZoomed === 'auto' && event?.pointerType === 'touch'))) return false;
    const { x, y } = this.panzoom.getBounds();
    return x.min < x.max || y.min < y.max || scale > 1 + tolerance || onlyZoomed === false;
  }

  private readonly down = (event: PointerEvent): void => {
    const time = this.view.performance.now();
    const { panzoom } = this;
    const target = event.target as Element | null;
    if (event.defaultPrevented || event.button !== 0 || target?.closest(`${interactiveSelector}, ${controlSelector}`) ||
      this.pointers.size >= 2 || (event.pointerType === 'touch' && !panzoom.value(panzoom.options.touch, event))) return;
    if (event.pointerType === 'mouse' && panzoom.options.panMode === 'mousemove' && this.view.matchMedia('(hover: hover)').matches) return;
    const pinch = event.pointerType !== 'mouse' && panzoom.value(panzoom.options.pinchToZoom, event) &&
      panzoom.value(panzoom.options.zoom);
    if (!this.canPan(event) && !pinch) return;
    if (this.pointers.size && !pinch) return;
    panzoom.emit('touchStart', event);
    if (event.defaultPrevented || panzoom.phase === 'destroyed') return;
    panzoom.stop('current');
    this.suppressUntil = 0;
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    this.rebase(time);
    if (this.pointers.size > 1) {
      this.view.clearTimeout(this.clickTimer);
      this.dragged = true;
      this.capture();
      this.updateControls();
      event.stopPropagation();
    } else if (this.canPan(event)) {
      event.stopPropagation();
    }
  };

  private rebase(time: number): void {
    this.stopChasing();
    const metrics = geometry(this.pointers.values());
    this.gesture = metrics.center ? { ...metrics, start: this.panzoom.state } : undefined;
    this.samples = [{ ...this.panzoom.state, time }];
  }

  private capture(): void {
    const { viewport } = this.panzoom;
    for (const id of this.pointers.keys()) {
      if (!viewport.hasPointerCapture(id)) {
        try { viewport.setPointerCapture(id); } catch { continue; }
      }
      this.captured.add(id);
    }
  }

  private readonly move = (event: PointerEvent): void => {
    const { panzoom, gesture } = this;
    if (!gesture || !this.pointers.has(event.pointerId)) return;
    const time = this.view.performance.now();
    const { options } = panzoom;
    panzoom.emit('touchMove', event);
    if (event.defaultPrevented || panzoom.phase === 'destroyed') return;
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const { center, distance } = geometry(this.pointers.values());
    let dx = center.x - gesture.center.x;
    let dy = center.y - gesture.center.y;
    if (!this.dragged && Math.hypot(dx, dy) < options.dragMinThreshold) return;

    if (this.pointers.size === 1 && !this.canPan(event)) return;
    this.dragged = true;
    this.capture();
    event.stopPropagation();
    if (event.cancelable) event.preventDefault();
    let limit: AirPanzoomState;
    if (gesture.distance > 0) {
      const scale = panzoom.limitScale(gesture.start.scale * distance / gesture.distance);
      const origin = panzoom.origin(gesture.center.x, gesture.center.y);
      const destination = panzoom.origin(center.x, center.y);
      limit = preserveOrigin(gesture.start, { ...gesture.start, scale }, origin, destination);
    } else {
      if (!gesture.axis && options.lockAxis) {
        gesture.axis = options.lockAxis === 'xy' ? Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y' : options.lockAxis;
      }
      if (gesture.axis === 'x') dy = 0;
      if (gesture.axis === 'y') dx = 0;
      limit = { ...gesture.start, x: gesture.start.x + dx, y: gesture.start.y + dy };
    }
    const next = panzoom.limit(limit, options.rubberband);
    if (gesture.distance > 0) panzoom.setTransform(next);
    else this.follow(next);
    this.samples.push({ ...next, time });
    this.samples = this.samples.filter(sample => time - sample.time < releaseSampleWindow);
  };

  private follow(goal: AirPanzoomState): void {
    this.stopChasing();
    this.goal = goal;
    this.chase();
  }

  private readonly chase = (): void => {
    this.frame = 0;
    const { goal, panzoom } = this;
    if (!goal) return;
    const state = panzoom.state;
    const dx = goal.x - state.x;
    const dy = goal.y - state.y;
    if (Math.hypot(dx, dy) < 0.1) {
      panzoom.setTransform(goal);
      this.goal = undefined;
      return;
    }
    const step = 1 - clamp(panzoom.options.dragFriction, 0, 0.97) * 0.65;
    panzoom.setTransform({ ...goal, x: state.x + dx * step, y: state.y + dy * step });
    if (this.goal) this.frame = this.view.requestAnimationFrame(this.chase);
  };

  private stopChasing(): void {
    this.view.cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.goal = undefined;
  }

  private readonly lostCapture = (event: PointerEvent): void => {
    if (event.target === this.panzoom.viewport && this.captured.has(event.pointerId) && this.pointers.has(event.pointerId)) {
      this.finish(event, true);
    }
  };

  private readonly up = (event: PointerEvent): void => { this.finish(event, event.type === 'pointercancel'); };

  private finish(event: PointerEvent, canceled: boolean): void {
    if (!this.pointers.has(event.pointerId)) return;
    const time = this.view.performance.now();
    const { panzoom } = this;
    const wasPinching = this.pointers.size > 1;
    const wasDragging = this.dragged;
    this.pointers.delete(event.pointerId);
    this.captured.delete(event.pointerId);
    panzoom.emit('touchEnd', event);
    if (panzoom.phase === 'destroyed') return;
    if (wasDragging) {
      event.stopPropagation();
      this.suppressUntil = this.view.performance.now() + 400;
    }
    if (!canceled && this.pointers.size) {
      this.rebase(time);
      return;
    }
    const from = this.samples.find(sample => time - sample.time < releaseSampleWindow);
    const to = this.samples.at(-1);
    const elapsed = from ? time - from.time : 0;
    const coasting = !canceled && wasDragging && !wasPinching && !event.defaultPrevented &&
      from && to && elapsed >= 8;
    const distance = coasting ? { x: to.x - from.x, y: to.y - from.y } : undefined;
    if (distance && panzoom.options.decelFriction === 0) {
      // Small movements on the other axis should not trigger a return to center.
      if (Math.abs(distance.x) <= 3) distance.x = 0;
      if (Math.abs(distance.y) <= 3) distance.y = 0;
    }
    const velocity = distance && { x: distance.x / elapsed, y: distance.y / elapsed };
    this.clearPointers();
    this.updateControls();
    if (wasDragging) panzoom.settle(velocity);
  }

  private clearPointers(): void {
    const { viewport } = this.panzoom;
    this.pointers.clear();
    this.gesture = undefined;
    this.dragged = false;
    this.samples = [];
    for (const id of this.captured) {
      if (viewport.hasPointerCapture(id)) {
        try { viewport.releasePointerCapture(id); } catch { continue; }
      }
    }
    this.captured.clear();
    this.stopChasing();
  }

  private readonly cancelGesture = (): void => {
    const dragging = this.dragged;
    this.clearPointers();
    this.updateControls();
    if (dragging) this.panzoom.settle();
  };

  private readonly nativeDrag = (event: DragEvent) => {
    if (event.target instanceof Node && this.panzoom.content.contains(event.target)) event.preventDefault();
  };

  private readonly hover = (event: PointerEvent): void => {
    const { options } = this.panzoom;
    if (event.pointerType !== 'mouse' || event.buttons || options.panMode !== 'mousemove' ||
      !this.view.matchMedia('(hover: hover)').matches) return;
    this.panzoom.emit('mouseMove', event);
    if (!event.defaultPrevented && this.canPan(event)) this.panzoom.panWithMouse(event);
  };

  private readonly wheel = (event: WheelEvent): void => {
    const { panzoom } = this;
    if (event.defaultPrevented || (event.target as Element | null)?.closest(interactiveSelector)) return;
    panzoom.emit('wheel', event);
    if (event.defaultPrevented) return;
    const action = panzoom.value(panzoom.options.wheel, event);
    if (action === 'zoom') this.zoomWithWheel(event);
    if (action === 'pan' && this.canPan()) {
      const multiplier = this.wheelUnits(event);
      const { x, y } = panzoom.target;
      const dx = event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX;
      const dy = event.shiftKey && !event.deltaX ? 0 : event.deltaY;
      const target = panzoom.limit({ ...panzoom.target, x: x - dx * multiplier, y: y - dy * multiplier });
      if (target.x === x && target.y === y) return;
      event.preventDefault();
      panzoom.panTo({ x: target.x, y: target.y, friction: 0.14 });
    }
  };

  private wheelUnits(event: WheelEvent): number {
    return event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.panzoom.viewport.clientHeight : 1;
  }

  zoomWithWheel(event: WheelEvent): void {
    const { panzoom } = this;
    const delta = event.deltaY || event.deltaX;
    if (!delta || !panzoom.value(panzoom.options.zoom)) return;
    const direction = Math.sign(delta);
    if (direction !== this.wheelDirection) this.wheelTally = 0;
    this.wheelDirection = direction;
    const scale = panzoom.limitScale(panzoom.targetScale * Math.exp(-clamp(delta * this.wheelUnits(event), -120, 120) * 0.0031));
    if (Math.abs(scale - panzoom.targetScale) <= tolerance) {
      if (this.wheelTally++ < panzoom.options.wheelLimit) event.preventDefault();
      return;
    }
    this.wheelTally = 0;
    event.preventDefault();
    panzoom.zoomTo(scale, { event, friction: 0.18 });
  }

  private readonly click = (event: MouseEvent): void => {
    const { panzoom } = this;
    if (event.defaultPrevented) return;
    const target = event.target as Element | null;
    const control = target?.closest<HTMLElement>(controlSelector);
    if (control) {
      const action = control.dataset.airPanzoomAction as AirPanzoomAction;
      const change = control.dataset.airPanzoomChange;
      if (actions.has(action)) {
        event.preventDefault();
        panzoom.perform(action);
      } else if (change) {
        let value: AirPanzoomChange | null = null;
        try { value = JSON.parse(change) as AirPanzoomChange; } catch { return; }
        if (value && typeof value === 'object') {
          event.preventDefault();
          panzoom.applyChange(value);
        }
      }
      return;
    }
    if (target?.closest(interactiveSelector)) return;
    if (this.view.performance.now() < this.suppressUntil) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (panzoom.value(panzoom.options.dblClick, event)) {
      this.view.clearTimeout(this.clickTimer);
      this.clickTimer = this.view.setTimeout(() => this.applyClick(event, 'click'), 300);
    } else {
      this.applyClick(event, 'click');
    }
  };

  private readonly doubleClick = (event: MouseEvent): void => {
    const target = event.target as Element | null;
    if (event.defaultPrevented || target?.closest(`${interactiveSelector}, ${controlSelector}`) ||
      this.view.performance.now() < this.suppressUntil) return;
    this.view.clearTimeout(this.clickTimer);
    this.applyClick(event, 'dblClick');
  };

  private applyClick(event: MouseEvent, type: 'click' | 'dblClick'): void {
    const { panzoom } = this;
    panzoom.emit(type, event);
    const action = panzoom.value(panzoom.options[type], event);
    if (action && !event.defaultPrevented) {
      event.preventDefault();
      panzoom.perform(action, { event });
    }
  }

  private readonly key = (event: KeyboardEvent): void => {
    if (event.target !== this.panzoom.viewport || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const action = keyActions[event.key];
    if (!action || !this.panzoom.actionAvailable(action)) return;
    event.preventDefault();
    this.panzoom.perform(action);
  };
}
