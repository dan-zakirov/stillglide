import { AirCarousel } from 'stillglide/carousel';
import 'stillglide/carousel.css';

export function mountFade(track: HTMLElement) {
  const carousel = new AirCarousel(track, {
    transition: 'slide', infinite: true, slidesPerPage: 1,
  });

  // Keep the track still and map its movement to each frame's opacity.
  function blend() {
    for (const slide of carousel.slides) {
      if (!slide.el) continue;
      const distance = Math.abs(carousel.getProgress(slide.index));
      slide.el.style.opacity = String(1 - distance);
    }
  }
  carousel.addEventListener('afterTransform', blend);
  carousel.addEventListener('refresh', blend);
  blend();
}
