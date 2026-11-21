// SPDX-License-Identifier: GPL-3.0-only

import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { InlineConfig, Manifest, Plugin } from 'vite';
import { build, mergeConfig } from 'vite';

import type { EngineManifest } from '../packages/vite-plugin/src/files.ts';

import { BRAND } from '../packages/engine/brand/brand.config.ts';
import {
  buildContentSecurityPolicy, buildPageTags, buildWebManifests, renderPage,
} from '../packages/vite-plugin/src/page.ts';
import { ASSET_MANIFEST_FILE, ASSET_MANIFEST_MODULE_ID } from '../plugins/assetManifest.ts';
import buildSeparateModulesPlugins from '../plugins/separateModules.ts';
import appConfig from '../vite.config.ts';
import { ROOT_DIR, writeDeclaration } from './packageFiles.ts';

const ENGINE_DIR = path.join(ROOT_DIR, 'packages', 'engine');
const ENTRIES_DIR = path.join(ENGINE_DIR, 'entries');
const APP_ENTRY = 'src/index.tsx';
const APP_ASSETS_PREFIX = 'src/assets/';
const BRAND_MODULE_ID = 'laleo/brand';
const BRAND_FILE = 'brand.js';
const VITE_MANIFEST_FILE = 'vite-manifest.json';
// The app build's plugins that make its page, which the package leaves to `@laleo/vite`, and its own linking
const PAGE_PLUGINS = new Set(['web-manifest', 'separate-modules', 'separate-modules-link']);
// Only the page's build lists assets, copies the emoji and collects the licenses of the workers
const PAGE_ASSET_PLUGINS = /^(asset-manifest|asset-packs|write-worker-licenses|widget-sandbox|vite-plugin-static-copy)/;
const RE_BRAND_IMPORT = /\/brand\/brand\.config(?:\.ts)?$/;
const RE_THEME_COLORS = /\/src\/styles\/themes\.json$/;
const STYLE_LAYERS = '@layer reset, variables, ui, components;\n'
  + '@layer ui.tablist, ui.spinner, ui.button, ui.input, ui.layout;';
const FILE_PLACEHOLDER = '-[hash][extname]';

// Builds the `laleo` package: the engine's page code with its workers and media, and two modules that a host bundles
// or imports into workers of its own. The brand and the list of assets stay files of their own, so that a host can
// replace the first, and the service worker notices each change of the second.
export async function buildEngine(outDir: string) {
  await fs.rm(outDir, { recursive: true, force: true });

  await buildEntry(outDir, 'index', { build: { manifest: VITE_MANIFEST_FILE } });
  await Promise.all([
    buildEntry(outDir, 'runtime', { publicDir: false }),
    buildEntry(outDir, 'service-worker', { publicDir: false }),
    buildSmallEntry(outDir, 'brand'),
    // It loads the engine through the package's own entry, whose place tells where the other files are
    buildSmallEntry(outDir, 'standalone', { name: 'link-entry', enforce: 'pre', resolveId: linkPackageEntry }),
  ]);

  const manifest = await writeEngineManifest(outDir);
  await Promise.all([
    writeStyles(outDir, manifest),
    writeStandalonePage(outDir, manifest),
    ...['index', 'runtime', 'service-worker'].map((name) => (
      writeDeclaration(path.join(ENTRIES_DIR, `${name}.ts`), path.join(outDir, `${name}.d.ts`))
    )),
    writeDeclaration(path.join(ENGINE_DIR, 'brand', 'brand.config.ts'), path.join(outDir, 'brand.d.ts')),
  ]);
}

// A module without anything of the engine in it
async function buildSmallEntry(outDir: string, name: string, plugin?: Plugin) {
  await build({
    configFile: false,
    logLevel: 'error',
    publicDir: false,
    plugins: [plugin],
    build: {
      outDir,
      emptyOutDir: false,
      minify: false,
      lib: { entry: path.join(ENTRIES_DIR, `${name}.ts`), formats: ['es'] },
      rolldownOptions: { output: { entryFileNames: `${name}.js` } },
    },
  });
}

function linkPackageEntry(id: string) {
  return id === './index' ? { id: './index.js', external: true } : undefined;
}

async function buildEntry(outDir: string, name: string, overrides: InlineConfig) {
  const config = await appConfig({ command: 'build', mode: 'production' });
  const isPage = name === 'index';
  const separateModules = buildSeparateModulesPlugins({
    [ASSET_MANIFEST_MODULE_ID]: ASSET_MANIFEST_FILE, [BRAND_MODULE_ID]: BRAND_FILE,
  });
  const brandPlugin = buildBrandPlugin();
  const plugins = (config.plugins as (Plugin | false)[]).flat().filter((plugin) => (
    plugin && !PAGE_PLUGINS.has(plugin.name) && (isPage || !PAGE_ASSET_PLUGINS.test(plugin.name))
  )) as Plugin[];
  const { plugins: buildWorkerPlugins, ...workerConfig } = config.worker!;

  await build(mergeConfig<InlineConfig, InlineConfig>({
    ...config,
    configFile: false,
    logLevel: 'error',
    root: ENGINE_DIR,
    define: { ...config.define, 'import.meta.env.PUBLIC_APP_TITLE': '""', 'import.meta.env.PUBLIC_APP_NAME': '""' },
    plugins: [brandPlugin, separateModules.plugin, ...plugins],
    worker: {
      ...workerConfig,
      plugins: () => [brandPlugin, separateModules.workerPlugin, ...buildWorkerPlugins!().flat().filter((plugin) => (
        !PAGE_PLUGINS.has((plugin as Plugin).name)
      ))],
    },
    build: {
      ...config.build,
      outDir,
      emptyOutDir: false,
      sourcemap: false,
      license: isPage ? config.build!.license : { fileName: `${name}-licenses.md` },
      modulePreload: { polyfill: false },
      rolldownOptions: {
        input: { [name]: path.join(ENTRIES_DIR, `${name}.ts`) },
        preserveEntrySignatures: 'strict',
        output: {
          entryFileNames: '[name].js',
          chunkFileNames: 'assets/[name]-[hash].js',
          assetFileNames: `assets/[name]${FILE_PLACEHOLDER}`,
        },
      },
    },
  }, overrides));
}

// The brand is a module of its own in every script, and the theme takes its colors from there
function buildBrandPlugin(): Plugin {
  return {
    name: 'engine-brand',
    enforce: 'pre',
    resolveId: (id) => (RE_BRAND_IMPORT.test(id) ? { id: BRAND_MODULE_ID, external: true } : undefined),
    transform: {
      order: 'pre',
      handler(code, id) {
        if (!RE_THEME_COLORS.test(id)) return undefined;
        return {
          moduleType: 'js',
          code: `import { BRAND } from '${BRAND_MODULE_ID}';
const { primary, activeChat } = BRAND.colors;
export default {
  ...${code},
  '--color-primary': primary,
  '--color-primary-tint': primary.map((color) => \`\${color}1a\`),
  '--color-links': primary,
  '--color-chat-active': activeChat,
};`,
        };
      },
    },
  };
}

async function writeEngineManifest(outDir: string) {
  const manifestPath = path.join(outDir, VITE_MANIFEST_FILE);
  const viteManifest = JSON.parse(await fs.readFile(manifestPath, 'utf8')) as Manifest;
  const { version } = JSON.parse(await fs.readFile(path.join(ENGINE_DIR, 'package.json'), 'utf8')) as {
    version: string;
  };

  const chunks = listStaticImports(viteManifest, APP_ENTRY);
  const manifest: EngineManifest = {
    version,
    styles: [...new Set(chunks.flatMap(({ css = [] }) => css))],
    preloads: chunks.map(({ file }) => file).filter((file) => file !== 'index.js'),
    assets: Object.fromEntries(Object.entries(viteManifest)
      .filter(([source, { file }]) => source.startsWith(APP_ASSETS_PREFIX) && !file.endsWith('.js'))
      .map(([source, { file }]) => [source.slice(APP_ASSETS_PREFIX.length), file])),
  };
  await fs.writeFile(path.join(outDir, 'asset-manifest.json'), `${JSON.stringify(manifest, undefined, 2)}\n`);
  // A page that is still open compares it with its own version, and offers to update
  await fs.writeFile(path.join(outDir, 'version.txt'), `${version}\n`);
  await fs.rm(manifestPath);
  return manifest;
}

// Imports come before what imports them: styles later in the list override the earlier ones
function listStaticImports(manifest: Manifest, entry: string, visited = new Set<string>()): Manifest[string][] {
  if (visited.has(entry)) return [];
  visited.add(entry);
  const chunk = manifest[entry];
  return [...(chunk.imports || []).flatMap((name) => listStaticImports(manifest, name, visited)), chunk];
}

// For pages that link the engine's styles by a fixed name
function writeStyles(outDir: string, { styles }: EngineManifest) {
  const imports = styles.map((file) => `@import "./${file}";\n`).join('');
  return fs.writeFile(path.join(outDir, 'styles.css'), `${STYLE_LAYERS}\n${imports}`);
}

// The page of the static build, which needs only a worker script with an adapter next to it
async function writeStandalonePage(outDir: string, { styles, preloads }: EngineManifest) {
  const tags = buildPageTags({
    brand: BRAND, engineUrl: './', baseUrl: './', styles, preloads: ['index.js', ...preloads],
    csp: buildContentSecurityPolicy(BRAND),
  });
  tags.push({ tag: 'meta', attrs: { name: 'laleo-adapter', content: './adapter.js' }, injectTo: 'head-prepend' });
  const files = {
    ...buildWebManifests(BRAND, { iconUrl: './' }),
    'index.html': renderPage(tags, '  <script type="module" src="./standalone.js"></script>'),
  };
  await Promise.all(Object.entries(files).map(([name, content]) => fs.writeFile(path.join(outDir, name), content)));
}
