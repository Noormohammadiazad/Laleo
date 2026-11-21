// SPDX-License-Identifier: GPL-3.0-only

import { MEMORY_ADAPTER_MANIFEST } from '@laleo/adapter-memory';
import { getByPath } from '@laleo/protocol';
import { promises as fs } from 'node:fs';
import path from 'node:path';

import {
  API_CAPABILITY_KEYS, API_CAPABILITY_PART_KEYS, API_RESERVED_CAPABILITY_KEYS,
} from '../packages/engine/src/api/types/capabilities';

// Gate G-CAP (BLUEPRINT.md, §7.1). Every capability the memory adapter declares needs an end-to-end test tagged
// `@cap:<key>` that runs with it on, and one tagged `@cap-off:<key>` that checks its entry points are gone when the
// adapter leaves it out. The parts of a family, such as `messaging.edits`, are checked the same way. A row of
// `families.spec.ts` stands for one test of each kind.

const SPECS_DIR = path.join(process.cwd(), 'tests', 'e2e');
const RE_TAG = /'@cap(-off)?:([\w.]+)'/g;
const RE_ROW = /^ {4}capability: '([\w.]+)'/gm;

const KEY_WIDTH = 32;
const ALWAYS_ON = ['auth', 'messaging', 'chatList'];

async function main() {
  const onTags = new Map<string, number>();
  const offTags = new Map<string, number>();
  const files = (await fs.readdir(SPECS_DIR)).filter((name) => name.endsWith('.spec.ts'));
  for (const file of files) {
    const source = await fs.readFile(path.join(SPECS_DIR, file), 'utf8');
    for (const [, isOff, key] of source.matchAll(RE_TAG)) {
      const tags = isOff ? offTags : onTags;
      tags.set(key, (tags.get(key) || 0) + 1);
    }
    for (const [, key] of source.matchAll(RE_ROW)) {
      onTags.set(key, (onTags.get(key) || 0) + 1);
      offTags.set(key, (offTags.get(key) || 0) + 1);
    }
  }

  const { capabilities } = MEMORY_ADAPTER_MANIFEST;
  const keys: string[] = [
    ...Object.keys(capabilities), ...API_CAPABILITY_PART_KEYS.filter((key) => getByPath(capabilities, key)),
  ];
  const problems = [...API_CAPABILITY_KEYS, ...API_CAPABILITY_PART_KEYS]
    .filter((key) => !getByPath(capabilities, key))
    .map((key) => `The memory adapter does not declare \`${key}\``);
  const rows: string[] = [];

  keys.forEach((key) => {
    const onCount = onTags.get(key) || 0;
    const offCount = offTags.get(key) || 0;
    const isAlwaysOn = ALWAYS_ON.includes(key);

    if (!onCount && !isAlwaysOn) problems.push(`\`${key}\` has no test tagged '@cap:${key}'`);
    if (!offCount && !isAlwaysOn) problems.push(`\`${key}\` has no test tagged '@cap-off:${key}'`);

    const offStatus = offCount ? `${offCount} off` : isAlwaysOn ? 'always on' : 'none off';
    rows.push(`  ${key.padEnd(KEY_WIDTH)} ${String(onCount).padStart(2)} on, ${offStatus}`);
  });

  [...onTags.keys(), ...offTags.keys()].forEach((key) => {
    if (!keys.includes(key)) problems.push(`Tag for unknown capability \`${key}\``);
  });

  // eslint-disable-next-line no-console
  console.log(`Capability coverage (${keys.length} capabilities):\n${rows.join('\n')}\n`
    + `Reserved, with no port yet: ${API_RESERVED_CAPABILITY_KEYS.join(', ')}`);

  if (problems.length) {
    // eslint-disable-next-line no-console
    console.error(`\n${problems.join('\n')}`);
    process.exit(1);
  }
}

void main();
