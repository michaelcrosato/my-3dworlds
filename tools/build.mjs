// The two standalone games and the readable ES module. Build only from the pinned files.
import { readFileSync, readdirSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { minify } from 'terser';
import { blockHTML, gameLines } from './lines.mjs';
import { checkEngine } from './pin.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE = 'engine/my-3d2dge-3d.js', CORE = 'vendor/my-3d2dge/my-3d2dge.js', GAMES = 'src/starter3d';
const DIST = 'dist/kits/my-3d2dge-3d-', MODULE = 'dist/my-3d2dge-3d.js';
const read = file => readFileSync(join(root, file), 'utf8');
const safe = text => text.replace(/<\/script/gi, tag => '<\\/' + tag.slice(2));
const write = (file, src) => {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), src);
  console.log('built', file, Buffer.byteLength(src), 'bytes');
};

/** the sections of a source, as lines for a reader to go to: '  9093 17c. Mover' (at: the lines that stand before the source) */
const sectionLines = (src, at) => src.split('\n').flatMap((l, i, L) => {
  const sec = /^\/\* ={10,}/.test(L[i - 1] || '') && /^ \* (\d+[a-z]?)\. (.+?)(?:\s{2,}.*)?$/.exec(l), mod = /^my-3D2dge module ([A-Z-]+) v[\d.]+: (.+)$/.exec(l);
  return sec ? [`${String(at + i + 1).padStart(6)} ${sec[1]}. ${sec[2].trim()}`] : mod ? [`${String(at + i + 1).padStart(6)} module ${mod[1].toLowerCase()}: ${mod[2]}`] : [];
});
/** a source with its sections' lines written at the end of its first comment, its manual (open: that comment without its end) */
const withSections = (open, rest, close = '*/') => {
  const n = sectionLines(rest, 0).length, at = open.split('\n').length + 3 + n + 1;   // (the list's own lines come before the source)
  return [open, '', '## Sections of this file', 'The line each starts on; the comment there is its manual.', ...sectionLines(rest, at), close, rest].join('\n');
};

const LIB_LOADER = `<script>
// the libraries above, made modules: a blob of each, and the import map that gives each its names (its data-lib)
(() => {
  const imports = {};
  for (const el of document.querySelectorAll('script[data-lib]')) {
    const url = URL.createObjectURL(new Blob([el.textContent], { type: 'text/javascript' }));
    for (const name of el.dataset.lib.split(' ')) imports[name] = url;
  }
  const map = document.createElement('script');
  map.type = 'importmap'; map.textContent = JSON.stringify({ imports });
  document.currentScript.after(map);
})();
</script>`;
function packImportmap(imports) {
  const libs = new Map(), named = new Map(), text = f => readFileSync(join(root, f), 'utf8');
  const add = (path, name) => {
    if (named.has(name)) { if (named.get(name) !== path) throw new Error(`the import map's ${name} would be both ${named.get(name)} and ${path}`); return; }
    named.set(name, path);
    if (libs.has(path)) { libs.get(path).names.push(name); return; }
    const lib = { names: [name], dir: dirname(path) }; libs.set(path, lib);
    lib.src = text(path).replace(/\b(from|import)(\s*)(["'])\.\/([^"']+)\3/g, (_, word, gap, q, f) => { add(lib.dir + '/' + f, f); return word + gap + q + f + q; });
  };
  for (const [name, path] of Object.entries(imports)) add(path.slice(1), name);
  const seen = new Set(), out = [...libs].map(([path, { names, dir, src }]) => {
    const v = JSON.parse(text(dir + '/VERSION.json')), license = seen.has(dir) ? '' : `/*\n${text(dir + '/LICENSE').trim()}\n*/\n`; seen.add(dir);
    if (/<\/script|<!--/i.test(src + license) || license.split('*/').length > 2) throw new Error(`${path} or its license holds </script, <!-- or the end of a comment: it cannot be packed as it is`);
    return `<script type="text/plain" data-lib="${names.join(' ')}">\n/* ---- inlined from ${path} (${v.package} ${v.version}, ${v.license}) ---- */\n${license}${src}\n</script>`;
  });
  return [...out, LIB_LOADER].join('\n');
}
/** an attribute's value: its & and " written as entities */

// Keep the 2D manual available in the page, without a second copy in its script.
function splitCore(text) {
  const end = text.indexOf('*/'), header = text.slice(0, end);
  const at = heading => {
    const all = [...header.matchAll(new RegExp('^# my-3D2dge ' + heading + '\\b', 'gm'))];
    if (all.length !== 1) throw new Error(`${CORE} needs exactly one ${heading} heading`);
    return all[0].index;
  };
  const start = at('API card'), stop = at('guide');
  if (stop < start || end < 0) throw new Error('Check the pinned manual and guide order');
  const card = header.slice(start, stop).trimEnd();
  const note = header.split('\n').slice(1, 3).join('\n');
  return { card, note, body: text.slice(end + 2) };
}

rmSync(join(root, 'dist'), { recursive: true, force: true });
const { bootSplash } = checkEngine();
const { version } = JSON.parse(read('package.json'));
const { card, note, body } = splitCore(read(CORE));
const src = read(ENGINE), end = src.indexOf('*/');
if (end < 0 || !src.startsWith('/*!')) throw new Error('Missing the engine manual');
write(MODULE, withSections(src.slice(0, end).trimEnd(), src.slice(end + 3)));
const options = { compress: true, mangle: true, format: { comments: /^!/ } };
const engine = (await minify(src, { module: true, ...options })).code;
const core = `/*!\n${note}\n${read('vendor/my-3d2dge/LICENSE').trim()}\n*/\n` + (await minify(body, options)).code;
const games = {
  action: 'a torch-lit arena with a sword, dashes, waves of enemies and a knight',
  shooter: 'an open world to explore and fight in, in first or third person'
};
const names = readdirSync(join(root, GAMES)).filter(f => f.endsWith('.js')).sort();
const script = (file, code, mod = false) =>
  `<script${mod ? ' type="module"' : ''}>\n/* ---- inlined from ${file} ---- */\n${safe(code)}\n</script>`;
for (const file of names.filter(f => /^[1-8]\d-/.test(f))) {
  const id = file.replace(/^\d+-|\.js$/g, '');
  if (!games[id]) throw new Error('Describe ' + id + ' in tools/build.mjs');
  const parts = names.filter(f => /^(00|9)/.test(f) || f === file);
  const files = parts.map(f => GAMES + '/' + f);
  const links = new Set([...read(GAMES + '/' + file).split(/\*\/\s*$/m)[0].matchAll(new RegExp('#' + id + '/[a-z0-9]+', 'g'))].map(m => m[0]));
  const vars = { EDITION: '3D ' + id + ' kit', VERSION: version, BUILD: 'dev-build', GAMES: 'one complete game',
    CONTENTS: 'a title and ' + games[id] + '.', ENGINE: '', LINKS: 'Deep links: ' + ['#' + id, ...links].join(', ') };
  let html = read('src/starter3d.template.html').replace(/\{\{(\w+)\}\}/g, (all, k) => vars[k] ?? all);
  html = html.replace(/<!-- @boot ?(.*?) -->/g, (_, label) => bootSplash(label.trim()));
  html = html.replace('<!-- @lines -->', () => blockHTML(gameLines(files)));
  html = html.replace(/<!-- @inline-with (\S+) (\S+) -->/g, (_, part, path) => parts.includes(part) ? `<!-- @inline ${path} -->` : '');
  html = html.replace('<!-- @inline-raw API.md -->', () => safe(card));
  html = html.replace(/<!-- @inline (\S+) -->/g, (_, path) => path === 'engine/my-3d2dge.js' ? script(CORE, core) : script(path, read(path)));
  html = html.replace(/<!-- @inline-esm (\S+) -->/g, (_, path) => {
    if (path !== ENGINE) throw new Error('Unexpected ES module ' + path);
    return script(path, engine, true);
  });
  html = html.replace(/<!-- @inline-module (\S+) -->/g, (_, dir) => {
    if (dir !== GAMES) throw new Error('Unexpected game directory ' + dir);
    return script(`${dir} (${parts.join(', ')})`, files.map(read).join('\n'), true);
  });
  if (/<!-- @(?!pack-importmap)[\w-]+ |\{\{[A-Z_]+\}\}/.test(html)) throw new Error('Unfilled directive in ' + file);
  html = html.replace(/<!-- @pack-importmap -->\s*<script type="importmap">([\s\S]*?)<\/script>/, (_, map) => packImportmap(JSON.parse(map).imports));
  write(DIST + id + '.html', html);
}
