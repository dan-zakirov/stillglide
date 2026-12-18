import TurndownService from 'turndown';

// Run in the prerender browser. Keep the article and example code, not the interactive controls.
export function article({ html, url }) {
  const main = new DOMParser().parseFromString(html, 'text/html').querySelector('main');
  for (const panel of main.querySelectorAll('[role=tabpanel]')) {
    const label = document.createElement('strong');
    label.textContent = panel.dataset.label;
    panel.prepend(label);
  }
  for (const node of main.querySelectorAll(
    'nav, .mobile-index, .example-nav, script, style, svg, picture, img, video, audio, iframe, form, button, select, input, [aria-hidden=true], [role=tablist], [data-lesson], [data-card-carousel]',
  )) node.remove();
  for (const card of main.querySelectorAll('.catalog-card, .module-card')) {
    const item = document.createElement('p');
    const label = card.querySelector('h3').textContent.trim();
    const description = card.querySelector('p').textContent;
    card.replaceWith(item);
    card.textContent = label;
    item.append(card, ' - ' + description);
  }
  for (const a of main.querySelectorAll('a[href]')) {
    const href = new URL(a.getAttribute('href'), url);
    if (!/^https?:$/.test(href.protocol) || a.matches('h2 > a, h3 > a, .option-name')) {
      a.replaceWith(...a.childNodes, ' ');
    } else if (a.textContent.trim() || a.dataset.airCaption) {
      a.href = href.href;
      if (!a.textContent.trim()) a.textContent = a.dataset.airCaption;
      if (a.nextSibling?.nodeName === 'A') a.after(' · ');
    } else {
      a.remove();
    }
  }
  for (const code of main.querySelectorAll('pre code')) {
    const language = code.dataset.language ?? (code.id === 'html-source' ? 'html' : 'typescript');
    code.className = 'language-' + (language === 'xml' ? 'html' : language);
  }
  return main.innerHTML;
}

const converter = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-' });
converter.addRule('summary', {
  filter: 'summary',
  replacement: text => '\n\n**' + text.trim() + '**\n\n',
});
converter.addRule('tables', {
  filter: 'table',
  replacement(_, table) {
    const rows = Array.from(table.querySelectorAll('tr'), row =>
      Array.from(row.children, cell => cell.textContent.trim().replace(/\s+/g, ' ').replaceAll('|', '\\|')));
    rows.splice(1, 0, rows[0].map(() => '---'));
    return '\n\n' + rows.map(row => '| ' + row.join(' | ') + ' |').join('\n') + '\n\n';
  },
});

export function markdown(html, url, version, lang) {
  const body = converter.turndown(html);
  const titleEnd = body.indexOf('\n');
  const label = lang === 'ru' ? 'Открыть на сайте' : 'View on the website';
  return body.slice(0, titleEnd) + '\n\nStillglide ' + version + ' · [' + label + '](' + url + ')' + body.slice(titleEnd) + '\n';
}

export function* collections(articles, homepage, version) {
  for (const lang of ['en', 'ru']) {
    const ru = lang === 'ru';
    const prefix = ru ? 'ru/' : '';
    const base = homepage + prefix;
    const local = (en, russian) => ru ? russian : en;
    const intro = [
      '# Stillglide ' + version, '',
      '> ' + local(
        'Stillglide is an MIT-licensed JavaScript lightbox for photos, galleries, videos and HTML dialogs. Touch carousels and image zoom are available as separate modules. Written in TypeScript with no runtime dependencies. Install with `npm install stillglide` or use the CDN links in Quick start.',
        'Stillglide - лайтбокс на JavaScript для фотографий, галерей, видео и HTML-окон под лицензией MIT. Карусели с поддержкой жестов и масштабирование изображений можно подключить отдельно. Библиотека написана на TypeScript и работает без внешних зависимостей. Установка через `npm install stillglide` или CDN из раздела «Быстрый старт».',
      ), '',
    ];
    const index = [...intro];
    const full = [...intro];
    const groups = [
      [local('Getting started', 'С чего начать'), /^v\/[^/]+\/(?:start\/|integrations\/|accessibility\/)?$/],
      [local('Guides', 'Руководства'), /\/guide\//],
      ['API', /\/api\//],
      [local('Examples and source files', 'Примеры и исходники'), /\/demos\/|^examples\//],
      [local('Project', 'Проект'), /.*/],
    ];
    const pages = articles.filter(item => item.lang === lang);
    const order = ['', 'start/', 'integrations/', 'accessibility/'].map(path => 'v/' + version + '/' + path);
    const priority = path => order.includes(path) ? order.indexOf(path) : order.length;
    pages.sort((a, b) => priority(a.path) - priority(b.path));
    for (const [heading, pattern] of groups) {
      index.push('## ' + heading, '');
      for (const page of pages.filter(page => pattern.test(page.path))) {
        index.push(`- [${page.title}](${homepage}${page.md}): ${page.description}`);
        full.push(page.text.trimEnd(), '', '---', '');
        pages.splice(pages.indexOf(page), 1);
      }
      index.push('');
    }
    index.push('## Optional', '',
      `- [${local('Full documentation', 'Документация одним файлом')}](${base}llms-full.txt)`,
      `- [${ru ? 'English' : 'Русский'}](${homepage}${ru ? '' : 'ru/'}llms.txt)`,
      '- [npm](https://www.npmjs.com/package/stillglide)',
      '- [GitHub](https://github.com/dan-zakirov/stillglide)', '');
    yield [prefix + 'llms.txt', index.join('\n')];
    yield [prefix + 'llms-full.txt', full.join('\n')];
  }
}
