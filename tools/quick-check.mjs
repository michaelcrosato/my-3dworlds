// Check a source checkout after the build, or with dist/ generated but not yet committed.
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
const errors = [];
const privateUse = /\b(?:_advise|_hairPts|_cheat)\b|\bg\._c\b/;
for (const file of files) {
  if (file.startsWith('dist/')) continue;  // the build empties it, including any pages a previous build made
  const data = readFileSync(join(root, file));
  if (data.includes(0)) errors.push(file + ' is binary');
  const text = data.toString('utf8');
  if (/^(engine|src)\//.test(file) && privateUse.test(text)) errors.push(file + ' reaches into a private part of the 2D engine');
  if (file.startsWith('vendor/') || !file.endsWith('.md')) continue;
  const check = name => { if (!existsSync(name)) errors.push(file + ' names a missing file: ' + name); };
  for (const [, href] of text.matchAll(/\]\(([^)#\s]+)/g)) if (!/^[a-z]+:/i.test(href)) check(join(root, dirname(file), href));
  for (const [, name] of text.matchAll(/`((?:(?:src|engine|tools|docs|vendor|dist|\.github)\/[\w./-]+|[A-Z][\w.-]*\.md|LICENSE|package(?:-lock)?\.json))`/g)) check(join(root, name));
}
const version = JSON.parse(readFileSync(join(root, 'vendor/my-3d2dge/VERSION.json')));
if (process.env.CI && !/^[\da-f]{40}$/.test(version.commit)) errors.push('CI requires an upstream commit for the 2D engine');
if (errors.length) throw new Error(errors.join('\n'));
console.log('Checked file types, manual paths and use of the 2D public API.');
