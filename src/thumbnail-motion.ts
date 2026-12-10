import type { AirCarousel } from './carousel.js';

export function observeThumbnailImages(rail: HTMLElement): IntersectionObserver {
  const observer = new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      const image = entry.target as HTMLImageElement;
      if (!entry.isIntersecting || !image.isConnected || !image.dataset.thumbSource) continue;
      image.src = image.dataset.thumbSource;
      delete image.dataset.thumbSource;
      observer.unobserve(image);
    }
  }, { root: rail, rootMargin: '0px 84px' });
  for (const image of rail.querySelectorAll('img[data-thumb-source]')) observer.observe(image);
  return observer;
}

export class AirThumbnailMotion {
  private expanded = new Set<HTMLElement>();
  private selected?: number;
  private crossing?: { scroll: number; progress: number };

  constructor(private readonly carousel: AirCarousel, private readonly rail: HTMLElement, private readonly buttons: ArrayLike<Element>) {}

  update(): void {
    if (!this.rail.clientWidth || !this.carousel.pages.length) return;
    const { pages, isInfinite } = this.carousel;
    const selected = this.carousel.page;
    const progress = 1 - Math.abs(this.carousel.getProgress(selected));
    if (selected !== this.selected) {
      const crossesEnd = this.selected !== undefined && isInfinite && pages.length > 2
        && Math.abs(selected - this.selected) === pages.length - 1;
      this.crossing = crossesEnd ? { scroll: this.rail.scrollLeft, progress } : undefined;
      this.selected = selected;
    }
    const { pageIndex } = this.carousel.getPageFromPosition();
    const nearby = [pageIndex - 1, pageIndex, pageIndex + 1];
    const indices = new Set(isInfinite ? nearby.map(index => (index + pages.length) % pages.length) : nearby);
    const expanded = new Set<HTMLElement>();
    const anchors: { index: number; button: HTMLElement; weight: number }[] = [];

    for (const index of indices) {
      const page = pages[index];
      if (!page) continue;
      const weight = 1 - Math.abs(this.carousel.getProgress(index));
      if (!weight) continue;
      const value = weight.toFixed(3);
      for (const slide of page.slides) {
        const button = this.buttons[slide.index];
        if (!(button instanceof HTMLElement)) continue;
        if (button.style.getPropertyValue('--air-thumb-progress') !== value) {
          button.style.setProperty('--air-thumb-progress', value);
        }
        expanded.add(button);
      }
      const first = this.buttons[page.slides[0]?.index];
      if (first instanceof HTMLElement) anchors.push({ index, button: first, weight });
    }

    for (const button of this.expanded) {
      if (!expanded.has(button)) button.style.removeProperty('--air-thumb-progress');
    }
    this.expanded = expanded;

    const bounds = this.rail.getBoundingClientRect();
    const center = bounds.left + bounds.width / 2;
    if (this.crossing) {
      const button = this.buttons[pages[selected]?.slides[0]?.index];
      if (!(button instanceof HTMLElement)) return;
      const start = this.crossing;
      const remaining = 1 - start.progress;
      const fraction = remaining > 0.001 ? Math.max(0, (progress - start.progress) / remaining) : 1;
      const bounds = button.getBoundingClientRect();
      const target = this.rail.scrollLeft + bounds.left + bounds.width / 2 - center;
      this.rail.scrollLeft = start.scroll + (target - start.scroll) * fraction;
      if (fraction >= 1) this.crossing = undefined;
      return;
    }

    // At the loop seam, hold the strip on the committed side until a new page is selected.
    const wraps = isInfinite && pages.length > 2 && anchors.some(anchor => anchor.index === 0)
      && anchors.some(anchor => anchor.index === pages.length - 1);
    if (wraps) return;
    let position = 0;
    let totalWeight = 0;
    for (const { button, weight } of anchors) {
      const bounds = button.getBoundingClientRect();
      position += (bounds.left + bounds.width / 2) * weight;
      totalWeight += weight;
    }
    if (!totalWeight) return;
    const correction = position / totalWeight - center;
    if (Math.abs(correction) >= 1) this.rail.scrollLeft += correction;
  }
}
