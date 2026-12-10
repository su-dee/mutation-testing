import * as ts from 'typescript';
import {
  buildTokenReplacement,
  isSpanOnChangedLines,
  type CandidateMutation,
  type MutationOperator,
  type OperatorContext
} from './types';

const ARITHMETIC_REPLACEMENTS = new Map<ts.SyntaxKind, readonly string[]>([
  [ts.SyntaxKind.PlusToken, ['-']],
  [ts.SyntaxKind.MinusToken, ['+']],
  [ts.SyntaxKind.AsteriskToken, ['/']],
  [ts.SyntaxKind.SlashToken, ['*']],
  [ts.SyntaxKind.PercentToken, ['*']],
  [ts.SyntaxKind.AsteriskAsteriskToken, ['*']],
  [ts.SyntaxKind.PlusEqualsToken, ['-=']],
  [ts.SyntaxKind.MinusEqualsToken, ['+=']],
  [ts.SyntaxKind.AsteriskEqualsToken, ['/=']],
  [ts.SyntaxKind.SlashEqualsToken, ['*=']],
  [ts.SyntaxKind.PercentEqualsToken, ['*=']]
]);

function isStringLikeExpression(node: ts.Expression): boolean {
  return (
    ts.isStringLiteral(node) ||
    ts.isNoSubstitutionTemplateLiteral(node) ||
    ts.isTemplateExpression(node)
  );
}

export const aorOperator: MutationOperator = {
  id: 'AOR',
  description: 'Arithmetic Operator Replacement (+ <-> -, * <-> /, % -> *)',
  apply(node: ts.Node, context: OperatorContext): CandidateMutation[] {
    if (!ts.isBinaryExpression(node)) {
      return [];
    }

    const opKind = node.operatorToken.kind;
    const replacements = ARITHMETIC_REPLACEMENTS.get(opKind);
    if (!replacements) {
      return [];
    }

    // Avoid mutating string concatenation `+` / `+=` into `-` / `-=` which fails TS type-checking.
    if (
      (opKind === ts.SyntaxKind.PlusToken || opKind === ts.SyntaxKind.PlusEqualsToken) &&
      (isStringLikeExpression(node.left) || isStringLikeExpression(node.right))
    ) {
      return [];
    }

    const { sourceFile, sourceText, changedRanges } = context;
    const opStart = node.operatorToken.getStart(sourceFile);
    const opEnd = node.operatorToken.getEnd();

    if (!isSpanOnChangedLines(sourceFile, opStart, opEnd, changedRanges)) {
      return [];
    }

    const startOffset = node.getStart(sourceFile);
    const endOffset = node.getEnd();
    const nodeKind = ts.SyntaxKind[node.kind] ?? 'BinaryExpression';

    return replacements.map((newOp) => {
      const { originalText, replacementText } = buildTokenReplacement(
        sourceText,
        startOffset,
        endOffset,
        opStart,
        opEnd,
        newOp
      );
      return {
        operator: 'AOR',
        startOffset,
        endOffset,
        originalText,
        replacementText,
        nodeKind
      };
    });
  }
};
