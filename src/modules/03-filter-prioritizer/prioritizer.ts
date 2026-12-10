import type { Mutant, OperatorId, OperatorStats } from '../../core/types/domain';
import { COLD_START_WEIGHTS } from './coldStart';

export interface PerLineCapResult {
  kept: Mutant[];
  cappedOut: Mutant[];
}

/**
 * Assigns priorityScore = operatorWeight + small nodeSpecificity bonus
 * so tighter, more surgical AST mutations win ties on the same line.
 */
export function scoreMutants(mutants: Mutant[], operatorStats: OperatorStats[]): Mutant[] {
  const weights = new Map<OperatorId, number>(operatorStats.map((s) => [s.operator, s.weight]));

  return mutants.map((mutant) => {
    const baseWeight = weights.get(mutant.operator) ?? COLD_START_WEIGHTS[mutant.operator];
    const spanLength = Math.max(1, mutant.endOffset - mutant.startOffset);
    // Keep specificity bonus small (< 0.01) so historical operator weight remains primary.
    const nodeSpecificity = 0.005 / (1 + spanLength * 0.05);
    const priorityScore = Number((baseWeight + nodeSpecificity).toFixed(6));
    return {
      ...mutant,
      priorityScore
    };
  });
}

/**
 * Ranks mutants by priorityScore and enforces `maxMutantsPerLine` per (filePath, line),
 * implementing the `arid-1-per-line` cap by default.
 */
export function applyPerLineCap(mutants: Mutant[], maxMutantsPerLine: number): PerLineCapResult {
  const byLine = new Map<string, Mutant[]>();
  for (const mutant of mutants) {
    const key = `${mutant.filePath}:${mutant.line}`;
    const bucket = byLine.get(key) ?? [];
    bucket.push(mutant);
    byLine.set(key, bucket);
  }

  const kept: Mutant[] = [];
  const cappedOut: Mutant[] = [];

  for (const bucket of byLine.values()) {
    const sorted = [...bucket].sort(
      (a, b) =>
        b.priorityScore - a.priorityScore ||
        a.startOffset - b.startOffset ||
        a.id.localeCompare(b.id)
    );

    sorted.forEach((mutant, index) => {
      if (index < maxMutantsPerLine) {
        kept.push(mutant);
      } else {
        cappedOut.push(mutant);
      }
    });
  }

  kept.sort(
    (a, b) =>
      b.priorityScore - a.priorityScore ||
      a.filePath.localeCompare(b.filePath) ||
      a.line - b.line ||
      a.startOffset - b.startOffset ||
      a.id.localeCompare(b.id)
  );

  return { kept, cappedOut };
}
