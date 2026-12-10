import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const license = (await readFile(new URL('LICENSE', root), 'utf8')).trim();
const banner = `/*!\n${license.split('\n').map(line => ` * ${line}`.trimEnd()).join('\n')}\n */`;
const styles = ['carousel', 'panzoom', 'lightbox'];

await mkdir(dist, { recursive: true });
const combined = [];
for (const name of styles) {
  const css = await readFile(new URL(`src/${name}.css`, root), 'utf8');
  await writeFile(new URL(`${name}.css`, dist), `${banner}\n${css}`);
  combined.push(css.replace(/^@import ['"]\.\/carousel\.css['"];\s*/m, '').trim());
}
await writeFile(new URL('style.css', dist), `${banner}\n${combined.join('\n\n')}\n`);

const esm = new URL('esm/', dist);
for (const file of await readdir(esm)) {
  if (!file.endsWith('.js')) continue;
  const target = new URL(file, esm);
  const js = await readFile(target, 'utf8');
  await writeFile(target, `${banner}\n${js}`);
}

await build({
  root: fileURLToPath(root),
  configFile: false,
  publicDir: false,
  logLevel: 'warn',
  build: {
    target: 'es2022',
    outDir: fileURLToPath(new URL('browser/', dist)),
    emptyOutDir: true,
    lib: {
      entry: fileURLToPath(new URL('src/index.ts', root)),
      formats: ['es'],
      fileName: () => 'index.mjs',
    },
    rolldownOptions: { output: { banner } },
  },
});
