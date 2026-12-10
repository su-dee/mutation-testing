import * as fs from 'node:fs';
import * as path from 'node:path';
import type { DiffMutateConfig } from '../types/domain';
import { resolveConfig } from './schema';

export const CONFIG_FILENAME = '.diff-mutaterc.json';

/**
 * Loads configuration by merging defaults, optional `.diff-mutaterc.json`, and explicit overrides.
 */
export function loadConfig(
  overrides?: Partial<DiffMutateConfig>,
  configPath?: string
): DiffMutateConfig {
  const repoRoot = overrides?.repoRoot ?? process.cwd();
  const resolvedPath = configPath
    ? path.resolve(repoRoot, configPath)
    : path.join(repoRoot, CONFIG_FILENAME);

  let fileConfig: Partial<DiffMutateConfig> | undefined;
  if (fs.existsSync(resolvedPath)) {
    const rawText = fs.readFileSync(resolvedPath, 'utf8');
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to parse ${resolvedPath}: ${msg}`);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error(`Invalid config file ${resolvedPath}: root must be a JSON object`);
    }
    fileConfig = parsed as Partial<DiffMutateConfig>;
  }

  return resolveConfig(fileConfig, overrides);
}
