import type { Mutant } from '../../core/types/domain';

export interface DeduplicationResult {
  unique: Mutant[];
  duplicates: Mutant[];
}

/**
 * Removes duplicate mutants producing identical mutated source text at the same span,
 * retaining the highest-priority candidate when scores differ.
 */
export function deduplicateMutants(mutants: Mutant[]): DeduplicationResult {
  const ordered = [...mutants].sort(
    (a, b) =>
      b.priorityScore - a.priorityScore ||
      a.filePath.localeCompare(b.filePath) ||
      a.startOffset - b.startOffset ||
      a.id.localeCompare(b.id)
  );

  const seenKeys = new Set<string>();
  const unique: Mutant[] = [];
  const duplicates: Mutant[] = [];

  for (const mutant of ordered) {
    const key = `${mutant.filePath}\0${mutant.startOffset}\0${mutant.endOffset}\0${mutant.replacementText}`;
    if (seenKeys.has(key)) {
      duplicates.push(mutant);
    } else {
      seenKeys.add(key);
      unique.push(mutant);
    }
  }

  return { unique, duplicates };
}
