import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { DiffMutateConfig, MutantResult, OperatorId, OperatorStats } from '../../core/types/domain';
import { ALL_OPERATORS } from '../../core/config/schema';
import { COLD_START_WEIGHTS, createInitialOperatorStats } from './coldStart';

const PRIOR_STRENGTH = 10;

export interface OperatorFeedback {
  useful?: boolean;
}

function clampWeight(value: number): number {
  return Math.max(0.05, Math.min(0.99, Number(value.toFixed(4))));
}

/**
 * Computes a smoothed online priority weight blending the Google TSE 2021 cold-start prior
 * with observed kill/survival and developer usefulness feedback.
 */
export function computeOperatorWeight(stats: OperatorStats): number {
  const prior = COLD_START_WEIGHTS[stats.operator];
  const observedSuccess = stats.killed + stats.usefulFeedbackCount * 2;
  const observedTotal =
    stats.killed + stats.survived + (stats.usefulFeedbackCount + stats.unproductiveCount) * 2;

  return clampWeight((observedSuccess + PRIOR_STRENGTH * prior) / (observedTotal + PRIOR_STRENGTH));
}

function resolveHistoryPath(config: Pick<DiffMutateConfig, 'repoRoot' | 'historyFile'>): string {
  return path.resolve(config.repoRoot, config.historyFile);
}

function normalizeStatsList(raw: unknown): OperatorStats[] {
  const defaults = new Map<OperatorId, OperatorStats>(
    createInitialOperatorStats().map((s) => [s.operator, s])
  );

  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const candidate = entry as Partial<OperatorStats>;
      if (!candidate.operator || !defaults.has(candidate.operator)) continue;

      const base = defaults.get(candidate.operator)!;
      const merged: OperatorStats = {
        operator: candidate.operator,
        generated: typeof candidate.generated === 'number' ? candidate.generated : base.generated,
        killed: typeof candidate.killed === 'number' ? candidate.killed : base.killed,
        survived: typeof candidate.survived === 'number' ? candidate.survived : base.survived,
        usefulFeedbackCount:
          typeof candidate.usefulFeedbackCount === 'number'
            ? candidate.usefulFeedbackCount
            : base.usefulFeedbackCount,
        unproductiveCount:
          typeof candidate.unproductiveCount === 'number'
            ? candidate.unproductiveCount
            : base.unproductiveCount,
        weight:
          typeof candidate.weight === 'number' && Number.isFinite(candidate.weight)
            ? clampWeight(candidate.weight)
            : base.weight
      };
      defaults.set(candidate.operator, merged);
    }
  }

  return ALL_OPERATORS.map((op) => defaults.get(op)!);
}

/**
 * Loads historical operator weights from `.diff-mutate/operator-stats.json`,
 * falling back to Google TSE 2021 cold-start weights when absent.
 */
export async function loadOperatorStats(
  config: Pick<DiffMutateConfig, 'repoRoot' | 'historyFile'>
): Promise<OperatorStats[]> {
  const filePath = resolveHistoryPath(config);
  try {
    const content = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(content) as unknown;
    return normalizeStatsList(parsed);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return createInitialOperatorStats();
    }
    throw error;
  }
}

/**
 * Updates historical operator stats from executed MutantResult[] and optional developer feedback,
 * persisting the updated weights to `.diff-mutate/operator-stats.json`.
 */
export async function recordRunOutcome(
  results: MutantResult[],
  config: Pick<DiffMutateConfig, 'repoRoot' | 'historyFile'>,
  feedbackByMutantId?: ReadonlyMap<string, OperatorFeedback>
): Promise<OperatorStats[]> {
  const current = await loadOperatorStats(config);
  const byOp = new Map<OperatorId, OperatorStats>(current.map((s) => [s.operator, { ...s }]));

  for (const result of results) {
    const stats = byOp.get(result.mutant.operator);
    if (!stats) continue;

    stats.generated += 1;
    if (result.status === 'KILLED') {
      stats.killed += 1;
    } else if (result.status === 'SURVIVED' || result.status === 'NO_COVERAGE') {
      stats.survived += 1;
    }

    const fb = feedbackByMutantId?.get(result.mutant.id);
    if (fb?.useful === true) {
      stats.usefulFeedbackCount += 1;
    } else if (fb?.useful === false) {
      stats.unproductiveCount += 1;
    }
  }

  const updated = ALL_OPERATORS.map((op) => {
    const stats = byOp.get(op)!;
    stats.weight = computeOperatorWeight(stats);
    return stats;
  });

  const filePath = resolveHistoryPath(config);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, `${JSON.stringify(updated, null, 2)}\n`, 'utf8');

  return updated;
}
