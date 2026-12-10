import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, resolveConfig } from '../../../src/core/config/schema';
import type { Mutant, MutantResult } from '../../../src/core/types/domain';
import { analyzeDiffAndAst } from '../../../src/modules/01-diff-ast';
import { generateMutants } from '../../../src/modules/02-mutant-generator';
import {
  COLD_START_WEIGHTS,
  applyPerLineCap,
  deduplicateMutants,
  filterAndPrioritize,
  loadOperatorStats,
  recordRunOutcome
} from '../../../src/modules/03-filter-prioritizer';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

function makeMutant(overrides: Partial<Mutant>): Mutant {
  return {
    id: 'm1',
    filePath: 'src/a.ts',
    line: 10,
    column: 5,
    startOffset: 100,
    endOffset: 105,
    operator: 'AOR',
    originalText: 'a + b',
    replacementText: 'a - b',
    nodeKind: 'BinaryExpression',
    priorityScore: 0.8,
    ...overrides
  };
}

describe('deduplicator & per-line cap', () => {
  it('deduplicates identical mutated text at the same span and keeps highest priority', () => {
    const mLow = makeMutant({ id: 'low', operator: 'BOUNDARY', priorityScore: 0.62, replacementText: 'false' });
    const mHigh = makeMutant({ id: 'high', operator: 'ROR', priorityScore: 0.88, replacementText: 'false' });
    const mOther = makeMutant({ id: 'other', operator: 'AOR', priorityScore: 0.8, replacementText: 'true' });

    const { unique, duplicates } = deduplicateMutants([mLow, mHigh, mOther]);
    expect(unique.map((m) => m.id)).toEqual(['high', 'other']);
    expect(duplicates.map((m) => m.id)).toEqual(['low']);
  });

  it('caps mutants per line while preserving highest priorityScore', () => {
    const m1 = makeMutant({ id: 'm1', line: 5, priorityScore: 0.65 });
    const m2 = makeMutant({ id: 'm2', line: 5, priorityScore: 0.90 });
    const m3 = makeMutant({ id: 'm3', line: 6, priorityScore: 0.70 });

    const { kept, cappedOut } = applyPerLineCap([m1, m2, m3], 1);
    expect(kept.map((m) => m.id)).toEqual(['m2', 'm3']);
    expect(cappedOut.map((m) => m.id)).toEqual(['m1']);
  });
});

describe('historyStore & online weight updates', () => {
  it('falls back to Google TSE 2021 cold-start weights and updates weights on run outcomes', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'diff-mutate-hist-'));
    tempDirs.push(dir);

    const config = resolveConfig(DEFAULT_CONFIG, { repoRoot: dir });
    const initial = await loadOperatorStats(config);
    expect(initial.find((s) => s.operator === 'ROR')?.weight).toBe(COLD_START_WEIGHTS.ROR);

    const results: MutantResult[] = [
      {
        mutant: makeMutant({ id: 'k1', operator: 'BOUNDARY' }),
        status: 'KILLED',
        selectedTests: ['a.test.ts'],
        durationMs: 120
      },
      {
        mutant: makeMutant({ id: 's1', operator: 'UOI' }),
        status: 'SURVIVED',
        selectedTests: ['a.test.ts'],
        durationMs: 110
      }
    ];

    const feedback = new Map<string, { useful?: boolean }>([
      ['k1', { useful: true }],
      ['s1', { useful: false }]
    ]);

    const updated = await recordRunOutcome(results, config, feedback);
    const boundaryStats = updated.find((s) => s.operator === 'BOUNDARY')!;
    const uoiStats = updated.find((s) => s.operator === 'UOI')!;

    expect(boundaryStats.killed).toBe(1);
    expect(boundaryStats.usefulFeedbackCount).toBe(1);
    expect(boundaryStats.weight).toBeGreaterThan(COLD_START_WEIGHTS.BOUNDARY);

    expect(uoiStats.survived).toBe(1);
    expect(uoiStats.unproductiveCount).toBe(1);
    expect(uoiStats.weight).toBeLessThan(COLD_START_WEIGHTS.UOI);

    // Persisted file reloads with updated weights
    const reloaded = await loadOperatorStats(config);
    expect(reloaded.find((s) => s.operator === 'BOUNDARY')?.weight).toBe(boundaryStats.weight);
  });
});

describe('Module 3 filterAndPrioritize end-to-end', () => {
  it('filters arid nodes, deduplicates, ranks by operator priority, and enforces arid-1-per-line', async () => {
    const source = [
      'export function validateOrder(amount: number, vip: boolean, logger: { info: (s: string) => void }) {',
      '  logger.info("validating " + (amount + 1));',
      '  if (vip && amount > 100) {',
      '    return amount - 10;',
      '  }',
      '  return amount;',
      '}'
    ].join('\n');

    const diffText = [
      'diff --git a/src/order.ts b/src/order.ts',
      '--- a/src/order.ts',
      '+++ b/src/order.ts',
      '@@ -2,0 +2,3 @@ export function validateOrder(',
      '+  logger.info("validating " + (amount + 1));',
      '+  if (vip && amount > 100) {',
      '+    return amount - 10;'
    ].join('\n');

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'diff-mutate-m3-'));
    tempDirs.push(dir);
    const config = resolveConfig(DEFAULT_CONFIG, { repoRoot: dir, maxMutantsPerLine: 1 });

    const targets = await analyzeDiffAndAst('BASE', 'HEAD', config, {
      diffText,
      readFile: async () => source
    });
    const rawMutants = generateMutants(targets, config.operators);
    const result = await filterAndPrioritize(rawMutants, config, targets);

    expect(rawMutants.length).toBeGreaterThan(result.selected.length);
    // Line 2 (logger.info) has 0 selected mutants
    expect(result.selected.some((m) => m.line === 2)).toBe(false);
    // At most 1 mutant per line (line 3 and line 4)
    const countsByLine = new Map<number, number>();
    for (const m of result.selected) {
      countsByLine.set(m.line, (countsByLine.get(m.line) ?? 0) + 1);
    }
    for (const count of countsByLine.values()) {
      expect(count).toBeLessThanOrEqual(1);
    }
    // Line 3 prefers ROR (`amount > 100`) or LCR (`&&` -> `||`) over BOUNDARY (`true`/`false`)
    const line3Selected = result.selected.find((m) => m.line === 3);
    expect(line3Selected?.operator).toBe('ROR');
  });
});
