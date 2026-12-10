import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../../../src/core/config/schema';
import { filterChangedRanges, shouldAnalyzeFile } from '../../../src/modules/01-diff-ast/fileFilter';

describe('shouldAnalyzeFile', () => {
  it('accepts .js, .jsx, .ts, .tsx source files', () => {
    expect(shouldAnalyzeFile('src/index.js', DEFAULT_CONFIG)).toBe(true);
    expect(shouldAnalyzeFile('src/App.jsx', DEFAULT_CONFIG)).toBe(true);
    expect(shouldAnalyzeFile('src/engine.ts', DEFAULT_CONFIG)).toBe(true);
    expect(shouldAnalyzeFile('src/Button.tsx', DEFAULT_CONFIG)).toBe(true);
  });

  it('rejects lockfiles, docs, declaration files, build dirs, test files, and configs', () => {
    const rejected = [
      'package-lock.json',
      'yarn.lock',
      'pnpm-lock.yaml',
      'README.md',
      'src/types.d.ts',
      'dist/index.js',
      'build/bundle.js',
      'coverage/lcov-report/index.js',
      'node_modules/pkg/index.js',
      'src/math.test.ts',
      'src/Button.spec.tsx',
      'src/__tests__/helper.ts',
      'vitest.config.ts',
      'jest.config.js',
      'eslint.config.mjs'
    ];

    for (const file of rejected) {
      expect(shouldAnalyzeFile(file, DEFAULT_CONFIG), `expected ${file} to be skipped`).toBe(false);
    }
  });

  it('respects user-configured ignorePaths globs', () => {
    const config = {
      ...DEFAULT_CONFIG,
      ignorePaths: ['src/generated/**', '**/*.stories.tsx', 'legacy/*.js']
    };

    expect(shouldAnalyzeFile('src/generated/client.ts', config)).toBe(false);
    expect(shouldAnalyzeFile('src/components/Card.stories.tsx', config)).toBe(false);
    expect(shouldAnalyzeFile('legacy/old.js', config)).toBe(false);
    expect(shouldAnalyzeFile('src/components/Card.tsx', config)).toBe(true);
  });

  it('filters ChangedRange arrays cleanly', () => {
    const ranges = [
      { filePath: 'src/app.ts', startLine: 1, endLine: 5 },
      { filePath: 'src/app.test.ts', startLine: 1, endLine: 10 },
      { filePath: 'README.md', startLine: 2, endLine: 4 }
    ];

    expect(filterChangedRanges(ranges, DEFAULT_CONFIG)).toEqual([
      { filePath: 'src/app.ts', startLine: 1, endLine: 5 }
    ]);
  });
});
