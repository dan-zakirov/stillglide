export const modules = [
  { slug: 'lightbox', name: 'Lightbox', symbol: 'AirLightbox', summary: 'Open photos, films, and documents in a focused layer.' },
  { slug: 'carousel', name: 'Carousel', symbol: 'AirCarousel', summary: 'Build touch-driven tracks for images, cards, and long collections.' },
  { slug: 'panzoom', name: 'Panzoom', symbol: 'AirPanzoom', summary: 'Explore a photo or an HTML surface at a closer scale.' },
] as const;

export type ModuleSlug = typeof modules[number]['slug'];

export const demos = [
  { slug: 'photos', module: 'lightbox', title: 'Single photos & galleries', description: 'Open a photo, jump into a set from its cover, or start on the second frame.', ids: 'L01–L07, L14, L17' },
  { slug: 'gestures', module: 'lightbox', title: 'Gestures & viewer panels', description: 'Compare transitions, thumbnail layouts, toolbars, and pointer panning.', ids: 'L02, L06–L07, L13–L15, L17–L18' },
  { slug: 'dialogs', module: 'lightbox', title: 'HTML dialogs & focus', description: 'Open an inline form, request a fragment, and return focus through nested dialogs.', ids: 'L03, L10–L11, L18–L20' },
  { slug: 'media', module: 'lightbox', title: 'Maps, video & documents', description: 'Try local film, PDF, and iframe content alongside external providers.', ids: 'L08–L09, L12' },
  { slug: 'history', module: 'lightbox', title: 'Shareable gallery state', description: 'Follow a link to a frame, then use browser history to move through a gallery.', ids: 'L16, L18–L19, X04' },
  { slug: 'carousel-layout', module: 'carousel', title: 'Track layouts', description: 'Compare responsive cards, centered slides, and horizontal, vertical, or right-to-left tracks.', ids: 'C01–C05' },
  { slug: 'carousel-cards', module: 'carousel', title: 'Card carousels', description: 'Browse street photography posts, trail cards with photos, and a centered photo series.', ids: 'C02, C04–C05' },
  { slug: 'carousel-data', module: 'carousel', title: 'Slides, autoplay & sync', description: 'Jump through virtual slides, start autoplay, and browse one photo collection from two synchronized tracks.', ids: 'C06–C07, C09–C11' },
  { slug: 'carousel-motion', module: 'carousel', title: 'Transitions & progress', description: 'Switch effects and see how a transition follows its progress.', ids: 'C02, C08, C11' },
  { slug: 'panzoom-photo', module: 'panzoom', title: 'An image up close', description: 'Scale and move a landscape with pinch, drag, the pointer, or buttons.', ids: 'P01–P06, P08' },
  { slug: 'panzoom-pins', module: 'panzoom', title: 'An interactive plan', description: 'Choose a pin and keep its place while moving or rotating an HTML surface.', ids: 'P06–P08' },
  { slug: 'composition', module: 'carousel', title: 'A carousel opens a lightbox', description: 'Open the selected photograph, zoom and browse, then return to the matching slide.', ids: 'X01–X02, X04' },
] as const satisfies readonly {
  slug: string;
  module: ModuleSlug;
  title: string;
  description: string;
  ids: string;
}[];

export type Demo = typeof demos[number];
