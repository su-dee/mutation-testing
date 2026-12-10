import type {
  ChangedFileAst,
  DiffMutateConfig,
  Mutant,
  OperatorStats
} from '../../core/types/domain';
import { filterAridMutants } from './aridDetector';
import { deduplicateMutants } from './deduplicator';
import { loadOperatorStats } from './historyStore';
import { applyPerLineCap, scoreMutants } from './prioritizer';

export interface FilteredOutMutant {
  mutant: Mutant;
  reason: 'arid_node' | 'duplicate' | 'per_line_cap';
}

export interface FilterResult {
  /** Filtered, prioritized, and per-line-capped mutants ready for Module 4. */
  selected: Mutant[];
  /** Mutants suppressed by arid detection, deduplication, or per-line cap. */
  filteredOut: FilteredOutMutant[];
  /** Active operator stats snapshot used for ranking. */
  operatorStats: OperatorStats[];
}

/**
 * Module 3 Entrypoint: Filtering & Operator Prioritizer.
 * Prunes arid AST nodes & equivalent patterns, scores mutants using historical operator weights,
 * deduplicates identical patches, and enforces the per-line cap (default 1: `arid-1-per-line`).
 */
export async function filterAndPrioritize(
  mutants: Mutant[],
  config: Pick<DiffMutateConfig, 'repoRoot' | 'historyFile' | 'maxMutantsPerLine'>,
  targets?: ChangedFileAst[]
): Promise<FilterResult> {
  const operatorStats = await loadOperatorStats(config);
  if (mutants.length === 0) {
    return { selected: [], filteredOut: [], operatorStats };
  }

  const filteredOut: FilteredOutMutant[] = [];

  // 1. Recursive arid-node & equivalent-mutant suppression
  const { kept: nonArid, filteredOut: aridMutants } = filterAridMutants(mutants, targets);
  for (const mutant of aridMutants) {
    filteredOut.push({ mutant, reason: 'arid_node' });
  }

  // 2. Score using historical operator weights + node specificity before deduplication
  const scored = scoreMutants(nonArid, operatorStats);

  // 3. Deduplicate identical source-text mutants (highest priority wins)
  const { unique, duplicates } = deduplicateMutants(scored);
  for (const mutant of duplicates) {
    filteredOut.push({ mutant, reason: 'duplicate' });
  }

  // 4. Enforce per-line cap (default 1)
  const { kept: selected, cappedOut } = applyPerLineCap(unique, config.maxMutantsPerLine);
  for (const mutant of cappedOut) {
    filteredOut.push({ mutant, reason: 'per_line_cap' });
  }

  return {
    selected,
    filteredOut,
    operatorStats
  };
}

export * from './aridDetector';
export * from './coldStart';
export * from './deduplicator';
export * from './historyStore';
export * from './prioritizer';
