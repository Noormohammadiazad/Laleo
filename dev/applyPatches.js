// SPDX-License-Identifier: GPL-3.0-only

// Applies the fixes in `patches/` to installed dependencies. npm does so itself only from version 12 on, and only for
// `patchedDependencies`, so an install step does it for every version. Plain JavaScript, because it runs before `tsx` is
// there. With `--check` it only reports what is missing.

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const PATCHES_DIR = path.join(ROOT_DIR, 'patches');
const RE_PATCH_NAME = /^(.+)@([^@]+)\.patch$/;
const isCheck = process.argv.includes('--check');

readdirSync(PATCHES_DIR).forEach((fileName) => {
  const [, name, version] = fileName.match(RE_PATCH_NAME);
  const directory = path.posix.join('node_modules', name.replace('__', '/'));
  const packagePath = path.join(ROOT_DIR, directory, 'package.json');
  if (!existsSync(packagePath)) return;

  const { version: installedVersion } = JSON.parse(readFileSync(packagePath, 'utf8'));
  if (installedVersion !== version) {
    fail(`patches/${fileName} is for ${version}, but ${name} ${installedVersion} is installed`);
    return;
  }

  const patch = path.join(PATCHES_DIR, fileName);
  if (!runPatch(directory, patch, ['--reverse', '--check'])) return;
  const error = isCheck ? 'it is not applied, run `npm install`' : runPatch(directory, patch, []);
  if (error) fail(`patches/${fileName}: ${error}`);
});

// Returns what went wrong, if anything
function runPatch(directory, patch, args) {
  const { status, stderr } = spawnSync('git', ['apply', ...args, `--directory=${directory}`, patch], {
    // Outside of a repository `git apply` works on plain files, ignored ones included
    cwd: ROOT_DIR, encoding: 'utf8', env: { ...process.env, GIT_DIR: path.join(ROOT_DIR, 'node_modules', '.no-git') },
  });
  return status ? stderr.trim() : undefined;
}

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
}
