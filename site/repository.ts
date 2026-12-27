import { siteIcon } from './docs-icons';

export const repository = 'https://github.com/dan-zakirov/stillglide';

// Keep examples on the last verified registry version until the CDN files are available.
export const npmVersion = '0.1.4';

export function downloadUrl(name: string, version = __STILLGLIDE_VERSION__): string {
  return `${repository}/releases/download/v${version}/stillglide-${name}-${version}.zip`;
}

export function addRepositoryLinks(): void {
  for (const nav of document.querySelectorAll('.site-header nav')) {
    if (nav.querySelector('.repo-link')) continue;
    nav.insertAdjacentHTML('beforeend', `<a class="repo-link" href="${repository}">GitHub ${siteIcon('star', 15)}<span data-stars></span></a>`);
  }
  if (location.hostname === 'dan-zakirov.github.io') void showStars();
}

async function showStars(): Promise<void> {
  const key = 'stillglide.stars';
  try {
    const cached = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    let stars = cached?.count;
    if (!cached || Date.now() - cached.time > 900_000) {
      const response = await fetch('https://api.github.com/repos/dan-zakirov/stillglide', {
        signal: AbortSignal.timeout(4500),
      });
      if (!response.ok) return;
      stars = (await response.json()).stargazers_count;
      if (!Number.isInteger(stars)) return;
      sessionStorage.setItem(key, JSON.stringify({ count: stars, time: Date.now() }));
    }
    for (const node of document.querySelectorAll('[data-stars]')) node.textContent = String(stars);
  } catch {
    // The repository links also work offline and with storage disabled.
  }
}
