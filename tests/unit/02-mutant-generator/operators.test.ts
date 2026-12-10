import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, resolveConfig } from '../../../src/core/config/schema';
import type { OperatorId } from '../../../src/core/types/domain';
import { analyzeDiffAndAst } from '../../../src/modules/01-diff-ast';
import { generateMutants } from '../../../src/modules/02-mutant-generator';

async function mutateLines(source: string, changedLines: number[], operators: OperatorId[]) {
  const start = Math.min(...changedLines);
  const count = Math.max(...changedLines) - start + 1;
  const diffText = [
    'diff --git a/src/sample.ts b/src/sample.ts',
    '--- a/src/sample.ts',
    '+++ b/src/sample.ts',
    `@@ -${start},0 +${start},${count} @@`
  ].join('\n');

  const config = resolveConfig(DEFAULT_CONFIG, { repoRoot: process.cwd() });
  const targets = await analyzeDiffAndAst('BASE', 'HEAD', config, {
    diffText,
    readFile: async () => source
  });

  return generateMutants(targets, operators);
}

describe('Module 2 mutation operators', () => {
  it('AOR mutates arithmetic operators and skips string concatenation', async () => {
    const source = [
      'export function calc(a: number, b: number, name: string) {',
      '  const sum = a + b;',
      '  const prod = a * b;',
      '  const msg = "hi " + name;',
      '  return sum + prod;',
      '}'
    ].join('\n');

    const mutants = await mutateLines(source, [2, 3, 4], ['AOR']);
    const replacements = mutants.map((m) => `${m.originalText} -> ${m.replacementText}`);

    expect(replacements).toContain('a + b -> a - b');
    expect(replacements).toContain('a * b -> a / b');
    expect(replacements.some((r) => r.includes('"hi "'))).toBe(false);
  });

  it('ROR mutates relational and equality operators', async () => {
    const source = [
      'export function check(a: number, b: number) {',
      '  return a < b && a === 0;',
      '}'
    ].join('\n');

    const mutants = await mutateLines(source, [2], ['ROR']);
    const replacements = mutants.map((m) => `${m.originalText} -> ${m.replacementText}`);

    expect(replacements).toContain('a < b -> a <= b');
    expect(replacements).toContain('a < b -> a >= b');
    expect(replacements).toContain('a === 0 -> a !== 0');
  });

  it('LCR mutates logical and nullish coalescing operators', async () => {
    const source = [
      'export function choose(a: boolean, b: boolean, fallback?: string) {',
      '  const flag = a && b;',
      '  return fallback ?? "default";',
      '}'
    ].join('\n');

    const mutants = await mutateLines(source, [2, 3], ['LCR']);
    const replacements = mutants.map((m) => `${m.originalText} -> ${m.replacementText}`);

    expect(replacements).toContain('a && b -> a || b');
    expect(replacements).toContain('fallback ?? "default" -> fallback || "default"');
  });

  it('UOI mutates unary operators and negates branch conditions', async () => {
    const source = [
      'export function step(flag: boolean, count: number) {',
      '  if (flag) {',
      '    count++;',
      '  }',
      '  return !flag ? -count : count;',
      '}'
    ].join('\n');

    const mutants = await mutateLines(source, [2, 3, 5], ['UOI']);
    const replacements = mutants.map((m) => `${m.originalText} -> ${m.replacementText}`);

    expect(replacements).toContain('flag -> !flag');
    expect(replacements).toContain('count++ -> count--');
    expect(replacements).toContain('!flag -> flag');
    expect(replacements).toContain('-count -> +count');
  });

  it('SBR removes changed control-flow blocks without return values and expression statements', async () => {
    const source = [
      'export function process(items: number[], log: (n: number) => void): number {',
      '  if (items.length > 0) {',
      '    log(items.length);',
      '  }',
      '  if (items.length === 0) {',
      '    return 0;',
      '  }',
      '  return items.length;',
      '}'
    ].join('\n');

    const mutants = await mutateLines(source, [2, 3, 4, 5, 6, 7], ['SBR']);
    const replacements = mutants.map((m) => m.originalText);

    // Block containing `log(items.length);` is removed; block containing `return 0;` is preserved.
    expect(replacements.some((t) => t.includes('log(items.length)'))).toBe(true);
    expect(replacements.some((t) => t.includes('return 0'))).toBe(false);
  });

  it('BOUNDARY mutates boolean literals, branch conditions, numbers, and .length comparisons', async () => {
    const source = [
      'export function scan(arr: number[]) {',
      '  let active = true;',
      '  if (arr.length < 5) {',
      '    return 0;',
      '  }',
      '  return active ? 1 : 2;',
      '}'
    ].join('\n');

    const mutants = await mutateLines(source, [2, 3, 4, 6], ['BOUNDARY']);
    const pairs = mutants.map((m) => `${m.originalText} -> ${m.replacementText}`);

    expect(pairs).toContain('true -> false');
    expect(pairs).toContain('arr.length < 5 -> true');
    expect(pairs).toContain('arr.length < 5 -> false');
    expect(pairs).toContain('arr.length -> (arr.length - 1)');
    expect(pairs).toContain('0 -> 1');
    expect(pairs).toContain('1 -> 0');
    expect(pairs).toContain('5 -> 4');
    expect(pairs).toContain('5 -> 6');
  });
});
