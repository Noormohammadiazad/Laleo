// SPDX-License-Identifier: GPL-3.0-only

import { promises as fs } from 'node:fs';
import path from 'node:path';

const WORKFLOWS_DIR = path.join(process.cwd(), '.github', 'workflows');
const WORKFLOW_EXTENSION = '.yml';
const RE_WORKFLOW_NAME = /^name:[ \t]*(.+?)[ \t]*$/m;
const RE_STAMP_SUFFIX = /-(\d{8}-\d{6})\.ya?ml$/;
const SECOND_MS = 1000;
// Tolerates clock differences between the machine that rotated the file and the one checking it
const MAX_FUTURE_SKEW_MS = 10 * 60 * SECOND_MS;

// Renames the single workflow file to `<slug of its name:>-<UTC date>-<UTC time>.yml`, strictly later than its
// current name, so every push publishes the workflow under a path GitHub has never seen. With `--check`, it only
// asserts that the directory holds exactly one properly rotated workflow file.
async function main() {
  const isCheck = process.argv.includes('--check');
  const fileName = await getSingleWorkflowFileName();
  const filePath = path.join(WORKFLOWS_DIR, fileName);
  const slug = buildSlug(readWorkflowName(await fs.readFile(filePath, 'utf8'), fileName));

  if (isCheck) {
    checkRotatedName(fileName, slug);
    report(`Workflow file is properly rotated: .github/workflows/${fileName}`);
    return;
  }

  const nextFileName = buildRotatedName(slug, getNextStampTime(fileName));
  await fs.rename(filePath, path.join(WORKFLOWS_DIR, nextFileName));
  report(`Rotated .github/workflows/${fileName} -> .github/workflows/${nextFileName}`);
}

async function getSingleWorkflowFileName() {
  const entries = await fs.readdir(WORKFLOWS_DIR, { withFileTypes: true }).catch(() => {
    throw new Error('`.github/workflows/` does not exist');
  });
  // Hidden entries such as `.DS_Store` are local noise and never part of the pipeline
  const visibleEntries = entries.filter(({ name }) => !name.startsWith('.'));

  if (visibleEntries.length !== 1) {
    throw new Error(`\`.github/workflows/\` must hold exactly one workflow file, found ${visibleEntries.length}`);
  }

  const [entry] = visibleEntries;
  if (!entry.isFile()) {
    throw new Error(`\`.github/workflows/${entry.name}\` is not a file`);
  }

  return entry.name;
}

function readWorkflowName(content: string, fileName: string) {
  const match = RE_WORKFLOW_NAME.exec(content);
  if (!match) {
    throw new Error(`\`.github/workflows/${fileName}\` has no top-level \`name:\``);
  }

  return match[1].replace(/^(['"])(.*)\1$/, '$2');
}

function buildSlug(name: string) {
  const slug = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (!slug) {
    throw new Error(`Workflow name "${name}" has no characters usable in a file name`);
  }

  return slug;
}

function checkRotatedName(fileName: string, slug: string) {
  const stampTime = parseStampTime(fileName);
  const isNameExpected = stampTime !== undefined && fileName === buildRotatedName(slug, stampTime);

  if (!isNameExpected) {
    throw new Error(
      `\`.github/workflows/${fileName}\` must be named \`${slug}-<YYYYMMDD>-<HHMMSS>${WORKFLOW_EXTENSION}\`; `
      + 'run `npm run rotate:workflow`',
    );
  }

  if (stampTime > Date.now() + MAX_FUTURE_SKEW_MS) {
    throw new Error(`\`.github/workflows/${fileName}\` is stamped in the future; run \`npm run rotate:workflow\``);
  }
}

function getNextStampTime(currentFileName: string) {
  const nowTime = Math.floor(Date.now() / SECOND_MS) * SECOND_MS;
  const currentStampTime = parseStampTime(currentFileName);

  return currentStampTime === undefined ? nowTime : Math.max(nowTime, currentStampTime + SECOND_MS);
}

function parseStampTime(fileName: string) {
  const match = RE_STAMP_SUFFIX.exec(fileName);
  if (!match) return undefined;

  const stamp = match[1];
  const time = Date.UTC(
    Number(stamp.slice(0, 4)),
    Number(stamp.slice(4, 6)) - 1,
    Number(stamp.slice(6, 8)),
    Number(stamp.slice(9, 11)),
    Number(stamp.slice(11, 13)),
    Number(stamp.slice(13, 15)),
  );
  // `Date.UTC` rolls invalid fields over (month 13, second 61); a valid stamp formats back to itself
  return formatStamp(time) === stamp ? time : undefined;
}

function buildRotatedName(slug: string, stampTime: number) {
  return `${slug}-${formatStamp(stampTime)}${WORKFLOW_EXTENSION}`;
}

function formatStamp(time: number) {
  const iso = new Date(time).toISOString();
  return `${iso.slice(0, 10).replaceAll('-', '')}-${iso.slice(11, 19).replaceAll(':', '')}`;
}

function report(message: string) {
  process.stdout.write(`${message}\n`);
}

main().catch((err: unknown) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
});
