const storageKey = 'stillglide.docs.language';
const requested = new URLSearchParams(location.search).get('lang');
export const siteRoot = document.documentElement.dataset.siteRoot;

function preferred() {
  if (requested === 'ru' || requested === 'en') return requested;
  if (siteRoot && document.documentElement.lang === 'ru') return 'ru';
  try {
    return localStorage.getItem(storageKey) === 'ru' ? 'ru' : 'en';
  } catch {
    return 'en';
  }
}

export const language = preferred();

function languageUrl(lang: string) {
  const url = new URL(location.href);
  if (siteRoot) {
    const path = url.pathname.slice(siteRoot.length).replace(/^ru\//, '');
    url.pathname = siteRoot + (lang === 'ru' ? 'ru/' : '') + path;
    url.searchParams.delete('lang');
  } else {
    url.searchParams.set('lang', lang);
  }
  return url;
}

// Keep existing bookmarks and the saved preference working on the static site.
if (siteRoot && (requested === 'ru' || requested === 'en' || language !== document.documentElement.lang)) {
  if (requested === 'en' || requested === 'ru') {
    try { localStorage.setItem(storageKey, requested); } catch {}
  }
  location.replace(languageUrl(language));
}

export async function initializePageLanguage() {
  document.documentElement.lang = language;
  if (!siteRoot) {
    const navigation = document.querySelector('.wide-nav');
    if (navigation) navigation.insertAdjacentHTML('afterend', languageSwitch());
    else document.querySelector('.example-nav')?.insertAdjacentHTML('beforeend', languageSwitch());
    localizeLinks();
  }
  enableLanguageSwitch();

  if (language === 'ru') {
    const russian = await import('./ru');
    if (!siteRoot) document.title = russian.translate(document.title);
    russian.localizePage();
  }
  document.dispatchEvent(new Event('stillglide:render'));
}

export function localizeLinks() {
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const path = link.getAttribute('href')!;
    if (link.origin === location.origin && !path.startsWith('#') && !link.search &&
        (link.pathname.endsWith('/') || link.pathname.endsWith('.html'))) {
      link.setAttribute('href', docLink(path));
    }
  }
}

export function docLink(path: string) {
  if (language === 'en' && requested !== 'en') return path;
  const [page, hash] = path.split('#');
  return page + '?lang=' + language + (hash ? '#' + hash : '');
}

export function languageSwitch() {
  return `<div class="doc-language" role="group" aria-label="Page language">
    <button type="button" lang="en" translate="no" aria-label="EN - English" aria-pressed="${language === 'en'}">EN</button>
    <button type="button" lang="ru" translate="no" aria-label="RU - Русский" aria-pressed="${language === 'ru'}">RU</button>
  </div>`;
}

export function enableLanguageSwitch() {
  document.querySelectorAll<HTMLButtonElement>('.doc-language button').forEach(button => {
    button.addEventListener('click', () => {
      try {
        localStorage.setItem(storageKey, button.lang);
      } catch {
        // The URL also carries the selection when storage is disabled.
      }
      if (language === button.lang) return;
      location.assign(languageUrl(button.lang));
    });
  });
}
