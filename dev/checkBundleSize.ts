// SPDX-License-Identifier: GPL-3.0-only

import { gzipSync } from 'fflate';
import { existsSync, promises as fs } from 'node:fs';
import path from 'node:path';

type SizeEntry = {
  bytes: number;
  gzipBytes: number;
  count: number;
};

type SizeReport = {
  note: string;
  initial: SizeEntry & { files: Record<string, SizeEntry> };
  chunks: Record<string, SizeEntry>;
};

const PROJECT_ROOT = process.cwd();
const DIST_DIR = path.join(PROJECT_ROOT, 'dist');
const PUBLIC_DIR = path.join(PROJECT_ROOT, 'packages', 'engine', 'public');
const BASELINE_PATH = path.join(PROJECT_ROOT, 'baselines', 'bundle-size.json');
const IGNORED_DIST_DIRS = new Set(['bundle-stats']);
const RE_MEASURED_FILE = /\.(?:js|css)$/;
const RE_CONTENT_HASH = /-[\w-]{8}(?=\.(?:js|css)$)/;
const RE_INITIAL_ASSET = /(?:src|href)="\.\/([^"]+\.(?:js|css))"/g;
// The build embeds the commit revision, so identical sources can differ by a few compressed bytes between commits
const INITIAL_GZIP_TOLERANCE_BYTES = 512;
const REPORTED_CHUNK_DELTA_BYTES = 1024;
// Node links whichever zlib its build picked, and those compress the same bytes differently, so `fflate` measures instead
const GZIP_OPTIONS = { level: 9, mtime: 0 } as const;
const BASELINE_NOTE = 'Production build sizes, gzip measured with fflate; regenerate with '
  + '`npm run build:production && npm run baseline:size`';

// Measures the production build in `dist/` and compares it with the committed baseline: the initial payload (every
// script and stylesheet `index.html` loads) must not grow beyond the tolerance, and per-chunk changes are reported.
// With `--update`, it rewrites the baseline instead.
async function main() {
  const isUpdate = process.argv.includes('--update');
  const report = await measureBuild();

  if (isUpdate) {
    await fs.mkdir(path.dirname(BASELINE_PATH), { recursive: true });
    await fs.writeFile(BASELINE_PATH, `${JSON.stringify(report, undefined, 2)}\n`);
    print(`Baseline written: initial ${formatEntry(report.initial)}, ${Object.keys(report.chunks).length} chunks`);
    return;
  }

  const baseline = JSON.parse(await fs.readFile(BASELINE_PATH, 'utf8')) as SizeReport;
  printChunkChanges(baseline.chunks, report.chunks);

  const growth = report.initial.gzipBytes - baseline.initial.gzipBytes;
  print(`Initial payload: ${formatEntry(report.initial)} (baseline ${formatEntry(baseline.initial)}, `
    + `gzip ${formatDelta(growth)})`);

  if (growth > INITIAL_GZIP_TOLERANCE_BYTES) {
    throw new Error(`Initial payload grew by ${growth} gzip bytes (tolerance ${INITIAL_GZIP_TOLERANCE_BYTES}). `
      + 'Shrink it, or update the baseline with `npm run baseline:size` as a reviewed change.');
  }
}

async function measureBuild(): Promise<SizeReport> {
  if (!existsSync(path.join(DIST_DIR, 'index.html'))) {
    throw new Error('No production build in `dist/`; run `npm run build:production` first');
  }

  const chunks: Record<string, SizeEntry> = {};
  const initialFiles: Record<string, SizeEntry> = {};
  const initialPaths = await readInitialAssetPaths();

  for (const relativePath of await listMeasuredFiles(DIST_DIR)) {
    const content = await fs.readFile(path.join(DIST_DIR, relativePath));
    const entry = { bytes: content.length, gzipBytes: gzipSync(content, GZIP_OPTIONS).length, count: 1 };
    const key = buildChunkKey(relativePath);

    addEntry(chunks, key, entry);
    if (initialPaths.has(relativePath)) {
      addEntry(initialFiles, key, entry);
    }
  }

  return {
    note: BASELINE_NOTE,
    initial: { ...sumEntries(Object.values(initialFiles)), files: sortRecord(initialFiles) },
    chunks: sortRecord(chunks),
  };
}

async function readInitialAssetPaths() {
  const html = await fs.readFile(path.join(DIST_DIR, 'index.html'), 'utf8');
  return new Set(Array.from(html.matchAll(RE_INITIAL_ASSET), ([, assetPath]) => assetPath));
}

async function listMeasuredFiles(dir: string, prefix = ''): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      return IGNORED_DIST_DIRS.has(relativePath) ? [] : listMeasuredFiles(path.join(dir, entry.name), relativePath);
    }

    return RE_MEASURED_FILE.test(entry.name) ? [relativePath] : [];
  }));

  return nested.flat();
}

// Files copied from `public/` keep their names; emitted chunks lose the content hash so builds stay comparable
function buildChunkKey(relativePath: string) {
  const isPublicFile = existsSync(path.join(PUBLIC_DIR, relativePath));
  return isPublicFile ? relativePath : relativePath.replace(RE_CONTENT_HASH, '');
}

function addEntry(record: Record<string, SizeEntry>, key: string, entry: SizeEntry) {
  const existing = record[key];
  record[key] = existing ? sumEntries([existing, entry]) : entry;
}

function sumEntries(entries: SizeEntry[]): SizeEntry {
  return entries.reduce((sum, entry) => ({
    bytes: sum.bytes + entry.bytes,
    gzipBytes: sum.gzipBytes + entry.gzipBytes,
    count: sum.count + entry.count,
  }), { bytes: 0, gzipBytes: 0, count: 0 });
}

function sortRecord<T>(record: Record<string, T>) {
  return Object.fromEntries(Object.entries(record).sort(([left], [right]) => (left < right ? -1 : 1)));
}

function printChunkChanges(baselineChunks: Record<string, SizeEntry>, chunks: Record<string, SizeEntry>) {
  const keys = new Set([...Object.keys(baselineChunks), ...Object.keys(chunks)]);

  keys.forEach((key) => {
    const before = baselineChunks[key];
    const after = chunks[key];
    if (!before) {
      print(`  new      ${key}: ${formatEntry(after)}`);
    } else if (!after) {
      print(`  removed  ${key}: ${formatEntry(before)}`);
    } else if (Math.abs(after.bytes - before.bytes) >= REPORTED_CHUNK_DELTA_BYTES) {
      print(`  changed  ${key}: ${formatDelta(after.bytes - before.bytes)} bytes, `
        + `${formatDelta(after.gzipBytes - before.gzipBytes)} gzip`);
    }
  });
}

function formatEntry({ bytes, gzipBytes }: SizeEntry) {
  return `${bytes} bytes / ${gzipBytes} gzip`;
}

function formatDelta(delta: number) {
  return delta > 0 ? `+${delta}` : String(delta);
}

function print(message: string) {
  process.stdout.write(`${message}\n`);
}

main().catch((err: unknown) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
});
