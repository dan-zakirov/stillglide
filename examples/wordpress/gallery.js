const galleries = document.querySelectorAll('.wp-block-gallery.is-style-stillglide');

if (galleries.length) {
  const bundle = new URL('./stillglide.js', import.meta.url);
  bundle.search = new URL(import.meta.url).search;
  const { AirLightbox } = await import(bundle.href);

  for (const gallery of galleries) {
    for (const link of gallery.querySelectorAll('a[href]')) {
      if (!link.querySelector('img') || !/^https?:$/.test(link.protocol)) continue;
      if (!/\.(?:avif|gif|jpe?g|png|webp)$/i.test(link.pathname)) continue;
      link.dataset.airLightbox = 'photos';
      const caption = link.closest('figure')?.querySelector('figcaption')?.textContent?.trim();
      if (caption) link.dataset.airCaption = caption;
    }
    AirLightbox.bind(gallery);
  }
}
