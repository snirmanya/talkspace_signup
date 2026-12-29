import { expect, test as base, type TestInfo } from '@playwright/test';
import { validateRunId } from '../../config/artifacts.config.js';
import { gmailConfig } from '../../config/gmail.config.js';
import { GmailClient } from '../integrations/gmail/gmail.client.js';
import { Mailbox } from '../integrations/mailbox.js';
import { recordingPolicy, videoSize, type RecordingOptions } from '../../config/recording.config.js';
import { ArtifactManager } from '../core/artifact-manager.js';
import { SessionManager, type SessionName, type TestSession } from '../core/session-manager.js';
import { TestLogger, type LogOptions } from '../core/logger.js';

export { expect };
export const softExpect = expect.configure({ soft: true });
export { TestTags } from '../../const-data/test-tags.js';

type Fixtures = RecordingOptions & LogOptions & {
  primarySession: SessionName;
  sessions: SessionManager;
  newSession: (name: SessionName) => Promise<TestSession>;
  mailbox: Mailbox;
  artifacts: ArtifactManager;
  logger: TestLogger;
  capture: ReturnType<typeof recordingPolicy>;
};

function failed(info: TestInfo): boolean {
  return info.status !== 'skipped' && info.status !== info.expectedStatus;
}

export const test = base.extend<Fixtures>({
  mailbox: async ({ logger }, use, info) => {
    const client = new GmailClient(gmailConfig(), logger);
    let disconnectError: unknown;
    try {
      await use(new Mailbox(client, logger));
    } finally {
      try {
        await client.disconnect();
      } catch (error) {
        disconnectError = error;
      }
    }
    // Report cleanup errors only when there is no earlier failure to preserve.
    if (disconnectError !== undefined && !failed(info)) throw disconnectError;
  },

  artifacts: async ({}, use, info) => {
    await use(new ArtifactManager(info));
  },

  logLevel: ['INFO', { option: true }],
  logger: [async ({ logLevel, artifacts }, use, info) => {
    const runId = validateRunId(process.env.PW_DIAGNOSTIC_RUN_ID);
    const logger = new TestLogger(info, artifacts, { logLevel, runId });
    try {
      await use(logger);
    } finally {
      await logger.finish();
      await artifacts.maskTextFiles();
    }
  }, { auto: true }],

  recordingModes: [{ trace: 'marked', video: 'marked' }, { option: true }],
  capture: async ({ recordingModes, trace, video, screenshot, artifacts }, use, info) => {
    if (trace !== 'off' || video !== 'off' || screenshot !== 'off') {
      throw new Error('Use TRACE_MODE and VIDEO_MODE instead of native capture overrides.');
    }
    await use(recordingPolicy(info.tags, recordingModes));
    if (failed(info)) await artifacts.maskTextFiles();
  },

  // This fixture spans native context creation and closure, including popup videos.
  contextOptions: async ({ contextOptions, capture, artifacts, primarySession }, use, info) => {
    if (contextOptions.recordVideo) throw new Error('Use VIDEO_MODE instead of recordVideo.');
    if (capture.video === 'off') return use(contextOptions);

    const dir = artifacts.videoDirectory(primarySession);
    const { browserName, viewport } = info.project.use;
    const size = browserName && viewport ? videoSize(browserName, viewport) : undefined;
    try {
      await use({ ...contextOptions, recordVideo: { dir, size } });
    } finally {
      const keep = info.status !== 'skipped' && (capture.video === 'on' || failed(info));
      await artifacts.finalizeVideos(primarySession, keep);
    }
  },

  primarySession: ['primary', { option: true }],
  sessions: async ({ capture, artifacts, logger }, use, info) => {
    await use(new SessionManager(info, capture, artifacts, logger));
  },

  context: async ({ context, sessions, primarySession }, use) => {
    await sessions.startPrimary(context, primarySession);
    try {
      await use(context);
    } finally {
      await sessions.finish(context, primarySession);
    }
  },

  // Depend on the native context so it outlives the additional sessions.
  newSession: async ({ browser, context: _primary, contextOptions, sessions }, use) => {
    try {
      await use(name => sessions.create(browser, contextOptions, name));
    } finally {
      await sessions.closeAdditional();
    }
  },
});
