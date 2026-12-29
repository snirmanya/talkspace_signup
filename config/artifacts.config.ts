import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const artifactsRoot = fileURLToPath(new URL('../artifacts/', import.meta.url));
const folders = ['logs', 'screenshots', 'traces', 'videos'] as const;

export function artifactDir(folder: typeof folders[number]): string {
  return join(artifactsRoot, validateRunId(process.env.PW_DIAGNOSTIC_RUN_ID), folder);
}

export function validateRunId(id: string | undefined): string {
  if (!id || !/^[a-z0-9_-][a-z0-9_.-]{0,127}$/i.test(id)) {
    throw new Error('Invalid run ID. Use up to 128 letters, digits, underscores, hyphens or non-leading dots.');
  }
  return id;
}

// Global setup runs once before Playwright starts workers and is skipped by --list.
function reserveRunId(): string {
  const explicitId = process.env.GITHUB_RUN_ID || process.env.RUN_ID;
  if (explicitId) {
    return validateRunId(explicitId);
  }

  const now = new Date();
  const stamp = [
    now.getFullYear(), now.getMonth() + 1, now.getDate(),
    now.getHours(), now.getMinutes(), now.getSeconds(),
  ].map(value => String(value).padStart(2, '0')).join('_');

  mkdirSync(artifactsRoot, { recursive: true, mode: 0o700 });
  // Reserve local timestamps atomically even for concurrent invocations.
  for (let attempt = 1; ; attempt++) {
    const id = attempt === 1 ? stamp : `${stamp}_${attempt}`;
    try {
      mkdirSync(join(artifactsRoot, id), { mode: 0o700 });
      return id;
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST')) throw error;
    }
  }
}

// Playwright loads this default export by path via globalSetup in playwright.config.ts.
//noinspection JSUnusedGlobalSymbols
export default function initializeRun(): void {
  process.env.PW_DIAGNOSTIC_RUN_ID = reserveRunId();
  for (const folder of folders) {
    mkdirSync(artifactDir(folder), { recursive: true, mode: 0o700 });
  }
}
