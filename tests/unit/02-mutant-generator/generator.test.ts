import * as ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, resolveConfig } from '../../../src/core/config/schema';
import { analyzeDiffAndAst } from '../../../src/modules/01-diff-ast';
import { applyMutantToSource, generateMutants } from '../../../src/modules/02-mutant-generator';

describe('Module 2 generator integration', () => {
  it('generates deterministic IDs, isolates to changed lines, and produces syntactically valid JS/TS', async () => {
    const source = [
      'export function priceWithTax(subtotal: number, taxRate: number, exempt: boolean): number {',
      '  const unchanged = subtotal * 2;', // line 2 (unchanged!)
      '  if (!exempt && subtotal > 0) {',   // line 3 (changed)
      '    return unchanged + subtotal * taxRate;', // line 4 (changed)
      '  }',                                // line 5 (changed)
      '  return unchanged;',                // line 6 (unchanged!)
      '}'
    ].join('\n');

    const diffText = [
      'diff --git a/src/pricing.ts b/src/pricing.ts',
      '--- a/src/pricing.ts',
      '+++ b/src/pricing.ts',
      '@@ -3,1 +3,3 @@ export function priceWithTax(',
      '-  if (subtotal > 0) {',
      '+  if (!exempt && subtotal > 0) {',
      '+    return unchanged + subtotal * taxRate;',
      '+  }'
    ].join('\n');

    const config = resolveConfig(DEFAULT_CONFIG, { repoRoot: process.cwd() });
    const targets = await analyzeDiffAndAst('BASE', 'HEAD', config, {
      diffText,
      readFile: async () => source
    });

    const firstRun = generateMutants(targets, config.operators);
    const secondRun = generateMutants(targets, config.operators);

    expect(firstRun.length).toBeGreaterThan(0);
    // Deterministic IDs & ordering
    expect(firstRun.map((m) => m.id)).toEqual(secondRun.map((m) => m.id));

    // Unchanged lines (line 2 and line 6) must have zero mutants
    expect(firstRun.every((m) => m.line >= 3 && m.line <= 5)).toBe(true);

    // Every generated mutant must parse cleanly with zero TS syntax diagnostics
    for (const mutant of firstRun) {
      const mutatedSource = applyMutantToSource(source, mutant);
      const parsed = ts.createSourceFile(
        'src/pricing.ts',
        mutatedSource,
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.TS
      ) as ts.SourceFile & { parseDiagnostics?: ts.DiagnosticWithLocation[] };

      expect(parsed.parseDiagnostics ?? [], `syntax error for mutant ${mutant.id}`).toHaveLength(0);
    }
  });

  it('returns empty array when no operators or targets are provided', () => {
    expect(generateMutants([], ['AOR'])).toEqual([]);
  });
});
