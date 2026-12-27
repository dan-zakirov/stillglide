import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { strToU8, zipSync } from 'fflate';

const { name, version, devDependencies } = JSON.parse(await readFile('package.json', 'utf8'));
globalThis.__STILLGLIDE_VERSION__ = version;
const { galleryMarkup, reactLightbox, reactCarousel, vueLightbox, vueCarousel } =
  await import('../site/docs-integration-samples.ts');

const output = `dist/downloads/${version}`;
await mkdir(output, { recursive: true });
const license = await readFile('LICENSE');
const tarball = `${name}-${version}.tgz`;
const npmPackage = await readFile(`dist/candidate/${version}/${tarball}`);
const photos = {};
for (const name of ['still-water', 'first-light']) {
  for (const size of ['', '-small']) {
    const path = `photographs/${name}${size}.webp`;
    photos[path] = await readFile('public/' + path);
  }
}

async function archive(kind, files) {
  const folder = `${name}-${kind}`;
  const entries = { [folder + '/LICENSE']: license };
  for (const [path, content] of Object.entries(files)) {
    entries[folder + '/' + path] = typeof content === 'string' ? strToU8(content) : content;
  }
  const bytes = zipSync(entries, { level: 9, mtime: new Date(2000, 0, 1) });
  await writeFile(`${output}/${folder}-${version}.zip`, bytes);
}

const bundle = await readFile('dist/browser/index.mjs');
const css = await readFile('dist/lightbox.css');
const carouselCss = await readFile('dist/carousel.css');
const head = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Stillglide · Alpine photographs</title>
<style>
  body { max-width: 760px; margin: 8vh auto; padding: 0 20px; font: 16px/1.5 system-ui; color: #17191c; }
  h1 { font: 400 clamp(36px, 6vw, 58px)/1.1 Georgia, serif; letter-spacing: -.04em; }
  nav { display: flex; gap: 20px; }
  a { color: inherit; text-underline-offset: 4px; }
  main section { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
  main img { display: block; width: 100%; height: auto; border-radius: 14px; }
</style>`;

await archive('browser', {
  ...photos,
  'README.md': `# Stillglide ${version}

Serve this folder over HTTP, for example with \`npx serve .\`, and open the local address it prints.
The photo gallery in \`index.html\` uses ES modules. Keep the files in \`dist/\` together when copying them into your site.

[Browser guide](https://dan-zakirov.github.io/stillglide/v/${version}/start/#browser)
`,
  'index.html': `${head}
<link rel="stylesheet" href="./dist/style.css">
<main>
<h1>Alpine photographs</h1>
${galleryMarkup.replaceAll('/photographs/', './photographs/')}
</main>
<script type="module">
  import { AirLightbox } from './dist/browser/index.mjs';
  AirLightbox.bind(document);
</script>
</html>`,
  'dist/browser/index.mjs': bundle,
  'dist/browser/lightbox-image.mjs': await readFile('dist/browser/lightbox-image.mjs'),
  'dist/browser/autoscroll.mjs': await readFile('dist/browser/autoscroll.mjs'),
  'dist/lightbox.css': css,
  'dist/lightbox-image.css': await readFile('dist/lightbox-image.css'),
  'dist/carousel.css': carouselCss,
  'dist/panzoom.css': await readFile('dist/panzoom.css'),
  'dist/style.css': await readFile('dist/style.css'),
});

const plugin = await readFile('examples/wordpress/stillglide.php', 'utf8');
if (!plugin.includes('Version: ' + version)) throw Error('Update the WordPress plugin version.');
await archive('wordpress', {
  'README.md': `# Stillglide for WordPress

1. In WordPress 6.5 or later, open Plugins > Add New Plugin > Upload Plugin and select the original ZIP.
2. Activate Stillglide and insert a Gallery block.
3. Link the images to their media files and choose Stillglide under Styles in the block settings.
4. Preview the page and open a photo. Other Gallery styles keep their normal behavior.
`,
  'stillglide.php': plugin,
  'gallery.js': await readFile('examples/wordpress/gallery.js'),
  'stillglide.js': bundle,
  'lightbox.css': css,
  'carousel.css': carouselCss,
});

for (const framework of ['react', 'vue']) {
  const react = framework === 'react';
  const extension = react ? 'tsx' : 'vue';
  const [gallery, carousel] = react ? [reactLightbox, reactCarousel] : [vueLightbox, vueCarousel];
  const files = {
    'package.json': JSON.stringify({
      name: `stillglide-${framework}-starter`, private: true, type: 'module',
      scripts: { dev: 'vite', build: 'vite build', preview: 'vite preview' },
      dependencies: { stillglide: `file:./${tarball}`, ...(react ? { react: '19.3.1', 'react-dom': '19.3.1' } : { vue: '3.5.47' }) },
      devDependencies: { vite: devDependencies.vite, [`@vitejs/plugin-${framework}`]: react ? '6.4.0' : '6.1.2' },
    }, null, 2) + '\n',
    'vite.config.js': `import plugin from '@vitejs/plugin-${framework}';\nexport default { plugins: [plugin()] };\n`,
    'index.html': `${head}
<nav><a href="/">Gallery</a><a href="/?carousel">Carousel</a></nav>
<h1>Alpine photographs</h1>
<main id="app"></main>
<script type="module" src="/src/main.${react ? 'tsx' : 'ts'}"></script>
</html>`,
    [`src/main.${react ? 'tsx' : 'ts'}`]: `import Gallery from './gallery/App.${extension}';
import Carousel from './carousel/App.${extension}';
${react ? "import { createRoot } from 'react-dom/client';" : "import { createApp } from 'vue';"}

const App = new URLSearchParams(location.search).has('carousel') ? Carousel : Gallery;
${react ? "createRoot(document.getElementById('app')!).render(<App />);" : "createApp(App).mount('#app');"}
`,
  };
  for (const [path, data] of Object.entries(photos)) files['public/' + path] = data;
  for (const [folder, components] of Object.entries({ gallery, carousel })) {
    for (const file of components) files[`src/${folder}/${file.name}`] = file.source + '\n';
  }
  files[tarball] = npmPackage;
  files['README.md'] = `# Stillglide with ${react ? 'React' : 'Vue'}

Run \`npm install\` and \`npm run dev\` with Node.js 22.12 or later.
The project installs Stillglide from the included npm archive. Keep \`${tarball}\` next to \`package.json\`.
Open the local address and switch between Gallery and Carousel.
Each example lives in its own directory under \`src/\`. Run \`npm run build\` for production.
`;
  await archive(framework, files);
}
