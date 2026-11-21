// SPDX-License-Identifier: GPL-3.0-only

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

const OUTPUT_FILE = 'worker-licenses.md';
const RE_PACKAGE_DIR = /^.*\/node_modules\/(?:@[^/]+\/)?[^/]+(?=\/)/;
const RE_LICENSE_FILE = /^licen[cs]e/i;

type PackageJson = { name: string; version: string; license?: string };

// Vite's `build.license` lists what the page bundles and leaves the workers out. These two plugins write the same list
// for the workers, which are bundled before the page is.
export default function buildWorkerLicensesPlugins(): { workerPlugin: Plugin; plugin: Plugin } {
  const packageDirs = new Set<string>();

  return {
    workerPlugin: {
      name: 'collect-worker-packages',
      generateBundle() {
        for (const id of this.getModuleIds()) {
          const [packageDir] = id.match(RE_PACKAGE_DIR) || [];
          if (packageDir) packageDirs.add(packageDir);
        }
      },
    },
    plugin: {
      name: 'write-worker-licenses',
      apply: 'build',
      generateBundle() {
        const source = [
          '# Licenses', 'The workers of the app bundle these dependencies:',
          ...Array.from(packageDirs).sort().map(formatPackage),
        ].join('\n\n');
        this.emitFile({ type: 'asset', fileName: OUTPUT_FILE, source: `${source}\n` });
      },
    },
  };
}

function formatPackage(packageDir: string) {
  const { name, version, license } = JSON.parse(
    readFileSync(path.join(packageDir, 'package.json'), 'utf8'),
  ) as PackageJson;
  const licenseFile = readdirSync(packageDir).find((file) => RE_LICENSE_FILE.test(file));
  const text = licenseFile ? readFileSync(path.join(packageDir, licenseFile), 'utf8').trim() : '';
  return `## ${name} - ${version} (${license})\n\n${text}`;
}
