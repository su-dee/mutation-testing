import * as ts from 'typescript';
import type { ChangedRange, OperatorId } from '../../../core/types/domain';

export interface CandidateMutation {
  operator: OperatorId;
  startOffset: number;
  endOffset: number;
  originalText: string;
  replacementText: string;
  nodeKind: string;
}

export interface OperatorContext {
  filePath: string;
  sourceText: string;
  sourceFile: ts.SourceFile;
  changedRanges: ChangedRange[];
}

export interface MutationOperator {
  readonly id: OperatorId;
  readonly description: string;
  apply(node: ts.Node, context: OperatorContext): CandidateMutation[];
}

export function getNodeLineSpan(
  sourceFile: ts.SourceFile,
  startOffset: number,
  endOffset: number
): { startLine: number; endLine: number } {
  const startLine = sourceFile.getLineAndCharacterOfPosition(startOffset).line + 1;
  const endLine =
    sourceFile.getLineAndCharacterOfPosition(Math.max(startOffset, endOffset - 1)).line + 1;
  return { startLine, endLine };
}

export function isSpanOnChangedLines(
  sourceFile: ts.SourceFile,
  startOffset: number,
  endOffset: number,
  changedRanges: ChangedRange[]
): boolean {
  const { startLine, endLine } = getNodeLineSpan(sourceFile, startOffset, endOffset);
  return changedRanges.some((r) => startLine <= r.endLine && endLine >= r.startLine);
}

export function isSpanFullyInChangedLines(
  sourceFile: ts.SourceFile,
  startOffset: number,
  endOffset: number,
  changedRanges: ChangedRange[]
): boolean {
  const { startLine, endLine } = getNodeLineSpan(sourceFile, startOffset, endOffset);
  for (let line = startLine; line <= endLine; line++) {
    if (!changedRanges.some((r) => line >= r.startLine && line <= r.endLine)) {
      return false;
    }
  }
  return true;
}

/**
 * Splices a replacement token inside a parent AST node span while preserving surrounding formatting.
 */
export function buildTokenReplacement(
  sourceText: string,
  parentStart: number,
  parentEnd: number,
  tokenStart: number,
  tokenEnd: number,
  newTokenText: string
): { originalText: string; replacementText: string } {
  const originalText = sourceText.slice(parentStart, parentEnd);
  const replacementText =
    sourceText.slice(parentStart, tokenStart) +
    newTokenText +
    sourceText.slice(tokenEnd, parentEnd);
  return { originalText, replacementText };
}
