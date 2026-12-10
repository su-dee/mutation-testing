import * as ts from 'typescript';
import {
  isSpanOnChangedLines,
  type CandidateMutation,
  type MutationOperator,
  type OperatorContext
} from './types';

function needsParensForNegation(expr: ts.Expression): boolean {
  return !(
    ts.isIdentifier(expr) ||
    ts.isPropertyAccessExpression(expr) ||
    ts.isElementAccessExpression(expr) ||
    ts.isCallExpression(expr) ||
    ts.isParenthesizedExpression(expr)
  );
}

function getBranchConditionExpression(node: ts.Node): ts.Expression | null {
  if (ts.isIfStatement(node) || ts.isWhileStatement(node) || ts.isDoStatement(node)) {
    return node.expression;
  }
  if (ts.isConditionalExpression(node)) {
    return node.condition;
  }
  return null;
}

export const uoiOperator: MutationOperator = {
  id: 'UOI',
  description: 'Unary Operator Insertion / Negation (!cond <-> cond, +x <-> -x, ++ <-> --)',
  apply(node: ts.Node, context: OperatorContext): CandidateMutation[] {
    const { sourceFile, sourceText, changedRanges } = context;
    const results: CandidateMutation[] = [];

    if (ts.isPrefixUnaryExpression(node)) {
      const startOffset = node.getStart(sourceFile);
      const endOffset = node.getEnd();
      if (!isSpanOnChangedLines(sourceFile, startOffset, endOffset, changedRanges)) {
        return [];
      }

      const originalText = sourceText.slice(startOffset, endOffset);
      const operandText = sourceText.slice(node.operand.getStart(sourceFile), node.operand.getEnd());
      const nodeKind = ts.SyntaxKind[node.kind] ?? 'PrefixUnaryExpression';

      if (node.operator === ts.SyntaxKind.ExclamationToken) {
        results.push({
          operator: 'UOI',
          startOffset,
          endOffset,
          originalText,
          replacementText: operandText,
          nodeKind
        });
      } else if (node.operator === ts.SyntaxKind.PlusToken) {
        results.push({
          operator: 'UOI',
          startOffset,
          endOffset,
          originalText,
          replacementText: `-${operandText}`,
          nodeKind
        });
      } else if (node.operator === ts.SyntaxKind.MinusToken) {
        results.push({
          operator: 'UOI',
          startOffset,
          endOffset,
          originalText,
          replacementText: `+${operandText}`,
          nodeKind
        });
      } else if (node.operator === ts.SyntaxKind.PlusPlusToken) {
        results.push({
          operator: 'UOI',
          startOffset,
          endOffset,
          originalText,
          replacementText: `--${operandText}`,
          nodeKind
        });
      } else if (node.operator === ts.SyntaxKind.MinusMinusToken) {
        results.push({
          operator: 'UOI',
          startOffset,
          endOffset,
          originalText,
          replacementText: `++${operandText}`,
          nodeKind
        });
      }
      return results;
    }

    if (ts.isPostfixUnaryExpression(node)) {
      const startOffset = node.getStart(sourceFile);
      const endOffset = node.getEnd();
      if (!isSpanOnChangedLines(sourceFile, startOffset, endOffset, changedRanges)) {
        return [];
      }

      const originalText = sourceText.slice(startOffset, endOffset);
      const operandText = sourceText.slice(node.operand.getStart(sourceFile), node.operand.getEnd());
      const nodeKind = ts.SyntaxKind[node.kind] ?? 'PostfixUnaryExpression';
      const replacementText =
        node.operator === ts.SyntaxKind.PlusPlusToken ? `${operandText}--` : `${operandText}++`;

      results.push({
        operator: 'UOI',
        startOffset,
        endOffset,
        originalText,
        replacementText,
        nodeKind
      });
      return results;
    }

    // Insert unary `!` negation on branch conditions that are not already `!expr` or boolean literals.
    const condition = getBranchConditionExpression(node);
    if (
      condition &&
      !(ts.isPrefixUnaryExpression(condition) && condition.operator === ts.SyntaxKind.ExclamationToken) &&
      condition.kind !== ts.SyntaxKind.TrueKeyword &&
      condition.kind !== ts.SyntaxKind.FalseKeyword
    ) {
      const startOffset = condition.getStart(sourceFile);
      const endOffset = condition.getEnd();
      if (isSpanOnChangedLines(sourceFile, startOffset, endOffset, changedRanges)) {
        const originalText = sourceText.slice(startOffset, endOffset);
        const replacementText = needsParensForNegation(condition)
          ? `!(${originalText})`
          : `!${originalText}`;
        results.push({
          operator: 'UOI',
          startOffset,
          endOffset,
          originalText,
          replacementText,
          nodeKind: ts.SyntaxKind[condition.kind] ?? 'Expression'
        });
      }
    }

    return results;
  }
};
