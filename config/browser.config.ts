export const browsers_options = ['chromium', 'firefox', 'webkit'] as const;
export type BrowserName = typeof browsers_options[number];

export const default_browser = 'chromium';
// export const default_browser = ['chromium', 'firefox'];
// export const default_browser = 'all';

export const BrowserDefaults = {
  headless: true,
  slowMo: { local: 100, ci: 0 },
  actionTimeout: 30_000,
  viewport: { width: 1920, height: 1000 },
} as const;
