import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { candidateServer, sitePrefix } from './serve-candidate.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const metadata = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const { name, version } = metadata;
const npm = process.env.npm_execpath;
assert(npm, 'Run the candidate with npm run candidate.');
assert.match(version, /^\d+\.\d+\.\d+(?:-[\w.-]+)?$/);
const directory = join(root, 'dist', 'candidate', version);
const consumer = await mkdtemp(join(tmpdir(), 'stillglide-consumer-'));
const archiveName = `${name}-${version}.tgz`;
const archive = join(directory, archiveName);

function node(args, { cwd = root, env = process.env, capture = false } = {}) {
  const result = spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8', stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit' });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, `Command failed: ${args.slice(0, 3).join(' ')}`);
  return result.stdout;
}

function sha(bytes, encoding = 'hex') { return createHash('sha256').update(bytes).digest(encoding); }

async function inventory(folder) {
  const files = await readdir(folder, { recursive: true, withFileTypes: true });
  const entries = [];
  for (const file of files) {
    if (!file.isFile()) continue;
    const absolute = join(file.parentPath, file.name);
    const bytes = await readFile(absolute);
    entries.push({ path: relative(folder, absolute).replaceAll('\\', '/'), bytes: bytes.length, sha256: sha(bytes) });
  }
  return entries.sort((a, b) => a.path.localeCompare(b.path, 'en'));
}

async function checkBrowser(server, packagePaths) {
  await new Promise((resolveListen, reject) => server.listen(0, '127.0.0.1', resolveListen).once('error', reject));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  try {
    for (const asset of packagePaths) {
      for (const prefix of [`/npm/${name}@${version}/`, `/${name}@${version}/`]) {
        const response = await fetch(origin + prefix + asset.path);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('access-control-allow-origin'), '*');
        assert.match(response.headers.get('content-type'), asset.path.endsWith('.css') ? /text\/css/ : /text\/javascript/);
        assert.equal(sha(Buffer.from(await response.arrayBuffer())), asset.sha256);
      }
    }
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${origin}/consumer.html`);
    await page.getByRole('button', { name: 'Open viewer' }).click();
    await page.getByRole('dialog').getByRole('heading', { name: 'Hello, Stillglide' }).waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    const imageBase = `/npm/${name}@${version}/dist/`;
    await page.addStyleTag({ url: imageBase + 'lightbox-image.css' });
    await page.evaluate(async ({ imageBase, src }) => {
      const { AirImageLightbox } = await import(imageBase + 'browser/lightbox-image.mjs');
      AirImageLightbox.show({ src, alt: 'Lake', caption: 'Still water' });
    }, { imageBase, src: sitePrefix + 'photographs/still-water.webp' });
    const imageDialog = page.getByRole('dialog', { name: 'Image viewer' });
    await imageDialog.getByRole('img').evaluate(image => image.decode());
    await imageDialog.getByRole('button', { name: 'Close viewer' }).click();
    await imageDialog.waitFor({ state: 'detached' });
    await page.goto(origin + sitePrefix);
    for (const selector of ['#single-example', '#gallery-example']) {
      await page.locator(`${selector} [data-air-lightbox]`).first().click();
      const dialog = page.getByRole('dialog');
      const image = dialog.locator('.air-slide[data-current] img');
      await image.evaluate(element => element.decode());
      assert((await image.evaluate(element => element.currentSrc)).startsWith(origin + sitePrefix));
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'detached' });
    }
    await page.getByRole('button', { name: 'Русский' }).click();
    await page.getByRole('heading', { name: 'Бесплатная альтернатива Fancybox' }).waitFor();
    await page.goto(origin + sitePrefix + 'examples/media.html');
    await page.getByRole('heading', { name: 'Примеры медиа' }).waitFor();
    await page.goto(`${origin}${sitePrefix}v/${version}/demos/dialogs/`);
    await page.getByRole('combobox', { name: 'Кнопка закрытия' }).selectOption('inside');
    await page.getByRole('button', { name: 'Открыть HTML из строки' }).click();
    await page.locator('dialog [data-close-position="inside"] .air-content-close').click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    assert.equal((await page.request.get(`${origin}${sitePrefix}v/${version}/`)).status(), 200);
    assert.equal((await page.request.get(`${origin}${sitePrefix}unlisted/`)).status(), 404);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}

try {
  await mkdir(directory, { recursive: true });
  node([npm, 'pack', '--json', '--pack-destination', directory], { capture: true });
  const firstPack = sha(await readFile(archive));
  node([npm, 'pack', '--json', '--pack-destination', directory], { capture: true });
  const secondPack = await readFile(archive);
  assert.equal(sha(secondPack), firstPack, 'Independent npm pack executions must produce identical bytes.');

  await writeFile(join(consumer, 'package.json'), '{"private":true,"type":"module"}\n');
  node([npm, 'install', archive, '--save-exact', '--offline', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: consumer });
  const installed = join(consumer, 'node_modules', name);
  const installedMetadata = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'));
  assert.equal(installedMetadata.version, version);
  const consumerSource = `import { AirLightbox, AirCarousel, AirPanzoom } from '${name}';
import { AirLightbox as Lightbox, type AirLightboxItem } from '${name}/lightbox';
import { AirImageLightbox } from '${name}/lightbox-image';
import '${name}/lightbox-image.css';
import { AirCarousel as Carousel, type AirCarouselOptions } from '${name}/carousel';
import { AirPanzoom as Panzoom, type AirPanzoomOptions } from '${name}/panzoom';
import '${name}/style.css';
const item: AirLightboxItem = { type: 'html', src: '<p>Stillglide</p>' };
const carousel: AirCarouselOptions = { input: false };
const panzoom: AirPanzoomOptions = { input: false };
export { AirLightbox, AirImageLightbox, AirCarousel, AirPanzoom, Lightbox, Carousel, Panzoom, item, carousel, panzoom };
`;
  await writeFile(join(consumer, 'consumer.ts'), consumerSource);
  await writeFile(join(consumer, 'styles.d.ts'), "declare module '*.css' {}\n");
  node([join(root, 'node_modules', 'typescript', 'bin', 'tsc'), '--noEmit', '--strict', '--module', 'NodeNext', '--target', 'ES2022', 'consumer.ts', 'styles.d.ts'], { cwd: consumer });
  node(['--input-type=module', '-e', `const exports = await import('${name}'); if (![exports.AirLightbox, exports.AirCarousel, exports.AirPanzoom].every(value => typeof value === 'function')) process.exit(1);`], { cwd: consumer });

  const packedDist = join(installed, 'dist');
  const cdn = join(directory, 'cdn', `${name}@${version}`);
  await mkdir(cdn, { recursive: true });
  await cp(packedDist, join(cdn, 'dist'), { recursive: true });
  const assets = (await inventory(cdn)).filter(file => /(?:\.mjs|\.css)$/.test(file.path));
  assert(assets.some(file => file.path === 'dist/browser/index.mjs'));
  assert(assets.some(file => file.path === 'dist/browser/lightbox-image.mjs'));
  assert(assets.some(file => file.path === 'dist/lightbox-image.css'));
  const modules = await readFile(join(packedDist, 'browser', 'index.mjs'), 'utf8');
  const styles = await readFile(join(packedDist, 'style.css'), 'utf8');
  for (const asset of assets) {
    const text = await readFile(join(cdn, asset.path), 'utf8');
    assert(text.includes('Permission is hereby granted'), `Missing license in ${asset.path}`);
  }

  const packageUrl = `/npm/${name}@${version}/dist/`;
  await writeFile(join(directory, 'consumer.html'), `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Stillglide browser example</title>
<link rel="modulepreload" href="${packageUrl}browser/index.mjs" integrity="sha256-${sha(modules, 'base64')}" crossorigin="anonymous">
<link rel="stylesheet" href="${packageUrl}style.css" integrity="sha256-${sha(styles, 'base64')}" crossorigin="anonymous">
<button type="button">Open viewer</button>
<script type="module">
  import { AirLightbox } from '${packageUrl}browser/index.mjs';
  const button = document.querySelector('button');
  button.addEventListener('click', () => AirLightbox.show([{type:'html', src:'<h2>Hello, Stillglide</h2>'}], {trigger:button}));
</script></html>
`);

  const site = join(directory, 'site');
  node([npm, 'run', 'build', '--', '--outDir', site], {
    env: { ...process.env, STILLGLIDE_PACKAGE_DIR: installed },
  });
  const manifest = { name, version, archive: { path: archiveName, bytes: secondPack.length, sha256: firstPack }, cdn: assets, site: await inventory(site) };
  await writeFile(join(directory, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

  const server = candidateServer(directory, version);
  try { await checkBrowser(server, assets); }
  finally { server.close(); }
  console.log(`Verified ${archiveName}, ${assets.length} CDN assets and ${manifest.site.length} site files.`);
} finally {
  const folder = await realpath(consumer);
  const parent = await realpath(tmpdir());
  const name = relative(parent, folder);
  if (name === basename(name) && name.startsWith('stillglide-consumer-')) await rm(resolve(folder), { recursive: true, force: true });
}
