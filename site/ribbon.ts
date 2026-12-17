import { AirCarousel } from 'stillglide/carousel';
import { AirAutoscroll } from 'stillglide/autoscroll';
import { AirLightbox } from 'stillglide/lightbox';
import 'stillglide/carousel.css';
import 'stillglide/lightbox.css';

export function startRibbon(track: HTMLElement, toggle: HTMLButtonElement) {
  const carousel = new AirCarousel(track, {
    infinite: true, center: false, fill: false, slidesPerPage: 1,
    transition: 'slide', dragFree: true, navigation: false, dots: false,
  });
  const motion = AirAutoscroll(carousel, { speed: 32 });
  const update = () => {
    toggle.setAttribute('aria-label', motion.enabled ? 'Pause scrolling' : 'Play scrolling');
    toggle.dataset.playing = String(motion.enabled);
  };
  toggle.onclick = () => {
    if (motion.enabled) motion.pause();
    else motion.play();
    update();
  };
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', update);
  update();

  let resume = false;
  AirLightbox.bind(track, {
    backdrop: 'blur', panzoom: { panMode: 'mousemove' },
    on: {
      init: () => { resume = motion.enabled; motion.pause(); },
      destroy: () => { if (resume) motion.play(); },
    },
  });
}
