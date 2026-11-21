// SPDX-License-Identifier: GPL-3.0-only

import { promises as fs, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Plugin, ResolvedConfig } from 'vite';
import { normalizePath } from 'vite';

import type { BrandOverrides, PageBrand } from './brand.ts';
import type { EngineFiles } from './files.ts';

import { mergeBrand, renderBrandModule } from './brand.ts';
import { readEngineFiles } from './files.ts';
import { buildContentSecurityPolicy, buildPageTags, buildWebManifests, markPage } from './page.ts';

export type { BrandOverrides };

export type LaleoOptions = {
  // The product's own name, colors, links and Content Security Policy sources, over the engine's defaults
  brand?: BrandOverrides;
  // Directories, relative to the project, that replace artwork and sounds; the last one wins
  assetPacks?: string[];
  // The page of the project that the engine takes over, relative to its root; `index.html` by default
  page?: string;
  // `false` leaves the policy to the server's headers
  contentSecurityPolicy?: boolean;
};

const ENGINE_PATH = 'laleo/';
const BRAND_FILE = 'brand.js';
const SERVICE_WORKER_FILE = 'laleo-sw.js';
const PAGE_MODULE_ID = 'laleo';
const STYLES_MODULE_ID = 'laleo/styles.css';
const RESOLVED_PAGE_MODULE_ID = '\0laleo:page';
const RESOLVED_STYLES_MODULE_ID = '\0laleo:styles.css';
const RE_HASHED_FILE = /-[\w-]{8}\.(?:js|css|woff2|svg|png|jpe?g|webp|avif|bin|json|wasm)$/;
const COPY_BATCH = 256;
// They load files next to their modules, which the optimizer of the development server would lose
const UNOPTIMIZED_PACKAGES = [
  'laleo', 'laleo/runtime', '@laleo/adapter-memory', '@laleo/language-detector-fasttext',
];
const MIME_TYPES: Record<string, string> = {
  '.avif': 'image/avif',
  '.css': 'text/css',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

// Serves the prebuilt engine next to the app: `import { mount } from 'laleo'` loads it from `laleo/` of the site, where
// its chunks, workers and media stay as they were built. The app itself bundles only its worker, which runs
// `laleo/runtime` with an adapter. The plugin also completes the page and writes the service worker and the web app
// manifests.
export default function laleo({
  brand: brandOverrides = {}, assetPacks = [], page = 'index.html', contentSecurityPolicy = true,
}: LaleoOptions = {}): Plugin {
  let config: ResolvedConfig;
  let engine: EngineFiles;
  let brand: PageBrand;
  let siteFiles: Record<string, string>;

  const brandPlugin: Plugin = {
    name: 'laleo:brand',
    enforce: 'pre',
    // The runtime, which the host bundles, reads the same brand as the page
    load: (id) => (normalizePath(id) === normalizePath(path.join(engine.engineDir, BRAND_FILE))
      ? renderBrandModule(brand) : undefined),
  };

  return {
    ...brandPlugin,
    name: 'laleo',

    config: () => ({
      optimizeDeps: { exclude: UNOPTIMIZED_PACKAGES },
      worker: { format: 'es', plugins: () => [brandPlugin] },
    }),

    async configResolved(resolvedConfig) {
      config = resolvedConfig;
      engine = readEngineFiles(config.root, assetPacks);
      const brandUrl = pathToFileURL(path.join(engine.engineDir, BRAND_FILE)).href;
      brand = mergeBrand((await import(brandUrl) as { BRAND: PageBrand }).BRAND, brandOverrides);
      siteFiles = buildWebManifests(brand, { iconUrl: `./${ENGINE_PATH}` });
    },

    resolveId(id) {
      if (id === PAGE_MODULE_ID) return RESOLVED_PAGE_MODULE_ID;
      // The page links the engine's styles itself
      if (id === STYLES_MODULE_ID) return RESOLVED_STYLES_MODULE_ID;
      return undefined;
    },

    load(id) {
      if (id === RESOLVED_PAGE_MODULE_ID) return renderPageModule(config.base);
      if (id === RESOLVED_STYLES_MODULE_ID) return '';
      return (brandPlugin.load as (id: string) => string | undefined)(id);
    },

    transformIndexHtml(html, { path: pagePath }) {
      if (pagePath.replace(/^\//, '') !== page) return undefined;

      const baseUrl = getPageBase(config, pagePath);
      const { styles, preloads } = engine.manifest;
      const tags = buildPageTags({
        brand,
        baseUrl,
        engineUrl: `${baseUrl}${ENGINE_PATH}`,
        styles,
        preloads: ['index.js', ...preloads],
        csp: contentSecurityPolicy ? buildContentSecurityPolicy(brand) : undefined,
      });

      return {
        html: markPage(html),
        tags: tags.filter(({ unless }) => !unless?.test(html)).map(({ unless, ...tag }) => tag),
      };
    },

    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const { pathname } = new URL(request.url || '/', 'http://localhost');
        const filePath = decodeURIComponent(pathname.slice(config.base.length));
        const content = pathname.startsWith(config.base) ? readSiteFile(filePath) : undefined;
        if (content === undefined) {
          next();
          return;
        }
        response.setHeader('Content-Type', MIME_TYPES[path.extname(filePath)] || 'application/octet-stream');
        response.setHeader('Cache-Control', 'no-cache');
        response.end(content);
      });
    },

    generateBundle(_options, bundle) {
      Object.entries(siteFiles).forEach(([fileName, source]) => this.emitFile({ type: 'asset', fileName, source }));
      this.emitFile({
        type: 'asset',
        fileName: SERVICE_WORKER_FILE,
        source: renderServiceWorker(Object.keys(bundle).filter((file) => RE_HASHED_FILE.test(file)).sort()),
      });
    },

    async writeBundle({ dir }) {
      const targetDir = path.join(dir!, ENGINE_PATH);
      const files = [...engine.files];
      await Promise.all([...new Set(files.map(([file]) => path.dirname(file)))].map((directory) => (
        fs.mkdir(path.join(targetDir, directory), { recursive: true })
      )));
      for (let i = 0; i < files.length; i += COPY_BATCH) {
        await Promise.all(files.slice(i, i + COPY_BATCH).map(([file, source]) => (
          fs.copyFile(source, path.join(targetDir, file))
        )));
      }
      await fs.writeFile(path.join(targetDir, BRAND_FILE), renderBrandModule(brand));
    },
  };

  function readSiteFile(filePath: string) {
    if (filePath === SERVICE_WORKER_FILE) return renderServiceWorker([]);
    if (filePath === `${ENGINE_PATH}${BRAND_FILE}`) return renderBrandModule(brand);
    if (Object.hasOwn(siteFiles, filePath)) return siteFiles[filePath];
    if (!filePath.startsWith(ENGINE_PATH)) return undefined;

    const source = engine.files.get(filePath.slice(ENGINE_PATH.length));
    return source && readFileSync(source);
  }
}

// `laleo` in the app's code: the engine itself is loaded by its address, so that no bundler touches it
function renderPageModule(base: string) {
  return `
const SITE_URL = new URL(${JSON.stringify(base)}, document.baseURI).href;

export async function mount(options) {
  const engine = await import(/* @vite-ignore */ new URL('${ENGINE_PATH}index.js', SITE_URL).href);
  await engine.mount({ serviceWorkerUrl: new URL('${SERVICE_WORKER_FILE}', SITE_URL), ...options });
}
`;
}

function renderServiceWorker(hostFiles: string[]) {
  return `import { cacheAssets } from './${ENGINE_PATH}service-worker.js';\n\n`
    + `cacheAssets(${JSON.stringify(hostFiles.map((file) => `./${file}`))});\n`;
}

// With a relative base, a page in a directory reaches the site's root through its parents
function getPageBase({ base }: ResolvedConfig, pagePath: string) {
  if (base !== './' && base !== '') return base;
  return '../'.repeat(pagePath.split('/').filter(Boolean).length - 1) || './';
}
