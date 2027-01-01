// The copy of the 2D engine my-3dworlds uses. Keep its upstream identity separate from our version.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = 'michaelcrosato/my-3d2dge', DIR = join(root, 'vendor/my-3d2dge'), NAME = 'my-3d2dge.js';
const describe = b => ({ bytes: b.length, sha256: createHash('sha256').update(b).digest('hex') });
const files = (src, licence) => ({ [NAME]: describe(src), LICENSE: describe(licence) });

/** Load the built engine and its four modules in a window of their own. */
export function load(src = readFileSync(join(DIR, NAME), 'utf8')) {
  const context = { console }; context.window = context;
  vm.runInNewContext(src, context, { filename: NAME });
  const E = context.My3D2dge;
  const needs = 'Game Input TAU View angDiff approach approachAng clamp ease font hash2 hex lang lerp noise2 session shade shapeBox tex tones warn shapeMesh materialTile advise Humanoid bootSplash'.split(' ');
  for (const key of needs) if (E?.[key] == null) throw new Error(`${NAME} lacks E.${key}`);
  if (!E.px?.reset || !E.lang.engineLines || !context.GPUShaderStage) throw new Error(`${NAME} lacks the pixel, language or GPU setup`);
  const actor = new E.Humanoid({ hair: 'long' });
  actor.update(1 / 60, { x: 0, y: 0 });
  if (!actor.hairPts?.length || actor.hairPts !== actor.hairPts || !('eyeTurn' in actor)) throw new Error(`${NAME} lacks live hair or camera turn`);
  actor.eyeTurn = 0;
  return E;
}

function version(src) {
  const v = /^my-3D2dge v(\d+\.\d+\.\d+) /m.exec(src)?.[1];
  if (!v) throw new Error('Expected the complete built dist/my-3d2dge.js with its manual');
  return v;
}

/** Verify the bytes and upstream metadata before evaluating any vendored code. */
export function checkEngine() {
  const v = JSON.parse(readFileSync(join(DIR, 'VERSION.json'), 'utf8'));
  if (v.repository !== REPO || !(v.local === true && v.commit === null || /^[0-9a-f]{40}$/.test(v.commit))) throw new Error('Expected a full 2D commit or an explicit local trial');
  const src = readFileSync(join(DIR, NAME)), licence = readFileSync(join(DIR, 'LICENSE'));
  const sum = files(src, licence);
  for (const k of Object.keys(sum)) if (sum[k].bytes !== v.files[k]?.bytes || sum[k].sha256 !== v.files[k]?.sha256) throw new Error('2D pin differs: ' + k);
  if (v.version !== version(src)) throw new Error('Unexpected 2D engine version');
  const E = load(src.toString('utf8'));
  console.log('2D engine checked', v.version, v.commit || '(local trial)');
  return E;
}

/** Pin an upstream build by immutable commit. A local build is for a compatibility trial only. */
export function pin(ref) {
  const local = !/^[0-9a-f]{40}$/.test(ref);
  if (local && !existsSync(ref)) throw new Error('Pass a full 40-digit commit or the path of a built engine');
  const get = path => execFileSync('curl', ['-fsSL', '--retry', '3', `https://raw.githubusercontent.com/${REPO}/${ref}/${path}`], { maxBuffer: 32 * 1024 * 1024 });
  const src = local ? readFileSync(ref) : get('dist/' + NAME);
  const beside = local && join(dirname(resolve(ref)), '..', 'LICENSE');
  const licence = local ? readFileSync(existsSync(beside) ? beside : join(DIR, 'LICENSE')) : get('LICENSE');
  const v = { repository: REPO, commit: local ? null : ref, version: version(src), ...(local && { local }), files: files(src, licence) };
  if (!licence.toString().startsWith('MIT License')) throw new Error('Review the licence before changing the pin');
  load(src.toString('utf8'));
  mkdirSync(DIR, { recursive: true });
  writeFileSync(join(DIR, NAME), src); writeFileSync(join(DIR, 'LICENSE'), licence);
  writeFileSync(join(DIR, 'VERSION.json'), JSON.stringify(v, null, 2) + '\n');
  checkEngine();
}
