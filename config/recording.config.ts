import type { BrowserName } from './browser.config.js';
import { TestTags } from '../const-data/test-tags.js';

export type RecordingMode = 'off' | 'marked' | 'retain-on-failure' | 'on';
export type RecordingOptions = {
  recordingModes: { trace: RecordingMode; video: RecordingMode };
};

type Capture = Exclude<RecordingMode, 'marked'>;

export function recordingPolicy(
  tags: readonly string[],
  modes: RecordingOptions['recordingModes'],
) {
  function resolve(mode: RecordingMode, tag: string): Capture {
    if (mode !== 'marked') return mode;
    return tags.includes(tag) ? 'retain-on-failure' : 'off';
  }

  return {
    trace: resolve(modes.trace, TestTags.TRACE),
    video: resolve(modes.video, TestTags.VIDEO),
  } as const;
}

function readMode(name: string): RecordingMode {
  const mode = process.env[name]?.trim().toLowerCase() ?? 'marked';
  if (mode === 'marked' || mode === 'off' || mode === 'on' || mode === 'retain-on-failure') {
    return mode;
  }
  throw new Error(`${name} must be marked, off, on or retain-on-failure.`);
}

export function recordingModes(): RecordingOptions['recordingModes'] {
  // Native CLI tracing starts before fixtures can apply the configured recording modes.
  if (process.argv.some(arg => arg === '--trace' || arg.startsWith('--trace='))) {
    throw new Error('Use TRACE_MODE instead of --trace to honor per-test capture rules.');
  }
  return { trace: readMode('TRACE_MODE'), video: readMode('VIDEO_MODE') };
}

const firefoxHeightOffset = 140;

export function videoSize(browser: BrowserName, viewport: { width: number; height: number }) {
  const { width, height } = viewport;
  return {
    width,
    height: browser === 'firefox' && height > firefoxHeightOffset ? height - firefoxHeightOffset : height,
  };
}
