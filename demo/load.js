// Tylko do testów: buduje serwer demo tak jak dla przeglądarki i uruchamia go w Node.js.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';
import { alias } from './vite.config.js';

export async function loadDemo() {
  const outDir = path.join(import.meta.dirname, '../node_modules/.demo-test');
  await build({
    configFile: false, logLevel: 'error', root: import.meta.dirname, resolve: { alias },
    ssr: { noExternal: true, external: ['sql.js'] },
    build: { ssr: path.join(import.meta.dirname, 'backend.js'), outDir, emptyOutDir: true, target: 'node22' },
  });
  const out = fs.readdirSync(outDir).find((f) => /^backend\.m?js$/.test(f));
  const demo = await import(pathToFileURL(path.join(outDir, out)).href);
  await demo.start(fs.readFileSync(createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm')));
  return demo;
}
