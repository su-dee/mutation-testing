import { execFile } from 'node:child_process';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { promisify } from 'node:util';
import type { ChangedRange } from '../../core/types/domain';

const execFileAsync = promisify(execFile);

const HUNK_HEADER_RE = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

export function toPosixPath(filePath: string): string {
  return filePath.replace(/\\/g, '/').replace(/^\.\//, '');
}

function unquoteGitPath(rawPath: string): string {
  const trimmed = rawPath.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed
      .slice(1, -1)
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\');
  }
  return trimmed;
}

function normalizeDiffTargetPath(rawHeaderPath: string): string | null {
  const unquoted = unquoteGitPath(rawHeaderPath);
  if (unquoted === '/dev/null') {
    return null;
  }
  const withoutPrefix = unquoted.startsWith('b/') ? unquoted.slice(2) : unquoted;
  return toPosixPath(withoutPrefix);
}

/**
 * Merges overlapping or contiguous ChangedRange entries per file and sorts by startLine.
 */
export function mergeChangedRanges(ranges: ChangedRange[]): ChangedRange[] {
  const byFile = new Map<string, ChangedRange[]>();
  for (const range of ranges) {
    const existing = byFile.get(range.filePath) ?? [];
    existing.push(range);
    byFile.set(range.filePath, existing);
  }

  const merged: ChangedRange[] = [];
  for (const [filePath, fileRanges] of byFile.entries()) {
    const sorted = [...fileRanges].sort((a, b) => a.startLine - b.startLine || a.endLine - b.endLine);
    let current: ChangedRange | null = null;
    for (const item of sorted) {
      if (!current) {
        current = { ...item };
      } else if (item.startLine <= current.endLine + 1) {
        current.endLine = Math.max(current.endLine, item.endLine);
      } else {
        merged.push(current);
        current = { ...item };
      }
    }
    if (current) {
      merged.push({ filePath, startLine: current.startLine, endLine: current.endLine });
    }
  }

  return merged.sort((a, b) => a.filePath.localeCompare(b.filePath) || a.startLine - b.startLine);
}

/**
 * Parses a unified Git diff (`git diff --unified=0`) into added/modified line ranges.
 * Pure deletions (`+c,0`) and deleted files (`+++ /dev/null`) produce no mutant targets.
 */
export function parseUnifiedDiff(diffText: string): ChangedRange[] {
  if (!diffText.trim()) {
    return [];
  }

  const lines = diffText.split(/\r?\n/);
  const ranges: ChangedRange[] = [];
  let currentFile: string | null = null;

  for (const line of lines) {
    if (line.startsWith('diff --git ')) {
      currentFile = null;
      continue;
    }

    if (line.startsWith('+++ ')) {
      currentFile = normalizeDiffTargetPath(line.slice(4));
      continue;
    }

    if (!currentFile || !line.startsWith('@@ ')) {
      continue;
    }

    const match = HUNK_HEADER_RE.exec(line);
    if (!match) {
      continue;
    }

    const newStart = Number.parseInt(match[3] ?? '0', 10);
    const newCount = match[4] !== undefined ? Number.parseInt(match[4], 10) : 1;

    // Pure deletions have newCount === 0 and yield no mutable lines in the new file.
    if (newCount <= 0 || newStart <= 0) {
      continue;
    }

    ranges.push({
      filePath: currentFile,
      startLine: newStart,
      endLine: newStart + newCount - 1
    });
  }

  return mergeChangedRanges(ranges);
}

/**
 * Executes `git diff --unified=0 <baseSha>...<headSha>` inside `repoRoot`.
 * When `headSha` is `'WORKTREE'`, diffs `baseSha` against the current working tree.
 */
export async function runGitDiff(
  baseSha: string,
  headSha: string,
  repoRoot: string
): Promise<string> {
  const args =
    headSha === 'WORKTREE'
      ? ['diff', '--unified=0', '--no-color', '--no-ext-diff', baseSha]
      : ['diff', '--unified=0', '--no-color', '--no-ext-diff', `${baseSha}...${headSha}`];

  const { stdout } = await execFileAsync('git', args, {
    cwd: repoRoot,
    maxBuffer: 50 * 1024 * 1024
  });
  return stdout;
}

/**
 * Reads a file's contents either at a Git commit/ref or from the working tree.
 */
export async function readFileSource(
  filePath: string,
  repoRoot: string,
  ref?: string
): Promise<string> {
  const posixPath = toPosixPath(filePath);
  if (ref && ref !== 'WORKTREE') {
    const { stdout } = await execFileAsync('git', ['show', `${ref}:${posixPath}`], {
      cwd: repoRoot,
      maxBuffer: 20 * 1024 * 1024
    });
    return stdout;
  }

  const absolutePath = path.resolve(repoRoot, posixPath);
  return fs.readFile(absolutePath, 'utf8');
}

/**
 * Computes merged ChangedRange[] between `baseSha` and `headSha`.
 */
export async function getChangedRanges(
  baseSha: string,
  headSha: string,
  repoRoot: string
): Promise<ChangedRange[]> {
  const diffText = await runGitDiff(baseSha, headSha, repoRoot);
  return parseUnifiedDiff(diffText);
}
