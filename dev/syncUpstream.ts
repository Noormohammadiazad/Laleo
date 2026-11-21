// SPDX-License-Identifier: GPL-3.0-only

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, promises as fs, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { mergeImports } from './mergeImports.ts';
import { renameUpstreamNames, renameUpstreamPath } from './upstreamNames.ts';

type PathRule = { from: string; to?: string; isGenerated?: boolean };
type Change = { status: string; from: string; to: string };
type Outcome = 'ignored' | 'generated' | 'clean' | 'merged' | 'conflict' | 'manual';
type Result = { outcome: Outcome; file: string; note?: string; write?: () => Promise<void> };

const CLONE_DIR = 'upstream/telegram-tt';
const LEDGER_PATH = 'UPSTREAM.md';
const RE_PIN = /\| Telegram Web A \| `([^`]+)` \| `([0-9a-f]{40})` \|/;
const RE_PATH_RULE = /^\| `([^`]+)` \| (Excised|Generated|Moved) \| (?:`([^`]+)`|—) \|/gm;
const RE_COMMIT = /^[0-9a-f]{40}$/;
const MAX_BUFFER = 1024 * 1024 * 1024;
const SYMLINK_MODE = '120000';
const NULL_BYTE = 0;
const LINE_BREAK = 10;
const MERGE_FAILED_STATUS = 128;
const OUTCOME_TITLES: Record<Outcome, string> = {
  ignored: 'Ignored (excised)',
  generated: 'Generated here (rebuild them after the sync)',
  clean: 'Clean (Laleo has not changed the file)',
  merged: 'Merged (both changed it, without conflicts)',
  conflict: 'Conflicts',
  manual: 'By hand',
};

const blobs = new Map<string, Buffer>();

// Compares Laleo with Web A through the pin and the path map in `UPSTREAM.md`. Without arguments, it reports how far
// this tree has drifted from the pinned commit. With a full commit hash, it sorts everything Web A changed since the
// pin by how it can be ported, and with `--apply` it also writes the clean files and three-way merges the others.
// Web A's side of every comparison goes through the name rules of `dev/upstreamNames.ts` first, so names that only carry
// a brand are no drift. Symbolic links are left out: Web A only has them as aliases for contributor tools.
async function main() {
  const args = process.argv.slice(2);
  const target = args.find((arg) => !arg.startsWith('--'));
  const ledger = await fs.readFile(LEDGER_PATH, 'utf8');
  const [, repository, pin] = ledger.match(RE_PIN) || [];
  if (!pin) throw new Error(`No Web A pin found in \`${LEDGER_PATH}\``);

  const rules = Array.from(ledger.matchAll(RE_PATH_RULE), ([, from, status, to]): PathRule => ({
    from, to, isGenerated: status === 'Generated',
  }));
  if (!target) {
    reportDrift(pin, rules);
    return;
  }

  if (!RE_COMMIT.test(target)) throw new Error('Pass the full 40-character commit hash');
  fetchCommit(repository, target);
  const changes = readChanges(pin, target);
  loadBlobs(changes.filter(({ from, to }) => resolvePath(from, rules) && resolvePath(to, rules))
    .flatMap(({ status, from, to }) => [
      ...(status !== 'A' ? [`${pin}:${from}`] : []), ...(status !== 'D' ? [`${target}:${to}`] : []),
    ]));
  const results = await Promise.all(changes.map((change) => portChange(change, pin, target, rules)));
  reportResults(results);
  if (!args.includes('--apply')) return;

  for (const { write } of results) await write?.();
}

function reportDrift(pin: string, rules: PathRule[]) {
  const entries = runGit(['ls-tree', '-r', pin]).trim().split('\n').filter((line) => (
    !line.startsWith(SYMLINK_MODE)
  )).map((line) => {
    const [meta, file] = line.split('\t');
    return { file, hash: meta.split(' ')[2], target: resolvePath(file, rules) };
  }).filter(({ target }) => target);
  const present = entries.filter(({ target }) => existsSync(target!));
  const hashes = execFileSync('git', ['hash-object', '--no-filters', '--stdin-paths'], {
    input: present.map(({ target }) => target).join('\n'), encoding: 'utf8', maxBuffer: MAX_BUFFER,
  }).trim().split('\n');
  const differing = present.filter(({ hash }, index) => hash !== hashes[index]);
  loadBlobs(differing.map(({ file }) => `${pin}:${file}`));
  const changed = differing.filter(({ file, target }) => (
    !renameBlob(readBlob(pin, file), file).equals(readFileSync(target!))
  ));
  const missing = entries.filter(({ target }) => !existsSync(target!));

  print(`Web A ${pin}: ${entries.length} tracked files, ${present.length - differing.length} unchanged, `
    + `${differing.length - changed.length} with only brand names changed, ${changed.length} changed, `
    + `${missing.length} missing without a rule in the path map`);
  if (process.argv.includes('--list')) changed.forEach(({ target }) => print(`  changed  ${target}`));
  missing.forEach(({ file }) => print(`  missing  ${file}`));
  if (missing.length) process.exitCode = 1;
}

function fetchCommit(repository: string, commit: string) {
  const isKnown = !spawnSync('git', ['-C', CLONE_DIR, 'cat-file', '-e', `${commit}^{commit}`]).status;
  if (!isKnown) runGit(['fetch', '-q', '--depth', '1', `https://github.com/${repository}.git`, commit]);
}

function readChanges(pin: string, target: string): Change[] {
  const fields = runGit(['diff', '--raw', '-M', '-z', pin, target]).split('\0');
  const changes: Change[] = [];
  for (let i = 0; i < fields.length - 1;) {
    // `:<old mode> <new mode> <old hash> <new hash> <status>`
    const [oldMode, newMode, , , [status]] = fields[i].slice(1).split(' ');
    const isRename = status === 'R';
    if (oldMode !== SYMLINK_MODE && newMode !== SYMLINK_MODE) {
      changes.push({ status, from: fields[i + 1], to: fields[isRename ? i + 2 : i + 1] });
    }
    i += isRename ? 3 : 2;
  }
  return changes;
}

async function portChange(
  { status, from, to }: Change, pin: string, target: string, rules: PathRule[],
): Promise<Result> {
  if (findRule(to, rules)?.isGenerated) return { outcome: 'generated', file: to };

  const source = resolvePath(from, rules);
  const file = resolvePath(to, rules);
  if (!file || !source) return { outcome: 'ignored', file: to };

  const ours = existsSync(source) ? await fs.readFile(source) : undefined;
  if (status === 'A') {
    if (ours) return { outcome: 'manual', file, note: 'added upstream, already exists here' };
    const added = renameBlob(readBlob(target, to), to);
    return { outcome: 'clean', file, note: 'added', write: () => writeFile(file, added) };
  }

  const base = renameBlob(readBlob(pin, from), from);
  if (!ours) return { outcome: 'manual', file: source, note: 'changed upstream, missing here' };

  const isUntouched = ours.equals(base);
  if (status === 'D') {
    if (!isUntouched) return { outcome: 'manual', file, note: 'deleted upstream, changed here' };
    return { outcome: 'clean', file, note: 'deleted', write: () => fs.rm(file) };
  }

  const theirs = renameBlob(readBlob(target, to), to);
  const note = source !== file ? `moved from ${source}` : undefined;
  const replaceFile = async (content: Buffer) => {
    await writeFile(file, content);
    if (source !== file) await fs.rm(source);
  };
  if (isUntouched) return { outcome: 'clean', file, note, write: () => replaceFile(theirs) };
  if (theirs.includes(NULL_BYTE)) return { outcome: 'manual', file, note: 'binary, changed on both sides' };

  const versions = mergeImports(file, ours.toString(), base.toString(), theirs.toString());
  const { content, hasConflicts } = await mergeFiles(...versions);
  return {
    outcome: hasConflicts ? 'conflict' : 'merged', file, note, write: () => replaceFile(content),
  };
}

async function mergeFiles(ours: string, base: string, theirs: string) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'laleo-sync-'));
  const [oursPath, basePath, theirsPath] = ['laleo', 'pin', 'upstream'].map((name) => path.join(directory, name));
  await Promise.all([
    fs.writeFile(oursPath, ours), fs.writeFile(basePath, base), fs.writeFile(theirsPath, theirs),
  ]);
  const { status, stdout, stderr } = spawnSync('git', [
    'merge-file', '-p', '--diff3', '-L', 'laleo', '-L', 'pin', '-L', 'upstream', oursPath, basePath, theirsPath,
  ], { maxBuffer: MAX_BUFFER });
  await fs.rm(directory, { recursive: true });
  // The exit status is the number of conflicts, or an error from 128 on
  const conflictCount = status ?? MERGE_FAILED_STATUS;
  if (conflictCount >= MERGE_FAILED_STATUS) throw new Error(`git merge-file failed: ${stderr.toString()}`);
  return { content: stdout, hasConflicts: conflictCount > 0 };
}

function reportResults(results: Result[]) {
  Object.entries(OUTCOME_TITLES).forEach(([outcome, title]) => {
    const matching = results.filter((result) => result.outcome === outcome);
    print(`${title}: ${matching.length}`);
    if (outcome === 'ignored') return;
    matching.forEach(({ file, note }) => print(`  ${file}${note ? ` (${note})` : ''}`));
  });
}

// The path of an upstream file in this tree, or `undefined` for one that is excised or generated
function resolvePath(file: string, rules: PathRule[]) {
  const rule = findRule(file, rules);
  if (!rule) return renameUpstreamPath(file);
  if (!rule.to) return undefined;
  if (!rule.to.endsWith('/**')) return rule.to;
  return rule.to.slice(0, -2) + renameUpstreamPath(file.slice(rule.from.length - 2));
}

function findRule(file: string, rules: PathRule[]) {
  return rules.find(({ from }) => (from.endsWith('/**') ? file.startsWith(from.slice(0, -2))
    // Elsewhere an asterisk stands for the rest of a name
    : path.matchesGlob(file, from)));
}

function renameBlob(content: Buffer, file: string) {
  if (content.includes(NULL_BYTE)) return content;
  return Buffer.from(renameUpstreamNames(content.toString('utf8'), file));
}

function readBlob(commit: string, file: string) {
  return blobs.get(`${commit}:${file}`)!;
}

// One process for all files, since a process for each takes minutes
function loadBlobs(names: string[]) {
  if (!names.length) return;
  const output = execFileSync('git', ['-C', CLONE_DIR, 'cat-file', '--batch'], {
    input: `${names.join('\n')}\n`, maxBuffer: MAX_BUFFER,
  });
  let position = 0;
  names.forEach((name) => {
    // `<hash> blob <size>`, the content and a line break
    const start = output.indexOf(LINE_BREAK, position) + 1;
    const [, type, size] = output.subarray(position, start - 1).toString().split(' ');
    if (type !== 'blob') throw new Error(`Cannot read ${name}`);
    position = start + Number(size) + 1;
    blobs.set(name, output.subarray(start, position - 1));
  });
}

function runGit(args: string[]) {
  return execFileSync('git', ['-C', CLONE_DIR, ...args], { encoding: 'utf8', maxBuffer: MAX_BUFFER });
}

async function writeFile(file: string, content: Buffer) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, content);
}

function print(line: string) {
  process.stdout.write(`${line}\n`);
}

void main().catch((err: unknown) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
});
