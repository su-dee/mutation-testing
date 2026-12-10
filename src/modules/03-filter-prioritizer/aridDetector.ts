import * as ts from 'typescript';
import type { ChangedFileAst, Mutant } from '../../core/types/domain';

const ARID_LOGGER_OBJECTS = new Set([
  'console',
  'logger',
  'log',
  'debug',
  'winston',
  'pino',
  'bunyan',
  'log4js',
  'telemetry',
  'metrics',
  'tracer'
]);

const ARID_LOGGER_FUNCTIONS = new Set(['debug', 'trace', 'logInfo', 'logDebug', 'logWarn', 'logError']);

const STRING_LITERAL_KINDS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.StringLiteral,
  ts.SyntaxKind.NoSubstitutionTemplateLiteral,
  ts.SyntaxKind.TemplateHead,
  ts.SyntaxKind.TemplateMiddle,
  ts.SyntaxKind.TemplateTail,
  ts.SyntaxKind.TemplateExpression
]);

const TYPE_ONLY_KINDS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.ImportDeclaration,
  ts.SyntaxKind.ImportEqualsDeclaration,
  ts.SyntaxKind.ExportDeclaration,
  ts.SyntaxKind.InterfaceDeclaration,
  ts.SyntaxKind.TypeAliasDeclaration,
  ts.SyntaxKind.PropertySignature,
  ts.SyntaxKind.MethodSignature
]);

function isLoggerCallee(expr: ts.Expression): boolean {
  if (ts.isIdentifier(expr)) {
    return ARID_LOGGER_FUNCTIONS.has(expr.text);
  }
  if (ts.isPropertyAccessExpression(expr)) {
    if (ts.isIdentifier(expr.expression) && ARID_LOGGER_OBJECTS.has(expr.expression.text)) {
      return true;
    }
    if (
      ts.isPropertyAccessExpression(expr.expression) &&
      expr.expression.expression.kind === ts.SyntaxKind.ThisKeyword &&
      ARID_LOGGER_OBJECTS.has(expr.expression.name.text)
    ) {
      return true;
    }
  }
  return false;
}

function isErrorConstruction(node: ts.NewExpression): boolean {
  if (ts.isIdentifier(node.expression)) {
    return /Error$/.test(node.expression.text);
  }
  return false;
}

function isTrivialGetter(node: ts.GetAccessorDeclaration): boolean {
  if (!node.body || node.body.statements.length !== 1) {
    return false;
  }
  const stmt = node.body.statements[0];
  if (!stmt || !ts.isReturnStatement(stmt) || !stmt.expression) {
    return false;
  }
  return (
    ts.isPropertyAccessExpression(stmt.expression) &&
    stmt.expression.expression.kind === ts.SyntaxKind.ThisKeyword
  );
}

function isExpertArid(node: ts.Node): boolean {
  if (TYPE_ONLY_KINDS.has(node.kind) || ts.isTypeNode(node)) {
    return true;
  }
  if (STRING_LITERAL_KINDS.has(node.kind)) {
    return true;
  }
  if (ts.isCallExpression(node) && isLoggerCallee(node.expression)) {
    return true;
  }
  if (ts.isNewExpression(node) && isErrorConstruction(node)) {
    return true;
  }
  if (ts.isGetAccessorDeclaration(node) && isTrivialGetter(node)) {
    return true;
  }
  return false;
}

/**
 * Recursive arid-node evaluator (Petrovic et al., IEEE TSE 2021):
 *   isArid(n) = isExpertArid(n) || (hasChildren(n) && every c in children(n): isArid(c))
 */
export function createAridEvaluator(sourceFile: ts.SourceFile): (node: ts.Node) => boolean {
  const memo = new WeakMap<ts.Node, boolean>();

  function isArid(node: ts.Node): boolean {
    const cached = memo.get(node);
    if (cached !== undefined) {
      return cached;
    }

    if (isExpertArid(node)) {
      memo.set(node, true);
      return true;
    }

    const children: ts.Node[] = [];
    ts.forEachChild(node, (child) => {
      children.push(child);
    });

    const result = children.length > 0 && children.every((child) => isArid(child));
    memo.set(node, result);
    return result;
  }

  // Keep reference to sourceFile in closure for callers/debugging
  void sourceFile;
  return isArid;
}

function findDeepestNodeWithAncestorChain(
  sourceFile: ts.SourceFile,
  startOffset: number,
  endOffset: number
): ts.Node[] {
  const chain: ts.Node[] = [];

  function visit(node: ts.Node): void {
    const nodeStart = node.getStart(sourceFile);
    const nodeEnd = node.getEnd();
    if (startOffset >= nodeStart && endOffset <= nodeEnd) {
      chain.push(node);
      ts.forEachChild(node, visit);
    }
  }

  visit(sourceFile);
  return chain;
}

/**
 * Detects classic equivalent/redundant arithmetic mutants (e.g., `+ 0`, `- 0`, `* 1`, `/ 1`).
 */
export function isEquivalentOrRedundantMutant(
  mutant: Mutant,
  node?: ts.Node,
  sourceFile?: ts.SourceFile
): boolean {
  if (mutant.operator === 'AOR') {
    if (node && ts.isBinaryExpression(node)) {
      const op = node.operatorToken.kind;
      const rightText = node.right.getText(sourceFile);
      const leftText = node.left.getText(sourceFile);
      if ((op === ts.SyntaxKind.PlusToken || op === ts.SyntaxKind.MinusToken) && rightText === '0') {
        return true;
      }
      if (op === ts.SyntaxKind.PlusToken && leftText === '0') {
        return true;
      }
      if (
        (op === ts.SyntaxKind.AsteriskToken || op === ts.SyntaxKind.SlashToken) &&
        rightText === '1'
      ) {
        return true;
      }
      if (op === ts.SyntaxKind.AsteriskToken && leftText === '1') {
        return true;
      }
    } else {
      if (/[+\-]\s*0\b|\b0\s*\+|[*/]\s*1\b|\b1\s*\*/.test(mutant.originalText)) {
        return true;
      }
    }
  }

  return false;
}

function isAridByTextFallback(mutant: Mutant): boolean {
  const text = mutant.originalText.trim();
  if (/^(console|logger|log|debug|winston|pino|bunyan|telemetry|metrics)\./.test(text)) {
    return true;
  }
  if (/^new\s+\w*Error\s*\(/.test(text)) {
    return true;
  }
  return isEquivalentOrRedundantMutant(mutant);
}

export interface AridFilterResult {
  kept: Mutant[];
  filteredOut: Mutant[];
}

/**
 * Suppresses mutants whose AST node (or enclosing ancestor statement/call) is arid,
 * or that represent trivial equivalent patterns.
 */
export function filterAridMutants(
  mutants: Mutant[],
  targets?: ChangedFileAst[]
): AridFilterResult {
  const targetByFile = new Map<string, ChangedFileAst>();
  const evaluatorByFile = new Map<string, (node: ts.Node) => boolean>();

  if (targets) {
    for (const target of targets) {
      targetByFile.set(target.filePath, target);
      evaluatorByFile.set(target.filePath, createAridEvaluator(target.sourceFile));
    }
  }

  const kept: Mutant[] = [];
  const filteredOut: Mutant[] = [];

  for (const mutant of mutants) {
    const target = targetByFile.get(mutant.filePath);
    const isArid = evaluatorByFile.get(mutant.filePath);

    if (!target || !isArid) {
      if (isAridByTextFallback(mutant)) {
        filteredOut.push(mutant);
      } else {
        kept.push(mutant);
      }
      continue;
    }

    const chain = findDeepestNodeWithAncestorChain(
      target.sourceFile,
      mutant.startOffset,
      mutant.endOffset
    );
    const deepestNode = chain[chain.length - 1];

    // If the mutant's node or any enclosing call/statement (up to the nearest statement) is arid, suppress it.
    const relevantChain = chain.filter(
      (n) => !ts.isSourceFile(n) && !ts.isBlock(n) && !ts.isFunctionLike(n)
    );
    const aridAncestor = relevantChain.some((n) => isArid(n));

    if (aridAncestor || isEquivalentOrRedundantMutant(mutant, deepestNode, target.sourceFile)) {
      filteredOut.push(mutant);
    } else {
      kept.push(mutant);
    }
  }

  return { kept, filteredOut };
}
