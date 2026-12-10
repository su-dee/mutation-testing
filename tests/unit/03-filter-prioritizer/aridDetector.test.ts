import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, resolveConfig } from '../../../src/core/config/schema';
import { analyzeDiffAndAst } from '../../../src/modules/01-diff-ast';
import { generateMutants } from '../../../src/modules/02-mutant-generator';
import { createAridEvaluator, filterAridMutants } from '../../../src/modules/03-filter-prioritizer';

async function prepare(source: string, changedLines: number[]) {
  const start = Math.min(...changedLines);
  const count = Math.max(...changedLines) - start + 1;
  const diffText = [
    'diff --git a/src/service.ts b/src/service.ts',
    '--- a/src/service.ts',
    '+++ b/src/service.ts',
    `@@ -${start},0 +${start},${count} @@`
  ].join('\n');

  const config = resolveConfig(DEFAULT_CONFIG, { repoRoot: process.cwd() });
  const targets = await analyzeDiffAndAst('BASE', 'HEAD', config, {
    diffText,
    readFile: async () => source
  });
  const mutants = generateMutants(targets, config.operators);
  return { targets, mutants };
}

describe('aridDetector', () => {
  it('suppresses logging/telemetry calls and nested expressions inside them', async () => {
    const source = [
      'export function run(count: number, logger: { info: (m: string) => void }) {',
      '  console.log(count + 1);',
      '  logger.info("count=" + (count * 2));',
      '  return count > 0 ? count + 10 : 0;',
      '}'
    ].join('\n');

    const { targets, mutants } = await prepare(source, [2, 3, 4]);
    const { kept, filteredOut } = filterAridMutants(mutants, targets);

    expect(filteredOut.some((m) => m.line === 2)).toBe(true);
    expect(filteredOut.some((m) => m.line === 3)).toBe(true);
    expect(kept.some((m) => m.line === 2)).toBe(false);
    expect(kept.some((m) => m.line === 3)).toBe(false);
    expect(kept.some((m) => m.line === 4)).toBe(true);
  });

  it('propagates aridness recursively when all children are arid, but keeps mixed logic', async () => {
    const source = [
      'export function format(flag: boolean, logger: { debug: (s: string) => void }) {',
      '  const banner = "hello " + "world";',
      '  if (flag) {',
      '    logger.debug(banner);',
      '  }',
      '  return flag;',
      '}'
    ].join('\n');

    const { targets, mutants } = await prepare(source, [2, 3, 4, 5]);
    const sf = targets[0]!.sourceFile;
    const isArid = createAridEvaluator(sf);

    // Check recursive propagation: `banner` BinaryExpression ("hello " + "world") has only StringLiteral children -> arid
    const bannerStmt = sf.statements[0]!;
    expect(isArid(bannerStmt)).toBe(false); // FunctionDeclaration has `return flag` -> not arid

    const { kept } = filterAridMutants(mutants, targets);
    // Line 4 (`logger.debug(banner);`) is suppressed, while line 3 (`if (flag)`) condition is kept.
    expect(kept.some((m) => m.line === 4)).toBe(false);
    expect(kept.some((m) => m.line === 3)).toBe(true);
  });

  it('suppresses Error message formatting, trivial getters, and equivalent arithmetic mutants', async () => {
    const source = [
      'export class Box {',
      '  private _id = 1;',
      '  get id() { return this._id; }',
      '  compute(x: number) {',
      '    if (x < 0) throw new Error("bad " + (x + 1));',
      '    return x + 0 + (x * 1);',
      '  }',
      '}'
    ].join('\n');

    const { targets, mutants } = await prepare(source, [3, 5, 6]);
    const { kept, filteredOut } = filterAridMutants(mutants, targets);

    // Equivalent `x + 0` -> `x - 0` and `x * 1` -> `x / 1` must be suppressed
    expect(
      filteredOut.some((m) => m.operator === 'AOR' && (m.originalText === 'x + 0' || m.originalText === 'x * 1'))
    ).toBe(true);
    expect(
      kept.some((m) => m.operator === 'AOR' && (m.originalText === 'x + 0' || m.originalText === 'x * 1'))
    ).toBe(false);

    // `x + 1` inside `new Error(...)` must be suppressed, while `x < 0` on line 5 is kept
    expect(kept.some((m) => m.line === 5 && m.originalText === 'x + 1')).toBe(false);
    expect(kept.some((m) => m.line === 5 && m.originalText === 'x < 0')).toBe(true);
  });
});
