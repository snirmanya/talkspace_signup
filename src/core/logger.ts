import type { BrowserContext, TestInfo } from '@playwright/test';
import type { ArtifactManager } from './artifact-manager.js';
import { closeSync, openSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { artifactDir } from '../../config/artifacts.config.js';
import { failureCategories, type FailureCategory } from './diagnostics.js';

export const levels = ['DEBUG', 'INFO', 'WARN', 'ERROR'] as const;
type Level = typeof levels[number];
export type LogOptions = { logLevel: Level };

type BrowserEvent = 'Page opened' | 'DOM ready' | 'Page loaded' | 'Page crashed'
  | 'Console warning' | 'Console error' | 'Uncaught page exception';
type Layer = 'page' | 'workflow' | 'api' | 'integration' | 'assertion';
type NetworkSummary = { httpErrors: number; failedRequests: number; notFound: number };
type FixedLabel<T extends string> = string extends T ? never : T;

function safeLabel(label: string): string {
  return typeof label === 'string' && label.length <= 48 && /^[a-z]+(?:-[a-z]+)*$/.test(label) ? label : 'other';
}

export interface ActionLogger<Action extends string> {
  action<T>(name: Action, operation: () => Promise<T>): Promise<T>;
}

type LogEvent =
  | { component: 'test'; event: 'Observers attached' | 'Observers detached' }
  | { component: 'action'; layer: Layer; source?: string; action?: string;
      event: 'Started' | 'Completed' | 'Failed'; elapsedMs?: number }
  | { component: 'test'; event: 'Started' | 'Finished'; status?: TestInfo['status']; elapsedMs?: number }
  | { component: 'browser'; event: BrowserEvent }
  | { component: 'test'; event: 'Screen observed'; screen: string; elapsedMs: number }
  | { component: 'network'; event: 'Request failed' | 'HTTP error' | 'Request completed'; resource: string; method: string;
      category: string; elapsedMs?: number; status?: number; reason?: string }
  | ({ component: 'network'; event: 'Network summary' | 'Summary before reload' } & NetworkSummary)
  | { component: 'test'; event: 'Failure category'; category: FailureCategory }
  | { component: 'mailbox'; event: 'Matched' | 'Wait ended' | 'Wait failed'; elapsedMs: number;
      polls: number; refreshes: number; reconnectAttempts: number; exclusions: readonly string[] };

const names = {
  test: 'Test log',
  action: 'Action log',
  browser: 'Browser log',
  network: 'Network diagnostics',
  mailbox: 'Mailbox diagnostics',
} as const;

export class TestLogger {
  private readonly sessions = new WeakMap<BrowserContext, string>();
  private readonly classifiers = new WeakMap<BrowserContext, (pathname: string) => string>();
  private readonly totals = new Map<string, NetworkSummary>();
  private readonly file: BrowserFile;
  private readonly started = Date.now();
  private readonly buffers = new Map<LogEvent['component'], string[]>();

  constructor(
    private readonly info: TestInfo,
    private readonly artifacts: ArtifactManager,
    private readonly options: LogOptions & { runId: string },
  ) {
    this.file = new BrowserFile(info.project.name);
    this.write('INFO', { component: 'test', event: 'Started' });
  }

  bindSession(context: BrowserContext, name: string): void {
    this.sessions.set(context, name);
  }

  maskValue(value: string): void {
    this.artifacts.mask.register(value);
  }

  setNetworkClassifier<const T extends string>(context: BrowserContext, classify: (pathname: string) => FixedLabel<T>): void {
    this.classifiers.set(context, classify);
  }

  networkCategory(context: BrowserContext, url: string): string {
    try {
      const classify = this.classifiers.get(context);
      return classify ? safeLabel(classify(new URL(url).pathname)) : 'other';
    } catch {
      return 'other';
    }
  }

  recordScreen<const T extends string>(context: BrowserContext, screen: FixedLabel<T>, elapsedMs: number): void {
    this.write('INFO', {
      session: this.sessions.get(context), component: 'test', event: 'Screen observed',
      screen: safeLabel(screen), elapsedMs: Math.round(elapsedMs),
    });
  }

  networkSummary(context: BrowserContext): NetworkSummary {
    const totals = this.totals.get(this.sessions.get(context) ?? '');
    return totals ? { ...totals } : { httpErrors: 0, failedRequests: 0, notFound: 0 };
  }

  async saveNetworkBeforeReload(context?: BrowserContext): Promise<void> {
    const session = context && this.sessions.get(context);
    for (const [name, totals] of this.totals) {
      if (!context || name === session) {
        this.write('INFO', { component: 'network', event: 'Summary before reload', session: name, ...totals });
      }
    }
    const lines = this.buffers.get('network')?.filter(line => !context || JSON.parse(line).session === session);
    await this.artifacts.attachLog('Network before reload', lines?.length ? lines : ['No recorded network errors.']);
  }

  // Bind trusted metadata once per component. Never serialize arguments, results or errors.
  forComponent<const Action extends string>(
    layer: Layer, source: string, actions: readonly Action[], browserContext?: BrowserContext,
  ): ActionLogger<Action> {
    const write = this.record.bind(this);
    const session = browserContext && this.sessions.get(browserContext);
    return {
      async action<T>(name: Action, operation: () => Promise<T>): Promise<T> {
        const labels = !actions.includes(name) ? {} : { source, action: name };
        const context = { component: 'action', layer, session, ...labels } as const;
        const start = Date.now();
        write('INFO', { ...context, event: 'Started' });
        try {
          const result = await operation();
          write('INFO', { ...context, event: 'Completed', elapsedMs: Date.now() - start });
          return result;
        } catch (error) {
          write('ERROR', { ...context, event: 'Failed', elapsedMs: Date.now() - start });
          throw error;
        }
      },
    };
  }

  write(level: Level, event: Exclude<LogEvent, { component: 'action' }> & { session?: string }): void {
    // Count errors across the entire session, even after the attachment buffer rolls over.
    if (event.component === 'network' && event.session &&
        (event.event === 'HTTP error' || event.event === 'Request failed')) {
      const totals = this.totals.get(event.session) ?? { httpErrors: 0, failedRequests: 0, notFound: 0 };
      if (event.event === 'Request failed') totals.failedRequests++;
      else {
        totals.httpErrors++;
        if (event.status === 404) totals.notFound++;
      }
      this.totals.set(event.session, totals);
    }
    this.record(level, event);
  }

  private record(level: Level, event: LogEvent): void {
    if (levels.indexOf(level) < levels.indexOf(this.options.logLevel)) return;
    const { workerIndex, testId, retry, repeatEachIndex, project } = this.info;
    const lines = this.buffers.get(event.component) ?? [];
    // Retain the most recent events independently so network noise cannot evict test errors.
    if (lines.length === 200) lines.shift();
    const line = JSON.stringify({
      timestamp: new Date().toISOString(), level, runId: this.options.runId,
      workerIndex, testId, retry, repeatEachIndex, browser: project.name,
      ...event,
    }, (_, value: unknown) => typeof value === 'string' ? this.artifacts.mask.text(value) : value);
    this.file.append(line);
    lines.push(line);
    this.buffers.set(event.component, lines);
  }

  async finish(): Promise<void> {
    const { status, expectedStatus } = this.info;
    const failed = status !== 'skipped' && status !== expectedStatus;
    for (const [session, totals] of this.totals) {
      this.write('INFO', { component: 'network', event: 'Network summary', session, ...totals });
    }
    if (failed) {
      for (const category of failureCategories(this.info)) {
        this.write('ERROR', { component: 'test', event: 'Failure category', category });
      }
    }
    this.write(failed ? 'ERROR' : 'INFO', {
      component: 'test', event: 'Finished', status, elapsedMs: Date.now() - this.started,
    });
    this.file.close();
    if (!failed) return;
    for (const [component, lines] of this.buffers) {
      await this.artifacts.attachLog(names[component], lines);
    }
  }
}

class BrowserFile {
  private fd?: number;

  constructor(browser: string) {
    if (!/^[a-z0-9_-]+$/i.test(browser)) {
      throw new Error('Invalid browser name.');
    }
    try {
      this.fd = openSync(join(artifactDir('logs'), browser + '.log'), 'a', 0o600);
    } catch {
      console.warn('Could not open the local browser log.');
    }
  }

  append(line: string): void {
    if (this.fd === undefined) return;
    try {
      // A single append per JSON line keeps local worker writes independent.
      writeSync(this.fd, line + '\n');
    } catch {
      this.close();
      console.warn('Could not append to the local browser log.');
    }
  }

  close(): void {
    if (this.fd === undefined) return;
    try {
      closeSync(this.fd);
    } catch {
      console.warn('Could not close the local browser log.');
    } finally {
      this.fd = undefined;
    }
  }
}
