import { defineConfig } from '@playwright/test';
import { BrowserDefaults, browsers_options, default_browser } from './config/browser.config.js';
import { recordingModes, type RecordingOptions } from './config/recording.config.js';
import { levels, type LogOptions } from './src/core/logger.js';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';

const selectedBrowsers = [default_browser].flat();
const supported = new Set<string>([...browsers_options, 'all']);
if (!selectedBrowsers.length || !selectedBrowsers.every(name => supported.has(name))) {
  throw new Error('Select a supported browser, a nonempty list of browsers or all.');
}

function loadEnvironment() {
  try {
    loadEnvFile(fileURLToPath(new URL('./.env', import.meta.url)));
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) {
      throw error;
    }
  }

  const raw = process.env.BASE_URL ?? 'https://app.canary.talkspace.com';
  const message = 'BASE_URL must be an absolute HTTP(S) URL without credentials.';
  if (!URL.canParse(raw)) throw new Error(message);

  const url = new URL(raw);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error(message);
  }

  return { baseURL: url.href } as const;
}

function integerOption(name: string, fallback: number, minimum = 1): number {
  const raw = process.env[name];
  if (raw === undefined) return fallback;

  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < minimum) {
    throw new Error(`${name} must be a safe integer of at least ${minimum}.`);
  }
  return value;
}

function booleanOption(name: string, fallback: boolean): boolean {
  const raw = process.env[name]?.trim().toLowerCase();
  if (raw === undefined) return fallback;
  if (raw === 'true' || raw === '1') return true;
  if (raw === 'false' || raw === '0') return false;
  throw new Error(`${name} must be true, false, 1 or 0.`);
}

const environment = loadEnvironment();
const ci = process.env.CI?.trim().toLowerCase();
const isCI = ci !== undefined && !['', 'false', '0'].includes(ci);
const defaultSlowMo = isCI ? BrowserDefaults.slowMo.ci : BrowserDefaults.slowMo.local;
const rawLevel = (process.env.LOG_LEVEL ?? 'INFO').trim().toUpperCase();
const logLevel = levels.find(level => level === rawLevel);
if (!logLevel) throw new Error('LOG_LEVEL must be DEBUG, INFO, WARN or ERROR.');

const resultsDir = 'allure-results';

export default defineConfig<RecordingOptions & LogOptions>({
  globalSetup: './config/artifacts.config.ts',
  testDir: './tests',
  projects: browsers_options.map(browserName => ({
    name: browserName,
    default: selectedBrowsers.includes('all') || selectedBrowsers.includes(browserName),
    use: { browserName },
  })),
  fullyParallel: booleanOption('FULLY_PARALLEL', false),
  workers: integerOption('WORKERS', 1),
  retries: 0,
  forbidOnly: isCI,
  timeout: integerOption('TEST_TIMEOUT_MS', 30_000),
  expect: { timeout: integerOption('EXPECT_TIMEOUT_MS', 5_000) },
  reporter: [['./config/allure-reporter.ts', { resultsDir, detail: false }]],
  outputDir: resultsDir,
  use: {
    ...environment,
    testIdAttribute: 'data-qa',
    headless: booleanOption('HEADLESS', BrowserDefaults.headless),
    launchOptions: { slowMo: integerOption('SLOW_MO_MS', defaultSlowMo, 0) },
    actionTimeout: integerOption('ACTION_TIMEOUT_MS', BrowserDefaults.actionTimeout),
    viewport: {
      width: integerOption('VIEWPORT_WIDTH', BrowserDefaults.viewport.width),
      height: integerOption('VIEWPORT_HEIGHT', BrowserDefaults.viewport.height),
    },
    logLevel,
    recordingModes: recordingModes(),
    // Fixtures enforce the configured capture policy.
    screenshot: 'off',
    trace: 'off',
    video: 'off',
  },
});
