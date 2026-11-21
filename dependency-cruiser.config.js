// SPDX-License-Identifier: GPL-3.0-only

// Gate G-GRAPH (BLUEPRINT.md, §7.1): module boundaries of the engine, checked by `npm run check:graph`

// Every bundle the build starts from: the page, the runtime worker and the workers the UI spawns by URL
const BUILD_ENTRIES = [
  '^apps/web/(main|worker)[.]ts$',
  '^packages/engine/entries/',
  '^packages/engine/src/serviceWorker/service[.]worker[.]ts$',
  '^packages/engine/src/global/shared/sharedState[.]worker[.]ts$',
  '^packages/engine/src/lib/[^/]+/[^/]+[.]worker[.]ts$',
  '^packages/engine/src/lib/widget-sandbox/src/host/widgetSandbox[.]worker[.]ts$',
];
// Proprietary protocol bindings removed in Phase 4 (GramJS, and TON's address codec and wallet contracts); nothing may
// bring them back
const PROTOCOL_BINDINGS = '^packages/engine/src/((lib|api)/gramjs|lib/ton)/';

/** @type {import('dependency-cruiser').IConfiguration} */
export default {
  forbidden: [
    {
      name: 'no-protocol-bindings',
      comment: 'No build reaches a proprietary protocol binding',
      severity: 'error',
      from: { path: BUILD_ENTRIES },
      to: { path: PROTOCOL_BINDINGS, reachable: true },
    },
    {
      name: 'runtime-not-to-ui',
      comment: 'The runtime worker must not depend on the store or on components',
      severity: 'error',
      from: {
        path: ['^packages/engine/src/runtime/', '^packages/engine/src/api/engine/', '^packages/engine/src/api/types/'],
      },
      to: { path: '^packages/engine/src/(global|components)/' },
    },
    {
      name: 'ui-not-to-runtime',
      comment: 'UI and store code reach the runtime only through `src/api/engine`',
      severity: 'error',
      from: {
        path: '^packages/engine/src/', pathNot: ['^packages/engine/src/runtime/', '^packages/engine/src/api/'],
      },
      to: { path: '^packages/engine/src/runtime/' },
    },
    {
      name: 'packages-standalone',
      comment: 'The other packages never import the engine; the Vite plugin only serves it, and names its brand type',
      severity: 'error',
      from: { path: '^packages/', pathNot: '^packages/(engine|vite-plugin)/' },
      to: { path: '^packages/engine/' },
    },
    {
      name: 'protocol-self-contained',
      comment: '`@laleo/protocol` has no dependencies',
      severity: 'error',
      from: { path: '^packages/protocol/' },
      to: { pathNot: '^packages/protocol/', dependencyTypesNot: ['core'] },
    },
    {
      name: 'adapters-only-to-protocol',
      comment: 'Adapters depend on the protocol, not on each other',
      severity: 'error',
      from: { path: '^packages/adapter-([^/]+)/' },
      to: { path: '^packages/', pathNot: ['^packages/protocol/', '^packages/adapter-$1/'] },
    },
  ],
  options: {
    exclude: { path: ['^upstream/', '^node_modules/', '[.]test[.]tsx?$'] },
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.app.json' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      extensions: ['.ts', '.tsx', '.js', '.mjs', '.cjs', '.d.ts', '.json'],
    },
    skipAnalysisNotInRules: true,
  },
};
