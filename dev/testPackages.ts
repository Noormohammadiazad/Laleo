// SPDX-License-Identifier: GPL-3.0-only

/* eslint-disable no-console */

import { execFile, spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import { RELEASE_DIR, ROOT_DIR } from './packageFiles.ts';

type PackedPackage = { name: string; filename: string; size: number; files: { path: string }[] };
type HostPackageJson = { dependencies: Record<string, string>; devDependencies: Record<string, string> };

const EXAMPLES = ['vanilla', 'embed'];
const SERVER_URL = 'http://127.0.0.1:8097/';
const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;
const BYTES_IN_KB = 1024;
// What belongs to development only: tests, their goldens and fixtures, sources and source maps
const FORBIDDEN_FILE_PATTERNS = [
  /(?:^|\/)(?:__\w+__|tests?|fixtures?|node_modules)\//, /\.(?:test|spec)\./, /\.map$/, /(?<!\.d)\.tsx?$/,
];
const run = promisify(execFile);

// Gate G-PKG: packs what `npm run build:packages` wrote, installs the tarballs into copies of the examples outside the
// repository, builds those, and lets Playwright use them (`tests/package/`)
async function main() {
  await npm(['run', 'build:packages'], ROOT_DIR);
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'laleo-package-'));

  try {
    const tarballs = await packPackages(workDir);
    await Promise.all(EXAMPLES.map((example) => buildExample(example, workDir, tarballs)));
    await runPlaywright(workDir);
  } finally {
    await fs.rm(workDir, { recursive: true, force: true });
  }
}

async function packPackages(workDir: string) {
  const directories = await fs.readdir(RELEASE_DIR);
  const packed = await Promise.all(directories.map(async (directory) => {
    const output = await npm(
      ['pack', '--json', '--ignore-scripts', '--pack-destination', workDir], path.join(RELEASE_DIR, directory),
    );
    const result = JSON.parse(output) as PackedPackage[] | Record<string, PackedPackage>;
    return Object.values(result)[0];
  }));

  const leaks = packed.flatMap(({ name, files }) => files.map(({ path: file }) => file)
    .filter((file) => FORBIDDEN_FILE_PATTERNS.some((pattern) => pattern.test(file)))
    .map((file) => `${name}: ${file}`));
  if (leaks.length) throw new Error(`The packages contain files for development:\n${leaks.join('\n')}`);

  packed.forEach(({ name, size, files }) => {
    console.log(`${name}: ${files.length} files, ${Math.round(size / BYTES_IN_KB)} KB`);
  });
  return new Map(packed.map(({ name, filename }) => [name, path.join(workDir, filename)]));
}

async function buildExample(example: string, workDir: string, tarballs: Map<string, string>) {
  const hostDir = path.join(workDir, example);
  await fs.cp(path.join(ROOT_DIR, 'examples', example), hostDir, {
    recursive: true, filter: (source) => !/(?:^|\/)(?:node_modules|dist)$/.test(source),
  });

  // The tarballs stand in for the versions the example names, and `overrides` does so for what those depend on
  const packagePath = path.join(hostDir, 'package.json');
  const packageJson = JSON.parse(await fs.readFile(packagePath, 'utf8')) as HostPackageJson;
  const { version: viteVersion } = JSON.parse(
    await fs.readFile(path.join(ROOT_DIR, 'node_modules', 'vite', 'package.json'), 'utf8'),
  ) as { version: string };
  const link = (dependencies: Record<string, string>) => Object.fromEntries(
    Object.entries(dependencies).map(([name, range]) => (
      [name, tarballs.has(name) ? `file:${tarballs.get(name)}` : range]
    )),
  );
  await fs.writeFile(packagePath, JSON.stringify({
    ...packageJson,
    dependencies: link(packageJson.dependencies),
    devDependencies: { ...link(packageJson.devDependencies), vite: viteVersion },
    overrides: Object.fromEntries([...tarballs].map(([name, file]) => [name, `file:${file}`])),
  }, undefined, 2));

  await npm(['install', '--ignore-scripts', '--no-audit', '--no-fund'], hostDir);
  await npm(['run', 'build'], hostDir, { VITE_SERVER_URL: SERVER_URL });
}

function runPlaywright(workDir: string) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn('npx', ['playwright', 'test', '-c', 'tests/package/playwright.config.ts'], {
      cwd: ROOT_DIR,
      stdio: 'inherit',
      env: { ...process.env, LALEO_HOSTS_DIR: workDir, LALEO_SERVER_URL: SERVER_URL },
    });
    child.on('exit', (code) => (code ? reject(new Error('The smoke test failed')) : resolve()));
  });
}

async function npm(args: string[], cwd: string, env: Record<string, string> = {}) {
  try {
    const { stdout } = await run('npm', args, {
      cwd, env: { ...process.env, ...env }, maxBuffer: MAX_OUTPUT_BYTES,
    });
    return stdout;
  } catch (err) {
    const { stdout, stderr } = err as { stdout: string; stderr: string };
    throw new Error(`npm ${args.join(' ')} failed in ${cwd}\n${stdout}\n${stderr}`, { cause: err });
  }
}

void main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
