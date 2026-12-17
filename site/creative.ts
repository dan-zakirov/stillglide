import { AirCarousel } from 'stillglide/carousel';
import 'stillglide/carousel.css';

export function mountPerspective(track: HTMLElement) {
  const reel = new AirCarousel(track, {
    center: true, infinite: true, slidesPerPage: 1, transition: 'slide',
    navigation: true, dots: true,
  });

  function paint() {
    for (const slide of reel.slides) {
      const offset = reel.getProgress(reel.getPageForSlide(slide.index));
      const photo = slide.el?.querySelector('img');
      if (!photo) continue;
      photo.style.transform = `perspective(850px) rotateY(${-offset * 42}deg) scale(${1 - Math.abs(offset) * .17})`;
    }
  }
  reel.addEventListener('afterTransform', paint);
  reel.addEventListener('refresh', paint);
  paint();
}
