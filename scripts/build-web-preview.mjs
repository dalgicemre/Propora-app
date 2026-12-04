#!/usr/bin/env node
/**
 * Builds a portable web preview: the regular web export, rewritten so it runs
 * from any folder of any static host (for example a private preview link),
 * not only from the root of a domain.
 *
 *   npm run build:web-preview      → dist-preview/
 *
 * What changes compared with `expo export --platform web`:
 *  - A small inline script at the top of index.html records the folder the
 *    page was loaded from, adds a <base> element for it, and then shows the
 *    app's start route ("/") so Expo Router does not read the host's folder
 *    as a route.
 *  - Paths to the app's own files become relative to that folder: in
 *    index.html through the <base> element, and in the JavaScript bundles
 *    (lazy screen bundles and fonts) through the recorded folder, because the
 *    bundle loader resolves paths against the current address, which the app
 *    changes as it navigates.
 *
 * The preview is for looking at the app. It is a guest-mode build: no backend
 * keys are compiled in unless they are set in the environment when building.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const dist = join(root, 'dist');
const out = join(root, 'dist-preview');

if (!process.argv.includes('--skip-export')) {
  execFileSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', 'dist'], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, APP_VARIANT: process.env.APP_VARIANT ?? 'preview' },
  });
}
if (!existsSync(join(dist, 'index.html'))) throw new Error('dist/index.html not found: run the web export first');

rmSync(out, { recursive: true, force: true });
cpSync(dist, out, { recursive: true });

// Some static hosts (including private preview links) reserve names that start
// with "_", so "_expo/static/…" becomes "static/…" and files such as
// "_layout-<hash>.js" or "__common-<hash>.js" get an "x" in front. Every name
// carries a content hash, so replacing it as plain text cannot hit anything else.
const staticDir = join(out, '_expo', 'static');
if (existsSync(staticDir)) {
  cpSync(staticDir, join(out, 'static'), { recursive: true });
  rmSync(join(out, '_expo'), { recursive: true, force: true });
}
const renamed = [];
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
for (const file of walk(out)) {
  const name = file.slice(file.lastIndexOf('/') + 1);
  if (name.startsWith('_')) {
    renameSync(file, file.slice(0, file.length - name.length) + 'x' + name);
    renamed.push(name);
  }
}
const renameRefs = (text) => renamed.reduce((acc, name) => acc.replaceAll(`/${name}`, `/x${name}`), text);

const BASE = 'globalThis.__PREVIEW_BASE__';
// In HTML and CSS: relative paths, resolved through <base> or the stylesheet's own address.
const relative = (text) =>
  text
    .replaceAll('"/_expo/static/', '"static/')
    .replaceAll('"/assets/', '"assets/')
    .replaceAll('href="/favicon.ico"', 'href="favicon.ico"');
// In bundles these paths only appear as string values ("id":"/_expo/…" and exports="/assets/…"),
// so each literal can become an expression that prefixes the recorded folder.
const prefixed = (text) =>
  text.replaceAll('"/_expo/static/', `${BASE}+"static/`).replaceAll('"/assets/', `${BASE}+"assets/`);

let rewritten = 0;
for (const file of walk(join(out, 'static'))) {
  if (!file.endsWith('.js') && !file.endsWith('.css')) continue;
  const before = readFileSync(file, 'utf8');
  const after = renameRefs(file.endsWith('.js') ? prefixed(before) : relative(before));
  if (after !== before) {
    writeFileSync(file, after);
    rewritten++;
  }
}

const boot = `<script>
  // Portable preview: resolve the app's files from the folder this page was
  // loaded from, then start the app at its home route.
  (function () {
    var folder = location.pathname.replace(/[^/]*$/, '');
    window.__PREVIEW_BASE__ = folder;
    var base = document.createElement('base');
    base.href = folder;
    document.head.prepend(base);
    if (location.pathname !== '/') history.replaceState(history.state, '', '/' + location.hash);
  })();
</script>`;
const indexPath = join(out, 'index.html');
const html = renameRefs(relative(readFileSync(indexPath, 'utf8')));
if (!html.includes('<head>')) throw new Error('index.html has no <head>');
writeFileSync(indexPath, html.replace('<head>', `<head>\n${boot}`));
rmSync(join(out, 'metadata.json'), { force: true });

console.log(`Web preview written to dist-preview/ (${rewritten} bundle files rewritten).`);
