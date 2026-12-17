import type { AirCarousel } from './carousel.js';

export interface AirAutoscrollOptions {
  /** Signed speed in CSS pixels per second. */
  speed?: number;
  autoStart?: boolean;
  pauseOnHover?: boolean;
}

/** Continuous motion for a looping track. Use instead of timed autoplay. */
export function AirAutoscroll(carousel: AirCarousel, options: AirAutoscrollOptions = {}) {
  const { speed = 32, pauseOnHover = true } = options;
  const root = carousel.container;
  const document = root.ownerDocument;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  const { signal } = listeners;
  const pointers = new Set<number>();
  let enabled = options.autoStart !== false && !reduced.matches;
  let visible = false;
  let hover = false;
  let focus = false;
  let frame = 0;
  let last = 0;

  function tick(now: number) {
    const dt = last ? Math.min(64, now - last) : 0;
    last = now;
    frame = requestAnimationFrame(tick);
    if (!dt || carousel.isMoving || !carousel.isInfinite) return;
    const page = carousel.pages[carousel.page];
    const distance = carousel.getProgress(carousel.page, true) * Math.max(1, page.size);
    carousel.dragTo((distance - speed * dt / 1000) * (carousel.rtl ? -1 : 1));
    if (carousel.getPageFromPosition().pageIndex !== carousel.page) carousel.setPageFromPosition();
  }

  function update() {
    const run = enabled && visible && !document.hidden && !hover && !focus && !pointers.size
      && !signal.aborted && Number.isFinite(speed) && speed !== 0 && carousel.isInfinite;
    if (run && !frame) frame = requestAnimationFrame(tick);
    if (!run && frame) {
      cancelAnimationFrame(frame);
      frame = last = 0;
    }
  }

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  });
  observer.observe(root);
  document.addEventListener('visibilitychange', update, { signal });
  root.addEventListener('pointerdown', event => { pointers.add(event.pointerId); update(); }, { signal, capture: true });
  function release(event: PointerEvent) {
    if (pointers.delete(event.pointerId)) update();
  }
  document.addEventListener('pointerup', release, { signal, capture: true });
  document.addEventListener('pointercancel', release, { signal, capture: true });
  if (pauseOnHover) {
    root.addEventListener('pointerenter', event => { hover = event.pointerType === 'mouse'; update(); }, { signal });
    root.addEventListener('pointerleave', () => { hover = false; update(); }, { signal });
  }
  root.addEventListener('focusin', () => { focus = root.matches(':focus-visible, :has(:focus-visible)'); update(); }, { signal });
  root.addEventListener('focusout', () => { focus = false; update(); }, { signal });
  carousel.addEventListener('refresh', update, { signal });
  carousel.addEventListener('destroy', destroy, { signal });
  reduced.addEventListener('change', () => { if (reduced.matches) pause(); }, { signal });

  function pause() { enabled = false; update(); }
  function play() { if (!signal.aborted) { enabled = true; update(); } }
  function destroy() {
    listeners.abort();
    observer.disconnect();
    pause();
  }
  return { play, pause, destroy, get enabled() { return enabled; } };
}
