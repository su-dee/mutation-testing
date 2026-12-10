import * as os from 'node:os';
import type { DiffMutateConfig, OperatorId, TestRunner } from '../types/domain';

export const ALL_OPERATORS: readonly OperatorId[] = [
  'AOR',
  'ROR',
  'LCR',
  'UOI',
  'SBR',
  'BOUNDARY'
];

export const DEFAULT_EXTENSIONS: readonly string[] = ['.js', '.jsx', '.ts', '.tsx'];

export const DEFAULT_CONFIG: DiffMutateConfig = {
  repoRoot: process.cwd(),
  testRunner: 'auto',
  includeExtensions: [...DEFAULT_EXTENSIONS],
  ignorePaths: [],
  operators: [...ALL_OPERATORS],
  maxMutantsPerLine: 1,
  maxCommentsPerPR: 10,
  minScoreThreshold: 0,
  failOnThreshold: false,
  minTimeoutMs: 5000,
  timeoutMultiplier: 5,
  concurrency: Math.max(1, os.cpus().length - 1),
  historyFile: '.diff-mutate/operator-stats.json'
};

const VALID_RUNNERS = new Set<TestRunner>(['jest', 'vitest', 'auto']);
const VALID_OPERATORS = new Set<OperatorId>(ALL_OPERATORS);

function assertPositiveInt(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new Error(`Invalid config "${field}": expected positive integer, got ${String(value)}`);
  }
  return value;
}

function assertNonNegativeNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`Invalid config "${field}": expected non-negative number, got ${String(value)}`);
  }
  return value;
}

function assertStringArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error(`Invalid config "${field}": expected string[]`);
  }
  return [...value];
}

/**
 * Validates and merges partial configuration objects over DEFAULT_CONFIG.
 */
export function resolveConfig(
  ...layers: Array<Partial<DiffMutateConfig> | undefined>
): DiffMutateConfig {
  const merged: DiffMutateConfig = {
    ...DEFAULT_CONFIG,
    includeExtensions: [...DEFAULT_CONFIG.includeExtensions],
    ignorePaths: [...DEFAULT_CONFIG.ignorePaths],
    operators: [...DEFAULT_CONFIG.operators]
  };

  for (const layer of layers) {
    if (!layer) continue;
    if (layer.repoRoot !== undefined) {
      if (typeof layer.repoRoot !== 'string' || layer.repoRoot.trim() === '') {
        throw new Error('Invalid config "repoRoot": expected non-empty string');
      }
      merged.repoRoot = layer.repoRoot;
    }
    if (layer.testRunner !== undefined) {
      if (!VALID_RUNNERS.has(layer.testRunner)) {
        throw new Error(`Invalid config "testRunner": ${String(layer.testRunner)}`);
      }
      merged.testRunner = layer.testRunner;
    }
    if (layer.includeExtensions !== undefined) {
      merged.includeExtensions = assertStringArray(layer.includeExtensions, 'includeExtensions')
        .map((ext) => (ext.startsWith('.') ? ext.toLowerCase() : `.${ext.toLowerCase()}`));
    }
    if (layer.ignorePaths !== undefined) {
      merged.ignorePaths = assertStringArray(layer.ignorePaths, 'ignorePaths');
    }
    if (layer.operators !== undefined) {
      const ops = assertStringArray(layer.operators, 'operators') as OperatorId[];
      for (const op of ops) {
        if (!VALID_OPERATORS.has(op)) {
          throw new Error(`Invalid config "operators": unknown operator "${String(op)}"`);
        }
      }
      merged.operators = ops;
    }
    if (layer.maxMutantsPerLine !== undefined) {
      merged.maxMutantsPerLine = assertPositiveInt(layer.maxMutantsPerLine, 'maxMutantsPerLine');
    }
    if (layer.maxCommentsPerPR !== undefined) {
      merged.maxCommentsPerPR = assertNonNegativeNumber(layer.maxCommentsPerPR, 'maxCommentsPerPR');
    }
    if (layer.minScoreThreshold !== undefined) {
      const threshold = assertNonNegativeNumber(layer.minScoreThreshold, 'minScoreThreshold');
      if (threshold > 100) {
        throw new Error('Invalid config "minScoreThreshold": must be <= 100');
      }
      merged.minScoreThreshold = threshold;
    }
    if (layer.failOnThreshold !== undefined) {
      if (typeof layer.failOnThreshold !== 'boolean') {
        throw new Error('Invalid config "failOnThreshold": expected boolean');
      }
      merged.failOnThreshold = layer.failOnThreshold;
    }
    if (layer.minTimeoutMs !== undefined) {
      merged.minTimeoutMs = assertPositiveInt(layer.minTimeoutMs, 'minTimeoutMs');
    }
    if (layer.timeoutMultiplier !== undefined) {
      merged.timeoutMultiplier = assertNonNegativeNumber(layer.timeoutMultiplier, 'timeoutMultiplier');
      if (merged.timeoutMultiplier <= 0) {
        throw new Error('Invalid config "timeoutMultiplier": must be > 0');
      }
    }
    if (layer.concurrency !== undefined) {
      merged.concurrency = assertPositiveInt(layer.concurrency, 'concurrency');
    }
    if (layer.historyFile !== undefined) {
      if (typeof layer.historyFile !== 'string' || layer.historyFile.trim() === '') {
        throw new Error('Invalid config "historyFile": expected non-empty string');
      }
      merged.historyFile = layer.historyFile;
    }
  }

  return merged;
}
