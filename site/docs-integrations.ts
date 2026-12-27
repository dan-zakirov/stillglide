import './docs-integrations.css';
import { downloadUrl, npmVersion } from './repository';
import { copyLabel, siteIcon } from './docs-icons';
import {
  angularFiles, reactCarousel, reactLightbox, typescriptFile, vanillaFiles,
  vueCarousel, vueLightbox, wordpressFiles,
} from './docs-integration-samples';
import type { IntegrationFile } from './docs-integration-samples';
import type { LinkTo, Section } from './docs-guides';
import { escapeHtml } from './docs-shared';

type Tab = { id: string; title: string; html: string };
type Code = (source: string, language?: string) => string;
type TabAppearance = 'platforms' | 'modules' | 'files';

const copyButton = `<button type="button" class="copy-code" data-integration-copy>${copyLabel()}</button>`;

function renderTabs(id: string, label: string, entries: Tab[], appearance: TabAppearance): string {
  const isSource = appearance === 'files';
  return `<div class="integration-tabs integration-${appearance}${isSource ? ' integration-code' : ''}" data-integration-tabs="${appearance}">
    <div class="integration-tab-bar">
      <div role="tablist" aria-label="${label}">${entries.map((tab, index) => `<button type="button" role="tab" id="${id}-tab-${index + 1}" aria-selected="${index === 0}" aria-controls="${tab.id}" tabindex="${index === 0 ? 0 : -1}">${escapeHtml(tab.title)}</button>`).join('')}</div>
      ${isSource ? copyButton : ''}
    </div>
    ${entries.map((tab, index) => `<div role="tabpanel" id="${tab.id}" aria-labelledby="${id}-tab-${index + 1}"${isSource ? '' : ' tabindex="0"'}${index === 0 ? '' : ' hidden'}>${tab.html}</div>`).join('')}
  </div>`;
}

function fileTabs(id: string, files: IntegrationFile[], code: Code): string {
  return renderTabs(id, 'Source files', files.map((file, index) => ({
    id: `${id}-file-${index + 1}`,
    title: file.name,
    html: code(file.source, file.language),
  })), 'files');
}

function fileBlock(file: IntegrationFile, code: Code): string {
  return `<div class="integration-code">
    <div class="integration-tab-bar"><span class="integration-file-label">${escapeHtml(file.name)}</span>${copyButton}</div>
    ${code(file.source, file.language)}
  </div>`;
}

function frameworkModules(id: string, href: LinkTo, code: Code, lightbox: IntegrationFile[], carousel: IntegrationFile[]): string {
  const gallery = `${id}-lightbox`;
  const track = `${id}-carousel`;
  return renderTabs(id, 'Stillglide module', [
    {
      id: gallery,
      title: 'Lightbox',
      html: '<p>Copy the two files into <code>src</code>. Open either thumbnail to browse the group. New links inside the mounted gallery are picked up by the same binding.</p>' +
        fileTabs(gallery, lightbox, code) + `<p class="integration-demo-link"><a href="${href('demos/photos/')}">Try the photo gallery demo</a></p>`,
    },
    {
      id: track,
      title: 'Carousel',
      html: '<p>Copy the two files into <code>src</code>. Swipe or use the controls to move between photos. AirCarousel renders its slides inside the empty host element.</p>' +
        fileTabs(track, carousel, code) + `<p class="integration-demo-link"><a href="${href('demos/carousel-layout/')}">Try the Carousel layouts demo</a></p>`,
    },
  ], 'modules');
}

function starter(name: 'React' | 'Vue'): string {
  return `<a class="site-button" href="${downloadUrl(name.toLowerCase())}">${siteIcon('download')} Download ${name} starter</a>
    <p>Unzip the project, open its folder and run <code>npm install</code>, <code>npm run dev</code> to start the demo.</p>`;
}

export function integrationSections(href: LinkTo, asset: LinkTo, code: Code): Section[] {
  const platformTabs: Tab[] = [
    {
      id: 'react', title: 'React',
      html: starter('React') + '<p>In a React + TypeScript project, attach Stillglide in an effect and release it in the effect’s cleanup.</p>' +
        frameworkModules('react', href, code, reactLightbox, reactCarousel),
    },
    {
      id: 'vue', title: 'Vue',
      html: starter('Vue') + '<p>In a Vue 3 + TypeScript project, use template refs for the DOM elements and release the binding or instance when the view unmounts.</p>' +
        frameworkModules('vue', href, code, vueLightbox, vueCarousel),
    },
    {
      id: 'angular', title: 'Angular',
      html: '<h3>Angular</h3><p>Import <code>Gallery</code> in your parent component and render <code>&lt;app-gallery /&gt;</code>. Add the stylesheet import to the project’s global styles. The gallery binds after the browser renders it and releases the viewer with the component.</p>' + fileTabs('angular-lightbox', angularFiles, code),
    },
    {
      id: 'vanilla', title: 'Vanilla',
      html: `<h3 id="html">HTML and ESM</h3><p>Put both files in the directory served by your bundler. Open the page over HTTP to try the links. For native ESM imports, see <a href="${href('start/#browser')}">browser setup without a bundler</a>.</p>` +
        fileTabs('vanilla-lightbox', vanillaFiles, code) + '<h3 id="typescript">TypeScript</h3><p>Use the typed setup helper when you mount the gallery from another module. Call its returned function when removing the binding.</p>' + fileBlock(typescriptFile, code),
    },
    {
      id: 'wordpress', title: 'WordPress',
      html: `<a class="site-button" href="${downloadUrl('wordpress')}">${siteIcon('download')} Download WordPress plugin</a>
        <p>Upload the ZIP in Plugins → Add Plugin. In the block editor, choose the Stillglide style for a Gallery block and link its images to media files.</p>` +
        '<h3>Use a theme instead</h3><p>Copy <code>dist/style.css</code> and <code>dist/browser/index.mjs</code> from the same package release into the active theme’s <code>assets/stillglide/</code> directory. Save <code>gallery.mjs</code> beside them, add the PHP to your theme and paste the markup into a Custom HTML block. Upload the photos and update their URLs if you store them in the media library.</p>' + fileTabs('wordpress-lightbox', wordpressFiles, code),
    },
  ];
  const photographs = ['still-water.webp', 'still-water-small.webp', 'first-light.webp', 'first-light-small.webp'];
  return [
    {
      id: 'install',
      title: 'Install from npm',
      html: '<p>Run this command from the root of your project to match the examples below.</p>' +
        `<div class="integration-code integration-command">
          ${code(`npm install ${__STILLGLIDE_NAME__}@${npmVersion}`, 'bash')}${copyButton}
        </div>` +
        `<details class="source integration-assets"><summary>${siteIcon('chevron')} Download the sample photos</summary><div class="source-body"><p>Serve the files at <code>/photographs/</code>. With Vite, place them in <code>public/photographs/</code>.</p>
          <ul>${photographs.map(file => `<li><a href="${asset(`photographs/${file}`)}" download>${file}</a></li>`).join('')}</ul></div></details>`,
    },
    {
      id: 'frameworks',
      title: 'Examples by stack',
      anchors: platformTabs.flatMap(({ id, title }) => id === 'vanilla'
        ? [{ id: 'html', title: 'HTML and ESM' }, { id: 'typescript', title: 'TypeScript' }]
        : [{ id, title }]),
      html: renderTabs('platform', 'Integration platform', platformTabs, 'platforms') +
        '<p class="integration-status" role="status" data-integration-status></p>',
    },
    {
      id: 'cleanup',
      title: 'Updating and removing views',
      html: '<p>Delegated triggers can change within a bound root. Retain the viewer instance and destroy it if the owning component unmounts while it is open. For Carousel, edit the slides through its API or create a fresh instance when the data changes. Destroy Panzoom when replacing its viewport.</p>' +
        `<p class="related-links"><a href="${href('api/lightbox/#lifecycle')}">Lightbox lifecycle</a><a href="${href('api/carousel/#lifecycle')}">Carousel lifecycle</a><a href="${href('api/panzoom/#lifecycle')}">Panzoom lifecycle</a></p>`,
    },
  ];
}

export function enableIntegrations(): void {
  const copyTimers = new WeakMap<HTMLElement, number>();
  const groups = Array.from(document.querySelectorAll<HTMLElement>('[data-integration-tabs]'), group => {
    const list = group.querySelector<HTMLElement>(':scope > .integration-tab-bar > [role="tablist"]')!;
    const tabs = Array.from(list.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const panels = Array.from(group.querySelectorAll<HTMLElement>(':scope > [role="tabpanel"]'));

    const select = (index: number) => {
      for (const [position, tab] of tabs.entries()) {
        const selected = index === position;
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
        panels[position].hidden = !selected;
      }
    };

    list.addEventListener('click', event => {
      const tab = (event.target as Element).closest<HTMLButtonElement>('[role="tab"]');
      const index = tab ? tabs.indexOf(tab) : -1;
      if (index < 0) return;
      select(index);
      const copy = group.querySelector<HTMLButtonElement>(':scope > .integration-tab-bar > [data-integration-copy]');
      if (copy && copyTimers.has(copy)) {
        window.clearTimeout(copyTimers.get(copy));
        copyTimers.delete(copy);
        copy.innerHTML = copyLabel();
      }
      if (group.dataset.integrationTabs === 'platforms') {
        const hash = `#${panels[index].id}`;
        if (location.hash !== hash) history.pushState(null, '', hash);
      }
    });

    list.addEventListener('keydown', event => {
      const index = tabs.indexOf(event.target as HTMLButtonElement);
      if (index < 0) return;
      const positions: Record<string, number> = {
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        ArrowRight: (index + 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      };
      if (!Object.hasOwn(positions, event.key)) return;
      event.preventDefault();
      tabs[positions[event.key]].focus();
    });

    return { panels, select };
  });

  const selectFromHash = () => {
    if (!location.hash) {
      groups[0]?.select(0);
      return;
    }
    const target = document.getElementById(location.hash.slice(1));
    if (!target) return;
    for (const { panels, select } of groups) {
      const index = panels.findIndex(panel => panel.contains(target));
      if (index !== -1) select(index);
    }
  };
  selectFromHash();
  window.addEventListener('hashchange', selectFromHash);

  const status = document.querySelector<HTMLElement>('[data-integration-status]');
  document.querySelector('main')?.addEventListener('click', async event => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-integration-copy]');
    const block = button?.closest('.integration-code')?.querySelector<HTMLElement>(':scope > pre > code, :scope > [role="tabpanel"]:not([hidden]) > pre > code');
    if (!button || !block || !status) return;
    try {
      await navigator.clipboard.writeText(block.textContent ?? '');
      button.innerHTML = copyLabel(true);
      status.textContent = 'Source copied.';
      window.clearTimeout(copyTimers.get(button));
      copyTimers.set(button, window.setTimeout(() => {
        button.innerHTML = copyLabel();
        copyTimers.delete(button);
      }, 1800));
    } catch {
      const range = document.createRange();
      range.selectNodeContents(block);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      status.textContent = 'Source selected. Use your browser’s copy command.';
    }
  });
}
