import * as crypto from 'node:crypto';
import type { ChangedFileAst, Mutant, OperatorId } from '../../core/types/domain';
import { getRegisteredOperators } from './registry';

/**
 * Computes a deterministic 16-char SHA-256 ID from the mutant's immutable coordinates and patch.
 */
export function computeMutantId(
  filePath: string,
  startOffset: number,
  endOffset: number,
  operator: OperatorId,
  replacementText: string
): string {
  return crypto
    .createHash('sha256')
    .update(`${filePath}\0${startOffset}\0${endOffset}\0${operator}\0${replacementText}`)
    .digest('hex')
    .slice(0, 16);
}

/**
 * Applies a Mutant's patch to source text without mutating any files on disk.
 */
export function applyMutantToSource(
  sourceText: string,
  mutant: Pick<Mutant, 'startOffset' | 'endOffset' | 'replacementText'>
): string {
  return (
    sourceText.slice(0, mutant.startOffset) +
    mutant.replacementText +
    sourceText.slice(mutant.endOffset)
  );
}

/**
 * Module 2 Core Generator: Applies requested operators across Module 1's eligible AST nodes
 * and emits deterministically ordered Mutant candidates.
 */
export function generateMutants(
  targets: ChangedFileAst[],
  operatorIds?: readonly OperatorId[]
): Mutant[] {
  const operators = getRegisteredOperators(operatorIds);
  if (operators.length === 0 || targets.length === 0) {
    return [];
  }

  const seenIds = new Set<string>();
  const mutants: Mutant[] = [];

  for (const target of targets) {
    const context = {
      filePath: target.filePath,
      sourceText: target.sourceText,
      sourceFile: target.sourceFile,
      changedRanges: target.changedRanges
    };

    for (const eligible of target.eligibleNodes) {
      for (const operator of operators) {
        const candidates = operator.apply(eligible.node, context);
        for (const candidate of candidates) {
          if (candidate.originalText === candidate.replacementText) {
            continue;
          }

          const id = computeMutantId(
            target.filePath,
            candidate.startOffset,
            candidate.endOffset,
            candidate.operator,
            candidate.replacementText
          );
          if (seenIds.has(id)) {
            continue;
          }
          seenIds.add(id);

          const pos = target.sourceFile.getLineAndCharacterOfPosition(candidate.startOffset);
          mutants.push({
            id,
            filePath: target.filePath,
            line: pos.line + 1,
            column: pos.character + 1,
            startOffset: candidate.startOffset,
            endOffset: candidate.endOffset,
            operator: candidate.operator,
            originalText: candidate.originalText,
            replacementText: candidate.replacementText,
            nodeKind: candidate.nodeKind,
            priorityScore: 0
          });
        }
      }
    }
  }

  return mutants.sort(
    (a, b) =>
      a.filePath.localeCompare(b.filePath) ||
      a.startOffset - b.startOffset ||
      a.operator.localeCompare(b.operator) ||
      a.replacementText.localeCompare(b.replacementText)
  );
}
