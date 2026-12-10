import type * as ts from 'typescript';

export type OperatorId = 'AOR' | 'ROR' | 'LCR' | 'UOI' | 'SBR' | 'BOUNDARY';

export type TestRunner = 'jest' | 'vitest' | 'auto';

export interface ChangedRange {
  /** Repo-relative POSIX path. */
  filePath: string;
  /** 1-indexed inclusive start line. */
  startLine: number;
  /** 1-indexed inclusive end line. */
  endLine: number;
}

export interface EligibleAstNode {
  /** Underlying TypeScript AST node on a changed line. */
  node: ts.Node;
  /** TypeScript SyntaxKind name (e.g., 'BinaryExpression', 'IfStatement'). */
  kind: string;
  /** 1-indexed inclusive start line of the AST node. */
  startLine: number;
  /** 1-indexed inclusive end line of the AST node. */
  endLine: number;
  /** UTF-16 start offset in the source file. */
  startOffset: number;
  /** UTF-16 end offset in the source file. */
  endOffset: number;
}

export interface ChangedFileAst {
  /** Repo-relative POSIX path. */
  filePath: string;
  /** Full source text read at the target ref or working tree. */
  sourceText: string;
  /** Parsed TypeScript Compiler API SourceFile. */
  sourceFile: ts.SourceFile;
  /** Added/modified line ranges intersecting this file. */
  changedRanges: ChangedRange[];
  /** Executable AST nodes intersecting changedRanges (excluding type-only/trivia). */
  eligibleNodes: EligibleAstNode[];
}

export interface Mutant {
  /** Deterministic SHA-256 prefix of (filePath, startOffset, endOffset, operator, replacementText). */
  id: string;
  filePath: string;
  /** Primary 1-indexed line for coverage & PR comment placement. */
  line: number;
  column: number;
  /** UTF-16 character offset in original source. */
  startOffset: number;
  endOffset: number;
  operator: OperatorId;
  originalText: string;
  replacementText: string;
  /** TS SyntaxKind name (e.g., 'BinaryExpression', 'IfStatement'). */
  nodeKind: string;
  /** Assigned by Module 3 (OperatorPrioritizer). */
  priorityScore: number;
}

export interface MutantExecutionPlan {
  mutant: Mutant;
  selectedTests: string[];
  selectionMode: 'per_test_line' | 'file_related_fallback' | 'full_suite_fallback' | 'uncovered';
}

export type MutantStatus = 'KILLED' | 'SURVIVED' | 'TIMEOUT' | 'ERROR' | 'NO_COVERAGE';

export interface MutantResult {
  mutant: Mutant;
  status: MutantStatus;
  selectedTests: string[];
  /** First failing test file/name. */
  killedBy?: string;
  durationMs: number;
  errorMessage?: string;
}

export interface OperatorStats {
  operator: OperatorId;
  generated: number;
  killed: number;
  survived: number;
  /** From developer/historical labels. */
  usefulFeedbackCount: number;
  unproductiveCount: number;
  /** Computed priority weight in [0, 1]. */
  weight: number;
}

export interface PRReport {
  /** (killed / (killed + survived)) * 100 */
  mutationScore: number;
  totalGenerated: number;
  totalFilteredOut: number;
  totalExecuted: number;
  killed: number;
  survived: number;
  timeouts: number;
  noCoverage: number;
  durationMs: number;
  /** Capped & ranked surviving mutants. */
  inlineComments: MutantResult[];
}

export interface DiffMutateConfig {
  repoRoot: string;
  testRunner: TestRunner;
  includeExtensions: string[];
  ignorePaths: string[];
  operators: OperatorId[];
  maxMutantsPerLine: number;
  maxCommentsPerPR: number;
  minScoreThreshold: number;
  failOnThreshold: boolean;
  minTimeoutMs: number;
  timeoutMultiplier: number;
  concurrency: number;
  historyFile: string;
}
