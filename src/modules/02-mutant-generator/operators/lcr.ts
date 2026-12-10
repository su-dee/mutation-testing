import * as ts from 'typescript';
import {
  buildTokenReplacement,
  isSpanOnChangedLines,
  type CandidateMutation,
  type MutationOperator,
  type OperatorContext
} from './types';

const LOGICAL_REPLACEMENTS = new Map<ts.SyntaxKind, readonly string[]>([
  [ts.SyntaxKind.AmpersandAmpersandToken, ['||']],
  [ts.SyntaxKind.BarBarToken, ['&&']],
  [ts.SyntaxKind.QuestionQuestionToken, ['||']]
]);

export const lcrOperator: MutationOperator = {
  id: 'LCR',
  description: 'Logical Connector Replacement (&& <-> ||, ?? -> ||)',
  apply(node: ts.Node, context: OperatorContext): CandidateMutation[] {
    if (!ts.isBinaryExpression(node)) {
      return [];
    }

    const replacements = LOGICAL_REPLACEMENTS.get(node.operatorToken.kind);
    if (!replacements) {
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
        operator: 'LCR',
        startOffset,
        endOffset,
        originalText,
        replacementText,
        nodeKind
      };
    });
  }
};
