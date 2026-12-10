import * as ts from 'typescript';
import type { ChangedRange, EligibleAstNode } from '../../core/types/domain';

const SKIPPED_SUBTREE_KINDS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.InterfaceDeclaration,
  ts.SyntaxKind.TypeAliasDeclaration,
  ts.SyntaxKind.TypeParameter,
  ts.SyntaxKind.TypeReference,
  ts.SyntaxKind.TypeLiteral,
  ts.SyntaxKind.UnionType,
  ts.SyntaxKind.IntersectionType,
  ts.SyntaxKind.ArrayType,
  ts.SyntaxKind.TupleType,
  ts.SyntaxKind.FunctionType,
  ts.SyntaxKind.ConstructorType,
  ts.SyntaxKind.TypeQuery,
  ts.SyntaxKind.TypeOperator,
  ts.SyntaxKind.IndexedAccessType,
  ts.SyntaxKind.MappedType,
  ts.SyntaxKind.ConditionalType,
  ts.SyntaxKind.InferType,
  ts.SyntaxKind.LiteralType,
  ts.SyntaxKind.ParenthesizedType,
  ts.SyntaxKind.RestType,
  ts.SyntaxKind.OptionalType,
  ts.SyntaxKind.TemplateLiteralType,
  ts.SyntaxKind.ImportType,
  ts.SyntaxKind.TypePredicate,
  ts.SyntaxKind.PropertySignature,
  ts.SyntaxKind.MethodSignature,
  ts.SyntaxKind.IndexSignature,
  ts.SyntaxKind.CallSignature,
  ts.SyntaxKind.ConstructSignature,
  ts.SyntaxKind.ImportDeclaration,
  ts.SyntaxKind.ImportEqualsDeclaration,
  ts.SyntaxKind.ExportDeclaration,
  ts.SyntaxKind.NamespaceExportDeclaration
]);

function hasDeclareModifier(node: ts.Node): boolean {
  if (!ts.canHaveModifiers(node)) {
    return false;
  }
  const modifiers = ts.getModifiers(node);
  return Boolean(modifiers?.some((m) => m.kind === ts.SyntaxKind.DeclareKeyword));
}

function isNonExecutableSubtree(node: ts.Node): boolean {
  if (SKIPPED_SUBTREE_KINDS.has(node.kind)) {
    return true;
  }
  if (ts.isTypeNode(node)) {
    return true;
  }
  if (hasDeclareModifier(node)) {
    return true;
  }
  if (ts.isHeritageClause(node) && node.token === ts.SyntaxKind.ImplementsKeyword) {
    return true;
  }
  return false;
}

function isEligibleExecutableNode(node: ts.Node): boolean {
  if (ts.isSourceFile(node) || node.kind === ts.SyntaxKind.SyntaxList) {
    return false;
  }
  if (ts.isBlock(node) || ts.isStatement(node) || ts.isExpression(node)) {
    return true;
  }
  return (
    ts.isVariableDeclaration(node) ||
    ts.isParameter(node) ||
    ts.isPropertyAssignment(node) ||
    ts.isShorthandPropertyAssignment(node) ||
    ts.isCaseClause(node) ||
    ts.isDefaultClause(node) ||
    ts.isCatchClause(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isGetAccessorDeclaration(node) ||
    ts.isSetAccessorDeclaration(node) ||
    ts.isConstructorDeclaration(node)
  );
}

function rangesIntersect(
  startA: number,
  endA: number,
  changedRanges: ChangedRange[]
): boolean {
  return changedRanges.some((r) => startA <= r.endLine && endA >= r.startLine);
}

/**
 * Visits a TypeScript SourceFile and collects executable AST nodes intersecting `changedRanges`,
 * ignoring pure whitespace, comments, imports/exports, and TypeScript type-only syntax.
 */
export function mapChangedLinesToAstNodes(
  sourceFile: ts.SourceFile,
  changedRanges: ChangedRange[]
): EligibleAstNode[] {
  if (changedRanges.length === 0) {
    return [];
  }

  const eligible: EligibleAstNode[] = [];

  function visit(node: ts.Node): void {
    if (isNonExecutableSubtree(node)) {
      return;
    }

    const startOffset = node.getStart(sourceFile);
    const endOffset = node.getEnd();

    // Skip empty/missing synthetic tokens.
    if (endOffset <= startOffset) {
      return;
    }

    const startLine = sourceFile.getLineAndCharacterOfPosition(startOffset).line + 1;
    const endLine = sourceFile.getLineAndCharacterOfPosition(Math.max(startOffset, endOffset - 1)).line + 1;

    // Prune entire subtrees that lie completely outside any changed line range.
    if (!rangesIntersect(startLine, endLine, changedRanges)) {
      return;
    }

    // For expressions/declarations that carry type annotations, traverse only executable children.
    if (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node) || ts.isSatisfiesExpression(node)) {
      visit(node.expression);
      return;
    }

    if (isEligibleExecutableNode(node)) {
      eligible.push({
        node,
        kind: ts.SyntaxKind[node.kind] ?? String(node.kind),
        startLine,
        endLine,
        startOffset,
        endOffset
      });
    }

    node.forEachChild((child) => {
      // Skip explicit type annotation / type parameter / type argument children.
      if (
        (ts.isVariableDeclaration(node) ||
          ts.isParameter(node) ||
          ts.isPropertyDeclaration(node)) &&
        child === node.type
      ) {
        return;
      }

      if (
        ts.isFunctionLike(node) &&
        (child === node.type || node.typeParameters?.includes(child as ts.TypeParameterDeclaration))
      ) {
        return;
      }

      if (
        (ts.isCallExpression(node) ||
          ts.isNewExpression(node) ||
          ts.isTaggedTemplateExpression(node)) &&
        node.typeArguments?.includes(child as ts.TypeNode)
      ) {
        return;
      }

      visit(child);
    });
  }

  visit(sourceFile);
  return eligible;
}
