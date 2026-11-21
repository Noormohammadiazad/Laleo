// SPDX-License-Identifier: GPL-3.0-only

/* eslint-disable no-console */

import { promises as fs } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

import { ROOT_DIR } from './packageFiles.ts';

const SOURCE_DIR = path.join(ROOT_DIR, 'packages', 'protocol', 'src');
const REFERENCE_PATH = path.join(ROOT_DIR, 'docs', 'PROTOCOL_REFERENCE.md');
// In reading order: what an adapter is, what it declares, and then the families
const FILES: [string, string][] = [
  ['adapter', 'Adapter'],
  ['manifest', 'Manifest'],
  ['refs', 'References'],
  ['entities', 'Entities'],
  ['text', 'Text'],
  ['media', 'Media'],
  ['assets', 'Money'],
  ['auth', 'Sign-in'],
  ['updates', 'Updates'],
  ['errors', 'Errors'],
  ['ports', 'Common ports'],
  ['threads', 'Topics and comments'],
  ['management', 'Groups and channels'],
  ['settings', 'Profile, privacy and notifications'],
  ['stories', 'Stories'],
  ['feed', 'News feed'],
  ['polls', 'Polls and to-do lists'],
  ['bots', 'Bots, mini apps and widgets'],
  ['business', 'Business'],
  ['articles', 'Articles'],
  ['statistics', 'Statistics'],
  ['language', 'Translation, summaries, transcription and writing help'],
  ['groupCalls', 'Group calls'],
  ['wallet', 'Wallet'],
  ['connections', 'Connected apps'],
  ['version', 'Version'],
];
const HEADER = [
  '# Protocol reference\n\n',
  'Every type of `@laleo/protocol`, written by `npm run docs:protocol` from its source. ',
  '[PROTOCOL.md](PROTOCOL.md) explains how they fit together.\n',
].join('');

// Writes `docs/PROTOCOL_REFERENCE.md`. With `--check`, only fails when the file is out of date.
async function main() {
  const names = (await fs.readdir(SOURCE_DIR)).filter((name) => name.endsWith('.ts') && name !== 'index.ts')
    .map((name) => path.basename(name, '.ts'));
  const missing = names.filter((name) => !FILES.some(([file]) => file === name));
  if (missing.length) throw new Error(`Give these files a place in \`FILES\`: ${missing.join(', ')}`);

  const sections = await Promise.all(FILES.map(([name, title]) => renderFile(name, title)));
  const reference = [HEADER, ...sections].join('\n');
  if (!process.argv.includes('--check')) {
    await fs.writeFile(REFERENCE_PATH, reference);
    return;
  }

  if (await fs.readFile(REFERENCE_PATH, 'utf8').catch(() => undefined) !== reference) {
    throw new Error('The protocol reference is out of date; run `npm run docs:protocol`');
  }
}

async function renderFile(name: string, title: string) {
  const fileName = path.join(SOURCE_DIR, `${name}.ts`);
  const text = await fs.readFile(fileName, 'utf8');
  const file = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true);
  const declarations = file.statements.filter((statement) => (
    ts.canHaveModifiers(statement)
    && ts.getModifiers(statement)?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword)
  )).map((statement) => renderStatement(statement, file));
  return `## ${title}\n\n${declarations.join('\n')}`;
}

function renderStatement(statement: ts.Statement, file: ts.SourceFile) {
  const comments = (ts.getLeadingCommentRanges(file.text, statement.pos) || [])
    .map(({ pos, end }) => file.text.slice(pos, end).replace(/^\/\/ ?/, ''))
    .filter((comment) => !comment.startsWith('SPDX-'));
  const body = ts.isFunctionDeclaration(statement) ? statement.body : undefined;
  const code = file.text.slice(statement.getStart(file), body ? body.getStart(file) : statement.end)
    .replace(/^export /, '').trim();
  return [`### ${getName(statement)}`, comments.join('\n'), `\`\`\`ts\n${code}\n\`\`\`\n`].filter(Boolean).join('\n\n');
}

function getName(statement: ts.Statement) {
  if (ts.isVariableStatement(statement)) return statement.declarationList.declarations[0].name.getText();
  return (statement as ts.DeclarationStatement).name!.getText();
}

void main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
