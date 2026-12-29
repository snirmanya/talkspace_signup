import type { Browser, BrowserContext, BrowserContextOptions, Page, TestInfo } from '@playwright/test';
import type { recordingPolicy } from '../../config/recording.config.js';
import type { ArtifactManager } from './artifact-manager.js';
import { registerBrowserEvents } from './browser-events.js';
import type { TestLogger } from './logger.js';

// Only fixed labels may enter paths and report metadata.
const labels = ['primary', 'signup', 'login', 'verification', 'duplicate'] as const;
export type SessionName = typeof labels[number];
export type TestSession = Readonly<{ name: SessionName; context: BrowserContext; page: Page }>;
type Capture = ReturnType<typeof recordingPolicy>;

export class SessionManager {
  private readonly names = new Set<SessionName>();
  private readonly additional = new Map<BrowserContext, SessionName>();
  private readonly observers = new Map<BrowserContext, () => void>();

  constructor(
    private readonly info: TestInfo,
    private readonly capture: Capture,
    private readonly artifacts: ArtifactManager,
    private readonly logger: TestLogger,
  ) {}

  private reserve(name: SessionName): void {
    if (!labels.includes(name) || this.names.has(name)) throw new Error('Invalid or duplicate session name.');
    this.names.add(name);
  }

  private failed(): boolean {
    return this.info.status !== 'skipped' && this.info.status !== this.info.expectedStatus;
  }

  private keep(mode: Capture['trace']): boolean {
    return this.info.status !== 'skipped' && (mode === 'on' || this.failed());
  }

  private async observe(context: BrowserContext, name: SessionName): Promise<void> {
    this.logger.bindSession(context, name);
    if (this.capture.trace !== 'off') {
      await context.tracing.start({ snapshots: true, screenshots: true });
    }
    this.observers.set(context, registerBrowserEvents(context, this.logger, name));
    this.logger.write('INFO', { component: 'test', session: name, event: 'Observers attached' });
  }

  async startPrimary(context: BrowserContext, name: SessionName): Promise<void> {
    this.reserve(name);
    await this.observe(context, name);
  }

  async create(browser: Browser, options: BrowserContextOptions, name: SessionName): Promise<TestSession> {
    this.reserve(name);
    const video = options.recordVideo;
    const context = await browser.newContext({
      ...options,
      storageState: { cookies: [], origins: [] },
      recordVideo: video && { ...video, dir: this.artifacts.videoDirectory(name) },
    });
    // Take ownership before tracing or page creation can fail.
    this.additional.set(context, name);
    await this.observe(context, name);
    return { name, context, page: await context.newPage() };
  }

  async finish(context: BrowserContext, name: SessionName): Promise<void> {
    const unregister = this.observers.get(context);
    if (!unregister) return;
    unregister();
    this.observers.delete(context);
    this.logger.write('INFO', { component: 'test', session: name, event: 'Observers detached' });
    if (this.failed()) {
      for (const [index, page] of context.pages().entries()) {
        await this.artifacts.saveScreenshot(name, page, index);
      }
    }
    if (this.capture.trace !== 'off') {
      await this.artifacts.stopTrace(name, context, this.keep(this.capture.trace));
    }
  }

  async closeAdditional(): Promise<void> {
    const results = await Promise.allSettled(Array.from(this.additional, async ([context, name]) => {
      try {
        await this.finish(context, name);
      } finally {
        try {
          await context.close();
        } finally {
          if (this.capture.video !== 'off') {
            await this.artifacts.finalizeVideos(name, this.keep(this.capture.video));
          }
        }
      }
    }));
    if (results.some(result => result.status === 'rejected') && !this.failed()) {
      throw new Error('Could not close an additional browser session.');
    }
  }
}
