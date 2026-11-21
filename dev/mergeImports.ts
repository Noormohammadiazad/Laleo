// SPDX-License-Identifier: GPL-3.0-only

import ts from 'typescript';

type ImportStatement = {
  text: string;
  key: string;
  isType: boolean;
  defaultName?: string;
  namespaceName?: string;
  names?: string[];
  source: string;
};
type ImportBlock = { start: number; end: number; statements: ImportStatement[] };

const RE_SCRIPT_FILE = /\.tsx?$/;
const MAX_LINE_LENGTH = 120;
const INDENT = '  ';

// Merges the imports at the top of a file name by name. Both sides add names to the same lists, which a merge by lines
// takes for a conflict. Returns the three versions with the merged imports in each, so that only the rest of the file is
// left to merge, or the versions as they are when one of them has anything else between its imports.
export function mergeImports(file: string, ours: string, base: string, theirs: string) {
  const versions = [ours, base, theirs] as const;
  if (!RE_SCRIPT_FILE.test(file)) return versions;

  const [ourBlock, baseBlock, theirBlock] = versions.map((text) => readImports(file, text));
  if (!ourBlock || !baseBlock || !theirBlock) return versions;

  const [ourText, baseText, theirText] = [ourBlock, baseBlock, theirBlock]
    .map(({ start, end }, index) => versions[index].slice(start, end));
  let merged = mergeBlocks(ourBlock, baseBlock, theirBlock, theirText);
  if (ourText === baseText) merged = theirText;
  if (theirText === baseText) merged = ourText;

  const replace = (text: string, { start, end }: ImportBlock) => text.slice(0, start) + merged + text.slice(end);
  return [replace(ours, ourBlock), replace(base, baseBlock), replace(theirs, theirBlock)] as const;
}

// Starts from upstream's imports and repeats on them what Laleo changed since the pin
function mergeBlocks(ours: ImportBlock, base: ImportBlock, theirs: ImportBlock, theirText: string) {
  const find = ({ statements }: ImportBlock, key: string) => statements.find((statement) => statement.key === key);

  let merged = theirText;
  theirs.statements.forEach((statement) => {
    const own = find(ours, statement.key);
    const old = find(base, statement.key);
    if (!old && !own) return;

    if (!own) {
      const added = statement.names?.filter((name) => !old!.names?.includes(name)) || [];
      const kept = added.length ? print({ ...statement, defaultName: undefined }, added) : '';
      merged = merged.replace(statement.text, kept);
      return;
    }

    if (!statement.names && !own.names) return;
    const removed = old?.names?.filter((name) => !own.names?.includes(name)) || [];
    const added = own.names?.filter((name) => !old?.names?.includes(name)) || [];
    const names = Array.from(new Set([...statement.names || [], ...added])).filter((name) => !removed.includes(name));
    if (names.join() === statement.names?.join()) return;
    merged = merged.replace(statement.text, names.length || own.defaultName ? print(statement, names) : '');
  });

  const missing = ours.statements.flatMap((statement) => {
    if (find(theirs, statement.key)) return [];
    const old = find(base, statement.key);
    if (!old) return statement.text;
    const added = statement.names?.filter((name) => !old.names?.includes(name)) || [];
    return added.length ? print({ ...statement, defaultName: undefined }, added) : [];
  });
  return [merged, ...missing].join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function readImports(file: string, text: string): ImportBlock | undefined {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const firstIndex = source.statements.findIndex(ts.isImportDeclaration);
  if (firstIndex < 0) return undefined;

  const following = source.statements.slice(firstIndex);
  const count = following.findIndex((statement) => !ts.isImportDeclaration(statement));
  const declarations = (count < 0 ? following : following.slice(0, count)) as ts.ImportDeclaration[];
  if (following.slice(declarations.length).some(ts.isImportDeclaration)) return undefined;

  return {
    start: declarations[0].getStart(source),
    end: declarations[declarations.length - 1].end,
    statements: declarations.map((declaration) => readStatement(declaration, source)),
  };
}

function readStatement(declaration: ts.ImportDeclaration, file: ts.SourceFile): ImportStatement {
  const { importClause: clause } = declaration;
  const source = (declaration.moduleSpecifier as ts.StringLiteral).text;
  const isType = clause?.phaseModifier === ts.SyntaxKind.TypeKeyword;
  const bindings = clause?.namedBindings;
  const namespaceName = bindings && ts.isNamespaceImport(bindings) ? bindings.name.text : undefined;
  return {
    text: declaration.getText(file),
    key: [source, isType, namespaceName].join(),
    isType,
    defaultName: clause?.name?.text,
    namespaceName,
    names: bindings && ts.isNamedImports(bindings)
      ? bindings.elements.map((element) => element.getText(file)) : undefined,
    source,
  };
}

function print({
  text, isType, defaultName, source,
}: ImportStatement, names: string[]) {
  const head = `import ${isType ? 'type ' : ''}`;
  if (!names.length) return `${head}${defaultName} from '${source}';`;

  const start = `${head}${defaultName ? `${defaultName}, ` : ''}{`;
  const line = `${start} ${names.join(', ')} } from '${source}';`;
  if (line.length <= MAX_LINE_LENGTH) return line;

  const isOnePerLine = /\{\n\s*[^\n,]+,\n/.test(text);
  const lines = names.reduce<string[]>((result, name) => {
    const last = result[result.length - 1];
    const isFitting = last && !isOnePerLine && `${last} ${name},`.length <= MAX_LINE_LENGTH;
    return isFitting ? [...result.slice(0, -1), `${last} ${name},`] : [...result, `${INDENT}${name},`];
  }, []);
  return [start, ...lines, `} from '${source}';`].join('\n');
}
