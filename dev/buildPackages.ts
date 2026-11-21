// SPDX-License-Identifier: GPL-3.0-only

/* eslint-disable no-console */

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { build } from 'rolldown';
import ts from 'typescript';

import { buildEngine } from './engineBuild.ts';
import {
  completeDeclarationImports, convertComments, RELEASE_DIR, ROOT_DIR,
} from './packageFiles.ts';

type PackageJson = Record<string, unknown> & {
  name: string;
  version: string;
  engines: { node: string };
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
};

type ReleasePackage = {
  // The directory in `packages/` and in `release/`
  directory: string;
  // Modules by the name of their export; `.` is the package itself
  entries: Record<string, string>;
  // Exports besides the modules
  exports?: Record<string, string>;
  bin?: Record<string, string>;
  files: string[];
  // Files and directories to copy as they are
  assets?: Record<string, string>;
};

const PACKAGES: ReleasePackage[] = [
  {
    directory: 'protocol',
    entries: { '.': 'src/index.ts', './testkit': 'src/testkit/index.ts' },
    files: ['dist'],
  },
  {
    directory: 'adapter-memory',
    entries: { '.': 'src/index.ts' },
    assets: { 'src/assets': 'dist/assets' },
    files: ['dist'],
  },
  {
    directory: 'adapter-websocket',
    entries: { '.': 'src/index.ts', './server': 'src/server/index.ts', './cli': 'src/server/cli.ts' },
    bin: { 'laleo-server': './dist/cli.js' },
    files: ['dist'],
  },
  { directory: 'vite-plugin', entries: { '.': 'src/index.ts' }, files: ['dist'] },
  {
    directory: 'language-detector-fasttext',
    entries: { '.': 'src/index.ts', './worker': 'src/fasttext.worker.ts' },
    assets: { 'src/fasttext.wasm': 'dist/fasttext.wasm' },
    files: ['dist'],
  },
  { directory: 'emoji-noto', entries: {}, files: ['emoji'] },
  {
    directory: 'engine',
    entries: {},
    exports: {
      '.': './dist/index.js',
      './runtime': './dist/runtime.js',
      './service-worker': './dist/service-worker.js',
      './brand': './dist/brand.js',
      './styles.css': './dist/styles.css',
      './asset-manifest.json': './dist/asset-manifest.json',
    },
    files: ['dist'],
  },
];
const ENGINE_RELEASE_DIR = path.join(RELEASE_DIR, 'engine');
// A command, which nothing imports
const CLI_ENTRY = './cli';
const DOCUMENTS = ['LICENSE', 'NOTICE.md'];
const TYPES_DIR = path.join(RELEASE_DIR, '.types');
const RE_BARE_IMPORT = /^(?:node:|@?[a-z])/;
const RE_WORKER_SOURCE = /(new URL\(["']\.\/)[\w.]+\.worker\.ts(["'])/g;

// Writes what goes to npm into `release/`, one directory per package: compiled modules with types, and a `package.json`
// that names nothing of the workspace. Everything a package contains comes from the lists above, so tests, goldens and
// fixtures have no way in.
async function main() {
  await fs.rm(RELEASE_DIR, { recursive: true, force: true });
  const { version } = await readJson(path.join(ROOT_DIR, 'package.json'));

  await Promise.all([
    buildEngine(path.join(ENGINE_RELEASE_DIR, 'dist')),
    ...PACKAGES.filter(({ entries }) => Object.keys(entries).length).map((entry) => buildModules(entry)),
  ]);
  buildTypes();
  await Promise.all(PACKAGES.filter(({ entries }) => Object.keys(entries).length).map(({ directory }) => (
    completeDeclarationImports(path.join(RELEASE_DIR, directory, 'dist'))
  )));

  // The images of the emoji pack are a package of their own, which a host can leave out for another
  await fs.mkdir(path.join(RELEASE_DIR, 'emoji-noto'), { recursive: true });
  await fs.rename(path.join(ENGINE_RELEASE_DIR, 'dist', 'emoji'), path.join(RELEASE_DIR, 'emoji-noto', 'emoji'));

  for (const entry of PACKAGES) {
    await writePackage(entry, version);
  }
  await fs.rm(TYPES_DIR, { recursive: true, force: true });
  console.log(`${PACKAGES.length} packages of version ${version} are in ${path.relative(ROOT_DIR, RELEASE_DIR)}/`);
}

async function buildModules({ directory, entries }: ReleasePackage) {
  const packageDir = path.join(ROOT_DIR, 'packages', directory);
  await build({
    input: Object.fromEntries(Object.entries(entries).map(([name, file]) => [
      getModuleName(name), path.join(packageDir, file),
    ])),
    external: RE_BARE_IMPORT,
    platform: 'neutral',
    tsconfig: false,
    plugins: [{
      name: 'worker-files',
      renderChunk: (code) => code.replace(RE_WORKER_SOURCE, '$1worker.js$2'),
    }],
    logLevel: 'warn',
    output: {
      dir: path.join(RELEASE_DIR, directory, 'dist'),
      format: 'es',
      entryFileNames: '[name].js',
      chunkFileNames: '[name]-[hash].js',
    },
  });
}

async function writePackage({
  directory, entries, exports = {}, bin, files, assets = {},
}: ReleasePackage, version: string) {
  const sourceDir = path.join(ROOT_DIR, 'packages', directory);
  const targetDir = path.join(RELEASE_DIR, directory);
  const {
    name, description, license, type, sideEffects, dependencies = {}, peerDependencies = {},
    version: sourceVersion,
  } = await readJson(path.join(sourceDir, 'package.json'));
  if (sourceVersion !== version) throw new Error(`${name} is at ${sourceVersion}, and the repository at ${version}`);
  const { author, repository, engines: { node } } = await readJson(path.join(ROOT_DIR, 'package.json'));

  const packageExports = {
    ...Object.fromEntries(Object.entries(entries).filter(([entry]) => entry !== CLI_ENTRY).map(([entry, file]) => [
      entry, {
        types: `./${file.replace(/^src/, 'dist').replace(/\.ts$/, '.d.ts')}`,
        default: `./dist/${getModuleName(entry)}.js`,
      },
    ])),
    ...Object.fromEntries(Object.entries(exports).map(([entry, file]) => [
      entry, file.endsWith('.js') ? { types: file.replace(/\.js$/, '.d.ts'), default: file } : file,
    ])),
    './package.json': './package.json',
  };
  const packageJson = {
    name,
    version,
    description,
    author,
    license,
    repository: { ...repository as object, directory: `packages/${directory}` },
    type,
    sideEffects,
    exports: packageExports,
    bin,
    files: [...files, 'NOTICE.md'],
    engines: bin ? { node } : undefined,
    // Versions move together, and the protocol may change in any of them before 1.0
    dependencies: directory === 'emoji-noto' ? undefined : pinWorkspaceVersions(dependencies, version),
    peerDependencies: pinWorkspaceVersions(peerDependencies, version),
    publishConfig: { access: 'public', provenance: true },
  };

  await Promise.all([
    fs.writeFile(path.join(targetDir, 'package.json'), `${JSON.stringify(packageJson, undefined, 2)}\n`),
    fs.copyFile(path.join(sourceDir, 'README.md'), path.join(targetDir, 'README.md')),
    ...DOCUMENTS.map((file) => fs.copyFile(path.join(ROOT_DIR, file), path.join(targetDir, file))),
    ...Object.entries(assets).map(([source, target]) => (
      fs.cp(path.join(sourceDir, source), path.join(targetDir, target), { recursive: true })
    )),
  ]);
}

// Type-checks copies of the sources, whose comments have become the kind that declarations keep
function buildTypes() {
  PACKAGES.filter(({ entries }) => Object.keys(entries).length).forEach(({ directory, entries }) => {
    const sourceDir = path.join(ROOT_DIR, 'packages', directory);
    const configPath = path.join(sourceDir, 'tsconfig.json');
    const { options } = ts.parseJsonConfigFileContent(
      ts.readConfigFile(configPath, ts.sys.readFile).config, ts.sys, sourceDir,
    );
    const outDir = path.join(RELEASE_DIR, directory, 'dist');
    const host = ts.createCompilerHost({ ...options, noEmit: false });
    const readSource = host.readFile;
    host.getSourceFile = (fileName, languageVersion) => {
      const code = readSource(fileName);
      if (code === undefined) return undefined;
      const isOwn = fileName.startsWith(path.join(sourceDir, 'src'));
      return ts.createSourceFile(fileName, isOwn ? convertComments(code) : code, languageVersion, true);
    };

    const program = ts.createProgram({
      rootNames: Object.values(entries).map((file) => path.join(sourceDir, file)),
      options: {
        ...options,
        noEmit: false,
        declaration: true,
        emitDeclarationOnly: true,
        rootDir: path.join(sourceDir, 'src'),
        outDir,
      },
      host,
    });
    const { diagnostics } = program.emit();
    const problems = [...ts.getPreEmitDiagnostics(program), ...diagnostics];
    if (problems.length) throw new Error(ts.formatDiagnostics(problems, host));
  });
}

function getModuleName(entry: string) {
  return entry === '.' ? 'index' : entry.replace('./', '');
}

function pinWorkspaceVersions(dependencies: Record<string, string>, version: string) {
  const entries = Object.entries(dependencies);
  if (!entries.length) return undefined;
  return Object.fromEntries(entries.map(([name, range]) => (
    [name, name === 'laleo' || name.startsWith('@laleo/') ? version : range]
  )));
}

async function readJson(file: string) {
  return JSON.parse(await fs.readFile(file, 'utf8')) as PackageJson;
}

void main();
