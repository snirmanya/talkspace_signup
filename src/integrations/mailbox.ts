import { expect } from '@playwright/test';
import { DiagnosticError, InfrastructureError } from '../core/diagnostics.js';
import type { Exclusion } from './gmail/message-selection.js';
import type { TestLogger } from '../core/logger.js';
import type { EmailMessage, MailboxCheckpoint, MailboxQuery } from './gmail/email.model.js';

// Only connection and read-only metadata failures can trigger a new session.
export class MailboxTransportError extends InfrastructureError {}

export interface MailboxProvider {
  generateAddress(): string;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  refresh(): Promise<void>;
  reconnect(signal: AbortSignal, remainingAttempts: number, onAttempt?: () => void): Promise<number>;
  createCheckpoint(): Promise<MailboxCheckpoint>;
  findMessage(query: MailboxQuery, excluded?: (reason: Exclusion) => void): Promise<EmailMessage | undefined>;
  cancelPendingSearch(): void;
}

type WaitOptions = Readonly<{ timeoutMs?: number; intervalMs?: number }>;

const missesBeforeRefresh = 3;
const maxReconnectsPerWait = 3;

export class Mailbox {
  readonly #actions;
  #connection?: Promise<void>;

  constructor(private readonly provider: MailboxProvider, private readonly logger: TestLogger) {
    this.#actions = logger.forComponent('integration', Mailbox.name, ['waitForMessage', 'observeMessage']);
  }

  #connect(): Promise<void> {
    return this.#connection ??= this.provider.connect();
  }

  generateAddress(): string {
    return this.provider.generateAddress();
  }

  async disconnect(): Promise<void> {
    await this.provider.disconnect();
    this.#connection = undefined;
  }

  async createCheckpoint(): Promise<MailboxCheckpoint> {
    await this.#connect();
    return this.provider.createCheckpoint();
  }

  async waitForMessage(query: MailboxQuery, options: WaitOptions = {}): Promise<EmailMessage> {
    return this.#actions.action('waitForMessage', async () => {
      const message = await this.#poll(query, options, true);
      if (!message) throw new Error('Mailbox polling ended without a message.');
      return message;
    });
  }

  async observeMessage(query: MailboxQuery, options: WaitOptions): Promise<EmailMessage | undefined> {
    return this.#actions.action('observeMessage', () => this.#poll(query, options, false));
  }

  async #poll(query: MailboxQuery, options: WaitOptions, required: boolean): Promise<EmailMessage | undefined> {
    const { timeoutMs = 120_000, intervalMs = 3_000 } = options;
    if (![timeoutMs, intervalMs].every(ms => Number.isSafeInteger(ms) && ms > 0 && ms <= 2_147_483_647)) {
      throw new Error('Invalid mailbox polling duration.');
    }
    await this.#connect();
    const started = performance.now();
    const controller = new AbortController();
    const exclusions = new Set<Exclusion>();
    let message: EmailMessage | undefined;
    let searching = false;
    let polls = 0;
    let misses = 0;
    let refreshes = 0;
    let reconnectAttempts = 0;
    let event: 'Matched' | 'Wait ended' | 'Wait failed' = 'Wait failed';

    const reconnect = async () => {
      const before = reconnectAttempts;
      const used = await this.provider.reconnect(controller.signal, maxReconnectsPerWait - before,
        () => { reconnectAttempts++; });
      reconnectAttempts = before + used;
      controller.signal.throwIfAborted();
      misses = 0;
    };
    const search = async () => {
      controller.signal.throwIfAborted();
      polls++;
      return this.provider.findMessage(query, reason => exclusions.add(reason));
    };
    try {
      await expect.poll(async () => {
        if (!required && performance.now() - started >= timeoutMs) return true;
        searching = true;
        try {
          // Give NOOP a full round of searches before resorting to a fresh session.
          if (misses >= missesBeforeRefresh * 2 && reconnectAttempts < maxReconnectsPerWait) await reconnect();
          while (true) {
            try {
              if (misses > 0 && misses % missesBeforeRefresh === 0) {
                refreshes++;
                await this.provider.refresh();
              }
              message = await search();
              break;
            } catch (error) {
              if (!(error instanceof MailboxTransportError) || reconnectAttempts >= maxReconnectsPerWait) throw error;
              await reconnect();
            }
          }
          if (!message) misses++;
          return message !== undefined;
        } finally {
          searching = false;
        }
      }, {
        timeout: required ? timeoutMs : timeoutMs + intervalMs + 10_000,
        intervals: [intervalMs], message: 'Observe the inbox for a matching email',
      }).toBe(true);
      event = message ? 'Matched' : 'Wait ended';
      return message;
    } catch (error) {
      if (error instanceof DiagnosticError) throw error;
      if (searching) throw new InfrastructureError('Mailbox operation exceeded the wait deadline.');
      if (error instanceof Error && 'matcherResult' in error) {
        event = 'Wait ended';
        throw new DiagnosticError('Email Delivery Timeout',
          `No matching message within ${timeoutMs / 1000}s. Exclusions: ${[...exclusions].join(', ') || 'none'}.`);
      }
      throw error;
    } finally {
      if (searching) {
        controller.abort();
        this.provider.cancelPendingSearch();
      }
      this.logger.write(event === 'Matched' ? 'INFO' : 'WARN', {
        component: 'mailbox', event, elapsedMs: Math.round(performance.now() - started),
        polls, refreshes, reconnectAttempts, exclusions: [...exclusions],
      });
    }
  }
}
