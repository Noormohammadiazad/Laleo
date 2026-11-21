// SPDX-License-Identifier: GPL-3.0-only

import { promises as fs } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

export const ROOT_DIR = path.join(import.meta.dirname, '..');
export const RELEASE_DIR = path.join(ROOT_DIR, 'release');

const RE_COMMENT_BLOCK = /^([ \t]*)(?=\/\/)((?:[ \t]*\/\/.*\n)+)([ \t]*[^\s/])/gm;
const RE_RELATIVE_IMPORT = /((?:from|import)\s*\(?['"])(\.{1,2}\/[^'"]+?)(?:\.ts)?(['"])/g;

// The types of one module that imports types only from packages; its other imports must not show in its exports
export async function writeDeclaration(file: string, target: string) {
  const source = convertComments(await fs.readFile(file, 'utf8'));
  const { outputText, diagnostics } = ts.transpileDeclaration(source, {
    fileName: file,
    reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext },
  });
  if (diagnostics?.length) {
    throw new Error(diagnostics.map(({ messageText }) => (
      `${file}: ${ts.flattenDiagnosticMessageText(messageText, '\n')}`
    )).join('\n'));
  }
  await fs.writeFile(target, outputText);
}

// Node resolves relative imports by their full file names, in types as well
export async function completeDeclarationImports(directory: string) {
  const entries = await fs.readdir(directory, { recursive: true, withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile() && entry.name.endsWith('.d.ts'))
    .map((entry) => path.join(entry.parentPath, entry.name));
  const existing = new Set(files);

  await Promise.all(files.map(async (file) => {
    const code = await fs.readFile(file, 'utf8');
    await fs.writeFile(file, code.replace(RE_RELATIVE_IMPORT, (_match, start: string, target: string, end: string) => {
      const base = path.join(path.dirname(file), target.replace(/\.js$/, ''));
      const isDirectory = !existing.has(`${base}.d.ts`) && existing.has(path.join(base, 'index.d.ts'));
      return `${start}${target.replace(/\.js$/, '')}${isDirectory ? '/index' : ''}.js${end}`;
    }));
  }));
}

// Declarations keep only `/** … */`, which editors also show, so the line comments above a declaration or a member
// become that
export function convertComments(source: string) {
  return source.replace(RE_COMMENT_BLOCK, (match, indent: string, lines: string, next: string) => {
    if (lines.includes('SPDX-License-Identifier') || lines.includes('eslint')) return match;
    const text = lines.trimEnd().split('\n').map((line) => line.trim().replace(/^\/\/ ?/, '').replaceAll('*/', '*\\/'));
    return `${indent}/**\n${text.map((line) => `${indent} * ${line}`.trimEnd()).join('\n')}\n${indent} */\n${next}`;
  });
}
