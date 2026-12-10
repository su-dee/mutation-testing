import * as path from 'node:path';
import * as ts from 'typescript';

/**
 * Maps a JS/TS file extension to the corresponding TypeScript Compiler API ScriptKind.
 */
export function getScriptKind(filePath: string): ts.ScriptKind {
  const ext = path.posix.extname(filePath.replace(/\\/g, '/')).toLowerCase();
  switch (ext) {
    case '.js':
    case '.mjs':
    case '.cjs':
      return ts.ScriptKind.JS;
    case '.jsx':
      return ts.ScriptKind.JSX;
    case '.tsx':
      return ts.ScriptKind.TSX;
    case '.ts':
    case '.mts':
    case '.cts':
    default:
      return ts.ScriptKind.TS;
  }
}

/**
 * Parses JS/JSX/TS/TSX source text into a TypeScript SourceFile AST without requiring a tsconfig.
 */
export function parseSourceToAst(filePath: string, sourceText: string): ts.SourceFile {
  return ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    getScriptKind(filePath)
  );
}
