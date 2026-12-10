import * as ts from 'typescript';
import {
  isSpanFullyInChangedLines,
  isSpanOnChangedLines,
  type CandidateMutation,
  type MutationOperator,
  type OperatorContext
} from './types';

function isControlFlowBlockParent(parent: ts.Node | undefined): boolean {
  if (!parent) return false;
  return (
    ts.isIfStatement(parent) ||
    ts.isForStatement(parent) ||
    ts.isForInStatement(parent) ||
    ts.isForOfStatement(parent) ||
    ts.isWhileStatement(parent) ||
    ts.isDoStatement(parent) ||
    ts.isTryStatement(parent) ||
    ts.isCatchClause(parent)
  );
}

function containsReturnWithValue(block: ts.Block): boolean {
  let found = false;
  function walk(n: ts.Node): void {
    if (found) return;
    if (ts.isFunctionLike(n)) return; // Ignore nested functions.
    if (ts.isReturnStatement(n) && n.expression !== undefined) {
      found = true;
      return;
    }
    ts.forEachChild(n, walk);
  }
  ts.forEachChild(block, walk);
  return found;
}

export const sbrOperator: MutationOperator = {
  id: 'SBR',
  description: 'Statement Block Removal (replace eligible blocks or statements with {})',
  apply(node: ts.Node, context: OperatorContext): CandidateMutation[] {
    const { sourceFile, sourceText, changedRanges } = context;

    // 1. Replace non-empty control-flow Block fully on changed lines with `{}` (unless it returns a value).
    if (ts.isBlock(node) && node.statements.length > 0) {
      if (!isControlFlowBlockParent(node.parent) || containsReturnWithValue(node)) {
        return [];
      }

      const startOffset = node.getStart(sourceFile);
      const endOffset = node.getEnd();
      if (!isSpanFullyInChangedLines(sourceFile, startOffset, endOffset, changedRanges)) {
        return [];
      }

      return [
        {
          operator: 'SBR',
          startOffset,
          endOffset,
          originalText: sourceText.slice(startOffset, endOffset),
          replacementText: '{}',
          nodeKind: 'Block'
        }
      ];
    }

    // 2. Replace standalone ExpressionStatement on a changed line with `{}`.
    if (ts.isExpressionStatement(node)) {
      const startOffset = node.getStart(sourceFile);
      const endOffset = node.getEnd();
      if (!isSpanOnChangedLines(sourceFile, startOffset, endOffset, changedRanges)) {
        return [];
      }

      return [
        {
          operator: 'SBR',
          startOffset,
          endOffset,
          originalText: sourceText.slice(startOffset, endOffset),
          replacementText: '{}',
          nodeKind: 'ExpressionStatement'
        }
      ];
    }

    return [];
  }
};
