// SPDX-License-Identifier: GPL-3.0-only

import path from 'node:path';
import type { Plugin } from 'vite';

const RE_SCRIPT = /\.m?js$/;

// Keeps modules out of the bundle: every script of the build, workers included, imports them from files of their own.
// `files` maps each specifier to its file, relative to the output directory. Workers are bundled before the page and
// apart from it, so the specifiers stay in the code until the page's build has every file at its final place.
export default function buildSeparateModulesPlugins(files: Record<string, string>): {
  workerPlugin: Plugin; plugin: Plugin;
} {
  const resolver = {
    enforce: 'pre' as const,
    apply: 'build' as const,
    resolveId: (id: string) => (Object.hasOwn(files, id) ? { id, external: true } : undefined),
  };

  return {
    workerPlugin: { ...resolver, name: 'separate-modules' },
    plugin: {
      ...resolver,
      name: 'separate-modules-link',
      generateBundle: {
        order: 'post',
        handler(_options, bundle) {
          Object.values(bundle).forEach((file) => {
            if (file.type === 'chunk') {
              file.code = link(file.code, file.fileName, files);
            } else if (RE_SCRIPT.test(file.fileName)) {
              const source = typeof file.source === 'string' ? file.source : Buffer.from(file.source).toString();
              file.source = link(source, file.fileName, files);
            }
          });
        },
      },
    },
  };
}

function link(code: string, fileName: string, files: Record<string, string>) {
  return Object.entries(files).reduce((result, [specifier, file]) => {
    const relativePath = path.posix.relative(path.posix.dirname(fileName), file);
    const target = relativePath.startsWith('.') ? relativePath : `./${relativePath}`;
    return result.replace(new RegExp(`(["'\`])${escapeRegExp(specifier)}\\1`, 'g'), (match) => (
      // Padding keeps the columns of the source map
      `"${target}"`.padEnd(match.length)
    ));
  }, code);
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
