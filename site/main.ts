import { AirLightbox } from 'stillglide/lightbox';
import type { AirLightboxOptions } from 'stillglide/lightbox';
import 'stillglide/lightbox.css';
import './site.css';
import { addRepositoryLinks } from './repository';
import { initializePageLanguage } from './language';
import { enableAccordions, enableMenus } from './docs-shared';
import { addSiteIcons, copyLabel, styleSelects } from './docs-icons';
import { enableShowcase } from './home-showcase';
import { highlightCode } from './site-highlight';

if (typeof __STILLGLIDE_VERSION__ !== 'undefined') {
  for (const label of document.querySelectorAll('[data-release]')) label.textContent = __STILLGLIDE_VERSION__;
}
addRepositoryLinks();
await initializePageLanguage();
addSiteIcons(document);
styleSelects(document);
enableMenus();
enableAccordions();

const settings = document.querySelector<HTMLFormElement>('.settings')!;

function viewerOptions(): AirLightboxOptions {
  const fields = new FormData(settings);
  const thumbnails = fields.get('thumbnails');
  const backdrop = fields.get('backdrop');
  const transition = fields.get('transition');
  const slideTransition = fields.get('slideTransition');
  return {
    backdrop: backdrop === 'blur' || backdrop === 'white' ? backdrop : 'dark',
    toolbar: fields.has('toolbar'),
    thumbnails: thumbnails === 'off' ? false : thumbnails === 'classic' ? 'classic' : 'filmstrip',
    transition: transition === 'none' || transition === 'fade' ? transition : 'zoom',
    slideTransition: slideTransition === 'fade' || slideTransition === 'crossfade' || slideTransition === 'classic' || slideTransition === 'none' ? slideTransition : 'slide',
  };
}

AirLightbox.bind(document, () => ({
  ...viewerOptions(),
  returnFocus: document.querySelector<HTMLElement>('.intro [data-air-cover]:focus') ?? undefined,
}));
enableShowcase();

const source = document.querySelector<HTMLDetailsElement>('#source')!;
const html = [...document.querySelectorAll<HTMLAnchorElement>('.photo')].map(link => {
  const image = link.querySelector('img')!;
  const group = link.dataset.airLightbox;
  return [
    `<a href="${link.getAttribute('href')}" data-air-lightbox${group ? `="${group}"` : ''} data-air-caption="${link.dataset.airCaption}">`,
    `  <img src="${image.getAttribute('src')}" width="${image.getAttribute('width')}" height="${image.getAttribute('height')}" alt="${image.alt}" />`,
    '</a>',
  ].join('\n');
}).join('\n\n');
source.querySelector('#html-source')!.textContent = html;

function writeScript(): void {
  const options = viewerOptions();
  source.querySelector('#ts-source')!.textContent = [
    "import { AirLightbox } from 'stillglide';",
    "import 'stillglide/lightbox.css';",
    '',
    'AirLightbox.bind(document, {',
    ...Object.entries(options).map(([name, value]) => `  ${name}: ${typeof value === 'string' ? `'${value}'` : value},`),
    '});',
  ].join('\n');
  highlightCode(source);
}

settings.addEventListener('change', writeScript);
writeScript();

function showSource(): void { if (location.hash === '#source') source.open = true; }
window.addEventListener('hashchange', showSource);
showSource();

for (const button of source.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
  button.innerHTML = copyLabel();
  button.addEventListener('click', async () => {
    const code = document.getElementById(button.dataset.copy!)!;
    try {
      await navigator.clipboard.writeText(code.textContent ?? '');
      button.innerHTML = copyLabel(true);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      const selection = getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    setTimeout(() => { button.innerHTML = copyLabel(); }, 1800);
  });
}
