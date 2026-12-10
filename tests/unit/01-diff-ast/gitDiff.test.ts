import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  getChangedRanges,
  mergeChangedRanges,
  parseUnifiedDiff,
  readFileSource
} from '../../../src/modules/01-diff-ast/gitDiff';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('parseUnifiedDiff', () => {
  it('extracts added and modified line ranges and ignores pure deletions', () => {
    const diff = [
      'diff --git a/src/math.ts b/src/math.ts',
      'index 1111111..2222222 100644',
      '--- a/src/math.ts',
      '+++ b/src/math.ts',
      '@@ -3 +3 @@ export function add(a: number, b: number) {',
      '-  return a - b;',
      '+  return a + b;',
      '@@ -10,2 +10,0 @@ export function removed() {',
      '-  const x = 1;',
      '-  return x;',
      '@@ -15,0 +14,3 @@ export function mul(a: number, b: number) {',
      '+export function mul(a: number, b: number) {',
      '+  return a * b;',
      '+}',
      'diff --git a/src/deleted.ts b/src/deleted.ts',
      'deleted file mode 100644',
      '--- a/src/deleted.ts',
      '+++ /dev/null',
      '@@ -1,5 +0,0 @@',
      '-export const old = 1;'
    ].join('\n');

    expect(parseUnifiedDiff(diff)).toEqual([
      { filePath: 'src/math.ts', startLine: 3, endLine: 3 },
      { filePath: 'src/math.ts', startLine: 14, endLine: 16 }
    ]);
  });

  it('handles quoted paths and merges contiguous hunks', () => {
    const diff = [
      'diff --git "a/src/my file.tsx" "b/src/my file.tsx"',
      '--- "a/src/my file.tsx"',
      '+++ "b/src/my file.tsx"',
      '@@ -1,0 +4,2 @@',
      '+const a = 1;',
      '+const b = 2;',
      '@@ -4,0 +6,1 @@',
      '+const c = 3;'
    ].join('\r\n');

    expect(parseUnifiedDiff(diff)).toEqual([
      { filePath: 'src/my file.tsx', startLine: 4, endLine: 6 }
    ]);
  });

  it('merges overlapping ranges cleanly', () => {
    expect(
      mergeChangedRanges([
        { filePath: 'src/a.ts', startLine: 10, endLine: 12 },
        { filePath: 'src/a.ts', startLine: 5, endLine: 7 },
        { filePath: 'src/a.ts', startLine: 7, endLine: 9 }
      ])
    ).toEqual([{ filePath: 'src/a.ts', startLine: 5, endLine: 12 }]);
  });
});

describe('git integration (getChangedRanges & readFileSource)', () => {
  it('runs git diff between two commits and reads head file content', async () => {
    const repoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'diff-mutate-git-'));
    tempDirs.push(repoDir);

    const git = (args: string[]) =>
      execFileSync('git', args, { cwd: repoDir, encoding: 'utf8' }).trim();

    git(['init']);
    git(['config', 'user.email', 'test@example.com']);
    git(['config', 'user.name', 'Test User']);

    fs.mkdirSync(path.join(repoDir, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(repoDir, 'src/calc.ts'),
      'export function sum(a: number, b: number) {\n  return a - b;\n}\n',
      'utf8'
    );
    git(['add', '.']);
    git(['commit', '-m', 'base']);
    const baseSha = git(['rev-parse', 'HEAD']);

    fs.writeFileSync(
      path.join(repoDir, 'src/calc.ts'),
      'export function sum(a: number, b: number) {\n  return a + b;\n}\n',
      'utf8'
    );
    git(['add', '.']);
    git(['commit', '-m', 'fix sum']);
    const headSha = git(['rev-parse', 'HEAD']);

    const ranges = await getChangedRanges(baseSha, headSha, repoDir);
    expect(ranges).toEqual([{ filePath: 'src/calc.ts', startLine: 2, endLine: 2 }]);

    const content = await readFileSource('src/calc.ts', repoDir, headSha);
    expect(content).toContain('return a + b;');
  });
});
