import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const mime = {
  '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.vtt': 'text/vtt; charset=utf-8',
  '.tgz': 'application/gzip', '.ts': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
};

export const sitePrefix = '/preview/stillglide/';

export function candidateServer(directory, version, prefix = sitePrefix) {
  const packageName = `stillglide@${version}`;
  const cdn = resolve(directory, 'cdn', packageName);
  const site = resolve(directory, 'site');
  return createServer(async (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    if (request.method !== 'GET' && request.method !== 'HEAD') { response.writeHead(405).end(); return; }
    try {
      const path = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
      const cdnPrefix = [`/npm/${packageName}/`, `/${packageName}/`].find(prefix => path.startsWith(prefix));
      const root = cdnPrefix ? cdn : path.startsWith(prefix) ? site : directory;
      const key = path.slice(cdnPrefix?.length ?? (root === site ? prefix.length : 1));
      let file = resolve(root, key);
      const check = relative(root, file);
      if (isAbsolute(check) || check === '..' || check.startsWith('..\\') || check.startsWith('../')) { response.writeHead(404).end(); return; }
      if ((await stat(file)).isDirectory()) {
        if (!path.endsWith('/')) { response.writeHead(302, { Location: `${path}/` }).end(); return; }
        file = resolve(file, 'index.html');
      }
      const bytes = await readFile(file);
      const headers = {
        'Content-Type': mime[extname(file)] ?? 'application/octet-stream',
        'Content-Length': bytes.length,
        'Accept-Ranges': 'bytes',
        'Cache-Control': cdnPrefix ? 'public, max-age=31536000, immutable' : 'no-cache',
        ...(cdnPrefix ? { 'Access-Control-Allow-Origin': '*' } : {}),
      };
      const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
      if (range) {
        const from = Number(range[1]);
        const to = range[2] ? Math.min(Number(range[2]), bytes.length - 1) : bytes.length - 1;
        if (from > to) { response.writeHead(416, { 'Content-Range': `bytes */${bytes.length}` }).end(); return; }
        response.writeHead(206, { ...headers, 'Content-Length': to - from + 1, 'Content-Range': `bytes ${from}-${to}/${bytes.length}` });
        response.end(request.method === 'HEAD' ? undefined : bytes.subarray(from, to + 1));
      } else {
        response.writeHead(200, headers);
        response.end(request.method === 'HEAD' ? undefined : bytes);
      }
    } catch {
      response.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      const notFound = await readFile(resolve(site, '404.html'), 'utf8')
        .then(html => html.includes('<base ') ? html : html.replace('<head>', `<head><base href="${prefix}">`))
        .catch(() => '<h1>Page not found</h1>');
      response.end(request.method === 'HEAD' ? undefined : notFound);
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const { version } = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
  const directory = resolve(root, 'dist', 'candidate', version);
  const port = Number(process.argv[2] ?? 4174);
  candidateServer(directory, version).listen(port, '127.0.0.1', () => {
    console.log(`http://127.0.0.1:${port}${sitePrefix}`);
  });
}
