import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { transform } from 'lightningcss';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const license = (await readFile(new URL('LICENSE', root), 'utf8')).trim();
const banner = `/*!\n${license.split('\n').map(line => ` * ${line}`.trimEnd()).join('\n')}\n */`;
const styles = ['carousel', 'panzoom', 'lightbox', 'lightbox-image'];

async function writeCSS(name, css) {
  const { code } = transform({ filename: name + '.css', code: Buffer.from(css), minify: true });
  await writeFile(new URL(`${name}.css`, dist), `${banner}\n${code}\n`);
}

await mkdir(dist, { recursive: true });
const combined = [];
for (const name of styles) {
  const css = await readFile(new URL(`src/${name}.css`, root), 'utf8');
  await writeCSS(name, css);
  if (name !== 'lightbox-image') combined.push(css.replace(/^@import ['"]\.\/carousel\.css['"];\s*/m, '').trim());
}
await writeCSS('style', combined.join('\n\n'));

const esm = new URL('esm/', dist);
for (const file of await readdir(esm)) {
  if (!file.endsWith('.js')) continue;
  const target = new URL(file, esm);
  const js = await readFile(target, 'utf8');
  await writeFile(target, `${banner}\n${js}`);
}

// Each browser entry must work from a single URL, without shared chunks.
for (const name of ['index', 'autoscroll', 'lightbox-image']) {
  await build({
    root: fileURLToPath(root),
    configFile: false,
    publicDir: false,
    logLevel: 'warn',
    build: {
      target: 'es2022',
      outDir: fileURLToPath(new URL('browser/', dist)),
      emptyOutDir: name === 'index',
      lib: {
        entry: fileURLToPath(new URL(`src/${name}.ts`, root)),
        formats: ['es'],
        fileName: () => `${name}.mjs`,
      },
      rolldownOptions: { output: { minify: true } },
    },
  });
  const file = new URL(`browser/${name}.mjs`, dist);
  await writeFile(file, `${banner}\n${await readFile(file, 'utf8')}`);
}
