import * as ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, resolveConfig } from '../../../src/core/config/schema';
import { analyzeDiffAndAst } from '../../../src/modules/01-diff-ast';
import { getScriptKind, parseSourceToAst } from '../../../src/modules/01-diff-ast/astParser';
import { mapChangedLinesToAstNodes } from '../../../src/modules/01-diff-ast/lineMapper';

describe('astParser', () => {
  it('selects the right TS ScriptKind for JS, JSX, TS, TSX', () => {
    expect(getScriptKind('a.js')).toBe(ts.ScriptKind.JS);
    expect(getScriptKind('a.jsx')).toBe(ts.ScriptKind.JSX);
    expect(getScriptKind('a.ts')).toBe(ts.ScriptKind.TS);
    expect(getScriptKind('a.tsx')).toBe(ts.ScriptKind.TSX);
  });

  it('parses TSX without needing tsconfig', () => {
    const sf = parseSourceToAst('src/View.tsx', 'export const View = ({ n }: { n: number }) => <span>{n + 1}</span>;');
    expect(sf.statements.length).toBe(1);
  });
});

describe('mapChangedLinesToAstNodes', () => {
  it('ignores comments, whitespace, imports, and TS type-only declarations', () => {
    const code = [
      "import { helper } from './helper';", // line 1
      'interface User {',                    // line 2
      '  id: number;',                       // line 3
      '}',                                   // line 4
      'type Flag = boolean;',                // line 5
      'declare const GLOBAL_ID: string;',    // line 6
      '// comment on line 7',                // line 7
      '   ',                                 // line 8
      'export function check(x: number): boolean {', // line 9
      '  return x > 0;',                     // line 10
      '}'                                    // line 11
    ].join('\n');

    const sf = parseSourceToAst('src/check.ts', code);

    // Lines 1-8 contain only imports, types, ambient declare, comments, and whitespace.
    const nonExecNodes = mapChangedLinesToAstNodes(sf, [{ filePath: 'src/check.ts', startLine: 1, endLine: 8 }]);
    expect(nonExecNodes).toEqual([]);

    // Line 10 has `return x > 0;`
    const execNodes = mapChangedLinesToAstNodes(sf, [{ filePath: 'src/check.ts', startLine: 10, endLine: 10 }]);
    const kinds = execNodes.map((n) => n.kind);
    expect(kinds).toContain('ReturnStatement');
    expect(kinds).toContain('BinaryExpression');
    expect(kinds).not.toContain('InterfaceDeclaration');
    expect(kinds).not.toContain('TypeReference');
  });

  it('keeps executable expressions inside type assertions while skipping type nodes', () => {
    const code = [
      'export function compute(val: unknown): number {',
      '  return ((val as number) + 1) satisfies number;',
      '}'
    ].join('\n');

    const sf = parseSourceToAst('src/assert.ts', code);
    const nodes = mapChangedLinesToAstNodes(sf, [{ filePath: 'src/assert.ts', startLine: 2, endLine: 2 }]);
    const kinds = nodes.map((n) => n.kind);

    expect(kinds).toContain('BinaryExpression');
    expect(kinds).not.toContain('NumberKeyword');
    expect(kinds).not.toContain('AsExpression');
    expect(kinds).not.toContain('SatisfiesExpression');
  });
});

describe('analyzeDiffAndAst (Module 1 end-to-end)', () => {
  it('combines diff parsing, file filtering, AST parsing, and line mapping', async () => {
    const diffText = [
      'diff --git a/README.md b/README.md',
      '--- a/README.md',
      '+++ b/README.md',
      '@@ -1,0 +1,1 @@',
      '+# Docs',
      'diff --git a/src/discount.test.ts b/src/discount.test.ts',
      '--- a/src/discount.test.ts',
      '+++ b/src/discount.test.ts',
      '@@ -1,0 +1,1 @@',
      '+expect(true).toBe(true);',
      'diff --git a/src/discount.ts b/src/discount.ts',
      '--- a/src/discount.ts',
      '+++ b/src/discount.ts',
      '@@ -2,1 +2,3 @@ export function applyDiscount(price: number, vip: boolean): number {',
      '-  return price;',
      '+  if (vip && price > 100) {',
      '+    return price - 10;',
      '+  }'
    ].join('\n');

    const source = [
      'export function applyDiscount(price: number, vip: boolean): number {',
      '  if (vip && price > 100) {',
      '    return price - 10;',
      '  }',
      '  return price;',
      '}'
    ].join('\n');

    const config = resolveConfig(DEFAULT_CONFIG, { repoRoot: process.cwd() });
    const result = await analyzeDiffAndAst('HEAD~1', 'HEAD', config, {
      diffText,
      readFile: async (filePath) => {
        if (filePath === 'src/discount.ts') return source;
        throw new Error(`Unexpected file read: ${filePath}`);
      }
    });

    expect(result).toHaveLength(1);
    const fileAst = result[0]!;
    expect(fileAst.filePath).toBe('src/discount.ts');
    expect(fileAst.changedRanges).toEqual([{ filePath: 'src/discount.ts', startLine: 2, endLine: 4 }]);

    const binaryExprs = fileAst.eligibleNodes.filter((n) => n.kind === 'BinaryExpression');
    expect(binaryExprs.length).toBeGreaterThanOrEqual(3); // `vip && price > 100`, `price > 100`, `price - 10`
  });
});
