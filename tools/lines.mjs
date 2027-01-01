// The games' words, with both engines' settings. Run node tools/lines.mjs <page> --check to check the blocks.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve as resolvePath } from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { load } from './pin.mjs';

// the engine: the repository's core and its modules, through engine-lib
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const ID = /^[a-z0-9_]+(\.[a-z0-9_]+)*$/;
const OK = v => (typeof v === 'string' && v !== '') || (!!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length > 0 && Object.values(v).every(s => typeof s === 'string'));
let ENGINE = null;
/** the engine's own lines (its menus, notices, key names) and its modules': { id: English } */
export function engineAll() { if (!ENGINE) ENGINE = load().lang.engineLines(); return ENGINE; }
/** the 3D engine's lines (its settings), read from its source as data (it needs three.js to run) */
export function engine3dLines() {
  const f = join(root, 'engine/my-3d2dge-3d.js'); if (!existsSync(f)) throw new Error('Missing ' + f);
  const src = readFileSync(f, 'utf8'), out = {};
  const grab = (start, end) => { const i = src.indexOf(start); if (i < 0) return null; const j = src.indexOf(end, i); return vm.runInNewContext('(' + src.slice(i + start.length - 1, j + end.length - 1) + ')'); };
  const specs = grab('World3D.SETTINGS = [', '\n];') || [];
  if (!specs.length) throw new Error('No World3D settings found in ' + f);
  for (const sp of specs) { const id = 'engine.setting.' + sp.key; out[id] = sp.label; if (sp.help) out[id + '.help'] = sp.help; for (const o of sp.options || []) out[id + '.' + o[0]] = o[1]; }
  return out;
}
export function engineLines() { return { ...engineAll(), ...engine3dLines() }; }
/** a part's lines file beside it (src/starter3d/30-shooter.js -> 30-shooter.lines.json), or null */
export function partLines(file) { const f = join(root, file.replace(/\.js$/, '.lines.json')); return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null; }
// Keep duplicate ids only where both parts give the same words.
export function gameLines(parts) {
  const out = { version: 1, language: 'en', lines: {}, notes: {}, max: {}, names: [], brief: '' }, briefs = [];
  for (const p of parts) {
    const L = partLines(p); if (!L) continue;
    for (const k of ['lines', 'notes', 'max']) for (const [id, v] of Object.entries(L[k] || {})) { if (k === 'lines' && id in out.lines && JSON.stringify(out.lines[id]) !== JSON.stringify(v)) throw new Error(p + ': line ' + id + ' is another part\'s too, in other words'); out[k][id] = v; }   // (the same line in two parts, action.thrust, is one)
    for (const n of L.names || []) if (!out.names.includes(n)) out.names.push(n);
    if (L.brief) briefs.push(L.brief);
    if (L.wordPlay) out.wordPlay = true;
  }
  out.lines = Object.assign(out.lines, engineLines());
  out.brief = briefs.join('\n\n') + (briefs.length ? '\n\n' : '') + 'Lines with ids starting engine. are the engine\'s own words: its pause menu, settings, controls screen, notices and key names, shown on every game made with it. Keep them short: they sit on buttons and in narrow rows.';
  if (!Object.keys(out.notes).length) delete out.notes; if (!Object.keys(out.max).length) delete out.max; if (!out.names.length) delete out.names;
  return out;
}
export function blockHTML(obj, id = 'game-lines') {
  const j = v => JSON.stringify(v).replace(/</g, '\\u003c'), rows = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) rows.push('  ' + j(k) + ': {\n' + Object.entries(v).map(([a, b]) => '    ' + j(a) + ': ' + j(b)).join(',\n') + '\n  }');
    else rows.push('  ' + j(k) + ': ' + j(v));
  }
  return `<script type="application/json" id="${id}">\n{\n${rows.join(',\n')}\n}\n</script>`;
}
const OPEN = id => `<script type="application/json" id="${id}">`;
/** the block in a page: where it starts and ends and its JSON text. An example of one in other text (the API card, inlined
 *  in a kit's head, shows one) is passed over: the block is the first whose text is JSON; failing that, the first */
function findBlock(html, id) {
  const o = OPEN(id); let i = -1, first = null;
  while ((i = html.indexOf(o, i + 1)) >= 0) {
    const j = html.indexOf('</script>', i); if (j < 0) break;
    const hit = { start: i, end: j + 9, text: html.slice(i + o.length, j) };
    try { JSON.parse(hit.text); return hit; } catch (e) { first = first || hit; }
  }
  return first;
}
/** a page's block read (null when it has none; throws on broken JSON) */
export function readBlock(html, id = 'game-lines') { const b = findBlock(html, id); return b ? JSON.parse(b.text) : null; }
/** a page with its block put in (in place of the old one, else at the end of its <head>) */
export function putBlock(html, obj, id = 'game-lines') {
  const b = blockHTML(obj, id), at = findBlock(html, id);
  if (at) return html.slice(0, at.start) + b + html.slice(at.end);
  if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, () => b + '\n</head>');
  throw new Error('the page has no <head> to put the ' + id + ' block in');
}
// ---- right to left: what turns round ----
// (the marks that keep a value's run whole, right to left: E.t's U+2068 ... U+2069, U+2066 and U+2067 too)
const ISOLATED = /[\u2066-\u2068][^\u2066-\u2069]*\u2069/g;
/** what turns round in a right-to-left run, outside any isolate: a sign before its number ('+12%' reads '12%+'), a
 *  count over a count with spaces ('1 / 7' reads '7 / 1'), two isolated values side by side ('WASD' reads 'DSAW'): the
 *  names of those found, [] for none. rtlFlips holds every line to it (tools/ed-words.mjs) */
export function flips(s) {
  s = String(s); const out = [];
  if (/\u2069[\u2066-\u2068]/.test(s)) out.push('two isolated values side by side');
  let t = s, prev; do { prev = t; t = t.replace(ISOLATED, '\u0001'); } while (t !== prev);
  if (/(^|[\s(:：،,])[+−±-][\d\u0001]/.test(t)) out.push('a sign before its number');
  if (/[\d\u0001]\s+\/\s+[\d\u0001]/.test(t)) out.push('a count over a count');
  return out;
}
/** the lines that turn round right to left, of lines ({ id: text or plural forms }): [{ id, text (its English), problem
 *  (flips' name for it) }]. Each line as E.t draws it in ar-XB (every blank filled, an isolated value, and E.t's own runs
 *  made: LANG_RUNS, section 6b of engine/my-3d2dge.js; each plural form E.t picks) is held to flips(), and each form as
 *  written, its blanks isolated values, to flips()'s sign: E.t takes a sign before a blank into the value's run, but a
 *  value filled after it (Emberdeep's TXCAPS) is isolated alone and a translation may write its sign apart, so a signed
 *  value is one blank with its sign in the value the code passes ('{armor} Armor', armor: '+' + NUM(n)), never '+{armor}'
 *  or '+4%' in the line. skip(id): the lines passed over (dev.*, which translation skips) */
export function rtlFlips(lines, skip = id => id.startsWith('dev.')) {
  const E = load(), mine = Object.entries(lines || {}).filter(([id, v]) => !skip(id) && v && (typeof v === 'string' || typeof v === 'object'));
  E.lang.load({ lines: { language: 'en', lines: Object.fromEntries(mine) }, lang: 'ar-XB', page: false });
  const out = [], seen = new Set(), put = (id, text, problem) => { if (!seen.has(id + '|' + problem)) { seen.add(id + '|' + problem); out.push({ id, text, problem }); } };
  for (const [id, v] of mine) {
    const fs = (typeof v === 'string' ? [v] : Object.values(v)).filter(f => typeof f === 'string'), en = fs.join(' | '), vals = {};
    for (const f of fs) for (const [, k] of f.matchAll(/\{(\w+)\}/g)) vals[k] = 'x';
    for (const f of fs) if (flips(f.replace(/\{key:\w+\}|\{\w+\}/g, '\u2068x\u2069')).includes('a sign before its number')) put(id, f, 'a sign before its number');
    for (const n of typeof v === 'string' ? [1] : [0, 1, 2]) for (const p of flips(E.t(id, Object.assign({}, vals, { count: n })))) put(id, en, p);   // (0, 1, 2: zero, one, other)
  }
  return out;
}
const tags = s => (String(s).match(/\{[^{}]*\}/g) || []).slice().sort();
const forms = v => typeof v === 'string' ? [v] : Object.values(v);
/** the hub's checks on a page's blocks: { errors, flags } (errors: a translation not kept; flags: worth a look) */
export function check(html) {
  const errors = [], flags = [];
  let src, tr;
  try { src = readBlock(html, 'game-lines'); } catch (e) { return { errors: ['game-lines: not valid JSON (' + e.message + ')'], flags }; }
  if (!src) return { errors: ['no game-lines block'], flags };
  if (src.version !== 1) errors.push('game-lines: version is not 1');
  if (typeof src.language !== 'string' || !src.language) errors.push('game-lines: no language');
  for (const [id, v] of Object.entries(src.lines || {})) { if (!ID.test(id)) errors.push('game-lines: id "' + id + '" is not of the form a.b_c'); if (!OK(v)) errors.push('game-lines: ' + id + ' is not text or plural forms of text'); else if (typeof v === 'object' && (!v.other || (src.language === 'en' && !v.one))) errors.push('game-lines: ' + id + ': plural forms need ' + (src.language === 'en' ? 'one and other' : 'other') + ' (52in1\'s checker)'); }
  for (const id of Object.keys(src.max || {})) if (!(id in (src.lines || {}))) flags.push('game-lines: max for ' + id + ', which has no line');
  try { tr = readBlock(html, 'game-translations'); } catch (e) { errors.push('game-translations: not valid JSON (' + e.message + ')'); }
  for (const [code, entry] of Object.entries(tr || {})) {
    let pr = null; try { pr = new Intl.PluralRules(code); } catch (e) { errors.push(code + ': not a language code'); continue; }
    if (!entry || typeof entry.lines !== 'object') { errors.push(code + ': no lines'); continue; }
    if (!entry.by) flags.push(code + ': no by');
    for (const [id, v] of Object.entries(entry.lines)) {
      if (id.startsWith('dev.')) continue;
      const o = (src.lines || {})[id];
      if (o === undefined) { errors.push(code + ': ' + id + ' is not one of the original\'s ids'); continue; }
      if (!OK(v)) { errors.push(code + ': ' + id + ' is not text or plural forms of text'); continue; }
      const want = tags(forms(o).join(' ')).filter(t => t !== '{count}'), got = forms(v).map(f => tags(f).filter(t => t !== '{count}'));
      for (const g of got) if (new Set(want).size !== new Set(g).size || [...new Set(want)].some(t => !g.includes(t))) { errors.push(code + ': ' + id + ' does not have the original\'s tags ' + [...new Set(want)].join(' ')); break; }
      if (typeof o === 'object') { const need = pr.resolvedOptions().pluralCategories.filter(c => c !== 'zero' || 'zero' in o); for (const c of need) if (typeof v !== 'object' || !(c in v)) { errors.push(code + ': ' + id + ' lacks the plural form ' + c); break; } }
    }
    const missing = Object.keys(src.lines || {}).filter(id => !id.startsWith('dev.') && !(id in entry.lines));
    if (missing.length) flags.push(code + ': ' + missing.length + ' lines missing (the game shows the original for them)');
  }
  return { errors, flags };
}

// the command line
if (resolvePath(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2);
  if (a.includes('--engine')) { console.log(JSON.stringify(engineLines(), null, 1)); process.exit(0); }
  const file = a.find(x => !x.startsWith('--'));
  if (!file) { console.error('usage: node tools/lines.mjs <page.html> [--check] | --engine'); process.exit(2); }
  const html = readFileSync(file, 'utf8');
  if (a.includes('--check')) {
    const r = check(html);
    for (const e of r.errors) console.log('error: ' + e); for (const f of r.flags) console.log('look:  ' + f);
    console.log(r.errors.length ? `${file}: ${r.errors.length} errors` : `${file}: the blocks are good` + (r.flags.length ? ` (${r.flags.length} things to look at)` : ''));
    process.exit(r.errors.length ? 1 : 0);
  }
  let block = null; try { block = readBlock(html); } catch (e) { console.error(file + ': its game-lines block is not valid JSON: ' + e.message); process.exit(1); }
  block = block || { version: 1, language: 'en', lines: {} };
  const own = Object.fromEntries(Object.entries(block.lines || {}).filter(([k]) => !k.startsWith('engine.')));
  block.lines = Object.assign({}, own, engineLines());
  writeFileSync(file, putBlock(html, block));
  console.log(`${file}: ${Object.keys(own).length} lines of the game's own, ${Object.keys(block.lines).length - Object.keys(own).length} of the engine's`);
}
