import { readFileSync } from 'fs';
import { dirname, resolve } from 'path';
import type { NormalizedOutputOptions, OutputBundle, PluginContext } from 'rolldown';
import { bundleStats } from 'rollup-plugin-bundle-stats';
import { visualizer } from 'rollup-plugin-visualizer';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv, normalizePath, type Plugin, type PluginOption, type UserConfig } from 'vite';
import { type Target, viteStaticCopy } from 'vite-plugin-static-copy';
import { watchAndRun } from 'vite-plugin-watch-and-run';

import buildFixtureApiPlugin from './apps/web/fixture/vitePlugin.ts';
import { BRAND } from './packages/engine/brand/brand.config.ts';
import { createWidgetSandbox } from './packages/engine/src/lib/widget-sandbox/vite.ts';
import { buildContentSecurityPolicy } from './packages/vite-plugin/src/page.ts';
import buildAssetManifestPlugin, { ASSET_MANIFEST_FILE, ASSET_MANIFEST_MODULE_ID } from './plugins/assetManifest.ts';
import buildAssetPacksPlugin from './plugins/assetPacks.ts';
import browserslistToEsbuild from './plugins/browserslistToEsbuild.ts';
import buildGitInfoPlugin from './plugins/gitInfo.ts';
import buildPreloadEnginePlugin from './plugins/preloadEngine.ts';
import buildSeparateModulesPlugins from './plugins/separateModules.ts';
import buildWebManifestPlugin from './plugins/webManifest.ts';
import buildWorkerLicensesPlugins from './plugins/workerLicenses.ts';
import packageJson from './package.json' with { type: 'json' };

const DIR_NAME = dirname(fileURLToPath(import.meta.url));

const { version: APP_VERSION } = packageJson;
const BUNDLE_STATS_OUT_DIR = 'bundle-stats';
const DEFAULT_BUNDLE_STATS_BASELINE_FILE = 'baseline.json';
const BUNDLE_STATS_VISUALIZER_FILE = 'visualizer.html';
const WORKER_BUNDLE_COLLECTOR_PLUGIN_NAME = `${BRAND.slug}:collect-worker-report-bundle`;
const BUNDLE_REPORT_PLUGIN_SUFFIX = ':with-workers';
const DEV_SERVER_WATCH_IGNORES = [
  '**/.cache/**',
  '**/dist/**',
  '**/dist-standalone/**',
  '**/release/**',
  '**/apps/desktop/target/**',
  '**/upstream/**',
];
const DEV_BUNDLE_WARMUP_CLIENT_FILES = [
  'packages/engine/src/bundles/auth.ts',
  'packages/engine/src/bundles/main.ts',
  'packages/engine/src/bundles/extra.ts',
  'packages/engine/src/bundles/calls.ts',
  'packages/engine/src/bundles/stars.ts',
];
const FALLBACK_STRINGS_PATH = 'packages/engine/src/assets/localization/fallback.strings';
const FONT_ICONS_PATH = 'packages/engine/src/assets/font-icons';
const SEPARATE_ASSET_RE = /\.(?:avif|gif|jpe?g|png|svg|tgs|webp)$/i;
const WATCHED_STATIC_COPY_TARGETS: Target[] = [
  {
    src: normalizePath(resolve(DIR_NAME, 'node_modules/opus-recorder/dist/decoderWorker.min.wasm')),
    dest: 'assets',
    rename: { stripBase: true },
  },
];

type BundleReportPlugin = {
  name: string;
  generateBundle?: unknown;
};

type BundleReportHook = (
  this: PluginContext,
  outputOptions: NormalizedOutputOptions,
  bundle: OutputBundle,
  isWrite: boolean,
) => void | Promise<void>;

export default defineConfig(async ({ mode }): Promise<UserConfig> => {
  const env = loadEnv(mode, process.cwd(), '');
  setViteEnv(env);
  const {
    HEAD = '',
    BUNDLE_STATS: bundleStatsValue = '',
    BUNDLE_STATS_BASELINE_PATH: bundleStatsBaselinePath = '',
    BUNDLE_STATS_VISUALIZER: bundleStatsVisualizerValue = '',
    HTTPS_CERT_PATH: httpsCertPath = '',
    HTTPS_KEY_PATH: httpsKeyPath = '',
  } = env;
  const appEnv = env.APP_ENV || (mode === 'development' ? 'development' : 'production');
  const defaultAppTitle = `${BRAND.name}${appEnv !== 'production' ? ' Beta' : ''}`;
  const baseUrl = env.BASE_URL || BRAND.publicUrl;
  const appTitle = env.APP_TITLE || defaultAppTitle;
  const isProductionApp = appEnv === 'production';
  const appleIcon = isProductionApp ? 'apple-touch-icon' : 'apple-touch-icon-dev';
  const publicUrl = baseUrl ? new URL(baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`) : undefined;
  // Without a public address, the page's metadata points to itself
  const pageUrl = publicUrl?.href ?? './';
  const socialImage = isProductionApp ? 'icon-512x512.png' : 'icon-dev-512x512.png';
  const widgetSandbox = await createWidgetSandbox();
  const workerLicenses = buildWorkerLicensesPlugins();
  const separateModules = buildSeparateModulesPlugins({ [ASSET_MANIFEST_MODULE_ID]: ASSET_MANIFEST_FILE });
  const csp = buildContentSecurityPolicy(BRAND, appEnv === 'development');
  const responseHeaders = {
    'Content-Security-Policy': csp,
    'Service-Worker-Allowed': '/',
  };
  const isDevelopmentMode = mode === 'development';
  // Pins the clock and the memory adapter's world for tests and goldens (`apps/web/fixture`)
  const isFixtureApi = env.LALEO_FIXTURE === '1';
  const workerReportBundles: OutputBundle[] = [];
  const plugins: PluginOption[] = [
    widgetSandbox.plugin,
    workerLicenses.plugin,
    isFixtureApi && buildFixtureApiPlugin(),
    buildGitInfoPlugin({
      appEnv,
      head: HEAD,
      isDevelopmentMode,
      rootDir: DIR_NAME,
    }),
    buildWebManifestPlugin({
      // Matches the identity browsers already derive from `start_url` for installed production apps
      id: isProductionApp ? publicUrl?.pathname : undefined,
      isProductionApp,
    }),
    viteStaticCopy({ targets: WATCHED_STATIC_COPY_TARGETS }),
    buildAssetPacksPlugin(),
    buildAssetManifestPlugin(),
    buildPreloadEnginePlugin(),
    separateModules.plugin,
    isDevelopmentMode && watchAndRun([
      {
        name: 'lang',
        watch: buildProjectPath(FALLBACK_STRINGS_PATH),
        watchFile: (filePath) => Promise.resolve(isProjectFile(filePath, FALLBACK_STRINGS_PATH)),
        run: 'npm run lang:ts',
      },
      {
        name: 'icons',
        watch: buildProjectPath(FONT_ICONS_PATH),
        watchFile: (filePath) => Promise.resolve(isPathInsideProjectDirectory(filePath, FONT_ICONS_PATH)),
        run: 'npm run icons:build',
      },
    ]),
  ];

  if (bundleStatsVisualizerValue === '1') {
    plugins.push(createBundleReportPlugin(visualizer((outputOptions) => ({
      filename: resolve(
        DIR_NAME,
        outputOptions.dir ?? '',
        BUNDLE_STATS_OUT_DIR,
        BUNDLE_STATS_VISUALIZER_FILE,
      ),
      open: true,
      template: 'treemap',
    })), workerReportBundles));
  }

  if (bundleStatsValue === '1') {
    plugins.push(createBundleReportPlugin(bundleStats({
      html: true,
      json: true,
      compare: Boolean(bundleStatsBaselinePath),
      baseline: !bundleStatsBaselinePath, // For master branch upload
      baselineFilepath: bundleStatsBaselinePath || DEFAULT_BUNDLE_STATS_BASELINE_FILE,
      outDir: BUNDLE_STATS_OUT_DIR,
    }), workerReportBundles));

    if (bundleStatsBaselinePath) {
      // Write current PR stats for the compact GitHub comment
      plugins.push(createBundleReportPlugin(bundleStats({
        html: false,
        json: false,
        compare: false,
        baseline: true,
        baselineFilepath: DEFAULT_BUNDLE_STATS_BASELINE_FILE,
        outDir: BUNDLE_STATS_OUT_DIR,
        silent: true,
      }), workerReportBundles));
    }
  }

  const shouldCollectWorkerReportBundles = bundleStatsVisualizerValue === '1' || bundleStatsValue === '1';

  setViteEnv({
    PUBLIC_APP_ENV: appEnv,
    PUBLIC_APP_NAME: env.APP_NAME || BRAND.name,
    PUBLIC_APP_DESCRIPTION: BRAND.description,
    PUBLIC_APP_THEME_COLOR: BRAND.colors.themeColor,
    PUBLIC_APP_TITLE: appTitle,
    PUBLIC_APP_URL: pageUrl,
    PUBLIC_APP_CSP: csp,
    PUBLIC_APP_APPLE_ICON: appleIcon,
    PUBLIC_APP_SOCIAL_IMAGE_URL: `${pageUrl}${socialImage}`,
    PUBLIC_APP_VAPID_KEY: env.VAPID_KEY || '',
  });

  return {
    root: resolve(DIR_NAME, 'apps/web'),
    publicDir: resolve(DIR_NAME, 'packages/engine/public'),
    base: './',
    envPrefix: ['VITE_', 'PUBLIC_APP_'],
    assetsInclude: ['**/*.tgs'],
    define: {
      APP_VERSION: JSON.stringify(APP_VERSION),
      LALEO_FIXTURE: JSON.stringify(isFixtureApi),
    },
    resolve: {
      tsconfigPaths: true,
      // `lowlight` pins its own nested copy, while `@tiptap/extension-code-block-lowlight` uses the root one
      dedupe: ['highlight.js'],
    },
    css: {
      modules: {
        localsConvention: 'camelCase',
        generateScopedName: isProductionApp ? '[hash:base64:8]' : '[name]__[local]',
      },
    },
    server: {
      host: '0.0.0.0',
      port: 1234,
      strictPort: true,
      headers: responseHeaders,
      https: getHttpsConfig(httpsCertPath, httpsKeyPath),
      warmup: {
        clientFiles: DEV_BUNDLE_WARMUP_CLIENT_FILES.map(buildProjectPath),
      },
      watch: {
        ignored: DEV_SERVER_WATCH_IGNORES,
      },
    },
    preview: {
      headers: responseHeaders,
    },
    build: {
      outDir: resolve(DIR_NAME, isFixtureApi ? 'dist-fixture' : 'dist'),
      emptyOutDir: true,
      sourcemap: true,
      cssTarget: browserslistToEsbuild(),
      license: { fileName: 'third-party-licenses.md' },
      assetsInlineLimit: (filePath) => (SEPARATE_ASSET_RE.test(filePath) ? false : undefined),
    },
    worker: {
      // Every worker starts as a module, so its dynamic imports, such as language packs, stay separate files
      format: 'es',
      plugins: () => [
        widgetSandbox.workerPlugin,
        workerLicenses.workerPlugin,
        separateModules.workerPlugin,
        ...(shouldCollectWorkerReportBundles ? [createWorkerBundleCollectorPlugin(workerReportBundles)] : []),
      ],
      rolldownOptions: {
        output: {
          entryFileNames: '[name]-[hash].js',
        },
      },
    },
    plugins,
  };
});

function createBundleReportPlugin(plugin: BundleReportPlugin, workerReportBundles: OutputBundle[]): Plugin {
  return {
    name: `${plugin.name}${BUNDLE_REPORT_PLUGIN_SUFFIX}`,
    async generateBundle(outputOptions, bundle, isWrite) {
      const generateBundle = parseBundleReportHook(plugin.generateBundle);

      await generateBundle?.call(
        this,
        outputOptions,
        mergeOutputBundles(bundle, workerReportBundles),
        isWrite,
      );
    },
  };
}

function createWorkerBundleCollectorPlugin(workerReportBundles: OutputBundle[]): Plugin {
  return {
    name: WORKER_BUNDLE_COLLECTOR_PLUGIN_NAME,
    generateBundle(_outputOptions, bundle) {
      workerReportBundles.push({ ...bundle });
    },
  };
}

function mergeOutputBundles(bundle: OutputBundle, workerReportBundles: OutputBundle[]): OutputBundle {
  const result: OutputBundle = {};

  Object.assign(result, bundle, ...workerReportBundles);

  return result;
}

function parseBundleReportHook(hook: unknown): BundleReportHook | undefined {
  if (typeof hook === 'function') {
    return hook as BundleReportHook;
  }

  if (!hook || typeof hook !== 'object' || !('handler' in hook) || typeof hook.handler !== 'function') {
    return undefined;
  }

  return hook.handler as BundleReportHook;
}

function setViteEnv(env: Record<string, string>) {
  Object.entries(env).forEach(([key, value]) => {
    process.env[key] = value;
  });
}

function buildProjectPath(projectPath: string) {
  return normalizePath(resolve(DIR_NAME, projectPath));
}

function isProjectFile(filePath: string, projectPath: string) {
  return normalizePath(filePath) === buildProjectPath(projectPath);
}

function isPathInsideProjectDirectory(filePath: string, projectPath: string) {
  return normalizePath(filePath).startsWith(`${buildProjectPath(projectPath)}/`);
}

function getHttpsConfig(httpsCertPath: string, httpsKeyPath: string) {
  if (!httpsCertPath || !httpsKeyPath) return undefined;

  return {
    cert: readFileSync(httpsCertPath),
    key: readFileSync(httpsKeyPath),
  };
}
