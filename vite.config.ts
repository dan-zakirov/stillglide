import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = dirname(fileURLToPath(import.meta.url));
const { name, version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const installed = process.env.STILLGLIDE_PACKAGE_DIR;
const publicEntry = /^(?:(\.\.\/src)\/|(stillglide)(?:\/|$))(index|lightbox|lightbox-image|carousel|autoscroll|panzoom|style)?(\.css)?$/;

function htmlEntries(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return htmlEntries(path);
    return entry.isFile() && path.endsWith('.html') ? [path] : [];
  });
}

export default defineConfig({
  base: './',
  define: {
    __STILLGLIDE_NAME__: JSON.stringify(name),
    __STILLGLIDE_VERSION__: JSON.stringify(version),
  },
  plugins: [{
    name: 'stillglide-site-layout',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = request.url;
        const previous = /^\/v\/0\.1\.[01234]\//;
        if (!url || !previous.test(url)) return next();
        response.writeHead(302, { Location: url.replace(previous, `/v/${version}/`) });
        response.end();
      });
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, { filename }) {
        const base = relative(dirname(filename), root).split(sep).join('/') || '.';
        const footer = readFileSync(join(root, 'site/footer.html'), 'utf8').replaceAll('{{root}}', base);
        return {
          html: html.replace('</body>', footer + '</body>'),
          tags: [{ tag: 'link', attrs: { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }, injectTo: 'head' }],
        };
      },
    },
  }, {
    name: 'stillglide-site-package',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!importer || !relative(root, importer).startsWith(`site${sep}`)) return;
      const request = publicEntry.exec(source);
      if (!request) return;
      const [, local, , entry = 'index', stylesheet] = request;
      if (installed) return resolve(installed, 'dist', stylesheet ? `${entry}.css` : `esm/${entry}.js`);
      if (!local) return resolve(root, 'src', `${entry}${stylesheet ?? '.ts'}`);
    },
  }],
  build: {
    modulePreload: { polyfill: false },
    outDir: 'dist/site',
    rollupOptions: {
      input: [
        join(root, 'index.html'),
        join(root, '404.html'),
        ...['v', 'examples', 'changelog', 'versions', 'licenses'].flatMap(directory => htmlEntries(join(root, directory))),
      ],
    },
  },
});
