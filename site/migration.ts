import { code } from './docs-guides';
import type { LinkTo, Page } from './docs-guides';
import { galleryMarkup } from './docs-integration-samples';
import { downloadUrl } from './repository';

export function migrationPage(href: LinkTo, asset: LinkTo): Page {
  const links = galleryMarkup.replace('id="gallery"', 'class="migration-gallery"')
    .replaceAll('/photographs/', asset('photographs/'));
  const markup = `<a href="ridge.webp" data-air-lightbox="trip" data-air-caption="Morning">
  <img src="ridge-small.webp" alt="Sunlit ridge">
</a>
<a href="lake.webp" data-air-lightbox="trip" data-air-caption="Evening">
  <img src="lake-small.webp" alt="Lake at sunset">
</a>`;
  return {
    title: 'A free Fancybox alternative',
    description: 'Compare Stillglide, Fancybox, PhotoSwipe and GLightbox. Move a two-photo gallery from Fancybox 5 to Stillglide and keep your existing image links.',
    sections: [
      {
        id: 'preview', title: 'Try the gallery',
        html: `<p>Open either photo. Swipe or use the arrow keys to switch images. Press Escape to return to the thumbnail.</p>
          ${links}
          <p class="related-links"><a href="#migrate">Start the migration</a><a href="${downloadUrl('browser')}">Download browser ZIP</a></p>`,
      },
      {
        id: 'compare', title: 'Compare lightboxes',
        html: `<div class="table-wrap"><table>
          <thead><tr><th>Library</th><th>Gallery setup</th><th>License</th></tr></thead>
          <tbody>
            <tr><th scope="row"><a href="${href('guide/lightbox/')}">Stillglide</a></th><td>Group ordinary links by attribute. Add a standalone carousel or pan and zoom only where needed.</td><td><a href="${asset('licenses/')}">MIT</a></td></tr>
            <tr><th scope="row"><a href="https://fancyapps.com/fancybox/">Fancybox</a></th><td>Bind a selector. The viewer integrates with Fancyapps Carousel and Panzoom.</td><td><a href="https://fancyapps.com/pricing/">Fancyapps plans</a></td></tr>
            <tr><th scope="row"><a href="https://photoswipe.com/getting-started/">PhotoSwipe 5</a></th><td>Supply full image dimensions in advance. Load the viewer on demand and use content events for custom slides.</td><td><a href="https://github.com/dimsemenov/PhotoSwipe">MIT</a></td></tr>
            <tr><th scope="row"><a href="https://github.com/biati-digital/glightbox">GLightbox</a></th><td>Use a selector for photos, video, inline content and iframes. Group links with data-gallery.</td><td><a href="https://github.com/biati-digital/glightbox/blob/master/LICENSE.md">MIT</a></td></tr>
          </tbody>
        </table></div>`,
      },
      {
        id: 'migrate', title: 'Move a Fancybox 5 gallery',
        html: `<p>Start with one gallery. Remove its old click binding, then install Stillglide. Keep the old assets until the last gallery has moved.</p>
          ${code('npm install stillglide', 'bash')}
          <h3>Keep the existing markup</h3>
          <p>For a first test, keep the old group names and links. Set the selector and the grouping attribute together.</p>
          ${code(`import { AirLightbox } from 'stillglide/lightbox';
import 'stillglide/lightbox.css';

const unbind = AirLightbox.bind('#gallery [data-fancybox]', {
  groupAttr: 'data-fancybox',
});`)}
          <p>This reads the group and href. Rename the caption, source and type attributes separately. Keep plain text captions as text.</p>
          <div class="attribute-map"><table><thead><tr><th><a href="https://v5.fancyapps.com/fancybox/getting-started/">Fancybox 5</a></th><th>Stillglide</th></tr></thead>
          <tbody>${['fancybox', 'caption', 'src', 'type'].map(name =>
            `<tr><td><code>data-${name}</code></td><td><code>data-air-${name === 'fancybox' ? 'lightbox' : name}</code></td></tr>`).join('')}</tbody></table></div>
          <h3>Use Stillglide attributes</h3>
          <p>Replace the temporary binding with the following markup and script. Give each gallery its own group name.</p>
          ${code(markup, 'xml')}
          ${code(`import { AirLightbox } from 'stillglide/lightbox';
import 'stillglide/lightbox.css';

const unbind = AirLightbox.bind('[data-air-lightbox]');`)}`,
      },
      {
        id: 'check', title: 'Check the result',
        html: `<p>Open the second image first. Check the caption, next and previous controls, and focus after closing. Test a second group on the same page. Call <code>unbind()</code> when removing the gallery.</p>
          <p>Review custom options and event handlers against the Stillglide API. For PDFs on iOS, single links use the system viewer and gallery slides offer a document card.</p>
          <p class="related-links"><a href="${href('api/lightbox/')}">Lightbox API</a><a href="${href('integrations/')}">Integrations</a><a href="${href('demos/media/')}">Video and documents</a></p>`,
      },
    ],
  };
}

export async function bindMigrationGallery(): Promise<void> {
  const { AirLightbox } = await import('stillglide/lightbox');
  AirLightbox.bind('.migration-gallery [data-air-lightbox]');
}
