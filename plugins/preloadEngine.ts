// SPDX-License-Identifier: GPL-3.0-only

import type { HtmlTagDescriptor, Plugin, Rolldown } from 'vite';

const ENGINE_MODULE = '/packages/engine/src/index.tsx';

// The page's script gives the engine its host first and then imports it, so the engine's files are not in the page by
// themselves. This lists them there, and the browser loads everything in one go.
export default function buildPreloadEnginePlugin(): Plugin {
  return {
    name: 'laleo:preload-engine',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        const chunks = Object.values(bundle!).filter((output) => output.type === 'chunk');
        const engine = chunks.find(({ facadeModuleId, moduleIds }) => (
          [facadeModuleId, ...moduleIds].some((id) => id?.endsWith(ENGINE_MODULE))
        ));
        if (!engine) throw new Error('The page does not load the engine');

        const files = listStaticImports(new Map(chunks.map((chunk) => [chunk.fileName, chunk])), engine.fileName);
        const styles = new Set(files.flatMap(({ viteMetadata }) => [...viteMetadata!.importedCss]));
        const linked = (file: string) => html.includes(`"./${file}"`);
        return [
          ...files.map(({ fileName }) => fileName).filter((file) => !linked(file))
            .map((file) => buildLink({ rel: 'modulepreload', crossorigin: true, href: `./${file}` })),
          ...[...styles].filter((file) => !linked(file))
            .map((file) => buildLink({ rel: 'stylesheet', crossorigin: true, href: `./${file}` })),
        ];
      },
    },
  };
}

// Imports come before what imports them: styles later in the list override the earlier ones
function listStaticImports(
  chunks: Map<string, Rolldown.OutputChunk>, fileName: string, visited = new Set<string>(),
): Rolldown.OutputChunk[] {
  const chunk = chunks.get(fileName);
  if (!chunk || visited.has(fileName)) return [];
  visited.add(fileName);
  return [...chunk.imports.flatMap((name) => listStaticImports(chunks, name, visited)), chunk];
}

function buildLink(attrs: HtmlTagDescriptor['attrs']): HtmlTagDescriptor {
  return { tag: 'link', attrs, injectTo: 'head' };
}
