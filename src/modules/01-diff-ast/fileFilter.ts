import * as path from 'node:path';
import type { ChangedRange, DiffMutateConfig } from '../../core/types/domain';
import { toPosixPath } from './gitDiff';

const LOCKFILE_NAMES = new Set([
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'npm-shrinkwrap.json',
  'bun.lockb'
]);

const IGNORED_DIRECTORIES = new Set([
  'node_modules',
  'dist',
  'build',
  'out',
  'coverage',
  '.git',
  '.diff-mutate',
  '.next',
  '.nuxt',
  '__tests__',
  '__mocks__'
]);

const TEST_FILE_RE = /\.(test|spec)\.(js|jsx|ts|tsx|mjs|cjs)$/i;
const DECLARATION_FILE_RE = /\.d\.(ts|mts|cts)$/i;
const CONFIG_FILE_RE =
  /(^|\/)(\.?[a-z0-9-]+)?\.config\.(js|jsx|ts|tsx|mjs|cjs)$|(^|\/)(jest|vitest|vite|webpack|babel|eslint|prettier|tailwind|postcss|rollup|tsup|next|nuxt|playwright|cypress)\.config\./i;

/**
 * Converts a simplified glob pattern (`**`, `*`, `?`) into a RegExp over POSIX paths.
 */
export function globToRegExp(glob: string): RegExp {
  const normalized = toPosixPath(glob.trim());
  let regex = '^';

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i]!;
    if (ch === '*') {
      if (normalized[i + 1] === '*') {
        const nextAfter = normalized[i + 2];
        if (nextAfter === '/') {
          regex += '(?:.*/)?';
          i += 2;
        } else {
          regex += '.*';
          i += 1;
        }
      } else {
        regex += '[^/]*';
      }
    } else if (ch === '?') {
      regex += '[^/]';
    } else if ('\\^$.|+()[]{}'.includes(ch)) {
      regex += `\\${ch}`;
    } else {
      regex += ch;
    }
  }

  regex += '$';
  return new RegExp(regex);
}

/**
 * Returns true if `filePath` is a mutable JS/TS source file and not excluded
 * by built-in noise rules or user-configured `ignorePaths` globs.
 */
export function shouldAnalyzeFile(
  filePath: string,
  config: Pick<DiffMutateConfig, 'includeExtensions' | 'ignorePaths'>
): boolean {
  const posixPath = toPosixPath(filePath);
  const baseName = path.posix.basename(posixPath);
  const lowerBaseName = baseName.toLowerCase();

  if (LOCKFILE_NAMES.has(lowerBaseName)) {
    return false;
  }

  if (DECLARATION_FILE_RE.test(posixPath)) {
    return false;
  }

  const ext = path.posix.extname(posixPath).toLowerCase();
  const allowedExts = new Set(config.includeExtensions.map((e) => e.toLowerCase()));
  if (!allowedExts.has(ext)) {
    return false;
  }

  const segments = posixPath.split('/');
  if (segments.some((seg) => IGNORED_DIRECTORIES.has(seg))) {
    return false;
  }

  if (TEST_FILE_RE.test(posixPath)) {
    return false;
  }

  if (CONFIG_FILE_RE.test(posixPath)) {
    return false;
  }

  for (const pattern of config.ignorePaths) {
    if (!pattern.trim()) continue;
    if (globToRegExp(pattern).test(posixPath)) {
      return false;
    }
  }

  return true;
}

/**
 * Filters ChangedRange entries to those belonging to eligible source files.
 */
export function filterChangedRanges(
  ranges: ChangedRange[],
  config: Pick<DiffMutateConfig, 'includeExtensions' | 'ignorePaths'>
): ChangedRange[] {
  return ranges.filter((range) => shouldAnalyzeFile(range.filePath, config));
}
