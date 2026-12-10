import type { ChangedFileAst, ChangedRange, DiffMutateConfig } from '../../core/types/domain';
import { parseSourceToAst } from './astParser';
import { filterChangedRanges } from './fileFilter';
import { getChangedRanges, parseUnifiedDiff, readFileSource } from './gitDiff';
import { mapChangedLinesToAstNodes } from './lineMapper';

export interface AnalyzeDiffOptions {
  /** Optional precomputed unified diff string (bypasses executing `git diff`). */
  diffText?: string;
  /** Optional file reader override (bypasses executing `git show` / `fs.readFile`). */
  readFile?: (filePath: string) => Promise<string>;
}

/**
 * Module 1 Entrypoint: Diff & AST Analyzer.
 * Parses PR unified diffs, filters eligible JS/TS files, parses ASTs via the TypeScript Compiler API,
 * and maps changed lines to executable AST nodes.
 */
export async function analyzeDiffAndAst(
  baseSha: string,
  headSha: string,
  config: DiffMutateConfig,
  options?: AnalyzeDiffOptions
): Promise<ChangedFileAst[]> {
  const rawRanges =
    options?.diffText !== undefined
      ? parseUnifiedDiff(options.diffText)
      : await getChangedRanges(baseSha, headSha, config.repoRoot);

  const filteredRanges = filterChangedRanges(rawRanges, config);
  if (filteredRanges.length === 0) {
    return [];
  }

  const rangesByFile = new Map<string, ChangedRange[]>();
  for (const range of filteredRanges) {
    const list = rangesByFile.get(range.filePath) ?? [];
    list.push(range);
    rangesByFile.set(range.filePath, list);
  }

  const results: ChangedFileAst[] = [];
  for (const [filePath, changedRanges] of rangesByFile.entries()) {
    const sourceText = options?.readFile
      ? await options.readFile(filePath)
      : await readFileSource(filePath, config.repoRoot, headSha);

    const sourceFile = parseSourceToAst(filePath, sourceText);
    const eligibleNodes = mapChangedLinesToAstNodes(sourceFile, changedRanges);

    results.push({
      filePath,
      sourceText,
      sourceFile,
      changedRanges,
      eligibleNodes
    });
  }

  return results;
}

export * from './astParser';
export * from './fileFilter';
export * from './gitDiff';
export * from './lineMapper';
