import * as ts from 'typescript';
import {
  isSpanOnChangedLines,
  type CandidateMutation,
  type MutationOperator,
  type OperatorContext
} from './types';

const COMPARISON_TOKENS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.LessThanToken,
  ts.SyntaxKind.LessThanEqualsToken,
  ts.SyntaxKind.GreaterThanToken,
  ts.SyntaxKind.GreaterThanEqualsToken,
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken
]);

function getBranchConditionExpression(node: ts.Node): ts.Expression | null {
  if (ts.isIfStatement(node) || ts.isWhileStatement(node) || ts.isDoStatement(node)) {
    return node.expression;
  }
  if (ts.isConditionalExpression(node)) {
    return node.condition;
  }
  return null;
}

function isLengthPropertyAccess(expr: ts.Expression): boolean {
  return ts.isPropertyAccessExpression(expr) && expr.name.text === 'length';
}

export const boundaryOperator: MutationOperator = {
  id: 'BOUNDARY',
  description: 'Conditional / Boundary Mutations (true/false conditions, 0 <-> 1, off-by-one, .length - 1)',
  apply(node: ts.Node, context: OperatorContext): CandidateMutation[] {
    const { sourceFile, sourceText, changedRanges } = context;
    const results: CandidateMutation[] = [];

    // 1. Boolean literals: true <-> false
    if (
      node.kind === ts.SyntaxKind.TrueKeyword ||
      node.kind === ts.SyntaxKind.FalseKeyword
    ) {
      const startOffset = node.getStart(sourceFile);
      const endOffset = node.getEnd();
      if (isSpanOnChangedLines(sourceFile, startOffset, endOffset, changedRanges)) {
        const originalText = sourceText.slice(startOffset, endOffset);
        results.push({
          operator: 'BOUNDARY',
          startOffset,
          endOffset,
          originalText,
          replacementText: originalText === 'true' ? 'false' : 'true',
          nodeKind: ts.SyntaxKind[node.kind] ?? 'BooleanLiteral'
        });
      }
      return results;
    }

    // 2. Branch conditions forced to `true` / `false` (skipping literal booleans handled above).
    const condition = getBranchConditionExpression(node);
    if (
      condition &&
      condition.kind !== ts.SyntaxKind.TrueKeyword &&
      condition.kind !== ts.SyntaxKind.FalseKeyword
    ) {
      const startOffset = condition.getStart(sourceFile);
      const endOffset = condition.getEnd();
      if (isSpanOnChangedLines(sourceFile, startOffset, endOffset, changedRanges)) {
        const originalText = sourceText.slice(startOffset, endOffset);
        const nodeKind = ts.SyntaxKind[condition.kind] ?? 'Expression';
        results.push(
          {
            operator: 'BOUNDARY',
            startOffset,
            endOffset,
            originalText,
            replacementText: 'true',
            nodeKind
          },
          {
            operator: 'BOUNDARY',
            startOffset,
            endOffset,
            originalText,
            replacementText: 'false',
            nodeKind
          }
        );
      }
      return results;
    }

    // 3. Numeric literal boundary shifts: 0 <-> 1, or n -> n-1 / n+1 for base-10 integers > 1.
    if (ts.isNumericLiteral(node)) {
      const startOffset = node.getStart(sourceFile);
      const endOffset = node.getEnd();
      if (!isSpanOnChangedLines(sourceFile, startOffset, endOffset, changedRanges)) {
        return [];
      }

      const originalText = sourceText.slice(startOffset, endOffset);
      if (!/^\d+$/.test(originalText)) {
        return [];
      }

      const value = Number.parseInt(originalText, 10);
      if (value === 0) {
        results.push({
          operator: 'BOUNDARY',
          startOffset,
          endOffset,
          originalText,
          replacementText: '1',
          nodeKind: 'NumericLiteral'
        });
      } else if (value === 1) {
        results.push({
          operator: 'BOUNDARY',
          startOffset,
          endOffset,
          originalText,
          replacementText: '0',
          nodeKind: 'NumericLiteral'
        });
      } else if (Number.isSafeInteger(value) && value > 1) {
        results.push(
          {
            operator: 'BOUNDARY',
            startOffset,
            endOffset,
            originalText,
            replacementText: String(value - 1),
            nodeKind: 'NumericLiteral'
          },
          {
            operator: 'BOUNDARY',
            startOffset,
            endOffset,
            originalText,
            replacementText: String(value + 1),
            nodeKind: 'NumericLiteral'
          }
        );
      }
      return results;
    }

    // 4. `.length` comparison off-by-one boundary (`expr.length` -> `(expr.length - 1)`).
    if (ts.isBinaryExpression(node) && COMPARISON_TOKENS.has(node.operatorToken.kind)) {
      const candidates = [node.left, node.right].filter(isLengthPropertyAccess);
      for (const lengthExpr of candidates) {
        const startOffset = lengthExpr.getStart(sourceFile);
        const endOffset = lengthExpr.getEnd();
        if (isSpanOnChangedLines(sourceFile, startOffset, endOffset, changedRanges)) {
          const originalText = sourceText.slice(startOffset, endOffset);
          results.push({
            operator: 'BOUNDARY',
            startOffset,
            endOffset,
            originalText,
            replacementText: `(${originalText} - 1)`,
            nodeKind: 'PropertyAccessExpression'
          });
        }
      }
    }

    return results;
  }
};
