// SPDX-License-Identifier: GPL-3.0-only

import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';

import { buildStampedFiles } from './brandFiles';

type Hit = { file: string; text: string };
type SourceMap = { sources: string[]; sourcesContent?: (string | undefined)[] };

// Names, hosts and link schemes of the products and companies that Web A is tied to
const RE_DENIED = new RegExp([
  'telegram', 'telegra\\.ph', '\\bt\\.me\\b', '\\btg://', '\\btgweb\\b', 'tdesktop', 'gramjs', 'mtproto', 'botfather',
  'cocoon', 'toncoin', '\\bton://', 'fragment\\.com', '\\bdurov\\b', 'ajaxy', '["\'`]tt-(?!multitab)',
].join('|'), 'gi');

// Mentions that have to stay, each with its reason. They are cut out of the text before the search.
const ALLOWED_TEXT = [
  // Links to the code a part of Laleo is ported from
  /https?:\/\/github\.com\/(?:DrKLO|overtake|telegramdesktop|TelegramMessenger|tdlib|Ajaxy)\/[^\s'"`<>)]*/gi,
  // Dependencies kept by the authors of Web A
  /github(?::|\.com\/)(?:Ajaxy|telegram-air)\/[\w.-]+/g,
  // The interface that widgets call. Its names are what existing widgets are written against.
  /\b(?:open|on|handle|is)?Telegram(?:Widget\w*|Links?\b)/g,
  /--tg-[\w-]+/g,
];

// Files that have to name Web A or its owner
const ALLOWED_FILES = [
  // Origin, licenses and upstream sync
  /^(?:NOTICE|UPSTREAM|UPSTREAM_CONTRIBUTIONS|BLUEPRINT|FRICTION_LOG|README|AGENTS)\.md$/,
  /^docs\/ASSETS\.md$/,
  /^packages\/[\w-]+\/README\.md$/,
  /^dev\/(?:syncUpstream|upstreamNames|checkBrand|checkLicenses)\.ts$/,
  // The vendored widget sandbox, with its own `NOTICE.md`
  /^packages\/engine\/src\/lib\/widget-sandbox\//,
  /^widget-sandbox-notices\.txt$/,
  /^(?:assets\/widget-sandbox|widgetSandbox\.worker)-[\w-]+\.js$/,
  // Rules that keep protocol code out
  /^dependency-cruiser\.config\.js$/,
  /^packages\/engine\/src\/runtime\/capabilities\.test\.ts$/,
];

const BUILD_DIRS = process.argv.slice(2);
const SOURCE_MAP_EXTENSION = '.map';
const GZIP_EXTENSION = '.tgs';
const CONTEXT_LENGTH = 40;
const MAX_SHOWN_HITS = 60;

void checkBrand();

async function checkBrand() {
  const staleFiles = await findStaleFiles();
  const hits = BUILD_DIRS.length ? BUILD_DIRS.flatMap(searchBuild) : searchSources();

  /* eslint-disable no-console */
  if (staleFiles.length) {
    console.error(`Out of step with brand/, run \`npm run brand:apply\`:\n${staleFiles.join('\n')}\n`);
  }
  if (hits.length) {
    console.error(hits.slice(0, MAX_SHOWN_HITS).map(({ file, text }) => `${file}: ${text}`).join('\n'));
    console.error(`\nBrand mentions outside the allowlist: ${hits.length}`);
  }
  if (staleFiles.length || hits.length) {
    process.exitCode = 1;
  } else {
    console.log(`No brand mentions outside the allowlist in ${BUILD_DIRS.join(', ') || 'the source'}`);
  }
  /* eslint-enable no-console */
}

async function findStaleFiles() {
  const stampedFiles = await buildStampedFiles();
  return stampedFiles.filter(({ file, content }) => !readFileSync(file).equals(Buffer.from(content)))
    .map(({ file }) => file);
}

function searchSources() {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8' })
    .split('\0').filter((file) => file && statSync(file, { throwIfNoEntry: false })?.isFile());
  return files.flatMap((file) => searchFile(file, file));
}

function searchBuild(dir: string) {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => statSync(path.join(dir, file)).isFile())
    .flatMap((file) => (
      file.endsWith(SOURCE_MAP_EXTENSION) ? searchSourceMap(dir, file) : searchFile(path.join(dir, file), file)
    ));
}

// The code inside a map follows the rules of the file it comes from
function searchSourceMap(dir: string, file: string) {
  const { sources, sourcesContent } = JSON.parse(readFileSync(path.join(dir, file), 'utf8')) as SourceMap;
  return sources.flatMap((source, index) => {
    const sourceFile = path.relative('.', path.resolve(dir, path.dirname(file), source));
    return searchText(sourceFile, `${source}\n${sourcesContent?.[index] || ''}`);
  });
}

// Binary files are read byte by byte, so that names in the metadata of images, fonts and sounds are found too
function searchFile(filePath: string, name: string) {
  const content = readFileSync(filePath);
  const unpacked = name.endsWith(GZIP_EXTENSION) ? gunzipSync(content) : content;
  return searchText(name, `${name}\n${unpacked.toString('latin1')}`);
}

function searchText(file: string, text: string): Hit[] {
  if (ALLOWED_FILES.some((re) => re.test(file))) return [];

  const searched = ALLOWED_TEXT.reduce((result, re) => result.replace(re, ''), text);
  return Array.from(searched.matchAll(RE_DENIED), ({ index }) => ({
    file,
    text: searched.slice(Math.max(index - CONTEXT_LENGTH, 0), index + CONTEXT_LENGTH).replace(/\s+/g, ' ').trim(),
  }));
}
