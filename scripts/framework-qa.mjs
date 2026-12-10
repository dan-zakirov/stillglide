import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, readdir, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { build } from 'vite';

const angular = '21.2.27';
const frameworks = {
  react: { react: '19.3.1', 'react-dom': '19.3.1' },
  vue: { vue: '3.5.47' },
  angular: {
    '@angular/common': angular,
    '@angular/compiler': angular,
    '@angular/core': angular,
    '@angular/platform-browser': angular,
    rxjs: '7.8.2',
  },
};

const fixtureSource = new URL('./framework-fixtures/', import.meta.url);
const type = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };

function install(root) {
  const windows = process.platform === 'win32';
  return new Promise((resolve, reject) => {
    const child = spawn(windows ? 'cmd.exe' : 'npm', [
      ...(windows ? ['/d', '/c', 'npm'] : []),
      'install', '--ignore-scripts', '--no-audit', '--no-fund',
    ], { cwd: root, windowsHide: true });
    let output = '';
    const capture = chunk => { output = (output + chunk.toString()).slice(-4000); };
    child.stdout.on('data', capture);
    child.stderr.on('data', capture);
    child.once('error', reject);
    child.once('close', code => {
      if (code === 0) resolve();
      else reject(new Error(`npm install in ${basename(root)} exited ${code}\n${output}`));
    });
  });
}

function documentHtml(name) {
  const notes = ['shore', 'ridge', 'pines', 'harbor'].map(id =>
    `<section hidden id="detail-${id}"><h2>${id} details</h2><p>Field observation.</p></section>`).join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Stillglide in ${name}</title></head>
<body><qa-root></qa-root>${notes}<script type="module" src="./main.mjs"></script></body></html>`;
}

async function prepare(root, name, dependencies, bytes, integrity) {
  await mkdir(root);
  await Promise.all([
    writeFile(join(root, 'package.json'), JSON.stringify({
      name: `stillglide-consumer-${name}`, private: true, type: 'module',
      dependencies: { stillglide: 'file:./candidate.tgz', ...dependencies },
    })),
    writeFile(join(root, 'candidate.tgz'), bytes),
    writeFile(join(root, 'index.html'), documentHtml(name)),
    cp(new URL('./common.mjs', fixtureSource), join(root, 'common.mjs')),
    cp(new URL(`./${name}.mjs`, fixtureSource), join(root, 'main.mjs')),
  ]);
  await install(root);
  const lock = JSON.parse(await readFile(join(root, 'package-lock.json'), 'utf8'));
  const packaged = lock.packages['node_modules/stillglide'];
  if (packaged?.integrity !== integrity) throw new Error(`${name} installed different Stillglide bytes`);
  for (const [dependency, version] of Object.entries(dependencies)) {
    if (lock.packages[`node_modules/${dependency}`]?.version !== version) {
      throw new Error(`${name} installed a different version of ${dependency}`);
    }
  }
  return packaged.version;
}

async function compile(root, name) {
  await build({
    root, configFile: false, base: './', logLevel: 'error',
    ...(name === 'react' ? { define: { 'process.env.NODE_ENV': JSON.stringify('development') } } : {}),
    build: { minify: false },
  });
  const output = join(root, 'dist');
  const files = new Map();
  for (const entry of await readdir(output, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    const key = `/${name}/${relative(output, path).split(sep).join('/')}`;
    const content = { body: await readFile(path), type: type[extname(path)] ?? 'application/octet-stream' };
    files.set(key, content);
    if (key === `/${name}/index.html`) files.set(`/${name}/`, content);
  }
  return files;
}

async function inspect(page, expected) {
  await expect.poll(() => page.evaluate(() => window.frameworkQa.state())).toMatchObject(expected);
}

async function verify(browser, url, round) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url);
    const cdp = await context.newCDPSession(page);
    const { result } = await cdp.send('Runtime.evaluate', { expression: 'window' });
    const hashListeners = async () => {
      const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId });
      return listeners.filter(listener => listener.type === 'hashchange').length;
    };
    const gallery = page.locator('[data-gallery]');
    const outside = page.getByRole('heading', { name: 'Outside the gallery' });
    const dialog = page.locator('dialog.air-lightbox[open]');
    const launch = () => page.getByRole('button', { name: 'Gallery', exact: true }).click();
    await expect(outside).toBeVisible();
    const documentId = await page.evaluate(() => window.frameworkQa.state().documentId);
    const initialHashListeners = await hashListeners();

    await launch();
    await gallery.getByRole('link', { name: 'Ridge' }).click();
    await expect(dialog).toBeVisible();
    await inspect(page, {
      documentId, requests: 1, ready: 1, destroyed: 0, dialogs: 1,
      items: ['Shore', 'Ridge'], active: 'Ridge', page: 1, position: 'fixed', scrollLock: true,
    });
    expect(await hashListeners()).toBe(initialHashListeners + 1);
    await page.getByRole('button', { name: 'Close viewer' }).click();
    await inspect(page, { destroyed: 1, dialogs: 0, active: null, scrollLock: false });
    await expect(gallery.getByRole('link', { name: 'Ridge' })).toBeFocused();

    await gallery.getByRole('button', { name: 'Change items' }).click();
    await expect(gallery.getByRole('link', { name: 'Shore' })).toHaveCount(0);
    await gallery.getByRole('link', { name: 'Ridge' }).click();
    await inspect(page, { requests: 2, ready: 2, dialogs: 1, items: ['Pines', 'Ridge', 'Harbor'], active: 'Ridge', page: 1 });
    await page.keyboard.press('ArrowRight');
    await inspect(page, { changes: 1, active: 'Harbor', page: 2, dialogs: 1 });
    await page.evaluate(() => {
      window.unmountedGallery = document.querySelector('[data-gallery]');
      history.back();
    });
    await expect(page).toHaveURL(/#outside$|\/$/);
    await expect(outside).toBeVisible();
    await expect(gallery).toHaveCount(0);
    await inspect(page, { documentId, requests: 2, destroyed: 2, dialogs: 0, active: null, scrollLock: false });
    expect(await hashListeners()).toBe(initialHashListeners);

    const unbound = await page.evaluate(() => {
      const old = window.unmountedGallery;
      const probe = document.createElement('a');
      Object.assign(probe.dataset, { airLightbox: '', airType: 'inline', airSrc: '#detail-ridge' });
      old.append(probe);
      return !old.isConnected && probe.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    expect(unbound).toBe(true);
    await inspect(page, { requests: 2, dialogs: 0 });

    await launch();
    await gallery.getByRole('button', { name: 'Open from code' }).click();
    await inspect(page, { documentId, requests: 3, ready: 3, dialogs: 1, items: ['Shore', 'Ridge'], page: 0, active: 'Shore' });
    expect(await hashListeners()).toBe(initialHashListeners + 1);
    await page.keyboard.press('Escape');
    await inspect(page, { destroyed: 3, dialogs: 0, active: null });
    await gallery.getByRole('link', { name: 'Shore' }).click();
    await inspect(page, { requests: 4, ready: 4, dialogs: 1, active: 'Shore', page: 0 });
    await page.evaluate(() => { history.back(); });
    await expect(outside).toBeVisible();
    await inspect(page, { documentId, requests: 4, ready: 4, destroyed: 4, dialogs: 0, active: null, scrollLock: false });
    expect(await hashListeners()).toBe(initialHashListeners);
    expect(errors).toEqual([]);
    console.log(`  Pass ${round} - mount, update, SPA unmount while open, remount`);
  } finally {
    await context.close();
  }
}

async function main() {
  if (process.argv.length !== 3 || extname(process.argv[2]) !== '.tgz') {
    throw new Error('Usage: node scripts/framework-qa.mjs <stillglide.tgz>');
  }
  const archive = resolve(process.argv[2]);
  if (!(await stat(archive)).isFile()) throw new Error('Expected a package archive');
  const bytes = await readFile(archive);
  const integrity = `sha512-${createHash('sha512').update(bytes).digest('base64')}`;
  const temporary = await realpath(tmpdir());
  const workspace = await realpath(await mkdtemp(join(temporary, 'stillglide-framework-')));
  const safeToRemove = dirname(workspace) === temporary && basename(workspace).startsWith('stillglide-framework-');
  if (!safeToRemove) throw new Error('Unexpected temporary consumer directory');
  let browser;
  let server;
  try {
    const packages = Object.entries(frameworks);
    const results = await Promise.allSettled(packages.map(([name, dependencies]) =>
      prepare(join(workspace, name), name, dependencies, bytes, integrity)));
    const failures = results.filter(result => result.status === 'rejected');
    if (failures.length) throw new AggregateError(failures.map(result => result.reason), 'Consumer installations failed');
    const files = new Map();
    for (const [name] of packages) {
      const bundle = await compile(join(workspace, name), name);
      for (const [path, content] of bundle) files.set(path, content);
    }
    server = createServer((request, response) => {
      const file = files.get(new URL(request.url, 'http://127.0.0.1').pathname);
      if (!file) return response.writeHead(404).end();
      response.writeHead(200, { 'Content-Type': file.type }).end(file.body);
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch();
    console.log(`Stillglide ${results[0].value} · Chromium ${browser.version()}`);
    console.log(`SHA-256 ${createHash('sha256').update(bytes).digest('hex')}`);
    for (const [name, dependencies] of packages) {
      console.log(`${name} ${Object.values(dependencies)[0]}`);
      for (const round of [1, 2]) {
        try {
          await verify(browser, `${origin}/${name}/`, round);
        } catch (error) {
          throw new Error(`${name}, pass ${round}: ${error.message}`, { cause: error });
        }
      }
    }
  } finally {
    try {
      await browser?.close();
      if (server?.listening) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    } finally {
      await rm(workspace, { recursive: true, force: true });
    }
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
