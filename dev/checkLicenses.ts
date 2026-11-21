// SPDX-License-Identifier: GPL-3.0-only

import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

type LockedPackage = { version?: string; license?: string; dev?: boolean; link?: boolean };
type TableRow = { files: string[]; origin: string; license: string };

// Licenses whose code may be part of a GPL-3.0-only work
const COMPATIBLE_LICENSES = new Set([
  '0BSD', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'BlueOak-1.0.0', 'CC0-1.0', 'ISC', 'MIT', 'MIT-0', 'MPL-2.0',
  'OFL-1.1', 'Zlib',
]);
// Tools that only run while building, and data they read
const TOOL_LICENSES = new Set([...COMPATIBLE_LICENSES, 'CC-BY-4.0', 'LGPL-3.0-or-later', 'PSF-2.0', 'Python-2.0']);
// Packages that name no license in their metadata, with what their repository says
const UNDECLARED_LICENSES: Record<string, string> = { 'svg-tags': 'MIT' };

const RE_ASSET = /\.(?:avif|bin|gif|icns|ico|jpe?g|mp3|mp4|ogg|otf|png|svg|tgs|ttf|wasm|wav|webm|webp|woff2?)$/;
const RE_CODE = /\.(?:[cm]?[jt]sx?|s?css|wgsl|glsl)$/;
const RE_SPDX = /SPDX-License-Identifier: GPL-3\.0-only/;
const RE_PACKAGE_IN_PATH = /^.*node_modules\/((?:@[^/]+\/)?[^/]+)\//;
const RE_CODE_SPAN = /`([^`]+)`/g;
const RE_LICENSE_SPLIT = /\s+(?:AND|OR)\s+|[()]/;
// Folders that hold only Laleo's own code. Elsewhere `npm run sync:upstream` tells its files from upstream's.
const OWN_FOLDERS = [
  'apps/web/', 'dev/artwork/', 'packages/engine/brand/', 'packages/engine/src/api/engine/',
  'packages/engine/src/runtime/', 'tests/',
];
// Every other package is Laleo's own
const RE_OWN_PACKAGE = /^packages\/(?!engine\/)/;
const HEADER_LINES = 3;
const ASSETS_DOC = path.join('docs', 'ASSETS.md');
const NOTICE = 'NOTICE.md';
const LICENSE_FILES = ['third-party-licenses.md', 'worker-licenses.md', 'widget-sandbox-notices.txt'];
const ASSET_LICENSES = 'asset-licenses.txt';

const BUILD_DIRS = process.argv.slice(2);

const problems = BUILD_DIRS.length ? BUILD_DIRS.flatMap(checkBuild) : [
  ...checkDependencies(), ...checkAssets(), ...checkHeaders(),
];

/* eslint-disable no-console */
if (problems.length) {
  console.error(`${problems.join('\n')}\n\nLicense problems: ${problems.length}`);
  process.exitCode = 1;
} else {
  console.log(`Licenses are complete in ${BUILD_DIRS.join(', ') || 'the source'}`);
}
/* eslint-enable no-console */

// Every locked package has a license that allows its use, and `NOTICE.md` credits every package the app depends on
function checkDependencies() {
  const { packages } = JSON.parse(readFileSync('package-lock.json', 'utf8')) as {
    packages: Record<string, LockedPackage>;
  };
  const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8')) as { dependencies: Record<string, string> };
  const notice = readFileSync(NOTICE, 'utf8');

  const incompatible = Object.entries(packages).flatMap(([location, { license, dev, link }]) => {
    if (link || !location.includes('node_modules/')) return [];
    const name = location.slice(location.lastIndexOf('node_modules/') + 'node_modules/'.length);
    const declared = license || UNDECLARED_LICENSES[name];
    return declared && isAllowed(declared, dev ? TOOL_LICENSES : COMPATIBLE_LICENSES)
      ? [] : [`${name}: license ${declared || 'unknown'} is not on the list`];
  });

  // A scope such as `@tiptap/*` is credited once
  const uncredited = Object.keys(dependencies).filter((name) => (
    !notice.includes(`\`${name}\``) && !notice.includes(`\`${name.split('/')[0]}/*\``)
  )).map((name) => `${NOTICE}: ${name} is missing`);

  return [...incompatible, ...uncredited];
}

function isAllowed(expression: string, allowed: Set<string>) {
  const names = expression.split(RE_LICENSE_SPLIT).filter(Boolean);
  const isListed = (name: string) => allowed.has(name);
  return expression.includes(' OR ') ? names.some(isListed) : names.every(isListed);
}

// Every asset has an origin and a license in `docs/ASSETS.md`, and every row there still describes something
function checkAssets() {
  const rows = readAssetRows();
  const assets = listFiles().filter((file) => RE_ASSET.test(file));
  const usedPatterns = new Set<string>();

  const missing = assets.filter((file) => {
    const patterns = rows.flatMap(({ files }) => files).filter((pattern) => path.matchesGlob(file, pattern));
    patterns.forEach((pattern) => usedPatterns.add(pattern));
    return !patterns.length;
  }).map((file) => `${ASSETS_DOC}: ${file} is missing`);

  const unused = rows.flatMap(({ files }) => files).filter((pattern) => !usedPatterns.has(pattern))
    .map((pattern) => `${ASSETS_DOC}: ${pattern} matches no file`);

  const licenses = readFileSync(path.join('packages', 'engine', 'public', ASSET_LICENSES), 'utf8');
  const unlisted = rows.filter(({ files, origin }) => (
    files.some((pattern) => pattern.startsWith('packages/engine/src/assets/fonts/')) && !licenses.includes(origin)
  )).map(({ origin }) => `packages/engine/public/${ASSET_LICENSES}: "${origin}" is missing`);

  return [...missing, ...unused, ...unlisted];
}

function readAssetRows(): TableRow[] {
  return readFileSync(ASSETS_DOC, 'utf8').split('\n').filter((line) => line.startsWith('| `')).map((line) => {
    const [files, origin, license] = line.split('|').slice(1, -1).map((cell) => cell.trim());
    return { files: Array.from(files.matchAll(RE_CODE_SPAN), ([, pattern]) => pattern), origin, license };
  });
}

function checkHeaders() {
  return listFiles().filter((file) => RE_CODE.test(file) && isOwnCode(file))
    .filter((file) => !RE_SPDX.test(readFileSync(file, 'utf8').split('\n', HEADER_LINES).join('\n')))
    .map((file) => `${file}: the SPDX header is missing`);
}

function isOwnCode(file: string) {
  return RE_OWN_PACKAGE.test(file) || OWN_FOLDERS.some((folder) => file.startsWith(folder));
}

// The license texts next to `index.html` cover every package whose code is in the build
function checkBuild(dir: string) {
  const texts = LICENSE_FILES.map((file) => readFileSync(path.join(dir, file), 'utf8')).join('\n');
  const names = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.map'))
    .flatMap((file) => (JSON.parse(readFileSync(path.join(dir, file), 'utf8')) as { sources: string[] }).sources)
    .flatMap((source) => source.match(RE_PACKAGE_IN_PATH)?.[1] || []);

  const missing = Array.from(new Set(names)).filter((name) => !texts.includes(name))
    .map((name) => `${dir}: the license of ${name} is missing`);
  const hasAssetLicenses = statSync(path.join(dir, ASSET_LICENSES), { throwIfNoEntry: false });
  return hasAssetLicenses ? missing : [...missing, `${dir}: ${ASSET_LICENSES} is missing`];
}

function listFiles() {
  return execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8' })
    .split('\0').filter((file) => file && statSync(file, { throwIfNoEntry: false })?.isFile());
}
